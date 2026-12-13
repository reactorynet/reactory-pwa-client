import { StepDefinition } from '../../../types';
import {
  argsProperty,
  argsUi,
  AWAIT_MODE_HELP,
  AWAIT_ORDER,
  AWAIT_PROPERTIES,
  AWAIT_UI,
  awaitModeOption,
  CONNECTION_ORDER,
  CONNECTION_PROPERTIES,
  CONNECTION_UI,
  TEMPORAL_COLOR,
  TEMPORAL_TAGS,
  temporalPorts,
  temporalRendering
} from '../Temporal/common';

const DURATION_HELP = 'Milliseconds, or a duration such as 30m or 2 days. Blank has no limit.';

export const TemporalWorkflowStepDefinition: StepDefinition = {
  id: 'temporal_workflow',
  name: 'Temporal Workflow',
  category: 'integration',
  description: 'Start a Temporal workflow run and, if asked, wait for its outcome',
  icon: 'schedule',
  color: TEMPORAL_COLOR,
  ...temporalPorts('outcome', 'Run outcome { workflowId, runId, status, started, reattached, result }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Workflow'
      },
      workflowType: {
        type: 'string',
        title: 'Workflow Type'
      },
      workflowId: {
        type: 'string',
        title: 'Workflow ID'
      },
      taskQueue: {
        type: 'string',
        title: 'Task Queue'
      },
      args: argsProperty('Arguments'),
      awaitMode: {
        type: 'string',
        title: 'Await',
        enum: ['none', 'event', 'sleep_poll', 'block_poll'],
        default: 'none'
      },
      ...AWAIT_PROPERTIES,
      signalOnStart: {
        type: 'object',
        title: 'Signal on Start',
        properties: {
          name: { type: 'string', title: 'Signal Name' },
          args: argsProperty('Signal Arguments')
        }
      },
      idConflictPolicy: {
        type: 'string',
        title: 'If the ID Is Running',
        enum: ['USE_EXISTING', 'FAIL', 'TERMINATE_EXISTING'],
        default: 'USE_EXISTING'
      },
      idReusePolicy: {
        type: 'string',
        title: 'If the ID Has Closed',
        enum: ['ALLOW_DUPLICATE', 'ALLOW_DUPLICATE_FAILED_ONLY', 'REJECT_DUPLICATE', 'TERMINATE_IF_RUNNING']
      },
      workflowExecutionTimeout: {
        title: 'Execution Timeout'
      },
      workflowRunTimeout: {
        title: 'Run Timeout'
      },
      workflowTaskTimeout: {
        title: 'Task Timeout'
      },
      retry: {
        type: 'object',
        title: 'Retry Policy'
      },
      cronSchedule: {
        type: 'string',
        title: 'Cron Schedule'
      },
      memo: {
        type: 'object',
        title: 'Memo'
      },
      searchAttributes: {
        type: 'object',
        title: 'Search Attributes'
      },
      typedSearchAttributes: {
        title: 'Typed Search Attributes'
      },
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowType', 'workflowId']
  },
  defaultProperties: {
    name: 'Temporal Workflow',
    awaitMode: 'none'
  },
  uiSchema: {
    'ui:order': [
      'name', 'workflowType', 'workflowId', 'taskQueue', 'args', 'awaitMode', ...AWAIT_ORDER, 'signalOnStart',
      'idConflictPolicy', 'idReusePolicy', 'workflowExecutionTimeout', 'workflowRunTimeout', 'workflowTaskTimeout',
      'retry', 'cronSchedule', 'memo', 'searchAttributes', 'typedSearchAttributes', ...CONNECTION_ORDER, '*'
    ],
    workflowType: {
      'ui:placeholder': 'OrderFulfilmentWorkflow',
      'ui:help': 'The Temporal workflow function to run. Supports ${...} templates.'
    },
    workflowId: {
      'ui:placeholder': 'order_${input.orderId}',
      'ui:help': 'Derive it from the workflow input so it is the same on every retry and unique per run: a retry then finds the run it started instead of starting another.'
    },
    taskQueue: {
      'ui:help': 'The queue the Temporal workers listen on. Blank uses TEMPORAL_TASK_QUEUE.'
    },
    args: argsUi('Passed to the workflow function in order.'),
    awaitMode: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: ['none', 'event', 'sleep_poll', 'block_poll'].map(awaitModeOption)
      },
      'ui:help': `None starts the run and moves on. ${AWAIT_MODE_HELP}`
    },
    ...AWAIT_UI,
    signalOnStart: {
      'ui:help': 'Start the run with a signal (signal-with-start). Needs a Signal Name; leave both empty to start without one.',
      args: argsUi('Passed with the signal in order.')
    },
    idConflictPolicy: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'USE_EXISTING', value: 'USE_EXISTING', label: 'Use the running one' },
          { key: 'FAIL', value: 'FAIL', label: 'Fail' },
          { key: 'TERMINATE_EXISTING', value: 'TERMINATE_EXISTING', label: 'Terminate it and start again' }
        ]
      },
      'ui:help': 'What happens when a run with this ID is still running. Using it is what makes a retried step safe.'
    },
    idReusePolicy: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'ALLOW_DUPLICATE', value: 'ALLOW_DUPLICATE', label: 'Allow a new run' },
          { key: 'ALLOW_DUPLICATE_FAILED_ONLY', value: 'ALLOW_DUPLICATE_FAILED_ONLY', label: 'Only after a failed run' },
          { key: 'REJECT_DUPLICATE', value: 'REJECT_DUPLICATE', label: 'Reject' },
          { key: 'TERMINATE_IF_RUNNING', value: 'TERMINATE_IF_RUNNING', label: 'Terminate if running' }
        ]
      },
      'ui:help': 'Whether a closed run\'s ID may be used again. Blank uses the Temporal server default.'
    },
    workflowExecutionTimeout: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': `Longest time for the whole execution, retries and continue-as-new included. ${DURATION_HELP}`
    },
    workflowRunTimeout: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': `Longest time for a single run. ${DURATION_HELP}`
    },
    workflowTaskTimeout: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 1 },
      'ui:help': 'Longest time a worker may take over one workflow task. Milliseconds or a duration such as 10s. Blank uses the Temporal default.'
    },
    retry: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 4 },
      'ui:help': 'A Temporal retry policy: initialInterval, backoffCoefficient, maximumInterval, maximumAttempts, nonRetryableErrorTypes.'
    },
    cronSchedule: {
      'ui:placeholder': '0 2 * * *',
      'ui:help': 'Run on this cron schedule instead of once. Supports ${...} templates.'
    },
    memo: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 4 },
      'ui:help': 'Stored with the run and shown by Temporal. Strings may use ${...} templates.'
    },
    searchAttributes: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 4 },
      'ui:help': 'Indexed values to find the run by. Strings may use ${...} templates. Newer Temporal servers prefer Typed Search Attributes.'
    },
    typedSearchAttributes: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 3 },
      'ui:help': 'Passed to Temporal as written; ${...} is not resolved here.'
    },
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'workflow', 'start'],
  rendering: temporalRendering('TMP', 6, 90)
};
