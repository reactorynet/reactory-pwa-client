import React from 'react';
import { Box, Icon, Typography } from '@mui/material';
import { formatValue, ValueFormat } from './formatValue';

export interface ArtifactStatProps {
  label?: string;
  value?: unknown;
  format?: ValueFormat;
  currency?: string;
  decimals?: number;
  unit?: string;
  icon?: string;
  /** The change since the previous period, as a percentage. */
  change?: number;
  /** Which direction of change is good news. */
  goodDirection?: 'up' | 'down';
  caption?: string;
}

/** One headline number. */
export const ArtifactStat: React.FC<ArtifactStatProps> = ({
  label,
  value,
  format = 'number',
  currency,
  decimals,
  unit,
  icon,
  change,
  goodDirection = 'up',
  caption,
}) => {
  const delta = change === undefined || change === null ? NaN : Number(change);
  const isGood = goodDirection === 'up' ? delta > 0 : delta < 0;

  return (
    <Box>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, color: 'text.secondary' }}>
        {icon && <Icon fontSize="small">{icon}</Icon>}
        <Typography variant="body2">{label}</Typography>
      </Box>
      <Typography variant="h4" component="p" sx={{ overflowWrap: 'anywhere' }}>
        {formatValue(value, { format, currency, decimals })}
        {unit && <Typography component="span" variant="h6" sx={{ ml: 0.5, color: 'text.secondary' }}>{unit}</Typography>}
      </Typography>
      {!Number.isNaN(delta) && (
        <Typography variant="body2" sx={{ color: delta === 0 ? 'text.secondary' : isGood ? 'success.main' : 'error.main' }}>
          {delta > 0 ? '▲ +' : delta < 0 ? '▼ ' : ''}{formatValue(delta, { format: 'percent' })}
        </Typography>
      )}
      {caption && <Typography variant="caption" sx={{ color: 'text.secondary' }}>{caption}</Typography>}
    </Box>
  );
};

export default ArtifactStat;
