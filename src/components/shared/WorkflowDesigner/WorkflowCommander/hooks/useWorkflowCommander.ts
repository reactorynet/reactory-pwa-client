import { useState, useEffect, useCallback, useRef } from 'react';
import { useReactory } from '@reactory/client-core/api';
import { gql } from '@apollo/client';
import {
  CommanderPosition,
  CommanderCoordinates,
  CommanderStorageState,
  WorkflowInstanceSummary,
  WorkflowHistoryItem,
  WorkflowScheduleItem,
} from '../types';
import {
  CommanderActionResult,
  WORKFLOW_RUN_CONTROL_ROLES,
  WORKFLOW_SCHEDULE_LIST_ROLES,
  callerHasRole,
  graphqlErrorMessage,
  thrownErrorMessage,
} from '../graphqlResult';

const DEFAULT_STORAGE_KEY = 'reactory_workflow_commander_pos';

const GET_ACTIVE_INSTANCES = gql`
  query GetActiveWorkflowInstances($limit: Int) {
    workflowInstances(pagination: { limit: $limit, page: 1 }) {
      instances {
        id
        name
        nameSpace
        version
        status
        startTime
        endTime
        duration
      }
      pagination {
        total
        page
        limit
      }
    }
  }
`;

const GET_WORKFLOW_HISTORY = gql`
  query GetWorkflowExecutionHistory($limit: Int) {
    workflowExecutionHistory(pagination: { limit: $limit, page: 1, sortOrder: DESC }) {
      instances {
        id
        workflowDefinitionId
        version
        status
        statusLabel
        description
        createTime
        completeTime
        duration
        stepCount
        completedStepCount
        failedStepCount
        logFileUrl
      }
      pagination {
        total
        page
        limit
        pages
      }
    }
  }
`;

const GET_SCHEDULES = gql`
  query GetWorkflowSchedules($limit: Int) {
    workflowSchedules(pagination: { limit: $limit, page: 1 }) {
      schedules {
        id
        name
        schedule {
          cron
          timezone
          enabled
        }
        enabled
        workflow {
          id
          nameSpace
          name
          version
        }
        nextRun
        lastRun
      }
      pagination {
        total
        page
        limit
      }
    }
  }
`;

// The caller's own schedules, for anyone who may not list every schedule.
const GET_MY_SCHEDULES = gql`
  query GetMyWorkflowSchedules($limit: Int) {
    myWorkflowSchedules(pagination: { limit: $limit, page: 1 }) {
      schedules {
        id
        name
        schedule {
          cron
          timezone
          enabled
        }
        enabled
        workflow {
          id
          nameSpace
          name
          version
        }
        nextRun
        lastRun
      }
      pagination {
        total
        page
        limit
      }
    }
  }
`;

const DELETE_SCHEDULE = gql`
  mutation DeleteWorkflowSchedule($scheduleId: String!) {
    deleteWorkflowSchedule(scheduleId: $scheduleId) {
      success
      message
    }
  }
`;

const PAUSE_INSTANCE = gql`
  mutation PauseWorkflowInstance($instanceId: String!) {
    pauseWorkflowInstance(instanceId: $instanceId) {
      success
      message
    }
  }
`;

const RESUME_INSTANCE = gql`
  mutation ResumeWorkflowInstance($instanceId: String!) {
    resumeWorkflowInstance(instanceId: $instanceId) {
      success
      message
    }
  }
`;

const CANCEL_INSTANCE = gql`
  mutation CancelWorkflowInstance($instanceId: String!) {
    cancelWorkflowInstance(instanceId: $instanceId) {
      success
      message
    }
  }
`;

export interface UseWorkflowCommanderOptions {
  storageKey?: string;
  initialDock?: CommanderPosition;
}

