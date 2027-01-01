import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';
import '@testing-library/jest-dom';
import { OperationDefinitionNode, parse, print } from 'graphql';
import { getVariableValues } from 'graphql/execution/values';
import {
  ADMINISTRATOR,
  CommanderReactory,
  NO_WORKFLOW_ROLE,
  OPERATOR,
  answered,
  commanderReactory,
  refused,
} from './support/commanderReactory';

let mockReactory: CommanderReactory;
jest.mock('@reactory/client-core/api', () => ({ useReactory: () => mockReactory }));
// The inspector's visual tab and the launch form are not under test here.
jest.mock('../../WorkflowDesigner', () => ({ __esModule: true, default: () => null }));
jest.mock('@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm', () => ({ ReactoryForm: () => null }));

/* eslint-disable import/first */
import { QuickLaunchDialog } from '../panels/QuickLaunchDialog';
import { WorkflowInstanceInspector } from '../panels/WorkflowInstanceInspector';
import { WorkflowScheduleManager, CREATE_SCHEDULE, toScheduleConfigInput } from '../panels/WorkflowScheduleManager';
import { ActiveWorkflowsPanel } from '../panels/ActiveWorkflowsPanel';
import { WorkflowLaunch } from '../../../WorkflowWidgets/WorkflowLaunch';
/* eslint-enable import/first */

// eslint-disable-next-line @typescript-eslint/no-var-requires
const serverSchema = require('../../../../../../scripts/schema/serverSchema.js');

/** Coerces `variables` for `document` against the server schema; returns the errors. */
const variableErrors = (document: any, variables: any): string[] => {
  const schema = serverSchema.loadSnapshotSchema();
  const doc = parse(typeof document === 'string' ? document : print(document));
  const operation = doc.definitions[0] as OperationDefinitionNode;
  const coerced = getVariableValues(schema, operation.variableDefinitions || [], variables);
  return (coerced.errors || []).map((error) => error.message);
};

const workflowList = (workflows: any[]) => answered('workflows', { workflows });

const nightly = {
  id: 'core.Nightly@2.1.0',
  name: 'Nightly',
  nameSpace: 'core',
  version: '2.1.0',
  description: 'Nightly clean up',
  tags: [],
  workflowType: 'YAML',
  origin: 'CATALOG',
  myPermissions: ['VIEW', 'EXECUTE'],
};
const viewOnly = { ...nightly, id: 'core.Report@1.0.0', name: 'Report', version: '1.0.0', myPermissions: ['VIEW'] };

const openAutocompleteAndPick = async (optionName: string) => {
  const input = screen.getByLabelText(/Select Workflow/i);
  fireEvent.mouseDown(input);
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  const option = await screen.findByText(optionName);
  fireEvent.click(option);
};

describe('Quick Launch', () => {
  const launchAnswers = (startAnswer: any) => ({
    GetAccessibleWorkflows: workflowList([nightly, viewOnly]),
    GetFormById: answered('ReactoryFormGetById', null),
    GetWorkflowYamlDef: answered('workflowYamlDefinition', { nameSpace: 'core', name: 'Nightly', version: '2.1.0', inputs: null, steps: [] }),
    StartWorkflow: startAnswer,
  });

  it('offers only what the caller may execute and sends the full id', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, launchAnswers(
      answered('startWorkflow', { id: 'run-9', status: 'RUNNING', version: '2.1.0' }),
    ));
    const onClose = jest.fn();
    render(<QuickLaunchDialog open onClose={onClose} />);

    await openAutocompleteAndPick('Nightly');
    expect(screen.queryByText('Report')).not.toBeInTheDocument();
    expect(await screen.findByText(/Runs version 2\.1\.0 \(core\.Nightly@2\.1\.0\)/)).toBeInTheDocument();

    await waitFor(() => expect(mockReactory.sent()).toContain('GetWorkflowYamlDef'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Execute Workflow/i }));
    });

    expect(mockReactory.variablesOf('StartWorkflow').workflowId).toBe('core.Nightly@2.1.0');
    expect(mockReactory.createNotification).toHaveBeenCalledWith('Started core.Nightly, version 2.1.0', { type: 'success' });
    expect(onClose).toHaveBeenCalled();
  });

  it('shows the server message for a refused start and stays open', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, launchAnswers(
      refused('startWorkflow', 'Workflow not registered: id="core.Nightly@2.1.0" version="2.1.0"'),
    ));
    const onClose = jest.fn();
    render(<QuickLaunchDialog open onClose={onClose} />);

    await openAutocompleteAndPick('Nightly');
    await waitFor(() => expect(mockReactory.sent()).toContain('GetWorkflowYamlDef'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Execute Workflow/i }));
    });

    expect(await screen.findByText(/Workflow not registered: id="core.Nightly@2.1.0"/)).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('says so when there is nothing the caller may start', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, { GetAccessibleWorkflows: workflowList([viewOnly]) });
    render(<QuickLaunchDialog open onClose={jest.fn()} />);
    expect(await screen.findByText('There are no workflows you can start.')).toBeInTheDocument();
  });
});

