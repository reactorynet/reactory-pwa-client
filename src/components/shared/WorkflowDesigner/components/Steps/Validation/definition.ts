import { StepDefinition, PortType } from '../../../types';

export const ValidationStepDefinition: StepDefinition = {
  id: 'validation',
  name: 'Validation',
  category: 'logic',
  description: 'Validate data against a set of rules',
  icon: 'rule',
  color: '#ef6c00',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'data',
      type: PortType.INPUT,
      dataType: 'any',
      description: 'Data to validate'
    }
  ],
  outputPorts: [
    {
      name: 'valid',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Path when validation passes'
    },
    {
      name: 'invalid',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Path when validation fails'
    },
    {
      name: 'errors',
      type: PortType.OUTPUT,
      dataType: 'array',
      description: 'Validation error details'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Validation'
      },
      rules: {
        type: 'array',
        title: 'Validation Rules',
        description: 'Checked in order. Each rule tests one value, usually a ${...} expression.',
        items: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              title: 'Rule',
              enum: ['required', 'type', 'pattern', 'range', 'custom']
            },
            field: {
              type: 'string',
              title: 'Value to check'
            },
            value: {
              title: 'Expected'
            },
            message: {
              type: 'string',
              title: 'Error message'
            }
          },
          required: ['type', 'field']
        }
      },
      stopOnFirstError: {
        type: 'boolean',
        title: 'Stop on first error',
        default: false
      },
      failOnError: {
        type: 'boolean',
        title: 'Fail the step when a rule fails',
        default: true
      },
      data: {
        title: 'Data',
        description: 'The value checked by a JSON schema. Rules check their own values.'
      },
      schema: {
        type: 'object',
        title: 'JSON Schema',
        description: 'Optional JSON schema that Data must satisfy.'
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Validation',
    rules: [],
    stopOnFirstError: false
  },
  uiSchema: {
    'ui:order': ['name', 'rules', 'stopOnFirstError', 'failOnError', 'data', 'schema', '*'],
    rules: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        layout: 'list',
        addLabel: 'Add rule',
        emptyText: 'No rules yet.',
        columns: [
          {
            field: 'type',
            title: 'Rule',
            widget: 'select',
            options: [
              { value: 'required', label: 'Required' },
              { value: 'type', label: 'Type' },
              { value: 'pattern', label: 'Pattern' },
              { value: 'range', label: 'Range' },
              { value: 'custom', label: 'Custom (not evaluated yet)' }
            ]
          },
          {
            field: 'field',
            title: 'Value to check',
            widget: 'text',
            placeholder: '${input.user.email}'
          },
          {
            field: 'value',
            title: 'Expected',
            widget: 'json',
            fullWidth: true,
            visibleWhen: { field: 'type', in: ['type', 'pattern', 'range'] },
            helperText: 'Pattern: a regular expression. Type: string, number, boolean, array or object. Range: {"min": 1, "max": 10}.'
          },
          {
            field: 'message',
            title: 'Error message',
            widget: 'text',
            fullWidth: true
          }
        ]
      }
    },
    data: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 3 }
    },
    schema: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 }
    }
  },
  tags: ['logic', 'validation', 'check', 'rules'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'transistor',
        labelPrefix: 'VAL',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0xef6c00,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        dimensions: {
          width: 100,
          height: 70
        }
      }
    }
  }
};
