import React, { useState } from 'react';
import {
  Box,
  Typography,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
  ListItemSecondaryAction,
  IconButton,
  Chip,
  Button,
  CircularProgress,
  Paper,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  FormControlLabel,
  Switch,
  Alert,
} from '@mui/material';
import ScheduleIcon from '@mui/icons-material/Schedule';
import AddIcon from '@mui/icons-material/Add';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutlined';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useReactory } from '@reactory/client-core/api';
import { gql } from '@apollo/client';
import { WorkflowScheduleItem } from '../types';
import { CommanderActionResult, graphqlErrorMessage, thrownErrorMessage } from '../graphqlResult';

export const CREATE_SCHEDULE = gql`
  mutation CreateWorkflowSchedule($config: ScheduleConfigInput!) {
    createWorkflowSchedule(config: $config) {
      id
      name
      enabled
      schedule {
        cron
        timezone
        enabled
      }
      workflow {
        id
        nameSpace
        name
        version
      }
    }
  }
`;

/** What the dialog collects. */
export interface NewScheduleFields {
  name: string;
  workflowId: string;
  cron: string;
  timezone?: string;
  enabled: boolean;
}

/**
 * Splits `nameSpace.name` or `nameSpace.name@version` into the fields of
 * `ScheduleWorkflowInput`. The namespace is everything before the first dot of
 * the part before `@`.
 */
export const toScheduleWorkflowInput = (workflowId: string) => {
  const id = workflowId.trim();
  const at = id.lastIndexOf('@');
  const qualified = at > -1 ? id.substring(0, at) : id;
  const version = at > -1 ? id.substring(at + 1).trim() : '';
  const dot = qualified.indexOf('.');
  if (dot <= 0 || dot === qualified.length - 1) return { id };
  return {
    id,
    nameSpace: qualified.substring(0, dot),
    name: qualified.substring(dot + 1),
    ...(version ? { version } : {}),
  };
};

/**
 * The `ScheduleConfigInput` the server takes for a new schedule. The server
 * decides the kind: a workflow administrator creates a platform schedule, and
 * everyone else a personal one, which needs the schedule permission on the
 * workflow.
 */
export const toScheduleConfigInput = (fields: NewScheduleFields) => {
  const workflowId = fields.workflowId.trim();
  const timezone = fields.timezone?.trim();
  return {
    name: fields.name.trim() || `${workflowId} Schedule`,
    workflow: toScheduleWorkflowInput(workflowId),
    schedule: {
      cron: fields.cron.trim(),
      ...(timezone ? { timezone } : {}),
      enabled: fields.enabled,
    },
  };
};

export interface WorkflowScheduleManagerProps {
  schedules: WorkflowScheduleItem[];
  loading: boolean;
  onRefresh: () => void;
  onDeleteSchedule: (scheduleId: string) => Promise<CommanderActionResult | void>;
  /** The server's message when it refused the list. */
  error?: string | null;
  /**
   * Set when the caller cannot list schedules at all; the panel shows this
   * instead of a list. Creating a schedule stays available: the server decides.
   */
  unavailableReason?: string | null;
  mode?: string;
}

