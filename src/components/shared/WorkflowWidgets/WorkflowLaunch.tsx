import React, { useState } from 'react';
import {
  Box,
  Typography,
  Button,
  TextField,
  Alert,
  CircularProgress,
  Paper,
} from '@mui/material';
import PlayCircleIcon from '@mui/icons-material/PlayCircle';
import PlayArrowIcon from '@mui/icons-material/PlayArrow';
import { useReactory } from '@reactory/client-core/api';
import { gql } from '@apollo/client';
import {
  fullWorkflowId,
  graphqlErrorMessage,
  thrownErrorMessage,
} from '../WorkflowDesigner/WorkflowCommander/graphqlResult';

export interface WorkflowLaunchProps {
  workflow: {
    id?: string;
    nameSpace: string;
    name: string;
    version: string;
    description?: string;
  };
  onSubmit?: (data: any) => void;
  reactory?: any;
}

const START_WORKFLOW = gql`
  mutation StartWorkflow($workflowId: String!, $input: WorkflowExecutionInput) {
    startWorkflow(workflowId: $workflowId, input: $input) {
      id
      status
      startTime
      version
    }
  }
`;

export const WorkflowLaunch: React.FC<WorkflowLaunchProps> = (props) => {
  const reactory = useReactory();
  const { workflow, onSubmit } = props;

  const [inputData, setInputData] = useState('{}');
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const targetWorkflowFormInputId = `${workflow.nameSpace}.${workflow.name}InputForm@${workflow.version}`;
  const InputForm = reactory?.getComponent(targetWorkflowFormInputId) as React.ComponentType<any> | null;

  const executeWorkflow = async (data: any) => {
    setExecuting(true);
    setError(null);
    setResult(null);

    try {
      // A custom input form hands over its data as an object; the JSON field
      // hands over text.
      let parsedInput: any = {};
      if (data && typeof data === 'object') {
        parsedInput = data;
      } else {
        try {
          const jsonString = typeof data === 'string' && data.trim() ? data : (inputData && inputData.trim() ? inputData : '{}');
          parsedInput = JSON.parse(jsonString);
        } catch (e) {
          throw new Error('Invalid JSON input format');
        }
      }

      if (onSubmit) {
        onSubmit(parsedInput);
        setExecuting(false);
        return;
      }

      // The server starts a workflow by its full id and runs exactly that version.
      const workflowId = fullWorkflowId(workflow);

      const response: any = await reactory.graphqlMutation(START_WORKFLOW, {
        workflowId,
        input: {
          input: parsedInput,
          tags: ['launched-from-ui'],
          priority: 1,
        },
      });

      const refused = graphqlErrorMessage(response);
      if (refused || !response?.data?.startWorkflow) {
        throw new Error(refused || 'The server did not start the workflow.');
      }
      setResult(response.data.startWorkflow);
      if (typeof reactory.createNotification === 'function') {
        reactory.createNotification('Workflow started successfully', { type: 'success' });
      }
    } catch (err: any) {
      setError(thrownErrorMessage(err, 'Failed to execute workflow'));
      if (typeof reactory.createNotification === 'function') {
        reactory.createNotification('Failed to start workflow', { type: 'error' });
      }
    } finally {
      setExecuting(false);
    }
  };

  const outcome = (
    <>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}
      {result && (
        <Alert severity="success" sx={{ mb: 2 }}>
          <Typography variant="subtitle2">Workflow Started</Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            Instance ID: {result.id} • Status: {result.status} • Version: {result.version || workflow.version}
          </Typography>
        </Alert>
      )}
    </>
  );

  if (InputForm) {
    return (
      <Box sx={{ p: 2 }}>
        <Typography variant="caption" sx={{ display: 'block', color: 'text.secondary', mb: 1 }}>
          {fullWorkflowId(workflow)}: runs version {workflow.version}
        </Typography>
        {outcome}
        <InputForm
          reactory={reactory}
          workflow={workflow}
          onSubmit={(formData: any) => {
            executeWorkflow(formData);
          }}
        />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
        <PlayCircleIcon color="primary" />
        <Typography variant="h6" sx={{ fontWeight: 600 }}>
          Launch Workflow
        </Typography>
      </Box>

      <Alert severity="info" sx={{ mb: 2.5 }}>
        Execute this workflow with custom input parameters. The workflow will run asynchronously.
      </Alert>

      <Paper variant="outlined" sx={{ p: 2, mb: 2.5 }}>
        <Typography
          variant="caption"
          sx={{
            color: "text.secondary",
            fontWeight: 600,
            display: 'block',
            mb: 0.5
          }}>
          Workflow ID
        </Typography>
        <Typography variant="body2" sx={{ fontFamily: 'monospace', fontWeight: 600 }}>
          {fullWorkflowId(workflow)}
        </Typography>
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          Runs version {workflow.version}
        </Typography>
      </Paper>

      <Box sx={{ mb: 2.5 }}>
        <Typography variant="subtitle2" sx={{ mb: 1, fontWeight: 600 }}>
          Input Parameters (JSON)
        </Typography>
        <TextField
          fullWidth
          multiline
          rows={6}
          value={inputData}
          onChange={(e) => setInputData(e.target.value)}
          placeholder='{\n  "key": "value"\n}'
          variant="outlined"
          slotProps={{
            input: { sx: { fontFamily: 'monospace', fontSize: '0.85rem' } }
          }}
        />
      </Box>

      {outcome}

      <Box sx={{ display: 'flex', gap: 1.5 }}>
        <Button
          variant="contained"
          color="primary"
          startIcon={executing ? <CircularProgress size={18} /> : <PlayArrowIcon />}
          onClick={() => executeWorkflow(inputData)}
          disabled={executing}
        >
          {executing ? 'Starting...' : 'Start Workflow'}
        </Button>

      </Box>
    </Box>
  );
};

export default WorkflowLaunch;
