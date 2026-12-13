import { StepDefinition, PortType } from '../../../types';

export const GRPCStepDefinition: StepDefinition = {
  id: 'grpc',
  name: 'gRPC',
  category: 'integration',
  description: 'Execute gRPC service call',
  icon: 'sync_alt',
  color: '#00897b',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'request',
      type: PortType.INPUT,
      dataType: 'object',
      description: 'Request message data'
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
      name: 'response',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Response from gRPC service'
    },
    {
      name: 'error',
      type: PortType.OUTPUT,
      dataType: 'error',
      description: 'Error if call fails'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name'
      },
      service: {
        type: 'string',
        title: 'Service'
      },
      method: {
        type: 'string',
        title: 'Method'
      },
      payload: {
        type: 'object',
        title: 'Payload'
      },
      metadata: {
        type: 'object',
        title: 'Metadata',
        additionalProperties: { type: 'string' }
      },
      deadline: {
        type: 'number',
        title: 'Deadline (ms)',
        minimum: 0
      }
    },
    required: ['name', 'service', 'method']
  },
  defaultProperties: {
    name: 'gRPC Call'
  },
  uiSchema: {
    'ui:order': ['name', 'service', 'method', 'payload', 'metadata', 'deadline', '*'],
    service: {
      'ui:help': 'The gRPC service to call.'
    },
    method: {
      'ui:help': 'The method to call on the service.'
    },
    payload: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'The request message, as a JSON object.'
    },
    metadata: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Key',
        valueTitle: 'Value',
        addLabel: 'Add metadata',
        emptyText: 'No metadata.'
      }
    },
    deadline: {
      'ui:help': 'Call deadline in milliseconds.'
    }
  },
  tags: ['integration', 'grpc', 'rpc', 'microservices'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'RPC',
        colors: {
          bodySelected: 0x00897b,
        }
      }
    }
  }
};
