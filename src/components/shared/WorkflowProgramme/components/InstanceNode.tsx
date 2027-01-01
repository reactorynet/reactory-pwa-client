/**
 * `InstanceNode` - the child workflow instance under an expanded package.
 *
 * The node is the **join** to the designer: `childInstanceId` is an engine
 * instance id, and clicking the node opens the read-only pane for it
 * (`core.WorkflowInstanceInspector@1.0.0`, which renders
 * `<WorkflowDesigner mode="instance" instanceId readonly />` plus the
 * Overview / Steps / Data / Logs tabs). Nothing about the instance is fetched
 * here - this is a node, not an instance view.
 *
 * A `dispatching` package has no instance yet: the reconciler minted a
 * `dispatchId` but has not adopted a child. That case renders a muted
 * "starting…" note instead of a node that would lead nowhere.
 */

import React from 'react';
import { alpha } from '@mui/material/styles';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import HourglassTopIcon from '@mui/icons-material/HourglassTop';
import { entry } from '../messages';
import type { InstanceNodeProps } from '../types';

const STARTING_LABEL = entry('instance.starting', 'Starting…');
const STARTING_HINT = entry(
  'instance.startingHint',
  'The reconciler has minted a dispatch and has not adopted the child instance yet.',
);
const OPEN_LABEL = entry('instance.open', 'Open read-only designer');
const INSTANCE_LABEL = entry('instance.instance', 'workflow instance');
const ATTEMPTS_LABEL = entry('instance.attempts', 'attempts');

export const InstanceNode: React.FC<InstanceNodeProps> = ({ resource, onOpen, Material, t, mode }) => {
  const { Box, Typography, Button, Tooltip } = Material.MaterialCore;
  const label = (message: { key: string; defaultValue: string }): string =>
    t(message.key, message.defaultValue);

  if (resource.kind === 'none') return null;

  const dark = mode !== 'light';

  if (resource.kind === 'starting') {
    return (
      <Box
        data-testid={`instance-starting-${resource.packageId}`}
        data-instance-kind="starting"
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          ml: 4,
          px: 1.5,
          py: 0.75,
          borderRadius: 1.5,
          border: '1px dashed',
          borderColor: dark ? 'rgba(255,255,255,0.28)' : 'rgba(0,0,0,0.28)',
          color: dark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)',
        }}
      >
        <HourglassTopIcon fontSize="small" aria-hidden="true" />
        <Typography variant="caption" sx={{ fontStyle: 'italic' }}>
          {label(STARTING_LABEL)}
        </Typography>
        <Tooltip title={label(STARTING_HINT)}>
          <Typography variant="caption" sx={{ opacity: 0.7, cursor: 'help' }}>
            ⓘ
          </Typography>
        </Tooltip>
      </Box>
    );
  }

  const instanceId = String(resource.instanceId ?? '');
  const attempt = typeof resource.attempt === 'number' ? resource.attempt : null;
  const heading = `${label(INSTANCE_LABEL)} ${resource.shortId ?? instanceId}`;

  return (
    <Box
      data-testid={`instance-node-${resource.packageId}`}
      data-instance-kind="instance"
      data-instance-id={instanceId}
      data-package-status={resource.status ?? ''}
      sx={{ ml: 4, display: 'flex', flexDirection: 'column', gap: 0.5 }}
    >
      <Tooltip title={instanceId}>
        <Button
          size="small"
          variant="outlined"
          data-testid={`instance-open-${resource.packageId}`}
          aria-label={`${heading} - ${label(OPEN_LABEL)}`}
          onClick={() => onOpen(resource)}
          startIcon={<OpenInNewIcon fontSize="small" />}
          sx={{
            justifyContent: 'flex-start',
            textTransform: 'none',
            alignSelf: 'flex-start',
            borderColor: alpha('#7c4dff', 0.5),
            bgcolor: alpha('#7c4dff', 0.08),
            fontFamily: 'monospace',
            fontWeight: 600,
            px: 1.5,
          }}
        >
          {resource.shortId ?? instanceId}
        </Button>
      </Tooltip>

      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', pl: 0.5 }}>
        {resource.status ? (
          <Typography
            variant="caption"
            data-testid={`instance-status-${resource.packageId}`}
            sx={{ opacity: 0.85 }}
          >
            {resource.status}
          </Typography>
        ) : null}

        {attempt !== null && attempt > 1 ? (
          <Typography
            variant="caption"
            data-testid={`instance-attempts-${resource.packageId}`}
            sx={{ opacity: 0.7 }}
          >
            {`${attempt} ${label(ATTEMPTS_LABEL)}`}
          </Typography>
        ) : null}

        <Typography variant="caption" sx={{ opacity: 0.6 }}>
          {label(OPEN_LABEL)}
        </Typography>
      </Box>
    </Box>
  );
};

export default InstanceNode;
