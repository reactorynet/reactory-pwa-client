import { StepDefinition, PortType } from '../../../types';

export const TodoStepDefinition: StepDefinition = {
  id: 'todo',
  name: 'Todo',
  category: 'action',
  description: 'Create, update, list or fetch todo items',
  icon: 'checklist',
  color: '#26a69a',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'todo', type: PortType.OUTPUT, dataType: 'object', description: 'The resulting todo item(s)' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name',
        default: 'Todo'
      },
      action: {
        type: 'string',
        title: 'Action',
        enum: ['create', 'update', 'list', 'get']
      },
      listId: {
        type: 'string',
        title: 'List ID'
      },
      itemName: {
        type: 'string',
        title: 'Todo item name'
      },
      todoId: {
        type: 'string',
        title: 'Todo ID'
      },
      title: {
        type: 'string',
        title: 'Title'
      },
      description: {
        type: 'string',
        title: 'Description'
      },
      status: {
        type: 'string',
        title: 'Status',
        enum: ['pending', 'in_progress', 'completed', 'failed', 'cancelled']
      },
      assignee: {
        type: 'string',
        title: 'Assignee'
      }
    },
    required: ['name', 'action', 'listId']
  },
  defaultProperties: { name: 'Todo', action: 'create', listId: '' },
  configAliases: {
    itemName: ['name']
  },
  uiSchema: {
    'ui:order': ['name', 'action', 'listId', 'itemName', 'todoId', 'title', 'description', 'status', 'assignee', '*'],
    action: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'create', value: 'create', label: 'Create', icon: 'add' },
          { key: 'update', value: 'update', label: 'Update', icon: 'edit' },
          { key: 'list', value: 'list', label: 'List', icon: 'list' },
          { key: 'get', value: 'get', label: 'Get', icon: 'search' }
        ]
      }
    },
    listId: {
      'ui:help': 'The todo list to act on. ${...} expressions are resolved.'
    },
    itemName: {
      'ui:help': 'Create only: the item name. A title or an item name is required. ${...} works.'
    },
    todoId: {
      'ui:help': 'Update and get: the item id or item name. ${...} works.'
    },
    title: {
      'ui:help': 'Create and update. ${...} works.'
    },
    description: {
      'ui:widget': 'textarea',
      'ui:options': { rows: 3 },
      'ui:help': 'Create and update. ${...} works.'
    },
    status: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'pending', value: 'pending', label: 'Pending', icon: 'schedule' },
          { key: 'in_progress', value: 'in_progress', label: 'In progress', icon: 'play_arrow' },
          { key: 'completed', value: 'completed', label: 'Completed', icon: 'check_circle' },
          { key: 'failed', value: 'failed', label: 'Failed', icon: 'error' },
          { key: 'cancelled', value: 'cancelled', label: 'Cancelled', icon: 'cancel' }
        ]
      },
      'ui:help': 'Create and update. New items default to pending when empty.'
    },
    assignee: {
      'ui:help': 'Create and update. ${...} works.'
    }
  },
  tags: ['action', 'todo', 'task', 'checklist'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'dipSwitch',
        labelPrefix: 'TODO',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0x26a69a, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { pinCount: 3 },
        dimensions: { width: 110, height: 70 },
      },
    },
  },
};
