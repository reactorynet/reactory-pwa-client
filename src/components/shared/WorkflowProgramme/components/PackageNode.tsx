/**
 * `PackageNode` - one work package in the sequence.
 *
 * What an operator has to be able to read off the node without clicking:
 * its **state** (colour + icon + the word), its **title** and id, how many
 * dispatch **attempts** it has used, when it **completed** or last made
 * progress, its **pull request** and the **merge commit** when there is one, who
 * decided the current state (`outcomeSource`) and - when it is stuck - **why**
 * (`lastError`).
 *
 * A package with a `childInstanceId` (or one that is mid-dispatch) carries the
 * expand control; whatever is under the node is rendered by `PackageSequence`,
 * so this component stays a node and nothing else.
 */

import React from 'react';
import { alpha } from '@mui/material/styles';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import ExpandLessIcon from '@mui/icons-material/ExpandLess';
import { formatTimestamp, packageHeading, shortSha } from '../format';
import { packageStateStyle } from '../states';
import { entry } from '../messages';
import { resolvePackageInstance } from '../hooks/usePackageExpand';
import type { PackageNodeProps } from '../types';
import StateChip from './StateChip';

const NOT_DISPATCHED = entry('package.notDispatched', 'Not dispatched yet');
const ATTEMPT_LABEL = entry('package.attempt', 'attempt');
const OUTCOME_LABEL = entry('package.outcome', 'outcome');
const COMPLETED_LABEL = entry('package.completed', 'completed');
const PROGRESS_LABEL = entry('package.lastProgress', 'last progress');
const DISPATCHED_LABEL = entry('package.dispatched', 'dispatched');
const MERGED_LABEL = entry('package.merged', 'merged');
const ERROR_LABEL = entry('package.error', 'why it is stuck');
const PR_LABEL = entry('package.pullRequest', 'pull request');
const SHOW_LABEL = entry('package.showInstance', 'Show instance');
const HIDE_LABEL = entry('package.hideInstance', 'Hide instance');
const DEPENDS_ON_PREVIOUS = entry('package.dependsOnPrevious', 'after the package above');

