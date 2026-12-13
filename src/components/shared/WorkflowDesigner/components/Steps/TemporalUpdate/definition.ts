import { StepDefinition } from '../../../types';
import {
  argsProperty,
  argsUi,
  AWAIT_PROPERTIES,
  AWAIT_UI,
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

export const TemporalUpdateStepDefinition: StepDefinition = {
  id: 'temporal_update',
  name: 'Temporal Update',
  category: 'integration',
  description: 'Send a Temporal workflow an update and wait for it to be accepted or for its result',
  icon: 'sync_alt',
  color: TEMPORAL_COLOR,
  ...temporalPorts('result', '{ workflowId, runId, accepted, updateId, result }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Update'
      },
      ...RUN_PROPERTIES,
      updateName: {
        type: 'string',
        title: 'Update'
      },
      args: argsProperty('Arguments'),
      waitForStage: {
        type: 'string',
        title: 'Wait For',
        enum: ['COMPLETED', 'ACCEPTED'],
        default: 'COMPLETED'
      },
      resultPath: AWAIT_PROPERTIES.resultPath,
      maxResultBytes: AWAIT_PROPERTIES.maxResultBytes,
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowId', 'updateName']
  },
  defaultProperties: {
    name: 'Temporal Update'
  },
  uiSchema: {
    'ui:order': [
      'name', 'workflowId', 'runId', 'updateName', 'args', 'waitForStage', 'resultPath', 'maxResultBytes',
      ...CONNECTION_ORDER, '*'
    ],
    ...RUN_UI,
    updateName: {
      'ui:placeholder': 'adjustLimit',
      'ui:help': 'The update the workflow handles. Supports ${...} templates.'
    },
    args: argsUi('Passed to the update handler in order.'),
    waitForStage: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'COMPLETED', value: 'COMPLETED', label: 'Completed (wait for the handler\'s result)' },
          { key: 'ACCEPTED', value: 'ACCEPTED', label: 'Accepted (continue once the workflow accepts it)' }
        ]
      },
      'ui:help': 'Accepted returns no result.'
    },
    resultPath: AWAIT_UI.resultPath,
    maxResultBytes: AWAIT_UI.maxResultBytes,
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'update'],
  rendering: temporalRendering('UPD')
};
