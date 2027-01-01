/**
 * `ProgrammeHeader` - what the programme *is*, at a glance.
 *
 * Name, lifecycle state, owner, the package counts by state, the SLA and attempt
 * ceiling, the default child workflow, and the settle / pause / abort times when
 * they are set. The counts come from the server (`counts`) and are rendered with
 * the same `StateChip` as the package nodes, so a colour means the same thing in
 * both places.
 *
 * Freshness is part of the header: the reconciler ticks every minute, so the
 * reader is told when the view last read the programme, whether it is polling,
 * and is given a Refresh button.
 */

import React from 'react';
import RefreshIcon from '@mui/icons-material/Refresh';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import SyncIcon from '@mui/icons-material/Sync';
import { formatClock, formatTimestamp } from '../format';
import { orderStateCounts } from '../states';
import { entry, programmeErrorMessage } from '../messages';
import type { ProgrammeHeaderProps } from '../types';
import StateChip from './StateChip';

const OWNER_LABEL = entry('header.owner', 'Owner');
const SLA_LABEL = entry('header.slaMinutes', 'SLA (minutes)');
const MAX_ATTEMPTS_LABEL = entry('header.maxAttempts', 'Max attempts');
const CHILD_WORKFLOW_LABEL = entry('header.childWorkflow', 'Child workflow');
const CREATED_LABEL = entry('header.createdAt', 'Created');
const UPDATED_LABEL = entry('header.updatedAt', 'Updated');
const COMPLETED_LABEL = entry('header.completedAt', 'Settled');
const PAUSED_LABEL = entry('header.pausedAt', 'Paused');
const ABORTED_LABEL = entry('header.abortedAt', 'Aborted');
const NOTIFIED_LABEL = entry('header.notified', 'Notified');
const AS_OF_LABEL = entry('header.asOf', 'as of');
const LIVE_LABEL = entry('header.live', 'polling');
const REFRESH_LABEL = entry('header.refresh', 'Refresh');
const BACK_LABEL = entry('header.backToList', 'All programmes');
const COUNTS_LABEL = entry('header.counts', 'Packages by state');
const NO_COUNTS_LABEL = entry('header.noCounts', 'No packages yet');
const REFRESHING_LABEL = entry('header.refreshing', 'Refreshing…');

