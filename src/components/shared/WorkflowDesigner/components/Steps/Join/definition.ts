import { StepDefinition, PortType } from '../../../types';

export const JoinStepDefinition: StepDefinition = {
  id: 'join',
  name: 'Join',
  category: 'flow',
  description: 'Join multiple branches back together',
  icon: 'call_merge',
  color: '#9c27b0',
  inputPorts: [
    {
      name: 'branch1',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'First branch to join'
    },
    {
      name: 'branch2',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Second branch to join'
    }
  ],
  outputPorts: [
    {
      name: 'next',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Next step after join'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        description: 'Name of the workflow step',
        default: 'Join'
      },
      strategy: {
        type: 'string',
        title: 'Strategy',
        enum: ['all', 'any', 'n_of'],
        default: 'all'
      },
      count: {
        type: 'integer',
        title: 'Count',
        description: 'Branches required (n_of only)',
        minimum: 1
      },
      timeout: {
        type: 'number',
        title: 'Timeout',
        description: 'Milliseconds to wait',
        minimum: 0
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Join'
  },
  uiSchema: {
    'ui:order': ['name', 'strategy', 'count', 'timeout', '*'],
    strategy: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'all', value: 'all', label: 'All branches' },
          { key: 'any', value: 'any', label: 'Any branch' },
          { key: 'n_of', value: 'n_of', label: 'N of the branches' }
        ]
      },
      'ui:help': 'The durable runtime treats a standalone join as a no-op: the parallel step already waits for every branch, so strategy, count and timeout are recorded but not enforced.'
    },
    count: {
      'ui:help': 'Only used when strategy is n_of, where it is required.'
    },
    timeout: {
      'ui:help': 'Milliseconds to wait before timing out.'
    }
  },
  tags: ['flow', 'join', 'merge', 'synchronize'],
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
