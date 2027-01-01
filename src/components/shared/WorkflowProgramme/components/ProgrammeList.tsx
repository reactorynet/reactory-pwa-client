/**
 * `ProgrammeList` - the picker: the programmes the caller may see.
 *
 * **The server decides who sees what.** `programmes(state, limit)` is filtered
 * in the database query - every programme for an administrative role, the
 * caller's own otherwise - and this component renders exactly the array it is
 * given, in the order it arrived. There is no client-side ownership filter, so
 * there is no second implementation of the rule that could disagree with the
 * resolver.
 *
 * The state filter is not a filter either: choosing a state re-asks the server
 * (`programmes(state: ...)`). That is the difference between "show me the
 * paused ones" and "hide the ones I already have" - the first can find a
 * programme the caller's page would never have contained.
 */

import React from 'react';
import RefreshIcon from '@mui/icons-material/Refresh';
import { formatTimestamp } from '../format';
import { PROGRAMME_STATE_FILTERS, programmeStateStyle } from '../states';
import { entry, programmeErrorMessage } from '../messages';
import type { ProgrammeListProps } from '../types';
import StateChip from './StateChip';

const EMPTY_LABEL = entry('list.empty', 'You have no programmes yet.');
const FILTER_LABEL = entry('list.filter', 'State');
const ALL_LABEL = entry('list.filterAll', 'All');
const OWNER_LABEL = entry('list.owner', 'owner');
const UPDATED_LABEL = entry('list.updated', 'updated');
const COUNT_LABEL = entry('list.packages', 'packages');
const REFRESH_LABEL = entry('list.refresh', 'Refresh list');
const LOADING_LABEL = entry('list.loading', 'Loading programmes…');

export const ProgrammeList: React.FC<ProgrammeListProps> = ({
  programmes,
  loading,
  errorCode,
  selectedId,
  stateFilter,
  onStateFilterChange,
  onSelect,
  onRefresh,
  Material,
  t,
}) => {
  const { Box, Typography, Button, Alert, CircularProgress } = Material.MaterialCore;
  const label = (message: { key: string; defaultValue: string }): string =>
    t(message.key, message.defaultValue);

  const filterLabel = (state: string | null): string => {
    if (!state) return label(ALL_LABEL);
    const style = programmeStateStyle(state);
    return t(style.labelKey, style.defaultValue);
  };

  return (
    <Box
      data-testid="programme-list"
      data-programme-count={programmes.length}
      data-state-filter={stateFilter ?? ''}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1, minWidth: 0 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Typography variant="caption" sx={{ opacity: 0.7 }}>
          {label(FILTER_LABEL)}
        </Typography>
        <Box sx={{ display: 'flex', gap: 0.5, flexWrap: 'wrap' }} role="group" aria-label={label(FILTER_LABEL)}>
          {PROGRAMME_STATE_FILTERS.map((state) => {
            const active = (stateFilter ?? null) === state;
            return (
              <Button
                key={state ?? 'all'}
                size="small"
                variant={active ? 'contained' : 'text'}
                data-testid={`programme-filter-${state ?? 'all'}`}
                aria-pressed={active ? 'true' : 'false'}
                onClick={() => onStateFilterChange(state)}
                sx={{ textTransform: 'none', minWidth: 0 }}
              >
                {filterLabel(state)}
              </Button>
            );
          })}
        </Box>
        <Button
          size="small"
          variant="text"
          data-testid="programme-list-refresh"
          onClick={onRefresh}
          startIcon={<RefreshIcon fontSize="small" />}
          sx={{ ml: 'auto', textTransform: 'none' }}
        >
          {label(REFRESH_LABEL)}
        </Button>
      </Box>

      {errorCode ? (
        <Alert severity="error" data-testid="programme-list-error">
          {programmeErrorMessage(errorCode, t)}
        </Alert>
      ) : null}

      {loading && programmes.length === 0 ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} data-testid="programme-list-loading">
          <CircularProgress size={16} />
          <Typography variant="caption" sx={{ opacity: 0.7 }}>
            {label(LOADING_LABEL)}
          </Typography>
        </Box>
      ) : null}

      {!loading && !errorCode && programmes.length === 0 ? (
        <Typography
          variant="body2"
          data-testid="programme-list-empty"
          sx={{ opacity: 0.7, fontStyle: 'italic' }}
        >
          {label(EMPTY_LABEL)}
        </Typography>
      ) : null}

      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {programmes.map((programme) => {
          const selected = programme.programmeId === selectedId;
          return (
            <Button
              key={programme.programmeId}
              variant={selected ? 'outlined' : 'text'}
              data-testid={`programme-list-item-${programme.programmeId}`}
              data-programme-id={programme.programmeId}
              data-state={programme.state}
              data-owner={programme.ownerEmail ?? ''}
              data-selected={selected ? 'true' : 'false'}
              aria-pressed={selected ? 'true' : 'false'}
              onClick={() => onSelect(programme.programmeId)}
              sx={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                textAlign: 'left',
                textTransform: 'none',
                gap: 0.5,
                px: 1.5,
                py: 1,
                borderColor: selected ? programmeStateStyle(programme.state).hex : 'transparent',
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                <Typography
                  variant="subtitle2"
                  data-testid={`programme-list-name-${programme.programmeId}`}
                  sx={{ fontWeight: 600 }}
                >
                  {programme.name}
                </Typography>
                <StateChip
                  state={programme.state}
                  kind="programme"
                  Material={Material}
                  t={t}
                  testId={`programme-list-state-${programme.programmeId}`}
                />
              </Box>

              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75, flexWrap: 'wrap' }}>
                {(programme.counts ?? []).map((count) => (
                  <StateChip
                    key={`${programme.programmeId}-${count.state}`}
                    state={count.state}
                    count={count.count}
                    Material={Material}
                    t={t}
                    testId={`programme-list-count-${programme.programmeId}-${count.state}`}
                  />
                ))}
                {!programme.counts || programme.counts.length === 0 ? (
                  <Typography variant="caption" sx={{ opacity: 0.6 }}>
                    {label(COUNT_LABEL)}
                  </Typography>
                ) : null}
              </Box>

              <Box sx={{ display: 'flex', gap: 1.25, flexWrap: 'wrap' }}>
                {programme.ownerEmail ? (
                  <Typography
                    variant="caption"
                    data-testid={`programme-list-owner-${programme.programmeId}`}
                    sx={{ opacity: 0.75 }}
                  >
                    {`${label(OWNER_LABEL)} ${programme.ownerEmail}`}
                  </Typography>
                ) : null}
                {programme.updatedAt ? (
                  <Typography
                    variant="caption"
                    data-testid={`programme-list-updated-${programme.programmeId}`}
                    sx={{ opacity: 0.75 }}
                  >
                    {`${label(UPDATED_LABEL)} ${formatTimestamp(programme.updatedAt)}`}
                  </Typography>
                ) : null}
              </Box>
            </Button>
          );
        })}
      </Box>
    </Box>
  );
};

export default ProgrammeList;
