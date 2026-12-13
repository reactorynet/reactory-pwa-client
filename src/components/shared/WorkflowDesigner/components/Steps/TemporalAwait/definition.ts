import { StepDefinition } from '../../../types';
import {
  AWAIT_MODE_HELP,
  AWAIT_ORDER,
  AWAIT_PROPERTIES,
  AWAIT_UI,
  awaitModeOption,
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

export const TemporalAwaitStepDefinition: StepDefinition = {
  id: 'temporal_await',
  name: 'Temporal Await',
  category: 'integration',
  description: 'Wait for the outcome of a Temporal run started elsewhere',
  icon: 'hourglass_top',
  color: TEMPORAL_COLOR,
  ...temporalPorts('outcome', 'Run outcome { workflowId, runId, status, awaited, result }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Await'
      },
      ...RUN_PROPERTIES,
      awaitMode: {
        type: 'string',
        title: 'Await',
        enum: ['event', 'sleep_poll', 'block_poll'],
        default: 'event'
      },
      ...AWAIT_PROPERTIES,
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowId']
  },
  defaultProperties: {
    name: 'Temporal Await',
    awaitMode: 'event'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'runId', 'awaitMode', ...AWAIT_ORDER, ...CONNECTION_ORDER, '*'],
    ...RUN_UI,
    awaitMode: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: ['event', 'sleep_poll', 'block_poll'].map(awaitModeOption)
      },
      'ui:help': AWAIT_MODE_HELP
    },
    ...AWAIT_UI,
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'await', 'wait'],
  rendering: temporalRendering('AWT')
};
