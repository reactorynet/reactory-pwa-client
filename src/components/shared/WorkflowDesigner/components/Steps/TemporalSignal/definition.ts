import { StepDefinition } from '../../../types';
import {
  argsProperty,
  argsUi,
  CONNECTION_ORDER,
  CONNECTION_PROPERTIES,
  CONNECTION_UI,
  RUN_PROPERTIES,
  RUN_UI,
  TEMPORAL_COLOR,
  TEMPORAL_TAGS,
  temporalPorts,
  temporalRendering
} from '../Temporal/common';

export const TemporalSignalStepDefinition: StepDefinition = {
  id: 'temporal_signal',
  name: 'Temporal Signal',
  category: 'integration',
  description: 'Send a signal to a running Temporal workflow',
  icon: 'bolt',
  color: TEMPORAL_COLOR,
  ...temporalPorts('result', '{ workflowId, runId, signalled, started }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Signal'
      },
      ...RUN_PROPERTIES,
      signalName: {
        type: 'string',
        title: 'Signal Name'
      },
      args: argsProperty('Arguments'),
      startIfNotRunning: {
        type: 'object',
        title: 'Start If Not Running',
        properties: {
          workflowType: { type: 'string', title: 'Workflow Type' },
          taskQueue: { type: 'string', title: 'Task Queue' },
          args: argsProperty('Workflow Arguments')
        }
      },
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowId', 'signalName']
  },
  defaultProperties: {
    name: 'Temporal Signal'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'runId', 'signalName', 'args', 'startIfNotRunning', ...CONNECTION_ORDER, '*'],
    ...RUN_UI,
    signalName: {
      'ui:placeholder': 'approve',
      'ui:help': 'The signal the workflow handles. Supports ${...} templates.'
    },
    args: argsUi('Passed to the signal handler in order.'),
    startIfNotRunning: {
      'ui:help': 'Start the workflow with this ID when it is not running, then signal it (signal-with-start). Needs a Workflow Type; leave empty to only signal.',
      taskQueue: { 'ui:help': 'Blank uses TEMPORAL_TASK_QUEUE.' },
      args: argsUi('Passed to the workflow function in order.')
    },
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'signal'],
  rendering: temporalRendering('SIG')
};
