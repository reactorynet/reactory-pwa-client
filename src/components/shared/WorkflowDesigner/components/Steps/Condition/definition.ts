import { StepDefinition, PortType } from '../../../types';

export const ConditionStepDefinition: StepDefinition = {
  id: 'condition',
  name: 'Condition',
  category: 'logic',
  description: 'Conditional branching step',
  icon: 'alt_route',
  color: '#ff9800',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'input',
      type: PortType.INPUT,
      dataType: 'any',
      description: 'Input data for condition evaluation'
    }
  ],
  outputPorts: [
    {
      name: 'true',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Path when condition is true'
    },
    {
      name: 'false',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Path when condition is false'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        description: 'Name of the workflow step',
        default: 'Condition'
      },
      condition: {
        type: 'string',
        title: 'Condition Expression',
        description: 'JavaScript expression evaluated to true or false'
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Condition'
  },
  uiSchema: {
    'ui:order': ['name', 'condition', '*'],
    condition: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': {
        format: 'javascript',
        rows: 6
      },
      'ui:help': 'Scope: input and inputs (workflow inputs), variables, env, steps (step outputs by id), stepResults, workflow. Example: input.status === "active" && steps.fetch.count > 0. A ${...} wrapper is unwrapped only when it wraps the whole expression. An empty condition is always false.'
    }
  },
  tags: ['logic', 'condition', 'branch', 'if'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'transistor',
        labelPrefix: 'Q',
      }
    }
  }
};
