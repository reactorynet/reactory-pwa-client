import React, { useMemo, useState } from 'react';
import {
  Chip,
  Link,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  Typography,
} from '@mui/material';
import { get, orderBy } from 'lodash';
import { Link as RouterLink } from 'react-router-dom';
import { EMPTY_VALUE, formatValue, ValueFormat } from './formatValue';

type ChipColor = 'default' | 'primary' | 'secondary' | 'success' | 'warning' | 'error' | 'info';

export interface ArtifactTableColumn {
  /** A path into the row, such as `customer.name`. */
  field: string;
  title?: string;
  format?: ValueFormat;
  currency?: string;
  decimals?: number;
  align?: 'left' | 'center' | 'right';
  /** Shows the value as a chip. Maps a value to the colour of its chip. */
  chipColors?: Record<string, ChipColor>;
  /** A path into the row that holds the address the value links to. */
  linkField?: string;
}

export interface ArtifactTableProps {
  rows?: Record<string, unknown>[];
  columns?: ArtifactTableColumn[];
  pageSize?: number;
  dense?: boolean;
  emptyMessage?: string;
  caption?: string;
}

const NUMERIC: ValueFormat[] = ['number', 'integer', 'currency', 'percent'];
const alignOf = (column: ArtifactTableColumn) =>
  column.align || (NUMERIC.includes(column.format) ? 'right' : 'left');

const titleOf = (field: string) =>
  field.split('.').pop().replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

const Cell: React.FC<{ row: Record<string, unknown>; column: ArtifactTableColumn }> = ({ row, column }) => {
  const value = get(row, column.field);
  const text = formatValue(value, column);
  if (text === EMPTY_VALUE) return <>{text}</>;
  if (column.chipColors) {
    return <Chip size="small" label={text} color={column.chipColors[String(value)] || 'default'} />;
  }
  const address = column.linkField ? get(row, column.linkField) : undefined;
  if (typeof address === 'string') {
    if (/^\/(?!\/)/.test(address)) return <Link component={RouterLink} to={address}>{text}</Link>;
    if (/^https?:\/\//i.test(address)) return <Link href={address} target="_blank" rel="noopener noreferrer">{text}</Link>;
  }
  return <>{text}</>;
};

/** A sortable, paged table of rows that the page already holds. */
export const ArtifactTable: React.FC<ArtifactTableProps> = ({
  rows,
  columns,
  pageSize = 10,
  dense = false,
  emptyMessage = 'There is nothing to show.',
  caption,
}) => {
  const [sort, setSort] = useState<{ field: string; direction: 'asc' | 'desc' } | null>(null);
  const [page, setPage] = useState(0);

  const items = useMemo(() => (Array.isArray(rows) ? rows : []), [rows]);
  const shown = useMemo<ArtifactTableColumn[]>(
    () => (columns?.length ? columns : Object.keys(items[0] || {}).map((field) => ({ field }))),
    [columns, items],
  );
  const sorted = useMemo(
    () => (sort ? orderBy(items, [(row) => get(row, sort.field)], [sort.direction]) : items),
    [items, sort],
  );

  if (items.length === 0) {
    return <Typography variant="body2" sx={{ color: 'text.secondary' }}>{emptyMessage}</Typography>;
  }

  const size = Math.max(1, Number(pageSize) || 10);
  // New rows can leave the reader on a page that no longer exists.
  const current = Math.min(page, Math.ceil(items.length / size) - 1);

  const toggleSort = (field: string) => {
    setPage(0);
    setSort((previous) => ({
      field,
      direction: previous?.field === field && previous.direction === 'asc' ? 'desc' : 'asc',
    }));
  };

  return (
    <>
      <TableContainer>
        <Table size={dense ? 'small' : 'medium'}>
          {caption && <caption>{caption}</caption>}
          <TableHead>
            <TableRow>
              {shown.map((column) => (
                <TableCell
                  key={column.field}
                  align={alignOf(column)}
                  sortDirection={sort?.field === column.field ? sort.direction : false}
                >
                  <TableSortLabel
                    active={sort?.field === column.field}
                    direction={sort?.field === column.field ? sort.direction : 'asc'}
                    onClick={() => toggleSort(column.field)}
                  >
                    {column.title || titleOf(column.field)}
                  </TableSortLabel>
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {sorted.slice(current * size, (current + 1) * size).map((row, index) => (
              <TableRow key={String(row?.id ?? current * size + index)} hover>
                {shown.map((column) => (
                  <TableCell key={column.field} align={alignOf(column)}>
                    <Cell row={row} column={column} />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>
      {items.length > size && (
        <TablePagination
          component="div"
          count={items.length}
          page={current}
          rowsPerPage={size}
          rowsPerPageOptions={[size]}
          onPageChange={(_event, next) => setPage(next)}
        />
      )}
    </>
  );
};

export default ArtifactTable;
