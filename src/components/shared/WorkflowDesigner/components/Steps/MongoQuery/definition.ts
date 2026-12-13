import { StepDefinition, PortType } from '../../../types';

export const MongoQueryStepDefinition: StepDefinition = {
  id: 'mongo_query',
  name: 'MongoDB Query',
  category: 'integration',
  description: 'Query documents from a MongoDB collection',
  icon: 'storage',
  color: '#43a047',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'result', type: PortType.OUTPUT, dataType: 'any', description: 'Query result' },
    { name: 'count', type: PortType.OUTPUT, dataType: 'number', description: 'Document count' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: { type: 'string', title: 'Step Name', default: 'MongoDB Query' },
      connectionId: { type: 'string', title: 'Connection Id', default: 'default' },
      collection: { type: 'string', title: 'Collection' },
      operation: {
        type: 'string',
        title: 'Operation',
        enum: ['find', 'findOne', 'aggregate', 'count'],
        default: 'find',
      },
      filter: { type: 'object', title: 'Filter' },
      projection: { type: 'object', title: 'Projection' },
      sort: { type: 'object', title: 'Sort' },
      limit: { type: 'integer', title: 'Limit', minimum: 0 },
      skip: { type: 'integer', title: 'Skip', minimum: 0 },
      pipeline: { type: 'array', title: 'Pipeline', items: { type: 'object' } },
    },
    required: ['name', 'collection', 'operation'],
  },
  defaultProperties: { name: 'MongoDB Query', connectionId: 'default', operation: 'find' },
  uiSchema: {
    'ui:order': ['name', 'connectionId', 'collection', 'operation', 'filter', 'projection', 'sort', 'limit', 'skip', 'pipeline', '*'],
    connectionId: { 'ui:help': 'Named MongoDB connection. Supports ${...} templates.' },
    collection: { 'ui:help': 'Supports ${...} templates.' },
    operation: {
      'ui:widget': 'SelectWidget',
      'ui:options': {
        selectOptions: [
          { key: 'find', value: 'find', label: 'Find' },
          { key: 'findOne', value: 'findOne', label: 'Find One' },
          { key: 'aggregate', value: 'aggregate', label: 'Aggregate' },
          { key: 'count', value: 'count', label: 'Count' },
        ],
      },
    },
    filter: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'Query filter as JSON. String values may use ${...} templates. Empty matches all documents.',
    },
    projection: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 4 },
      'ui:help': 'Fields to include or exclude, for example {"name": 1}.',
    },
    sort: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 4 },
      'ui:help': 'For example {"createdAt": -1}.',
    },
    limit: { 'ui:help': 'Maximum documents returned. Applies to find. Must not exceed 10000.' },
    skip: { 'ui:help': 'Documents to skip. Applies to find.' },
    pipeline: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 8 },
      'ui:help': 'Aggregation stages as a JSON array. Required for aggregate only.',
    },
  },
  tags: ['integration', 'mongodb', 'database', 'query'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'MDBQ',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0x43a047, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { hasNotch: true, pinCount: 4 },
        dimensions: { width: 120, height: 80 },
      },
    },
  },
};
