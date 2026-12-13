import { StepDefinition, PortType } from '../../../types';

export const UserActivityStepDefinition: StepDefinition = {
  id: 'user_activity',
  name: 'User Activity',
  category: 'interaction',
  description: 'Wait for user interaction or approval',
  icon: 'person',
  color: '#ff5722',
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
      description: 'Data to present to user'
    }
  ],
  outputPorts: [
    {
      name: 'approved',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Path when user approves'
    },
    {
      name: 'rejected',
      type: PortType.CONTROL_OUTPUT,
      dataType: 'any',
      description: 'Path when user rejects'
    },
    {
      name: 'response',
      type: PortType.OUTPUT,
      dataType: 'any',
      description: 'User response data'
    }
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'User Activity'
      },
      activityType: {
        type: 'string',
        title: 'Activity Type',
        enum: ['approval', 'input', 'review', 'acknowledgement'],
        default: 'input'
      },
      assignee: {
        type: 'string',
        title: 'Assignee'
      },
      message: {
        type: 'string',
        title: 'Message'
      },
      fqn: {
        type: 'string',
        title: 'Component FQN'
      },
      formSchemaId: {
        type: 'string',
        title: 'Form Schema ID'
      },
      props: {
        type: 'object',
        title: 'Component Props',
        additionalProperties: {}
      },
      propsMap: {
        type: 'object',
        title: 'Props From Context',
        additionalProperties: { type: 'string' }
      },
      timeout: {
        type: 'number',
        title: 'Timeout (ms)',
        minimum: 0
      }
    },
    required: ['name']
  },
  defaultProperties: {
    name: 'User Activity',
    activityType: 'input'
  },
  uiSchema: {
    'ui:order': ['name', 'activityType', 'assignee', 'message', 'fqn', 'formSchemaId', 'props', 'propsMap', 'timeout', '*'],
    activityType: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'approval', value: 'approval', label: 'Approval', icon: 'check_circle' },
          { key: 'input', value: 'input', label: 'Input', icon: 'edit' },
          { key: 'review', value: 'review', label: 'Review', icon: 'rate_review' },
          { key: 'acknowledgement', value: 'acknowledgement', label: 'Acknowledgement', icon: 'thumb_up' }
        ]
      }
    },
    assignee: {
      'ui:placeholder': 'user id or email',
      'ui:help': 'A user id or email. Leave empty to assign the task to the user who started the workflow.'
    },
    message: {
      'ui:widget': 'textarea',
      'ui:options': { rows: 3 },
      'ui:help': 'Becomes the task title. ${...} expressions are resolved.'
    },
    fqn: {
      'ui:placeholder': 'namespace.Component@1.0.0',
      'ui:help': 'The component rendered for the task.'
    },
    formSchemaId: {
      'ui:help': 'A Reactory form schema to present to the user.'
    },
    props: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Prop',
        valueTitle: 'Value',
        addLabel: 'Add prop',
        emptyText: 'No static props.'
      },
      'ui:help': 'Static props passed to the component. Values may be JSON.'
    },
    propsMap: {
      'ui:widget': 'EditableTableWidget',
      'ui:options': {
        keyTitle: 'Prop',
        valueTitle: 'Context path',
        valuePlaceholder: 'input.orderId',
        addLabel: 'Add mapping',
        emptyText: 'No mappings.'
      },
      'ui:help': 'Fills a prop from a workflow context path.'
    },
    timeout: {
      'ui:help': 'Milliseconds before the task times out. Leave empty for no timeout.'
    }
  },
  tags: ['interaction', 'user', 'approval', 'manual', 'activity'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'dipSwitch',
        labelPrefix: 'SW',
      }
    }
  }
};
