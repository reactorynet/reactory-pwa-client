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

export const TemporalQueryStepDefinition: StepDefinition = {
  id: 'temporal_query',
  name: 'Temporal Query',
  category: 'integration',
  description: 'Read state from a Temporal workflow with a query; never waits',
  icon: 'query_stats',
  color: TEMPORAL_COLOR,
  ...temporalPorts('result', '{ workflowId, runId, result }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Query'
      },
      ...RUN_PROPERTIES,
      queryType: {
        type: 'string',
        title: 'Query'
      },
      args: argsProperty('Arguments'),
      resultPath: AWAIT_PROPERTIES.resultPath,
      maxResultBytes: AWAIT_PROPERTIES.maxResultBytes,
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowId', 'queryType']
  },
  defaultProperties: {
    name: 'Temporal Query'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'runId', 'queryType', 'args', 'resultPath', 'maxResultBytes', ...CONNECTION_ORDER, '*'],
    ...RUN_UI,
    queryType: {
      'ui:placeholder': 'getProgress',
      'ui:help': 'The query the workflow handles. Supports ${...} templates.'
    },
    args: argsUi('Passed to the query handler in order.'),
    resultPath: AWAIT_UI.resultPath,
    maxResultBytes: AWAIT_UI.maxResultBytes,
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'query'],
  rendering: temporalRendering('QRY')
};
