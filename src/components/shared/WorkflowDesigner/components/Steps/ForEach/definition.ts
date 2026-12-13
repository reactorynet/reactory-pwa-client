import { StepDefinition, PortType } from '../../../types';

export const ForEachStepDefinition: StepDefinition = {
  id: 'for_each',
  name: 'For Each',
  category: 'flow',
  description: 'Iterate over a collection and execute child steps for each item',
  icon: 'repeat',
  color: '#ab47bc',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'items',
      type: PortType.INPUT,
      dataType: 'array',
      description: 'Collection to iterate over'
    }
  ],
  outputPorts: [
    {
      name: 'loop_body',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'First step inside the loop body'
    },
    {
      name: 'completed',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Continue after all iterations complete'
    },
    {
      name: 'item',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Current iteration item'
    },
    {
      name: 'index',
      type: PortType.OUTPUT,
      dataType: 'number',
      description: 'Current iteration index'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        description: 'Name of the workflow step',
        default: 'For Each'
      },
      items: {
        title: 'Items',
        description: 'Expression resolving to the collection, or an array literal'
      },
      itemVariable: {
        type: 'string',
        title: 'Item Variable Name',
        description: 'Variable name for the current item',
        default: 'item'
      },
      indexVariable: {
        type: 'string',
        title: 'Index Variable Name',
        description: 'Variable name for the current index',
        default: 'index'
      },
      maxConcurrency: {
        type: 'integer',
        title: 'Max Concurrency',
        description: 'Maximum parallel iterations (1 = sequential)',
        minimum: 1,
        default: 1
      }
    },
    required: ['name', 'items']
  },
  defaultProperties: {
    name: 'For Each',
    itemVariable: 'item',
    indexVariable: 'index',
    maxConcurrency: 1
  },
  uiSchema: {
    'ui:order': ['name', 'items', 'itemVariable', 'indexVariable', 'maxConcurrency', '*'],
    items: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 3 },
      'ui:help': 'A JavaScript expression or an array literal. Expression scope: input and inputs, variables, env, steps, stepResults, workflow, for example steps.fetch.items. A ${...} wrapper is unwrapped only when it wraps the whole expression. A non-array result iterates nothing.'
    },
    itemVariable: {
      'ui:placeholder': 'item',
      'ui:help': 'Variable that holds the current item inside the loop body.'
    },
    indexVariable: {
      'ui:placeholder': 'index'
    },
    maxConcurrency: {
      'ui:help': 'Recorded by the step; the durable runtime iterates sequentially and does not enforce it.'
    }
  },
  tags: ['flow', 'loop', 'iteration', 'forEach', 'repeat'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'relay',
        labelPrefix: 'FE',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0xab47bc,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          pinCount: 6
        },
        dimensions: {
          width: 100,
          height: 80
        }
      }
    }
  }
};
