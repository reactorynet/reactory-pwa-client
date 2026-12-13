import { StepDefinition } from '../../../types';
import {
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

export const TemporalDescribeStepDefinition: StepDefinition = {
  id: 'temporal_describe',
  name: 'Temporal Describe',
  category: 'integration',
  description: 'Read the status of a Temporal run without waiting for it',
  icon: 'info',
  color: TEMPORAL_COLOR,
  ...temporalPorts('description', '{ workflowId, runId, status, workflowType, taskQueue, startTime, closeTime, found, terminal }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Describe'
      },
      ...RUN_PROPERTIES,
      failIfNotFound: {
        type: 'boolean',
        title: 'Fail if not found',
        default: false
      },
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowId']
  },
  defaultProperties: {
    name: 'Temporal Describe'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'runId', 'failIfNotFound', ...CONNECTION_ORDER, '*'],
    ...RUN_UI,
    failIfNotFound: {
      'ui:help': 'Off: an unknown run gives status UNKNOWN and found false instead of failing the step.'
    },
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'describe', 'status'],
  rendering: temporalRendering('DSC')
};
