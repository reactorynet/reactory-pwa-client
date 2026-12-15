import { StepDefinition, PortType } from '../../../types';

export const DataTransformStepDefinition: StepDefinition = {
  id: 'data_transformation',
  name: 'Data Transform',
  category: 'logic',
  description: 'Transform data with filter, map, sort, group, aggregate and other operations',
  icon: 'transform',
  color: '#ff7043',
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
      description: 'Input data to transform'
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
      description: 'Transformed data'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Data Transform'
      },
      input: {
        type: 'string',
        title: 'Input',
        description: 'The data to transform, usually a ${...} reference.'
      },
      outputVariable: {
        type: 'string',
        title: 'Output Variable',
        description: 'Workflow variable that receives the final result.'
      },
      transformations: {
        type: 'array',
        title: 'Transformations',
        items: {
          type: 'object',
          properties: {
            type: {
              type: 'string',
              title: 'Type',
              enum: ['filter', 'map', 'sort', 'group', 'aggregate', 'merge', 'extract', 'custom']
            },
            source: {
              type: 'string',
              title: 'Source'
            },
            target: {
              type: 'string',
              title: 'Target Variable'
            },
            config: {
              title: 'Config'
            }
          },
          required: ['type']
        }
      }
    },
    required: ['name']
  },
  configItemAliases: {
    transformations: { type: ['type', 'operation'] }
  },
  defaultProperties: {
    name: 'Data Transform',
    transformations: []
  },
  uiSchema: {
    'ui:order': ['name', 'input', 'outputVariable', 'transformations', '*'],
    input: {
      'ui:placeholder': '${input.rows}',
      'ui:help': 'Required unless every transformation has its own source. A whole-value reference such as ${input.rows} keeps its type.'
    },
    outputVariable: {
      'ui:help': 'Optional. The result is always available as the output port.'
    },
    transformations: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        layout: 'list',
        addLabel: 'Add transformation',
        emptyText: 'No transformations yet.',
        columns: [
          {
            field: 'type',
            title: 'Type',
            widget: 'select',
            options: [
              { value: 'filter', label: 'Filter' },
              { value: 'map', label: 'Map' },
              { value: 'sort', label: 'Sort' },
              { value: 'group', label: 'Group' },
              { value: 'aggregate', label: 'Aggregate' },
              { value: 'merge', label: 'Merge' },
              { value: 'extract', label: 'Extract' },
              { value: 'custom', label: 'Custom' }
            ]
          },
          {
            field: 'source',
            title: 'Source',
            widget: 'text',
            placeholder: '${input.rows}',
            helperText: 'Optional. Replaces the running data for this transformation.'
          },
          {
            field: 'target',
            title: 'Target Variable',
            widget: 'text',
            helperText: 'Optional. Stores this transformation result in a workflow variable.'
          },
          {
            field: 'config',
            title: 'Config',
            widget: 'json',
            fullWidth: true,
            helperText: 'Filter: {"field", "operator", "value"} or {"condition": "age > 18"}. Map: {"fields": {"newName": "path"}}. Sort: {"field", "order": "asc|desc"}. Group: {"field"}. Aggregate: {"operations": {"total": {"type": "sum", "field": "amount"}}} with count, sum, avg, min or max. Merge: {"with": "${...}", "on": "id"}. Extract: {"path"} or {"fields": []}. Custom: {"function": "unique|flatten", "args": []}.'
          }
        ]
      },
      'ui:help': 'Applied in order. Each receives the previous result.'
    }
  },
  tags: ['logic', 'transform', 'data', 'map', 'filter'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'XFM',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0xff7043,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 6
        },
        dimensions: {
          width: 100,
          height: 70
        }
      }
    }
  }
};