describe('Instance inspector', () => {
  it('shows the server message for a run that is not found', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      WorkflowInstanceInspectorDetail: refused('workflowExecutionHistoryById', 'Workflow instance not found: run-404'),
    });
    render(<WorkflowInstanceInspector instanceId="run-404" />);
    expect(await screen.findByText('Workflow instance not found: run-404')).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('says the run was not found when the server answers null', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      WorkflowInstanceInspectorDetail: answered('workflowExecutionHistoryById', null),
    });
    render(<WorkflowInstanceInspector instanceId="run-404" />);
    expect(await screen.findByText('Workflow instance not found')).toBeInTheDocument();
  });

  const runningRun = answered('workflowExecutionHistoryById', {
    id: 'run-1',
    workflowDefinitionId: 'core.Nightly@2.1.0',
    version: '2.1.0',
    status: 1,
    statusLabel: 'Running',
    createTime: new Date().toISOString(),
    executionPointers: [],
  });

  it.each([
    ['a user with no workflow role', NO_WORKFLOW_ROLE, false],
    ['an administrator without a workflow role', ['USER', 'ADMIN'], false],
    ['an operator', OPERATOR, true],
    ['a workflow administrator', ADMINISTRATOR, true],
  ])('offers Stop on a running run to %s: %s', async (_who, roles, offered) => {
    mockReactory = commanderReactory(roles, { WorkflowInstanceInspectorDetail: runningRun });
    render(<WorkflowInstanceInspector instanceId="run-1" />);
    await screen.findByText(/Nightly/i);
    expect(!!screen.queryByRole('button', { name: /^Stop$/ })).toBe(offered);
  });
});

describe('Active runs panel', () => {
  const runs = [{ id: 'run-1-abcdefgh', name: 'Nightly', nameSpace: 'core', version: '2.1.0', status: 'RUNNING' as const }];

  it('hides pause and cancel without a run-control role', () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE);
    render(<ActiveWorkflowsPanel instances={runs} loading={false} onRefresh={jest.fn()} onPause={jest.fn()} onResume={jest.fn()} onCancel={jest.fn()} canControlRuns={false} />);
    expect(screen.getByText('Nightly')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Pause Execution/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Cancel Execution/i)).not.toBeInTheDocument();
  });

  it('shows the server message when a cancel is refused', async () => {
    mockReactory = commanderReactory(OPERATOR);
    const onCancel = jest.fn(async () => ({ success: false, message: 'Workflow instance not found' }));
    render(<ActiveWorkflowsPanel instances={runs} loading={false} onRefresh={jest.fn()} onPause={jest.fn()} onResume={jest.fn()} onCancel={onCancel} canControlRuns />);
    await act(async () => {
      fireEvent.click(screen.getByLabelText(/Cancel Execution/i));
    });
    expect(await screen.findByText('Workflow instance not found')).toBeInTheDocument();
  });

  it('shows an empty list as a normal state and a refused list as the server message', () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE);
    const { rerender } = render(<ActiveWorkflowsPanel instances={[]} loading={false} onRefresh={jest.fn()} onPause={jest.fn()} onResume={jest.fn()} onCancel={jest.fn()} />);
    expect(screen.getByText('No active workflows currently running.')).toBeInTheDocument();
    rerender(<ActiveWorkflowsPanel instances={[]} loading={false} instancesError="Not allowed" onRefresh={jest.fn()} onPause={jest.fn()} onResume={jest.fn()} onCancel={jest.fn()} />);
    expect(screen.getByText('Not allowed')).toBeInTheDocument();
  });
});

