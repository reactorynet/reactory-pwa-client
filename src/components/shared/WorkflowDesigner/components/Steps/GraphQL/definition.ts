import { StepDefinition, PortType } from '../../../types';

export const GraphQLStepDefinition: StepDefinition = {
  id: 'graphql',
  name: 'GraphQL',
  category: 'integration',
  description: 'Execute GraphQL query or mutation',
  icon: 'api',
  color: '#e535ab',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'variables',
      type: PortType.INPUT,
      dataType: 'object',
      description: 'Variables for the GraphQL query'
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
      name: 'data',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Response data from GraphQL'
    },
    {
      name: 'error',
      type: PortType.OUTPUT,
      dataType: 'error',
      description: 'Error if query fails'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name'
      },
      query: {
        type: 'string',
        title: 'Query'
      },
      variables: {
        type: 'object',
        title: 'Variables'
      },
      endpoint: {
        type: 'string',
        title: 'Endpoint'
      },
      headers: {
        type: 'object',
        title: 'Headers',
        additionalProperties: { type: 'string' }
      },
      operationType: {
        type: 'string',
        title: 'Operation Type',
        enum: ['query', 'mutation']
      }
    },
    required: ['name', 'query']
  },
  defaultProperties: {
    name: 'GraphQL'
  },
  uiSchema: {
    'ui:order': ['name', 'query', 'variables', 'endpoint', 'headers', 'operationType', '*'],
    query: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'graphql' },
      'ui:help': 'A GraphQL query or mutation. ${...} expressions are resolved before it is sent.'
    },
    variables: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'Variables passed with the operation, as a JSON object.'
    },
    endpoint: {
      'ui:placeholder': 'https://example.com/graphql',
      'ui:help': 'Leave blank to call this server.'
    },
    headers: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Header',
        valueTitle: 'Value',
        keyPlaceholder: 'Authorization',
        valuePlaceholder: 'Bearer ${secrets.token}',
        addLabel: 'Add header',
        emptyText: 'No extra headers.'
      }
    },
    operationType: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'query', value: 'query', label: 'Query' },
          { key: 'mutation', value: 'mutation', label: 'Mutation' }
        ]
      }
    }
  },
  tags: ['integration', 'graphql', 'api', 'query'],
  // Rendering configuration
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'API',
        colors: {
          body: 0x1a1a1a,         // Black IC chip
          bodyHover: 0x2a2a2a,
          bodySelected: 0xe535ab, // GraphQL pink
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        features: {
          hasNotch: true,
          pinCount: 8  // 2 inputs + 3 outputs + 3 extras
        },
        dimensions: {
          width: 120,
          height: 80
        }
      },
      animation: {
        hover: {
          scale: 1.02,
          duration: 200
        },
        executing: {
          pulse: true,
          color: 0xe535ab,
          duration: 800
        }
      }
    },
    // SVG fallback configuration
    svg: {
      type: 'svg',
      paths: [
        {
          d: 'M0,0 L120,0 L120,80 L0,80 Z',
          fill: '#1a1a1a',
          stroke: '#e535ab',
          strokeWidth: 2
        }
      ]
    }
  }
};
