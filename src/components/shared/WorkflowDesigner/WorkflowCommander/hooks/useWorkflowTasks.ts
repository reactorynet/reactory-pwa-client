import { useState, useEffect, useCallback } from 'react';
import { useReactory } from '@reactory/client-core/api';
import { gql } from '@apollo/client';
import { WorkflowTask } from '../types';
import { graphqlErrorMessage, thrownErrorMessage } from '../graphqlResult';

const GET_USER_WORKFLOW_TASKS = gql`
  query GetUserWorkflowTasks($workflowId: String, $instanceId: String, $status: String) {
    userWorkflowTasks(workflowId: $workflowId, instanceId: $instanceId, status: $status) {
      id
      title
      description
      category
      workflowStatus
      status
      percentComplete
      workflowId
      instanceId
      stepId
      stepNumber
      componentFqn
      componentProps
      formSchemaId
      resultData
      createdAt
      updatedAt
      dueDate
    }
  }
`;

const COMPLETE_WORKFLOW_TASK = gql`
  mutation CompleteWorkflowTask($taskId: String!, $resultData: Any) {
    completeWorkflowTask(taskId: $taskId, resultData: $resultData) {
      success
      message
      task {
        id
        status
        completionDate
      }
    }
  }
`;

export interface UseWorkflowTasksOptions {
  workflowId?: string;
  instanceId?: string;
  /**
   * Poll for new tasks. Defaults to true.
   *
   * There is no server→browser push: `reactory.on` is a client-local emitter, so the
   * workflow.task.* subscriptions below only ever fire for events this browser
   * raised. Without polling the queue shows whatever existed when it mounted, and a
   * task raised by a workflow a moment later never appears — which for an approval
   * queue means the work is invisible until someone happens to reload.
   */
  autoRefresh?: boolean;
  /** Poll interval in ms. Defaults to 30s. */
  refreshInterval?: number;
}

/** Default poll cadence — brisk enough for an approval queue, quiet enough to ignore. */
const DEFAULT_REFRESH_INTERVAL = 30000;

export const useWorkflowTasks = (options: UseWorkflowTasksOptions = {}) => {
  const reactory = useReactory();
  const [tasks, setTasks] = useState<WorkflowTask[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const fetchTasks = useCallback(async () => {
    if (!reactory?.graphqlQuery) return;
    try {
      setLoading(true);
      setError(null);
      const response: any = await reactory.graphqlQuery(GET_USER_WORKFLOW_TASKS, {
        workflowId: options.workflowId,
        instanceId: options.instanceId,
      });

      const refused = graphqlErrorMessage(response);
      if (refused) setError(refused);
      if (response?.data?.userWorkflowTasks) {
        setTasks(response.data.userWorkflowTasks);
      }
    } catch (err: any) {
      setError(thrownErrorMessage(err, 'Failed to load workflow tasks'));
    } finally {
      setLoading(false);
    }
  }, [reactory, options.workflowId, options.instanceId]);

  const completeTask = useCallback(
    async (taskId: string, resultData: any = {}) => {
      if (!reactory?.graphqlMutation) {
        throw new Error('Reactory client not available');
      }

      const res: any = await reactory.graphqlMutation(COMPLETE_WORKFLOW_TASK, {
        taskId,
        resultData,
      });

      // A refused completion resolves with errors: report it, keep the task.
      const refused = graphqlErrorMessage(res);
      const outcome = res?.data?.completeWorkflowTask;
      if (refused) throw new Error(refused);
      if (outcome && outcome.success === false) throw new Error(outcome.message || 'The task was not completed.');

      // Update local task state immediately
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      return outcome;
    },
    [reactory]
  );

  // Client-local event subscriptions. These fire only for events raised in THIS
  // browser (e.g. this hook completing a task); there is currently no server→browser
  // transport, so they are not a substitute for the poll above.
  useEffect(() => {
    fetchTasks();

    if (!reactory) return;

    const handleEvent = () => {
      fetchTasks();
    };

    if (typeof reactory.on === 'function') {
      reactory.on('workflow.task.created', handleEvent);
      reactory.on('workflow.task.completed', handleEvent);
      reactory.on('workflow.status.changed', handleEvent);
    }

    return () => {
      if (typeof reactory.off === 'function') {
        reactory.off('workflow.task.created', handleEvent);
        reactory.off('workflow.task.completed', handleEvent);
        reactory.off('workflow.status.changed', handleEvent);
      }
    };
  }, [fetchTasks, reactory]);

  // Poll for tasks raised while this queue was already mounted.
  //
  // Paused while the tab is hidden: a background tab polling an approval queue is
  // pure waste, and the visibility handler refetches on return so coming back to the
  // tab shows current state immediately rather than after the next tick.
  const autoRefresh = options.autoRefresh !== false;
  const refreshInterval = options.refreshInterval ?? DEFAULT_REFRESH_INTERVAL;

  useEffect(() => {
    if (!autoRefresh) return;

    let timer: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      if (timer === null) timer = setInterval(fetchTasks, refreshInterval);
    };

    const stop = () => {
      if (timer !== null) {
        clearInterval(timer);
        timer = null;
      }
    };

    const handleVisibility = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden) {
        stop();
      } else {
        fetchTasks();
        start();
      }
    };

    if (typeof document === 'undefined' || !document.hidden) start();
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      stop();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [autoRefresh, refreshInterval, fetchTasks]);

  return {
    tasks,
    loading,
    error,
    refresh: fetchTasks,
    completeTask,
    pendingCount: tasks.filter((t) => t.status === 'pending' || t.status === 'in_progress').length,
  };
};
