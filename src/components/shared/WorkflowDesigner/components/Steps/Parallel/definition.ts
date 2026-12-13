import { StepDefinition, PortType } from '../../../types';

export const ParallelStepDefinition: StepDefinition = {
  id: 'parallel',
  name: 'Parallel',
  category: 'flow',
  description: 'Execute multiple branches in parallel',
  icon: 'call_split',
  color: '#9c27b0',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    }
  ],
  outputPorts: [
    {
      name: 'branch1',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'First parallel branch'
    },
    {
      name: 'branch2',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Second parallel branch'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        description: 'Name of the workflow step',
        default: 'Parallel'
      },
      maxConcurrency: {
        type: 'integer',
        title: 'Max Concurrency',
        description: 'Maximum branches running at once',
        minimum: 1
      },
      failFast: {
        type: 'boolean',
        title: 'Fail Fast',
        description: 'Stop on the first branch failure',
        default: false
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Parallel'
  },
  uiSchema: {
    'ui:order': ['name', 'maxConcurrency', 'failFast', '*'],
    maxConcurrency: {
      'ui:help': 'Leave empty for unlimited. Recorded by the step, but the durable runtime does not enforce it: all branches start together.'
    },
    failFast: {
      'ui:help': 'Recorded by the step, but the durable runtime does not enforce it: branches are not cancelled when one fails.'
    }
  },
  tags: ['flow', 'parallel', 'concurrent', 'split'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'relay',
        labelPrefix: 'K',
      }
    }
  }
};
