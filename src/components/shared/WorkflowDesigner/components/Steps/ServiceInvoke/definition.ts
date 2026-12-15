import { StepDefinition, PortType } from '../../../types';

export const ServiceInvokeStepDefinition: StepDefinition = {
  id: 'service_invoke',
  name: 'Service Invoke',
  category: 'integration',
  description: 'Invoke a registered Reactory service',
  icon: 'settings_applications',
  color: '#5e35b1',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
    },
    {
      name: 'params',
      type: PortType.INPUT,
      dataType: 'any',
      description: 'Parameters for service method'
    },
    {
      name: 'context',
      type: PortType.INPUT,
      dataType: 'object',
      description: 'Execution context'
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
      name: 'result',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'Service method result'
    },
    {
      name: 'error',
      type: PortType.OUTPUT,
      dataType: 'error',
      description: 'Error if invocation fails'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Service Invoke'
      },
      service: {
        type: 'string',
        title: 'Service'
      },
      method: {
        type: 'string',
        title: 'Method'
      },
      params: {
        type: 'object',
        title: 'Parameters',
        description: 'Passed to the method as one object. Values may be ${...} expressions or JSON.',
        additionalProperties: {}
      }
    },
    required: ['name', 'service', 'method']
  },
  defaultProperties: {
    name: 'Service Invoke'
  },
  configAliases: {
    service: ['service', 'serviceId'],
    params: ['params', 'arguments', 'args']
  },
  uiSchema: {
    'ui:order': ['name', 'service', 'method', 'params', '*'],
    service: {
      'ui:placeholder': 'core.UserService@1.0.0',
      'ui:help': 'The registered service, as namespace.Name@version.'
    },
    method: {
      'ui:placeholder': 'getUserById',
      'ui:help': 'The method to call on the service.'
    },
    params: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Parameter',
        valueTitle: 'Value',
        valuePlaceholder: '${input.userId}',
        addLabel: 'Add parameter',
        emptyText: 'No parameters.'
      }
    }
  },
  tags: ['integration', 'service', 'invoke', 'reactory'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'SVC',
        colors: {
          bodySelected: 0x5e35b1,
        }
      }
    }
  }
};