export const WorkflowScheduleManager: React.FC<WorkflowScheduleManagerProps> = ({
  schedules,
  loading,
  onRefresh,
  onDeleteSchedule,
  error: listError = null,
  unavailableReason = null,
  mode = 'dark',
}) => {
  const reactory = useReactory();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [workflowId, setWorkflowId] = useState('');
  const [cronExpression, setCronExpression] = useState('0 0 * * *');
  const [timezone, setTimezone] = useState('');
  const [scheduleName, setScheduleName] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);

  const handleCreate = async () => {
    if (!workflowId.trim()) {
      setError('Workflow ID is required (e.g., core.WorkflowName@1.0.0)');
      return;
    }
    if (!cronExpression.trim()) {
      setError('A cron expression is required.');
      return;
    }

    try {
      setCreating(true);
      setError(null);
      const res: any = await reactory.graphqlMutation(CREATE_SCHEDULE, {
        config: toScheduleConfigInput({
          name: scheduleName,
          workflowId,
          cron: cronExpression,
          timezone,
          enabled,
        }),
      });

      // A refusal resolves with errors and no schedule: keep the dialog open
      // and show what the server said.
      const refused = graphqlErrorMessage(res);
      if (refused || !res?.data?.createWorkflowSchedule) {
        setError(refused || 'The server did not create the schedule.');
        return;
      }

      setCreateDialogOpen(false);
      setWorkflowId('');
      setScheduleName('');
      setTimezone('');
      setActionMessage({ severity: 'success', text: `Schedule "${res.data.createWorkflowSchedule.name}" created.` });
      onRefresh();
    } catch (err: any) {
      setError(thrownErrorMessage(err, 'Failed to create workflow schedule'));
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (scheduleId: string) => {
    const result = await onDeleteSchedule(scheduleId);
    if (!result) return;
    setActionMessage(result.success
      ? { severity: 'success', text: result.message || 'Schedule deleted.' }
      : { severity: 'error', text: result.message || 'The server refused the request.' });
  };

  return (
    <Box sx={{ width: '100%', maxHeight: 450, display: 'flex', flexDirection: 'column' }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          borderBottom: '1px solid',
          borderColor: mode === 'dark' ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)',
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
            Workflow Schedules
          </Typography>
          {!unavailableReason && (
            <Chip size="small" label={schedules.length} color="default" sx={{ fontWeight: 700, height: 20 }} />
          )}
        </Box>

        <Box sx={{ display: 'flex', gap: 0.5 }}>
          <Button
            size="small"
            variant="contained"
            color="primary"
            startIcon={<AddIcon />}
            onClick={() => setCreateDialogOpen(true)}
            sx={{ fontSize: '0.72rem', py: 0.25 }}
          >
            New Schedule
          </Button>
          <IconButton size="small" onClick={onRefresh} disabled={loading || !!unavailableReason} color="inherit">
            {loading ? <CircularProgress size={16} /> : <RefreshIcon fontSize="small" />}
          </IconButton>
        </Box>
      </Box>

      <Box sx={{ flexGrow: 1, overflowY: 'auto', p: 1 }}>
        {actionMessage && (
          <Alert severity={actionMessage.severity} onClose={() => setActionMessage(null)} sx={{ mb: 1 }}>
            {actionMessage.text}
          </Alert>
        )}
        {unavailableReason ? (
          <Alert severity="info">{unavailableReason}</Alert>
        ) : listError ? (
          <Alert severity="error">{listError}</Alert>
        ) : schedules.length === 0 ? (
          <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
            <ScheduleIcon sx={{ fontSize: 40, opacity: 0.4, mb: 1 }} />
            <Typography variant="body2">No scheduled workflows found.</Typography>
          </Box>
        ) : (
          <List dense disablePadding>
            {schedules.map((schedule) => (
              <Paper
                key={schedule.id}
                elevation={1}
                sx={{
                  mb: 1,
                  p: 1,
                  borderRadius: 1.5,
                  bgcolor: mode === 'dark' ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.02)',
                  border: '1px solid',
                  borderColor: mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)',
                }}
              >
                <ListItem disableGutters>
                  <ListItemIcon sx={{ minWidth: 36, color: schedule.enabled ? 'success.main' : 'text.disabled' }}>
                    <ScheduleIcon fontSize="small" />
                  </ListItemIcon>

                  <ListItemText
                    primary={
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {schedule.name}
                      </Typography>
                    }
                    secondary={
                      <Box sx={{ display: 'flex', gap: 0.5, mt: 0.5, flexWrap: 'wrap', alignItems: 'center' }}>
                        <Chip
                          size="small"
                          label={schedule.cronExpression}
                          variant="outlined"
                          sx={{ height: 18, fontSize: '0.65rem' }}
                        />
                        {schedule.workflowId && (
                          <Typography variant="caption" sx={{
                            color: "text.secondary"
                          }}>
                            {schedule.workflowId}
                          </Typography>
                        )}
                      </Box>
                    }
                  />

                  <ListItemSecondaryAction>
                    <Tooltip title="Delete Schedule">
                      <IconButton
                        size="small"
                        color="error"
                        onClick={() => handleDelete(schedule.id)}
                      >
                        <DeleteOutlineIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </ListItemSecondaryAction>
                </ListItem>
              </Paper>
            ))}
          </List>
        )}
      </Box>

      {/* Create Schedule Dialog */}
      <Dialog
        open={createDialogOpen}
        onClose={() => !creating && setCreateDialogOpen(false)}
        maxWidth="sm"
        fullWidth
        slotProps={{
          paper: {
            sx: {
              borderRadius: 2,
              bgcolor: mode === 'dark' ? '#1a2234' : '#ffffff',
              color: mode === 'dark' ? '#ffffff' : 'inherit',
            },
          }
        }}
      >
        <DialogTitle>Create Workflow Schedule</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: 1 }}>
          {error && <Alert severity="error">{error}</Alert>}

          <TextField
            label="Schedule Name"
            fullWidth
            size="small"
            value={scheduleName}
            onChange={(e) => setScheduleName(e.target.value)}
            placeholder="Daily Invoice Processing"
          />

          <TextField
            label="Workflow ID / FQN"
            fullWidth
            required
            size="small"
            value={workflowId}
            onChange={(e) => setWorkflowId(e.target.value)}
            placeholder="core.WorkflowName@1.0.0"
            helperText="nameSpace.name@version. A personal schedule given only nameSpace.name runs the newest version."
          />

          <TextField
            label="Cron Expression"
            fullWidth
            size="small"
            value={cronExpression}
            onChange={(e) => setCronExpression(e.target.value)}
            helperText="Standard 5-part cron syntax (e.g. '0 0 * * *' for midnight daily)"
          />

          <TextField
            label="Timezone"
            fullWidth
            size="small"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            placeholder="UTC"
            helperText="Optional. An IANA timezone such as UTC or Europe/London."
          />

          <FormControlLabel
            control={<Switch checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />}
            label="Enable immediately"
          />
        </DialogContent>
        <DialogActions sx={{ p: 2 }}>
          <Button onClick={() => setCreateDialogOpen(false)} disabled={creating} color="inherit">
            Cancel
          </Button>
          <Button
            variant="contained"
            color="primary"
            onClick={handleCreate}
            disabled={creating}
            startIcon={creating ? <CircularProgress size={16} /> : <AddIcon />}
          >
            Create
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default WorkflowScheduleManager;
