import { renderHook, waitFor, act } from '@testing-library/react';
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

// eslint-disable-next-line import/first
import { useWorkflowCommander } from '../hooks/useWorkflowCommander';

const emptyLists = {
  GetActiveWorkflowInstances: answered('workflowInstances', { instances: [], pagination: { total: 0, page: 1, limit: 20 } }),
  GetWorkflowExecutionHistory: answered('workflowExecutionHistory', { instances: [], pagination: { total: 0, page: 1, limit: 30, pages: 0 } }),
  GetWorkflowSchedules: answered('workflowSchedules', { schedules: [], pagination: { total: 0, page: 1, limit: 50 } }),
  GetMyWorkflowSchedules: answered('myWorkflowSchedules', { schedules: [], pagination: { total: 0, page: 1, limit: 50 } }),
};

const settle = async (result: { current: ReturnType<typeof useWorkflowCommander> }) => {
  await waitFor(() => expect(result.current.loading).toBe(false));
};

describe('useWorkflowCommander under the access rules', () => {
  beforeEach(() => localStorage.clear());

  it('treats empty lists as a normal state for a user with no workflow role', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, emptyLists);
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);

    expect(result.current.activeInstances).toEqual([]);
    expect(result.current.historyInstances).toEqual([]);
    expect(result.current.instancesError).toBeNull();
    expect(result.current.historyError).toBeNull();
    // The server answers workflowSchedules only for administrators and
    // operators; anyone else gets their own schedules.
    expect(mockReactory.sent()).not.toContain('GetWorkflowSchedules');
    expect(mockReactory.sent()).toContain('GetMyWorkflowSchedules');
    expect(result.current.schedulesScope).toBe('mine');
    expect(result.current.schedules).toEqual([]);
    expect(result.current.schedulesError).toBeNull();
    expect(result.current.canControlRuns).toBe(false);
  });

  it('lists schedules and offers run controls to an operator', async () => {
    mockReactory = commanderReactory(OPERATOR, emptyLists);
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);

    expect(mockReactory.sent()).toContain('GetWorkflowSchedules');
    expect(result.current.schedules).toEqual([]);
    expect(result.current.schedulesError).toBeNull();
    expect(result.current.schedulesScope).toBe('all');
    expect(mockReactory.sent()).not.toContain('GetMyWorkflowSchedules');
    expect(result.current.canControlRuns).toBe(true);
  });

  it('lists schedules for an administrator; run controls follow WORKFLOW_ADMIN', async () => {
    mockReactory = commanderReactory(ADMINISTRATOR, emptyLists);
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);
    expect(result.current.canListSchedules).toBe(true);
    expect(result.current.canControlRuns).toBe(true);

    // ADMIN alone may list schedules, but the server refuses run controls without
    // WORKFLOW_ADMIN or WORKFLOW_OPERATOR.
    mockReactory = commanderReactory(['USER', 'ADMIN'], emptyLists);
    const second = renderHook(() => useWorkflowCommander());
    await settle(second.result);
    expect(second.result.current.canListSchedules).toBe(true);
    expect(second.result.current.canControlRuns).toBe(false);
  });

  it('shows the server message when it refuses a list, not an empty list or a spinner', async () => {
    mockReactory = commanderReactory(OPERATOR, {
      ...emptyLists,
      GetActiveWorkflowInstances: refused('workflowInstances', 'You may not list these runs.'),
      GetWorkflowSchedules: refused('workflowSchedules', 'Not allowed to list schedules.'),
    });
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);

    expect(result.current.instancesError).toBe('You may not list these runs.');
    expect(result.current.schedulesError).toBe('Not allowed to list schedules.');
    expect(result.current.historyError).toBeNull();
  });

  it('reports a refused run control with the server message', async () => {
    mockReactory = commanderReactory(OPERATOR, {
      ...emptyLists,
      CancelWorkflowInstance: refused('cancelWorkflowInstance', 'Workflow instance not found'),
    });
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);

    let outcome: any;
    await act(async () => {
      outcome = await result.current.cancelInstance('run-1');
    });
    expect(outcome).toEqual({ success: false, message: 'Workflow instance not found' });
  });

  it('lets a user without a workflow role see and delete their own schedule', async () => {
    mockReactory = commanderReactory(NO_WORKFLOW_ROLE, {
      ...emptyLists,
      GetMyWorkflowSchedules: answered('myWorkflowSchedules', {
        schedules: [{ id: 'db:7', name: 'Mine', schedule: { cron: '0 1 * * *', enabled: true }, enabled: true, workflow: { id: 'core.Nightly@1.0.0' } }],
        pagination: { total: 1, page: 1, limit: 50 },
      }),
      DeleteWorkflowSchedule: answered('deleteWorkflowSchedule', { success: true, message: 'Schedule deleted' }),
    });
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);
    expect(result.current.schedules.map((s) => s.id)).toEqual(['db:7']);

    let outcome: any;
    await act(async () => {
      outcome = await result.current.deleteSchedule('db:7');
    });
    expect(outcome).toEqual({ success: true, message: 'Schedule deleted' });
    expect(mockReactory.variablesOf('DeleteWorkflowSchedule')).toEqual({ scheduleId: 'db:7' });
    expect(result.current.schedules).toEqual([]);
  });

  it('keeps a schedule listed when the server refuses to delete it', async () => {
    mockReactory = commanderReactory(ADMINISTRATOR, {
      ...emptyLists,
      GetWorkflowSchedules: answered('workflowSchedules', {
        schedules: [{ id: 's1', name: 'Nightly', schedule: { cron: '0 0 * * *', enabled: true }, enabled: true, workflow: { id: 'core.Nightly@1.0.0' } }],
        pagination: { total: 1, page: 1, limit: 50 },
      }),
      DeleteWorkflowSchedule: refused('deleteWorkflowSchedule', 'Schedule not found'),
    });
    const { result } = renderHook(() => useWorkflowCommander());
    await settle(result);
    expect(result.current.schedules.map((s) => s.id)).toEqual(['s1']);

    let outcome: any;
    await act(async () => {
      outcome = await result.current.deleteSchedule('s1');
    });
    expect(outcome).toEqual({ success: false, message: 'Schedule not found' });
    expect(result.current.schedules.map((s) => s.id)).toEqual(['s1']);
  });
});
