import React from 'react';
import {
  Paper,
  Typography,
  Tooltip as MaterialTooltip,
  Box,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { withContentRect } from 'react-measure';
import { withReactory } from '@reactory/client-core/api/ApiProvider';
import {
  ComposedChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import Reactory from '@reactorynet/reactory-core';

const getDefaultOptionsFromSchema = (schema: Reactory.Schema.IArraySchema, uiSchema:Reactory.Schema.ILineChartUISchema ): Reactory.Schema.ILineChartUIOptions => {
  // If schema is array, infer x/y keys from items
  if (schema && schema.type === 'array' && schema.items && typeof schema.items === 'object') {
    const options: any = uiSchema?.['ui:options'] || {};
    let xKey = options?.xKey || 'date';
    let yKey = options?.yKey || 'value';
    return {
      line: { type: 'monotone', dataKey: yKey, stroke: '#8884d8' },
      series: options?.series || [],
      xAxis: { dataKey: xKey },
      yAxis: { dataKey: yKey },
      bounds: {
        width: uiSchema?.['ui:options']?.bounds?.width || 345,
        height: uiSchema?.['ui:options']?.bounds?.height || 300,
      },
    };
  }
  // fallback
  return {
    line: { type: 'monotone', dataKey: 'value', stroke: '#8884d8' },
    series: [],
    xAxis: { dataKey: 'date' },
    yAxis: { dataKey: 'value' },
    bounds: {
      width: uiSchema?.['ui:options']?.bounds?.width || 345,
      height: uiSchema?.['ui:options']?.bounds?.height || 300,
    },
  };
};

/** A date at midnight UTC stands for its day; other dates keep their time. Anything else is a category label. */
export const formatTick = (value: unknown): string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}(T|$)/.test(value)) return String(value ?? '');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const day = { day: 'numeric', month: 'short' } as const;
  return date.getTime() % 86_400_000 === 0
    ? date.toLocaleDateString(undefined, { ...day, timeZone: 'UTC' })
    : date.toLocaleString(undefined, { ...day, hour: '2-digit', minute: '2-digit' });
};

/** Whether any line has a value to draw. A row of nulls is "not measured", not zero. */
export const hasValues = (data: unknown, keys: string[]): boolean =>
  Array.isArray(data) && data.some((row) => keys.some((key) => row?.[key] !== null && row?.[key] !== undefined));

const defaultData = [
  { name: 'A', value: 0 },
  { name: 'B', value: 0 },
  { name: 'C', value: 0 },
  { name: 'D', value: 0 },
  { name: 'E', value: 0 },
];

const CustomTooltip = ({ active, payload, label, reactory }) => {
  if (active) {
    return (
      <Paper square variant={'outlined'} style={{ padding: '8px' }}>
        <Typography>{formatTick(label)}</Typography>
        {payload && payload.map((item, idx) => (
          <Typography key={idx}>{`${item.name} : ${reactory.utils.humanNumber(item.value)}`}</Typography>
        ))}
      </Paper>
    );
  }
  return null;
};



const LineChartWidget = (props) => {
  const theme = useTheme();
  const { formData, schema, reactory, uiSchema } = props;

  // Infer default options from schema
  const options = getDefaultOptionsFromSchema(schema, uiSchema);  
  const chartData = (Array.isArray(formData) && formData.length > 0) ? formData : defaultData;

  let { line, series = [], xAxis, yAxis = {}, bounds } = options;
  const data = chartData;
  const emptyText: string | undefined = uiSchema?.['ui:options']?.emptyText;
  const lines = series.length > 0 ? series : [line];
  const isEmpty = Boolean(emptyText) && !hasValues(formData, lines.map((l: any) => l.dataKey));

  return (
    <Box
      sx={{
        padding: 2,
        backgroundColor: 'background.paper'
      }}>
      {schema?.title && uiSchema?.['ui:options']?.showTitle !== false && (
        <Typography variant="h6" sx={{ mb: 1 }}>{schema.title}</Typography>
      )}
      {schema?.description && (
        <Typography
          variant="subtitle2"
          sx={{
            color: "text.secondary",
            mb: 2
          }}>{schema.description}</Typography>
      )}
      {isEmpty ? (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>{emptyText}</Typography>
      ) : (
      <ResponsiveContainer height={bounds?.height ?? 400} width="95%">
        <ComposedChart width={bounds?.width ?? 640} height={bounds?.height ?? 400} data={data}>
          <XAxis tickFormatter={formatTick} minTickGap={24} {...xAxis} />
          <YAxis allowDecimals={uiSchema?.['ui:options']?.allowDecimals !== false} {...yAxis} />
          {/*@ts-ignore - Recharts types are not fully compatible with MUI theme*/}
          <Tooltip content={<CustomTooltip reactory={reactory} />}/>
          <Legend />
          <CartesianGrid stroke="#f5f5f5" />
          { /**@ts-ignore - Recharts types are not fully compatible with MUI theme */ }
          {series.length === 0 && <Line {...line} key={0} />}
          {series.length > 0 && series.map((l, k) => <Line {...l} key={k} />)}
        </ComposedChart>
      </ResponsiveContainer>
      )}
    </Box>
  );
};

export default withReactory(withContentRect('bounds')(LineChartWidget));