import { StepDefinition, PortType } from '../../../types';

export const EndStepDefinition: StepDefinition = {
  id: 'end',
  name: 'End',
  category: 'control',
  description: 'End point of the workflow',
  icon: 'stop',
  color: '#f44336',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    }
  ],
  outputPorts: [],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        description: 'Name of the workflow step',
        default: 'End'
      },
      returnValue: {
        title: 'Return Value',
        description: 'Value returned when the workflow completes. Any JSON value.'
      },
      reason: {
        type: 'string',
        title: 'Reason',
        description: 'Why the workflow ends here. Kept as documentation; the runtime does not read it.'
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'End'
  },
  uiSchema: {
    'ui:order': ['name', 'returnValue', 'reason', '*'],
    name: {
      'ui:autofocus': true,
      'ui:placeholder': 'e.g. Workflow Complete'
    },
    returnValue: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 3 },
      'ui:help': 'Defaults to "success" when empty. Used as given: ${...} templates are not resolved here.'
    },
    reason: {
      'ui:widget': 'textarea'
    }
  },
  tags: ['control', 'end', 'exit'],
  // Rendering configuration
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'led',
        labelPrefix: 'LED',
        colors: {
          body: 0x330000,         // Dark red when off
          bodyHover: 0x550000,
          bodySelected: 0xff0000, // Bright red when selected
          pins: 0x808080,
          pinsConnected: 0xb87333,
          glow: 0xff6666          // Red glow
        },
        features: {
          hasGlow: true,
          pinCount: 2
        },
        dimensions: {
          width: 30,
          height: 30
        }
      },
      animation: {
        selected: {
          glow: true,
          color: 0xff0000,
          duration: 300
        },
        executing: {
          pulse: true,
          color: 0xff0000,
          duration: 1000
        }
      }
    }
  }
};