export const ProgrammeHeader: React.FC<ProgrammeHeaderProps> = ({
  programme,
  lastFetchedAt,
  refreshing,
  polling,
  errorCode,
  onRefresh,
  onBackToList,
  Material,
  t,
}) => {
  const { Box, Typography, Button, Alert, Tooltip, Divider } = Material.MaterialCore;
  const label = (message: { key: string; defaultValue: string }): string =>
    t(message.key, message.defaultValue);

  const counts = orderStateCounts(
    (programme.counts ?? []).filter((count) => typeof count?.state === 'string'),
  );

  const facts: Array<{ key: string; text: string; testId: string }> = [];
  if (programme.ownerEmail) {
    facts.push({
      key: 'owner',
      text: `${label(OWNER_LABEL)} ${programme.ownerEmail}`,
      testId: 'programme-owner',
    });
  }
  if (typeof programme.slaMinutes === 'number') {
    facts.push({
      key: 'sla',
      text: `${label(SLA_LABEL)} ${programme.slaMinutes}`,
      testId: 'programme-sla',
    });
  }
  if (typeof programme.maxAttempts === 'number') {
    facts.push({
      key: 'maxAttempts',
      text: `${label(MAX_ATTEMPTS_LABEL)} ${programme.maxAttempts}`,
      testId: 'programme-max-attempts',
    });
  }
  if (programme.childWorkflowId) {
    facts.push({
      key: 'childWorkflowId',
      text: `${label(CHILD_WORKFLOW_LABEL)} ${programme.childWorkflowId}`,
      testId: 'programme-child-workflow',
    });
  }
  if (programme.createdAt) {
    facts.push({
      key: 'createdAt',
      text: `${label(CREATED_LABEL)} ${formatTimestamp(programme.createdAt)}`,
      testId: 'programme-created',
    });
  }
  if (programme.updatedAt) {
    facts.push({
      key: 'updatedAt',
      text: `${label(UPDATED_LABEL)} ${formatTimestamp(programme.updatedAt)}`,
      testId: 'programme-updated',
    });
  }
  if (programme.completedAt) {
    facts.push({
      key: 'completedAt',
      text: `${label(COMPLETED_LABEL)} ${formatTimestamp(programme.completedAt)}`,
      testId: 'programme-settled',
    });
  }
  if (programme.pausedAt) {
    facts.push({
      key: 'pausedAt',
      text: `${label(PAUSED_LABEL)} ${formatTimestamp(programme.pausedAt)}`,
      testId: 'programme-paused',
    });
  }
  if (programme.abortedAt) {
    facts.push({
      key: 'abortedAt',
      text: `${label(ABORTED_LABEL)} ${formatTimestamp(programme.abortedAt)}`,
      testId: 'programme-aborted',
    });
  }
  if (programme.notifiedEvent) {
    facts.push({
      key: 'notified',
      text: `${label(NOTIFIED_LABEL)} ${programme.notifiedEvent}${programme.notificationChannel ? ` (${programme.notificationChannel})` : ''}`,
      testId: 'programme-notified',
    });
  }

  return (
    <Box
      data-testid="programme-header"
      data-programme-id={programme.programmeId}
      data-state={programme.state}
      sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        {onBackToList ? (
          <Button
            size="small"
            variant="text"
            data-testid="programme-back-to-list"
            onClick={onBackToList}
            startIcon={<ArrowBackIcon fontSize="small" />}
            sx={{ textTransform: 'none' }}
          >
            {label(BACK_LABEL)}
          </Button>
        ) : null}

        <Typography variant="h6" data-testid="programme-name" sx={{ fontWeight: 600, minWidth: 0 }}>
          {programme.name}
        </Typography>

        <StateChip
          state={programme.state}
          kind="programme"
          Material={Material}
          t={t}
          testId="programme-state"
        />

        <Tooltip
          title={
            lastFetchedAt
              ? `${label(AS_OF_LABEL)} ${formatClock(lastFetchedAt)}`
              : label(REFRESH_LABEL)
          }
        >
          <Typography
            variant="caption"
            data-testid="programme-freshness"
            sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, opacity: 0.7, ml: 'auto' }}
          >
            {polling ? <SyncIcon fontSize="small" aria-hidden="true" /> : null}
            {polling ? label(LIVE_LABEL) : ''}
            {lastFetchedAt ? ` ${label(AS_OF_LABEL)} ${formatClock(lastFetchedAt)}` : ''}
          </Typography>
        </Tooltip>

        <Button
          size="small"
          variant="outlined"
          data-testid="programme-refresh"
          onClick={onRefresh}
          disabled={refreshing}
          startIcon={<RefreshIcon fontSize="small" />}
          sx={{ textTransform: 'none' }}
        >
          {label(refreshing ? REFRESHING_LABEL : REFRESH_LABEL)}
        </Button>
      </Box>

      {programme.description ? (
        <Typography variant="body2" data-testid="programme-description" sx={{ opacity: 0.8 }}>
          {programme.description}
        </Typography>
      ) : null}

      <Box sx={{ display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
        {facts.map((fact) => (
          <Typography
            key={fact.key}
            variant="caption"
            data-testid={fact.testId}
            sx={{ opacity: 0.85 }}
          >
            {fact.text}
          </Typography>
        ))}
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography variant="caption" sx={{ opacity: 0.7 }}>
          {label(COUNTS_LABEL)}
        </Typography>
        {counts.length === 0 ? (
          <Typography variant="caption" data-testid="programme-counts-empty" sx={{ opacity: 0.7, fontStyle: 'italic' }}>
            {label(NO_COUNTS_LABEL)}
          </Typography>
        ) : (
          counts.map((count) => (
            <StateChip
              key={count.state}
              state={count.state}
              count={count.count}
              Material={Material}
              t={t}
              testId={`programme-count-${count.state}`}
            />
          ))
        )}
      </Box>

      {errorCode ? (
        <Alert severity="error" data-testid="programme-error">
          {programmeErrorMessage(errorCode, t)}
        </Alert>
      ) : null}

      <Divider />
    </Box>
  );
};

export default ProgrammeHeader;
