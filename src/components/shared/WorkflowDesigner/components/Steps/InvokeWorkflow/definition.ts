import { StepDefinition, PortType } from '../../../types';

export const InvokeWorkflowStepDefinition: StepDefinition = {
  id: 'invoke_workflow',
  name: 'Invoke Workflow',
  category: 'flow',
  description: 'Start (and optionally await) another workflow — workflow composition',
  icon: 'account_tree',
  color: '#00897b',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
    { name: 'input', type: PortType.INPUT, dataType: 'object', description: 'Input payload passed to the child workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'instanceId', type: PortType.OUTPUT, dataType: 'string', description: 'The child workflow instance id' },
    { name: 'result', type: PortType.OUTPUT, dataType: 'any', description: "The child workflow's result data (when awaited)" },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name'
      },
      workflowId: {
        type: 'string',
        title: 'Workflow'
      },
      workflowNameSpace: {
        type: 'string',
        title: 'Namespace'
      },
      workflowName: {
        type: 'string',
        title: 'Workflow Name'
      },
      workflowVersion: {
        type: 'string',
        title: 'Version'
      },
      input: {
        type: 'object',
        title: 'Input',
        additionalProperties: {}
      },
      waitForCompletion: {
        type: 'boolean',
        title: 'Wait for completion'
      },
      timeout: {
        type: 'number',
        title: 'Timeout (ms)',
        minimum: 0
      },
      pollInterval: {
        type: 'number',
        title: 'Poll interval (ms)',
        minimum: 0
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'Invoke Workflow'
  },
  uiSchema: {
    'ui:order': ['name', 'workflowId', 'workflowNameSpace', 'workflowName', 'workflowVersion', 'input', 'waitForCompletion', 'timeout', 'pollInterval', '*'],
    workflowId: {
      'ui:placeholder': 'core.ProcessOrder@1.0.0',
      'ui:help': 'As namespace.Name@version. Set this, or both Namespace and Workflow Name below.'
    },
    workflowNameSpace: {
      'ui:help': 'Used with Workflow Name when Workflow is empty.'
    },
    workflowName: {
      'ui:help': 'Used with Namespace when Workflow is empty.'
    },
    workflowVersion: {
      'ui:placeholder': '1.0.0',
      'ui:help': 'Blank uses 1.0.0.'
    },
    input: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Input',
        valueTitle: 'Value',
        valuePlaceholder: '${input.orderId}',
        addLabel: 'Add input',
        emptyText: 'No input.'
      },
      'ui:help': 'Passed to the child workflow as its input. Values may be ${...} expressions or JSON.'
    },
    waitForCompletion: {
      'ui:help': 'Block until the child workflow ends. A workflow cannot wait for itself.'
    },
    timeout: {
      'ui:help': 'Longest wait in milliseconds when waiting for completion. Blank uses 300000.'
    },
    pollInterval: {
      'ui:help': 'How often to check the child in milliseconds when waiting. Blank uses 1000.'
    }
  },
  tags: ['flow control', 'composition', 'workflow', 'invoke', 'orchestration'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'WF',
        colors: {
          body: 0x1a1a1a,
          bodyHover: 0x2a2a2a,
          bodySelected: 0x00897b,
          pins: 0x808080,
          pinsConnected: 0xb87333,
        },
        features: { pinCount: 3 },
        dimensions: { width: 110, height: 70 },
      },
    },
  },
};
