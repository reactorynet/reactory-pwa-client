import React, { useEffect, useRef, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  IconButton,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowDownwardIcon from '@mui/icons-material/ArrowDownward';
import ArrowUpwardIcon from '@mui/icons-material/ArrowUpward';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import TableRowsIcon from '@mui/icons-material/TableRows';
import { isEqual } from 'lodash';

/**
 * EditableTableWidget edits form data in place, one row per entry:
 *   - an object map (`type: 'object'`, e.g. HTTP headers or environment
 *     variables) as key / value rows, emitted back as an object;
 *   - an array of objects (`type: 'array'`, e.g. validation rules) as one row
 *     per item, with a cell per column.
 *
 * MaterialTableWidget shows server-paged data and adds rows only through an
 * external handler, so form values that the user types in need this widget.
 */

export type EditableCellWidget = 'text' | 'textarea' | 'number' | 'select' | 'checkbox' | 'json';

export interface EditableTableColumn {
  field: string;
  title?: string;
  widget?: EditableCellWidget;
  options?: Array<{ value: string; label?: string }>;
  placeholder?: string;
  width?: number | string;
  /** In the list layout, give this cell the whole width of its card. */
  fullWidth?: boolean;
  /** Show the cell only when another cell of the row holds one of these values. */
  visibleWhen?: { field: string; in: unknown[] };
  helperText?: string;
}

export interface EditableTableOptions {
  columns?: EditableTableColumn[];
  layout?: 'table' | 'list';
  addLabel?: string;
  emptyText?: string;
  orderable?: boolean;
  keyTitle?: string;
  valueTitle?: string;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
  /** Print the title and description; a form's field template usually does. */
  showTitle?: boolean;
}

type JsonSchemaLike = Record<string, any> | undefined;

export interface EditableTableWidgetProps {
  id?: string;
  name?: string;
  value?: unknown;
  formData?: unknown;
  onChange?: (value: unknown) => void;
  schema?: JsonSchemaLike;
  uiSchema?: Record<string, any>;
  options?: EditableTableOptions;
  idSchema?: { $id?: string };
  disabled?: boolean;
  readonly?: boolean;
  label?: string;
  title?: string;
}

type RowData = Record<string, unknown>;

interface Row {
  id: number;
  data: RowData;
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Text for a cell that may hold JSON. A string that would itself parse as JSON
 * (such as "42") is shown quoted, so editing it does not turn it into a number.
 */
export const toCellJsonText = (value: unknown): string => {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') {
    try {
      JSON.parse(value);
      return JSON.stringify(value);
    } catch {
      return value;
    }
  }
  try {
    return JSON.stringify(value);
  } catch {
    return '';
  }
};

/** JSON when the text parses, the text itself when it does not. */
export const fromCellJsonText = (text: string): unknown => {
  if (text.trim() === '') return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
};

const cellWidgetFor = (schema: JsonSchemaLike): EditableCellWidget => {
  if (!schema) return 'json';
  if (Array.isArray(schema.enum)) return 'select';
  switch (schema.type) {
    case 'boolean':
      return 'checkbox';
    case 'number':
    case 'integer':
      return 'number';
    case 'string':
      return 'text';
    default:
      return 'json';
  }
};

const columnsFromItems = (itemsSchema: JsonSchemaLike, order?: string[]): EditableTableColumn[] => {
  const properties: Record<string, JsonSchemaLike> = isPlainObject(itemsSchema?.properties)
    ? itemsSchema.properties
    : {};
  const keys = Object.keys(properties);
  const ordered = Array.isArray(order)
    ? [...order.filter((key) => keys.includes(key)), ...keys.filter((key) => !order.includes(key))]
    : keys;
  return ordered.map((field) => {
    const property = properties[field];
    return {
      field,
      title: (property?.title as string) || field,
      widget: cellWidgetFor(property),
      options: Array.isArray(property?.enum)
        ? property.enum.map((value: unknown) => ({ value: String(value) }))
        : undefined,
    };
  });
};

const mapValueWidget = (schema: JsonSchemaLike): EditableCellWidget => {
  const additional = schema?.additionalProperties;
  if (!isPlainObject(additional)) return 'text';
  const widget = cellWidgetFor(additional);
  return widget === 'select' ? 'text' : widget;
};

let nextRowId = 1;
const toRows = (value: unknown, mapMode: boolean): Row[] => {
  if (mapMode) {
    if (!isPlainObject(value)) return [];
    return Object.entries(value).map(([key, entry]) => ({ id: nextRowId++, data: { key, value: entry } }));
  }
  if (!Array.isArray(value)) return [];
  return value.map((item) => ({ id: nextRowId++, data: isPlainObject(item) ? { ...item } : { value: item } }));
};

const fromRows = (rows: Row[], mapMode: boolean): unknown => {
  if (!mapMode) return rows.map((row) => row.data);
  const result: Record<string, unknown> = {};
  rows.forEach(({ data }) => {
    const key = typeof data.key === 'string' ? data.key.trim() : '';
    if (key && !Object.prototype.hasOwnProperty.call(result, key)) result[key] = data.value;
  });
  return result;
};

const coerceCell = (widget: EditableCellWidget, raw: unknown): unknown => {
  if (widget === 'checkbox') return Boolean(raw);
  if (typeof raw !== 'string') return raw;
  if (widget === 'json') return fromCellJsonText(raw);
  if (widget === 'number') {
    if (raw.trim() === '') return undefined;
    const parsed = Number(raw);
    // A ${...} template is kept as text so a value resolved at run time still fits.
    return Number.isFinite(parsed) ? parsed : raw;
  }
  return raw;
};

const cellText = (widget: EditableCellWidget, value: unknown): string => {
  if (widget === 'json') return toCellJsonText(value);
  if (value === undefined || value === null) return '';
  return typeof value === 'string' ? value : String(value);
};

const isVisible = (column: EditableTableColumn, data: RowData): boolean => {
  if (!column.visibleWhen) return true;
  return column.visibleWhen.in.includes(data[column.visibleWhen.field]);
};

export const EditableTableWidget: React.FC<EditableTableWidgetProps> = (props) => {
  const {
    id,
    name,
    value,
    formData,
    onChange,
    schema,
    uiSchema = {},
    idSchema,
    disabled,
    readonly,
    label,
    title,
  } = props;

  const current = value !== undefined ? value : formData;
  const mapMode = schema?.type === 'object' || (schema?.type === undefined && isPlainObject(current));
  const options: EditableTableOptions = {
    ...(isPlainObject(uiSchema['ui:options']) ? uiSchema['ui:options'] : {}),
    ...(props.options || {}),
  };
  const isReadOnly = Boolean(disabled || readonly);
  const layout = options.layout || 'table';
  const orderable = !mapMode && options.orderable !== false;
  const baseId = idSchema?.$id || id || name || 'editable-table';

  const columns: EditableTableColumn[] = mapMode
    ? [
      { field: 'key', title: options.keyTitle || 'Key', widget: 'text', placeholder: options.keyPlaceholder },
      {
        field: 'value',
        title: options.valueTitle || 'Value',
        widget: mapValueWidget(schema),
        placeholder: options.valuePlaceholder,
      },
    ]
    : options.columns || columnsFromItems(schema?.items, uiSchema.items?.['ui:order']);

  const [rows, setRows] = useState<Row[]>(() => toRows(current, mapMode));
  const lastEmitted = useRef<unknown>(current);

  useEffect(() => {
    if (!isEqual(current, lastEmitted.current)) {
      lastEmitted.current = current;
      setRows(toRows(current, mapMode));
    }
  }, [current, mapMode]);

  const emit = (nextRows: Row[]) => {
    setRows(nextRows);
    const next = fromRows(nextRows, mapMode);
    lastEmitted.current = next;
    if (typeof onChange === 'function') onChange(next);
  };

  const updateCell = (rowId: number, column: EditableTableColumn, raw: unknown) => {
    const widget = column.widget || 'text';
    emit(rows.map((row) => {
      if (row.id !== rowId) return row;
      const data = { ...row.data };
      const next = coerceCell(widget, raw);
      if (next === undefined || (next === '' && !mapMode)) delete data[column.field];
      else data[column.field] = next;
      return { ...row, data };
    }));
  };

  const addRow = () => emit([...rows, { id: nextRowId++, data: mapMode ? { key: '', value: '' } : {} }]);
  const removeRow = (rowId: number) => emit(rows.filter((row) => row.id !== rowId));
  const moveRow = (index: number, offset: number) => {
    const target = index + offset;
    if (target < 0 || target >= rows.length) return;
    const nextRows = [...rows];
    [nextRows[index], nextRows[target]] = [nextRows[target], nextRows[index]];
    emit(nextRows);
  };

  // Only a later row with a key already used is flagged: it is the one left out.
  const duplicateRows = new Set<number>();
  if (mapMode) {
    const seen = new Set<string>();
    rows.forEach(({ id, data }) => {
      const key = typeof data.key === 'string' ? data.key.trim() : '';
      if (!key) return;
      if (seen.has(key)) duplicateRows.add(id);
      seen.add(key);
    });
  }

  const renderEditor = (row: Row, column: EditableTableColumn, withLabel: boolean) => {
    const widget = column.widget || 'text';
    const cellId = `${baseId}_${row.id}_${column.field}`;
    const cellValue = row.data[column.field];

    if (widget === 'checkbox') {
      return (
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <Checkbox
            id={cellId}
            size="small"
            checked={cellValue === true}
            disabled={isReadOnly}
            onChange={(event) => updateCell(row.id, column, event.target.checked)}
            slotProps={{ input: { 'aria-label': column.title || column.field } }}
          />
          {withLabel && <Typography variant="body2">{column.title || column.field}</Typography>}
        </Box>
      );
    }

    const isDuplicate = mapMode && column.field === 'key' && duplicateRows.has(row.id);
    const text = cellText(widget, cellValue);
    const selectOptions = column.options || [];
    const hasUnlistedValue = widget === 'select' && text !== ''
      && !selectOptions.some((option) => option.value === text);

    return (
      <TextField
        id={cellId}
        label={withLabel ? column.title || column.field : undefined}
        value={text}
        placeholder={column.placeholder}
        onChange={(event) => updateCell(row.id, column, event.target.value)}
        select={widget === 'select'}
        multiline={widget === 'textarea' || widget === 'json'}
        maxRows={widget === 'select' ? undefined : 8}
        variant={withLabel ? 'outlined' : 'standard'}
        size="small"
        fullWidth
        disabled={disabled}
        error={isDuplicate}
        helperText={isDuplicate ? 'Duplicate key: this row is ignored' : (withLabel ? column.helperText : undefined)}
        slotProps={{
          input: { readOnly: Boolean(readonly) && !disabled },
          htmlInput: {
            'aria-label': column.title || column.field,
            spellCheck: false,
            style: widget === 'json' ? { fontFamily: 'monospace', fontSize: '0.85rem' } : undefined,
          },
        }}
      >
        {widget === 'select' && [
          ...(hasUnlistedValue ? [<MenuItem key={`unlisted-${text}`} value={text}>{text}</MenuItem>] : []),
          ...selectOptions.map((option) => (
            <MenuItem key={option.value} value={option.value}>{option.label || option.value}</MenuItem>
          )),
        ]}
      </TextField>
    );
  };

  const renderActions = (row: Row, index: number) => (
    <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', whiteSpace: 'nowrap' }}>
      {orderable && (
        <>
          <Tooltip title="Move up">
            <span>
              <IconButton size="small" aria-label="Move up" disabled={isReadOnly || index === 0} onClick={() => moveRow(index, -1)}>
                <ArrowUpwardIcon fontSize="inherit" />
              </IconButton>
            </span>
          </Tooltip>
          <Tooltip title="Move down">
            <span>
              <IconButton size="small" aria-label="Move down" disabled={isReadOnly || index === rows.length - 1} onClick={() => moveRow(index, 1)}>
                <ArrowDownwardIcon fontSize="inherit" />
              </IconButton>
            </span>
          </Tooltip>
        </>
      )}
      <Tooltip title="Remove">
        <span>
          <IconButton size="small" aria-label="Remove" disabled={isReadOnly} onClick={() => removeRow(row.id)}>
            <DeleteOutlineIcon fontSize="inherit" />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );

  const heading = options.showTitle ? label || title || (schema?.title as string | undefined) || name : undefined;
  const description = options.showTitle ? schema?.description as string | undefined : undefined;

  return (
    <Box id={baseId} sx={{ width: '100%', my: 1 }}>
      {heading && <Typography variant="subtitle2">{heading}</Typography>}
      {description && (
        <Typography variant="caption" color="text.secondary" component="p" sx={{ mb: 0.5 }}>
          {description}
        </Typography>
      )}

      {rows.length === 0 && (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, py: 1, color: 'text.secondary' }}>
          <TableRowsIcon fontSize="small" />
          <Typography variant="body2">{options.emptyText || 'No entries yet.'}</Typography>
        </Box>
      )}

      {rows.length > 0 && layout === 'table' && (
        <Table size="small" sx={{ tableLayout: 'fixed' }}>
          <TableHead>
            <TableRow>
              {columns.map((column) => (
                <TableCell key={column.field} sx={{ width: column.width, px: 1 }}>
                  {column.title || column.field}
                </TableCell>
              ))}
              <TableCell sx={{ width: orderable ? 104 : 40, px: 0.5 }} />
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row, index) => (
              <TableRow key={row.id}>
                {columns.map((column) => (
                  <TableCell key={column.field} sx={{ px: 1, verticalAlign: 'top' }}>
                    {isVisible(column, row.data) ? renderEditor(row, column, false) : null}
                  </TableCell>
                ))}
                <TableCell sx={{ px: 0.5, verticalAlign: 'top' }}>{renderActions(row, index)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      {rows.length > 0 && layout === 'list' && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {rows.map((row, index) => (
            <Paper key={row.id} variant="outlined" sx={{ p: 1.5 }}>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1 }}>
                  {`#${index + 1}`}
                </Typography>
                {renderActions(row, index)}
              </Box>
              <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                {columns.filter((column) => isVisible(column, row.data)).map((column) => (
                  <Box key={column.field} sx={column.fullWidth ? { gridColumn: '1 / -1' } : undefined}>
                    {renderEditor(row, column, true)}
                  </Box>
                ))}
              </Box>
            </Paper>
          ))}
        </Box>
      )}

      {!isReadOnly && (
        <Button size="small" startIcon={<AddIcon />} onClick={addRow} sx={{ mt: 0.5 }}>
          {options.addLabel || (mapMode ? 'Add entry' : 'Add row')}
        </Button>
      )}
    </Box>
  );
};

export const EditableTableWidgetMeta = {
  name: 'EditableTableWidget',
  nameSpace: 'reactory',
  version: '1.0.0',
  tags: ['table', 'editor', 'object', 'array', 'key-value'],
  icon: <TableRowsIcon />,
  description: 'Edits an object map or an array of objects inline, one row per entry.',
};

export default EditableTableWidget;
