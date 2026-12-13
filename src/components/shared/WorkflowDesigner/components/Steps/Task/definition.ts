import { StepDefinition, PortType } from '../../../types';

export const TaskStepDefinition: StepDefinition = {
  id: 'task',
  name: 'Task',
  category: 'action',
  description: 'Generic task step',
  icon: 'assignment',
  color: '#2196f3',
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
      description: 'Input data for the task'
    }
  ],
  outputPorts: [
    {
      name: 'next',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Next step in workflow'
    },
    {
      name: 'output',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Output data from the task'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Task'
      },
      taskName: {
        type: 'string',
        title: 'Task name'
      },
      taskType: {
        type: 'string',
        title: 'Task Type'
      },
      configuration: {
        type: 'object',
        title: 'Configuration'
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Task',
    taskType: 'custom'
  },
  configAliases: {
    taskName: ['name']
  },
  uiSchema: {
    'ui:order': ['name', 'taskName', 'taskType', 'configuration', '*'],
    taskName: {
      'ui:help': 'Stored as the step config name. Set either the task name or the task type.'
    },
    taskType: {
      'ui:placeholder': 'custom',
      'ui:help': 'Any value is accepted, for example custom, build or notify. This step is a stub: it only echoes its configuration.'
    },
    configuration: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'JSON object echoed back by the step. Nothing else reads it.'
    }
  },
  tags: ['action', 'task', 'execute'],
  // Rendering configuration
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'U',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x2196f3, // Blue
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 8
        },
        dimensions: {
          width: 100,
          height: 80
        }
      }
    }
  }
};