export const PackageNode: React.FC<PackageNodeProps> = ({
  pkg,
  order,
  dependsOnPrevious,
  expandable,
  expanded,
  onToggle,
  Material,
  t,
}) => {
  const { Box, Typography, Button, Link, Tooltip } = Material.MaterialCore;
  const style = packageStateStyle(pkg.state);
  const resource = resolvePackageInstance(pkg);

  const label = (message: { key: string; defaultValue: string }): string =>
    t(message.key, message.defaultValue);

  const attempt = typeof pkg.attempt === 'number' ? pkg.attempt : null;
  const dependsOn = Array.isArray(pkg.dependsOn) ? pkg.dependsOn : [];

  // `pending`/`ready` with no instance is the normal, boring case: say so once,
  // muted, instead of drawing an empty hole where the instance would be.
  const showNotDispatched =
    resource.kind === 'none' && ['pending', 'ready'].includes(String(pkg.state ?? '').toLowerCase());

  return (
    <Box
      data-testid={`package-node-${pkg.id}`}
      data-package-id={pkg.id}
      data-state={pkg.state}
      data-icon={style.iconName}
      data-order={order}
      sx={{
        border: '1px solid',
        borderColor: style.hex,
        borderLeft: `4px solid ${style.hex}`,
        bgcolor: alpha(style.hex, 0.06),
        borderRadius: 1.5,
        px: 1.5,
        py: 1,
        display: 'flex',
        flexDirection: 'column',
        gap: 0.5,
        minWidth: 0,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        <Typography
          variant="caption"
          data-testid={`package-order-${pkg.id}`}
          sx={{ opacity: 0.6, fontVariantNumeric: 'tabular-nums' }}
        >
          {order}
        </Typography>

        <StateChip state={pkg.state} Material={Material} t={t} testId={`package-state-${pkg.id}`} />

        <Typography
          variant="subtitle2"
          data-testid={`package-title-${pkg.id}`}
          sx={{ fontWeight: 600, minWidth: 0, overflowWrap: 'anywhere' }}
        >
          {packageHeading(pkg.id, pkg.title)}
        </Typography>

        {expandable ? (
          <Button
            size="small"
            variant="text"
            data-testid={`package-expand-${pkg.id}`}
            aria-expanded={expanded ? 'true' : 'false'}
            aria-label={`${label(expanded ? HIDE_LABEL : SHOW_LABEL)} ${pkg.id}`}
            onClick={() => onToggle(pkg.id)}
            sx={{ ml: 'auto', textTransform: 'none', whiteSpace: 'nowrap' }}
            startIcon={expanded ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
          >
            {label(expanded ? HIDE_LABEL : SHOW_LABEL)}
          </Button>
        ) : null}
      </Box>

      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          flexWrap: 'wrap',
          pl: 3.5,
        }}
      >
        {attempt !== null && attempt > 0 ? (
          <Typography
            variant="caption"
            data-testid={`package-attempt-${pkg.id}`}
            sx={{ opacity: 0.85 }}
          >
            {`${label(ATTEMPT_LABEL)} ${attempt}`}
          </Typography>
        ) : null}

        {pkg.outcomeSource ? (
          <Typography
            variant="caption"
            data-testid={`package-outcome-${pkg.id}`}
            sx={{ opacity: 0.85 }}
          >
            {`${label(OUTCOME_LABEL)}: ${pkg.outcomeSource}`}
          </Typography>
        ) : null}

        {pkg.completedAt ? (
          <Typography variant="caption" data-testid={`package-completed-${pkg.id}`} sx={{ opacity: 0.85 }}>
            {`${label(COMPLETED_LABEL)} ${formatTimestamp(pkg.completedAt)}`}
          </Typography>
        ) : pkg.lastProgressAt ? (
          <Typography
            variant="caption"
            data-testid={`package-progress-${pkg.id}`}
            sx={{ opacity: 0.85 }}
          >
            {`${label(PROGRESS_LABEL)} ${formatTimestamp(pkg.lastProgressAt)}`}
          </Typography>
        ) : null}

        {!pkg.completedAt && pkg.dispatchedAt ? (
          <Typography
            variant="caption"
            data-testid={`package-dispatched-${pkg.id}`}
            sx={{ opacity: 0.85 }}
          >
            {`${label(DISPATCHED_LABEL)} ${formatTimestamp(pkg.dispatchedAt)}`}
          </Typography>
        ) : null}

        {dependsOnPrevious && dependsOn.length > 0 ? (
          <Typography
            variant="caption"
            data-testid={`package-after-previous-${pkg.id}`}
            sx={{ opacity: 0.85 }}
          >
            {label(DEPENDS_ON_PREVIOUS)}
          </Typography>
        ) : null}

        {pkg.prUrl ? (
          <Link
            href={pkg.prUrl}
            target="_blank"
            rel="noreferrer noopener"
            data-testid={`package-pr-${pkg.id}`}
            variant="caption"
            underline="hover"
          >
            {label(PR_LABEL)}
          </Link>
        ) : null}

        {pkg.mergedSha ? (
          <Typography variant="caption" data-testid={`package-merged-${pkg.id}`} sx={{ opacity: 0.85 }}>
            {`${label(MERGED_LABEL)} ${shortSha(pkg.mergedSha)}`}
          </Typography>
        ) : null}

        {showNotDispatched ? (
          <Typography
            variant="caption"
            data-testid={`package-not-dispatched-${pkg.id}`}
            sx={{ opacity: 0.6, fontStyle: 'italic' }}
          >
            {label(NOT_DISPATCHED)}
          </Typography>
        ) : null}
      </Box>

      {pkg.lastError ? (
        <Tooltip title={pkg.lastError}>
          <Typography
            variant="caption"
            data-testid={`package-error-${pkg.id}`}
            sx={{ pl: 3.5, color: 'error.main', overflowWrap: 'anywhere' }}
          >
            {`${label(ERROR_LABEL)}: ${pkg.lastError}`}
          </Typography>
        </Tooltip>
      ) : null}
    </Box>
  );
};

export default PackageNode;
