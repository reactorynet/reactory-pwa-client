import { StepDefinition, PortType } from '../../../types';

export const CrossInstanceVariableStepDefinition: StepDefinition = {
  id: 'cross_instance_variable',
  name: 'Persistent Variable',
  category: 'logic',
  description: 'Set, get or delete a variable that outlives a single workflow run',
  icon: 'storage',
  color: '#5d4037',
  inputPorts: [
    {
      name: 'previous',
      type: PortType.CONTROL_INPUT,
      dataType: 'any',
      description: 'Previous step in workflow'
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
      name: 'value',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: '{ key, value, scope, action, exists }'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Persistent Variable'
      },
      action: {
        type: 'string',
        title: 'Action',
        enum: ['set', 'get', 'delete']
      },
      scope: {
        type: 'string',
        title: 'Scope',
        enum: ['workflow', 'global']
      },
      key: {
        type: 'string',
        title: 'Variable Key'
      },
      source: {
        type: 'string',
        title: 'Source',
        enum: ['literal', 'step_output', 'input', 'env'],
        default: 'literal'
      },
      value: {
        title: 'Value'
      },
      sourcePath: {
        type: 'string',
        title: 'Source Path'
      }
    },
    required: ['name', 'action', 'scope', 'key']
  },
  defaultProperties: {
    name: 'Persistent Variable',
    action: 'get',
    scope: 'workflow'
  },
  uiSchema: {
    'ui:order': ['name', 'action', 'scope', 'key', 'source', 'value', 'sourcePath', '*'],
    action: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'get', value: 'get', label: 'Get' },
          { key: 'set', value: 'set', label: 'Set' },
          { key: 'delete', value: 'delete', label: 'Delete' }
        ]
      },
      'ui:help': 'Get also copies the value into the workflow variable of the same name.'
    },
    scope: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'workflow', value: 'workflow', label: 'This workflow (every run of it)' },
          { key: 'global', value: 'global', label: 'Global (every workflow)' }
        ]
      }
    },
    key: {
      'ui:placeholder': 'last_processed_date',
      'ui:help': 'Supports ${...} templates.'
    },
    source: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'literal', value: 'literal', label: 'Literal' },
          { key: 'step_output', value: 'step_output', label: 'Step Output' },
          { key: 'input', value: 'input', label: 'Workflow Input' },
          { key: 'env', value: 'env', label: 'Environment' }
        ]
      },
      'ui:help': 'Where set reads its value from. Ignored by get and delete.'
    },
    value: {
      'ui:field': 'JsonValueField',
      'ui:options': { rows: 3 },
      'ui:help': 'Used when action is set and source is literal. Any JSON value; strings may use ${...} templates.'
    },
    sourcePath: {
      'ui:placeholder': 'runTransformation.outputs.next_watermark',
      'ui:help': 'Required when source is not literal. A dot path from that source, for example fetchUser.outputs.id for a step output.'
    }
  },
  tags: ['logic', 'variable', 'state', 'persistent'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'PVAR',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x5d4037,
          pins: 0x808080,
          pinsConnected: 0xb87333
        },
        dimensions: {
          width: 110,
          height: 70
        }
      }
    }
  }
};
