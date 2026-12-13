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

export const TemporalCancelStepDefinition: StepDefinition = {
  id: 'temporal_cancel',
  name: 'Temporal Cancel',
  category: 'integration',
  description: 'Ask a Temporal workflow to cancel; does not wait for it to close',
  icon: 'cancel',
  color: TEMPORAL_COLOR,
  ...temporalPorts('result', '{ workflowId, runId, cancelled, notFound }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Cancel'
      },
      ...RUN_PROPERTIES,
      ignoreNotFound: {
        type: 'boolean',
        title: 'Ignore if not found',
        default: false
      },
      ...CONNECTION_PROPERTIES
    },
    required: ['name', 'workflowId']
  },
  defaultProperties: {
    name: 'Temporal Cancel'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'runId', 'ignoreNotFound', ...CONNECTION_ORDER, '*'],
    ...RUN_UI,
    ignoreNotFound: {
      'ui:help': 'Treat a run that is unknown or already closed as cancelled, so a compensation step can run more than once.'
    },
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'cancel'],
  rendering: temporalRendering('CAN')
};