export const useWorkflowCommander = ({
  storageKey = DEFAULT_STORAGE_KEY,
  initialDock = 'top-right',
}: UseWorkflowCommanderOptions = {}) => {
  const reactory = useReactory();

  // Position state (loaded from / persisted to localStorage)
  const [dock, setDock] = useState<CommanderPosition>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed: CommanderStorageState = JSON.parse(saved);
        if (parsed?.dock) return parsed.dock;
      }
    } catch (e) {
      // Fallback on error
    }
    return initialDock;
  });

  const [customPosition, setCustomPosition] = useState<CommanderCoordinates | undefined>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) {
        const parsed: CommanderStorageState = JSON.parse(saved);
        if (parsed?.customPosition) return parsed.customPosition;
      }
    } catch (e) {
      // Fallback
    }
    return undefined;
  });

  const [activeInstances, setActiveInstances] = useState<WorkflowInstanceSummary[]>([]);
  const [historyInstances, setHistoryInstances] = useState<WorkflowHistoryItem[]>([]);
  const [schedules, setSchedules] = useState<WorkflowScheduleItem[]>([]);
  const [instancesLoading, setInstancesLoading] = useState<boolean>(false);
  const [historyLoading, setHistoryLoading] = useState<boolean>(false);
  const [schedulesLoading, setSchedulesLoading] = useState<boolean>(false);
  // The server's message when it refused a list; null when the list loaded
  // (an empty list is a normal answer, not an error).
  const [instancesError, setInstancesError] = useState<string | null>(null);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [schedulesError, setSchedulesError] = useState<string | null>(null);

  // What the caller may do, from the roles the server gave the signed-in user.
  // The server decides in the end; these only keep controls it would refuse
  // out of the way.
  const canControlRuns = callerHasRole(reactory, WORKFLOW_RUN_CONTROL_ROLES);
  // Administrators and operators see every schedule of the client; anyone
  // else sees their own (myWorkflowSchedules), which they may also delete.
  const canListSchedules = callerHasRole(reactory, WORKFLOW_SCHEDULE_LIST_ROLES);
  const schedulesScope: 'all' | 'mine' = canListSchedules ? 'all' : 'mine';

  // Active panel popup (e.g. 'tasks' | 'active_runs' | 'history' | 'schedules' | 'quick_launch' | null)
  const [activePanel, setActivePanel] = useState<string | null>(null);

  // Save location to localStorage only
  const updatePosition = useCallback(
    (newDock: CommanderPosition, coords?: CommanderCoordinates) => {
      setDock(newDock);
      if (coords) setCustomPosition(coords);
      try {
        const payload: CommanderStorageState = {
          dock: newDock,
          customPosition: coords,
        };
        localStorage.setItem(storageKey, JSON.stringify(payload));
      } catch (e) {
        // LocalStorage fallback
      }
    },
    [storageKey]
  );

  const fetchActiveInstances = useCallback(async () => {
    if (!reactory?.graphqlQuery) return;
    try {
      setInstancesLoading(true);
      const res: any = await reactory.graphqlQuery(GET_ACTIVE_INSTANCES, { limit: 20 });
      const refused = graphqlErrorMessage(res);
      setInstancesError(refused);
      setActiveInstances(res?.data?.workflowInstances?.instances ?? []);
    } catch (e: any) {
      setInstancesError(thrownErrorMessage(e, 'Could not load workflow runs.'));
    } finally {
      setInstancesLoading(false);
    }
  }, [reactory]);

  const fetchHistoryInstances = useCallback(async () => {
    if (!reactory?.graphqlQuery) return;
    try {
      setHistoryLoading(true);
      const res: any = await reactory.graphqlQuery(GET_WORKFLOW_HISTORY, { limit: 30 });
      const refused = graphqlErrorMessage(res);
      setHistoryError(refused);
      setHistoryInstances(res?.data?.workflowExecutionHistory?.instances ?? []);
    } catch (e: any) {
      setHistoryError(thrownErrorMessage(e, 'Could not load workflow history.'));
    } finally {
      setHistoryLoading(false);
    }
  }, [reactory]);

  const fetchSchedules = useCallback(async () => {
    if (!reactory?.graphqlQuery) return;
    try {
      setSchedulesLoading(true);
      const res: any = await reactory.graphqlQuery(canListSchedules ? GET_SCHEDULES : GET_MY_SCHEDULES, { limit: 50 });
      const refused = graphqlErrorMessage(res);
      setSchedulesError(refused);
      const list = (canListSchedules ? res?.data?.workflowSchedules : res?.data?.myWorkflowSchedules)?.schedules ?? [];
      setSchedules(list.map((s: any) => ({
        id: s.id,
        name: s.name || s.workflow?.id || 'Unnamed Schedule',
        cronExpression: s.schedule?.cron || '',
        enabled: s.enabled !== undefined && s.enabled !== null ? s.enabled : (s.schedule?.enabled ?? true),
        workflowId: s.workflow?.id || (s.workflow?.nameSpace ? `${s.workflow.nameSpace}.${s.workflow.name}@${s.workflow.version}` : ''),
        nextExecutionTime: s.nextRun,
        lastExecutionTime: s.lastRun,
      })));
    } catch (e: any) {
      setSchedulesError(thrownErrorMessage(e, 'Could not load workflow schedules.'));
    } finally {
      setSchedulesLoading(false);
    }
  }, [reactory, canListSchedules]);

  /**
   * Runs an operation that answers WorkflowOperationResult and reports what the
   * server said: its refusal message, its own message, or success.
   */
  const runOperation = useCallback(
    async (document: any, variables: Record<string, any>, field: string, fallback: string): Promise<CommanderActionResult> => {
      if (!reactory?.graphqlMutation) return { success: false, message: fallback };
      try {
        const res: any = await reactory.graphqlMutation(document, variables);
        const refused = graphqlErrorMessage(res);
        if (refused) return { success: false, message: refused };
        const op = res?.data?.[field];
        if (op?.success) return { success: true, message: op.message ?? null };
        return { success: false, message: op?.message || fallback };
      } catch (e: any) {
        return { success: false, message: thrownErrorMessage(e, fallback) };
      }
    },
    [reactory]
  );

  const deleteSchedule = useCallback(
    async (scheduleId: string): Promise<CommanderActionResult> => {
      const result = await runOperation(DELETE_SCHEDULE, { scheduleId }, 'deleteWorkflowSchedule', 'Could not delete the schedule.');
      if (result.success) setSchedules((prev) => prev.filter((s) => s.id !== scheduleId));
      return result;
    },
    [runOperation]
  );

  const controlRun = useCallback(
    async (document: any, field: string, instanceId: string, fallback: string): Promise<CommanderActionResult> => {
      const result = await runOperation(document, { instanceId }, field, fallback);
      fetchActiveInstances();
      fetchHistoryInstances();
      return result;
    },
    [runOperation, fetchActiveInstances, fetchHistoryInstances]
  );

  const pauseInstance = useCallback(
    (instanceId: string) => controlRun(PAUSE_INSTANCE, 'pauseWorkflowInstance', instanceId, 'Could not pause the run.'),
    [controlRun]
  );

  const resumeInstance = useCallback(
    (instanceId: string) => controlRun(RESUME_INSTANCE, 'resumeWorkflowInstance', instanceId, 'Could not resume the run.'),
    [controlRun]
  );

  const cancelInstance = useCallback(
    (instanceId: string) => controlRun(CANCEL_INSTANCE, 'cancelWorkflowInstance', instanceId, 'Could not cancel the run.'),
    [controlRun]
  );

  useEffect(() => {
    fetchActiveInstances();
    fetchHistoryInstances();
    fetchSchedules();

    if (!reactory) return;

    const handleEvent = () => {
      fetchActiveInstances();
      fetchHistoryInstances();
      fetchSchedules();
    };

    if (typeof reactory.on === 'function') {
      reactory.on('workflow.status.changed', handleEvent);
      reactory.on('workflow.schedule.updated', handleEvent);
      reactory.on('workflow.completed', handleEvent);
    }

    return () => {
      if (typeof reactory.off === 'function') {
        reactory.off('workflow.status.changed', handleEvent);
        reactory.off('workflow.schedule.updated', handleEvent);
        reactory.off('workflow.completed', handleEvent);
      }
    };
  }, [fetchActiveInstances, fetchHistoryInstances, fetchSchedules, reactory]);

  return {
    dock,
    customPosition,
    updatePosition,
    activeInstances,
    historyInstances,
    schedules,
    loading: instancesLoading || historyLoading || schedulesLoading,
    instancesLoading,
    historyLoading,
    schedulesLoading,
    instancesError,
    historyError,
    schedulesError,
    schedulesScope,
    canControlRuns,
    canListSchedules,
    activePanel,
    setActivePanel,
    deleteSchedule,
    pauseInstance,
    resumeInstance,
    cancelInstance,
    refreshInstances: () => {
      fetchActiveInstances();
      fetchHistoryInstances();
    },
    refreshHistory: fetchHistoryInstances,
    refreshSchedules: fetchSchedules,
  };
};