describe('New Schedule dialog', () => {
  const fillAndCreate = async (fields: { name?: string; workflowId: string; cron?: string; timezone?: string }) => {
    fireEvent.click(screen.getByRole('button', { name: /New Schedule/i }));
    const dialog = await screen.findByRole('dialog');
    if (fields.name !== undefined) fireEvent.change(within(dialog).getByLabelText(/Schedule Name/i), { target: { value: fields.name } });
    fireEvent.change(within(dialog).getByLabelText(/Workflow ID/i), { target: { value: fields.workflowId } });
    if (fields.cron !== undefined) fireEvent.change(within(dialog).getByLabelText(/Cron Expression/i), { target: { value: fields.cron } });
    if (fields.timezone !== undefined) fireEvent.change(within(dialog).getByLabelText(/Timezone/i), { target: { value: fields.timezone } });
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: /^Create$/ }));
    });
    return dialog;
  };

  it('sends a createWorkflowSchedule input the schema accepts', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      CreateWorkflowSchedule: answered('createWorkflowSchedule', {
        id: 'db:1', name: 'Every night', enabled: true,
        schedule: { cron: '30 1 * * *', timezone: 'UTC', enabled: true },
        workflow: { id: 'core.Nightly@2.1.0', nameSpace: 'core', name: 'Nightly', version: '2.1.0' },
      }),
    });
    const onRefresh = jest.fn();
    render(<WorkflowScheduleManager schedules={[]} loading={false} onRefresh={onRefresh} onDeleteSchedule={jest.fn()} scope="mine" />);

    await fillAndCreate({ name: 'Every night', workflowId: 'core.Nightly@2.1.0', cron: '30 1 * * *', timezone: 'UTC' });

    const variables = mockReactory.variablesOf('CreateWorkflowSchedule');
    expect(variables).toEqual({
      config: {
        name: 'Every night',
        workflow: { id: 'core.Nightly@2.1.0', nameSpace: 'core', name: 'Nightly', version: '2.1.0' },
        schedule: { cron: '30 1 * * *', timezone: 'UTC', enabled: true },
      },
    });
    expect(variableErrors(CREATE_SCHEDULE, variables)).toEqual([]);
    expect(onRefresh).toHaveBeenCalled();
    expect(await screen.findByText('Schedule "Every night" created.')).toBeInTheDocument();
  });

  it('keeps the dialog open with the server message when the server refuses', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      CreateWorkflowSchedule: refused('createWorkflowSchedule', 'You may not schedule this workflow'),
    });
    render(<WorkflowScheduleManager schedules={[]} loading={false} onRefresh={jest.fn()} onDeleteSchedule={jest.fn()} />);
    const dialog = await fillAndCreate({ workflowId: 'core.Nightly' });
    expect(within(dialog).getByText('You may not schedule this workflow')).toBeInTheDocument();
  });

  it.each([
    ['core.Nightly@2.1.0'],
    ['core.Nightly'],
    ['user-abc.MyFlow@1.0.3'],
    ['Nightly'],
  ])('builds a valid input for the workflow id %s', (workflowId) => {
    const config = toScheduleConfigInput({ name: '', workflowId, cron: '0 0 * * *', enabled: false });
    expect(variableErrors(CREATE_SCHEDULE, { config })).toEqual([]);
    expect(config.workflow.id).toBe(workflowId);
  });

  it('shows the caller\'s own schedules under "My Schedules", with an empty state', () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE);
    render(<WorkflowScheduleManager schedules={[]} loading={false} onRefresh={jest.fn()} onDeleteSchedule={jest.fn()} scope="mine" />);
    expect(screen.getByText('My Schedules')).toBeInTheDocument();
    expect(screen.getByText('You have no schedules.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /New Schedule/i })).toBeInTheDocument();
  });
});

describe('Launch widget with a custom input form', () => {
  const workflow = { nameSpace: 'core', name: 'Nightly', version: '2.1.0' };
  const CustomForm = ({ onSubmit }: any) => <button type="button" onClick={() => onSubmit({ region: 'north' })}>Submit custom form</button>;

  it('starts the run with the form\'s data and shows the version', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      StartWorkflow: answered('startWorkflow', { id: 'run-5', status: 'RUNNING', startTime: null, version: '2.1.0' }),
    });
    mockReactory.getComponent.mockReturnValue(CustomForm);
    render(<WorkflowLaunch workflow={workflow} />);
    expect(screen.getByText(/runs version 2\.1\.0/)).toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit custom form' }));
    });
    expect(mockReactory.variablesOf('StartWorkflow')).toMatchObject({ workflowId: 'core.Nightly@2.1.0', input: { input: { region: 'north' } } });
    expect(await screen.findByText(/Version: 2\.1\.0/)).toBeInTheDocument();
  });

  it('shows the server message when the start is refused', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      StartWorkflow: refused('startWorkflow', 'Workflow not registered: id="core.Nightly@2.1.0" version="2.1.0"'),
    });
    mockReactory.getComponent.mockReturnValue(CustomForm);
    render(<WorkflowLaunch workflow={workflow} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Submit custom form' }));
    });
    expect(await screen.findByText(/Workflow not registered/)).toBeInTheDocument();
  });
});

describe('No screen writes run data to the console', () => {
  // Every source file of the workflow screens, and the form data manager the
  // server-defined workflow forms load their data through. Sample and example
  // files that no screen runs are left out.
  const SRC = path.resolve(__dirname, '../../../../..');
  const roots = [
    path.join(SRC, 'components/shared/WorkflowDesigner'),
    path.join(SRC, 'components/shared/WorkflowWidgets'),
  ];
  const notAScreen = /(__tests__|__schema__|[\\/]examples[\\/]|debug-steps\.ts$|Steps[\\/]examples\.ts$|RenderingSystemExample\.ts$|\.(test|spec)\.tsx?$)/;
  const walk = (dir: string): string[] => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
  const files = [
    ...roots.flatMap(walk).filter((file) => !notAScreen.test(file)),
    path.join(SRC, 'components/reactory/ReactoryForm/DataManagers/useGraphQLDataManager.ts'),
  ];

  it('scans the screens', () => {
    expect(files.length).toBeGreaterThan(50);
  });

  // console.warn and console.error remain for failures; they pass messages
  // and error objects only.
  it.each(files.map((file) => [path.relative(SRC, file), file]))('%s has no console.log, info or debug', (_name, file) => {
    expect(fs.readFileSync(file, 'utf8')).not.toMatch(/\bconsole\.(log|info|debug)\(/);
  });
});
