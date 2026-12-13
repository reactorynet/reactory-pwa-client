import { StepDefinition } from '../../../types';
import {
  CONNECTION_ORDER,
  CONNECTION_PROPERTIES,
  CONNECTION_UI,
  RUN_PROPERTIES,
  RUN_UI,
  TEMPORAL_TAGS,
  temporalPorts,
  temporalRendering
} from '../Temporal/common';

export const TemporalTerminateStepDefinition: StepDefinition = {
  id: 'temporal_terminate',
  name: 'Temporal Terminate',
  category: 'integration',
  description: 'Stop a Temporal workflow at once, without letting it clean up; prefer Temporal Cancel',
  icon: 'dangerous',
  // Red rather than the Temporal colour: unlike a cancel, nothing in the run gets to finish.
  color: '#c62828',
  ...temporalPorts('result', '{ workflowId, runId, terminated, notFound }'),
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Temporal Terminate'
      },
      ...RUN_PROPERTIES,
      reason: {
        type: 'string',
        title: 'Reason'
      },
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
    name: 'Temporal Terminate'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'runId', 'reason', 'ignoreNotFound', ...CONNECTION_ORDER, '*'],
    ...RUN_UI,
    reason: {
      'ui:placeholder': 'superseded by ${input.newId}',
      'ui:help': 'Recorded in the run\'s Temporal history. Blank records which step terminated it. Supports ${...} templates.'
    },
    ignoreNotFound: {
      'ui:help': 'Treat a run that is unknown or already closed as terminated, so the step can run more than once.'
    },
    ...CONNECTION_UI
  },
  tags: [...TEMPORAL_TAGS, 'terminate'],
  rendering: temporalRendering('TRM')
};
