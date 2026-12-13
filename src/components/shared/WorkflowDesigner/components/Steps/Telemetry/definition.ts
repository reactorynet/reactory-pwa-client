import { StepDefinition, PortType } from '../../../types';

export const TelemetryStepDefinition: StepDefinition = {
  id: 'telemetry',
  name: 'Telemetry',
  category: 'observability',
  description: 'Record metrics, traces, and logs',
  icon: 'analytics',
  color: '#607d8b',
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
      description: 'Data to record'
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
      name: 'recorded',
      type: PortType.OUTPUT,
      dataType: 'boolean',
      description: 'Whether telemetry was recorded successfully'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Telemetry'
      },
      metricName: {
        type: 'string',
        title: 'Metric Name'
      },
      metricType: {
        type: 'string',
        title: 'Metric Type',
        enum: ['counter', 'histogram', 'gauge'],
        default: 'counter'
      },
      value: {
        type: 'number',
        title: 'Value',
        default: 1
      },
      labels: {
        type: 'object',
        title: 'Labels',
        additionalProperties: { type: 'string' }
      },
      description: {
        type: 'string',
        title: 'Description'
      }
    },
    required: ['name', 'metricName']
  },
  defaultProperties: {
    name: 'Telemetry',
    metricName: ''
  },
  uiSchema: {
    'ui:order': ['name', 'metricName', 'metricType', 'value', 'labels', 'description', '*'],
    metricName: {
      'ui:placeholder': 'workflow_orders_processed',
      'ui:help': 'Required. ${...} expressions are resolved.'
    },
    metricType: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'counter', value: 'counter', label: 'Counter', icon: 'add_circle' },
          { key: 'histogram', value: 'histogram', label: 'Histogram', icon: 'bar_chart' },
          { key: 'gauge', value: 'gauge', label: 'Gauge', icon: 'speed' }
        ]
      }
    },
    value: {
      'ui:help': 'A number. ${...} expressions are not resolved here.'
    },
    labels: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Label',
        valueTitle: 'Value',
        valuePlaceholder: '${input.region}',
        addLabel: 'Add label',
        emptyText: 'No labels.'
      },
      'ui:help': 'Label values may use ${...}. Keep the number of distinct values small.'
    }
  },
  tags: ['observability', 'telemetry', 'metrics', 'tracing', 'logging'],
  // Rendering configuration
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'sevenSegment',
        labelPrefix: 'DSP',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x607d8b, // Blue gray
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
      },
      animation: {
        idle: {
          pulse: true,
          speed: 2
        },
        executing: {
          pulse: true,
          color: 0x607d8b,
          duration: 1200
        }
      },
      // Custom material with shader for data visualization effect
      material: {
        type: 'shader',
        shader: {
          uniforms: {
            time: { type: 'float', value: 0 },
            color: { type: 'vec3', value: [0.376, 0.49, 0.545] }
          }
        }
      }
    }
  }
};
