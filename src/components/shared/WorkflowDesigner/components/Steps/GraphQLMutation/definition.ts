import { StepDefinition, PortType } from '../../../types';

export const GraphQLMutationStepDefinition: StepDefinition = {
  id: 'graphql_mutate',
  name: 'GraphQL Mutation',
  category: 'integration',
  description: 'Execute a GraphQL mutation',
  icon: 'schema',
  color: '#e10098',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'data', type: PortType.OUTPUT, dataType: 'any', description: 'Mutation data' },
    { name: 'errors', type: PortType.OUTPUT, dataType: 'any', description: 'GraphQL errors' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Step Name'
      },
      mutation: {
        type: 'string',
        title: 'Mutation'
      },
      variables: {
        type: 'object',
        title: 'Variables'
      },
      operationName: {
        type: 'string',
        title: 'Operation Name'
      }
    },
    required: ['name', 'mutation']
  },
  defaultProperties: { name: 'GraphQL Mutation' },
  configAliases: {
    mutation: ['mutation', 'query']
  },
  uiSchema: {
    'ui:order': ['name', 'mutation', 'variables', 'operationName', '*'],
    mutation: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'graphql' },
      'ui:help': 'Must start with "mutation".'
    },
    variables: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'Variables passed with the mutation, as a JSON object.'
    },
    operationName: {
      'ui:help': 'Which operation to run when the document defines several.'
    }
  },
  tags: ['integration', 'graphql', 'mutation'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'GQLM',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0xe10098, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { hasNotch: true, pinCount: 4 },
        dimensions: { width: 120, height: 80 },
      },
    },
  },
};
