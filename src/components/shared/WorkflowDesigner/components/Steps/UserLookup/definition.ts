import { StepDefinition, PortType } from '../../../types';

export const UserLookupStepDefinition: StepDefinition = {
  id: 'user_lookup',
  name: 'User Lookup',
  category: 'integration',
  description: 'Look up a Reactory user by email, id or username',
  icon: 'person_search',
  color: '#8d6e63',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'user', type: PortType.OUTPUT, dataType: 'object', description: 'The resolved user' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: { type: 'string', title: 'Step Name', default: 'User Lookup' },
      id: { type: 'string', title: 'Id' },
      email: { type: 'string', title: 'Email' },
      username: { type: 'string', title: 'Username' },
    },
    required: ['name'],
  },
  defaultProperties: { name: 'User Lookup' },
  uiSchema: {
    'ui:order': ['name', 'id', 'email', 'username', '*'],
    id: { 'ui:help': 'At least one of id, email or username is required. When several are set, id wins, then email, then username. Supports ${...} templates.' },
    email: { 'ui:help': 'Used when id is empty. Supports ${...} templates.' },
    username: { 'ui:help': 'Used when id and email are empty. Supports ${...} templates.' },
  },
  tags: ['integration', 'user', 'lookup', 'identity'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'USER',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0x8d6e63, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { hasNotch: true, pinCount: 3 },
        dimensions: { width: 120, height: 80 },
      },
    },
  },
};
