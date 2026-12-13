import { StepDefinition, PortType } from '../../../types';

export const MSSQLStepDefinition: StepDefinition = {
  id: 'mssql',
  name: 'MS SQL Server Query',
  category: 'integration',
  description: 'Execute a parameterised SQL query against MS SQL Server',
  icon: 'table_chart',
  color: '#a91d22',
  inputPorts: [
    { name: 'previous', type: PortType.CONTROL_INPUT, dataType: 'any', description: 'Previous step in workflow' },
  ],
  outputPorts: [
    { name: 'next', type: PortType.CONTROL_OUTPUT, dataType: 'any', description: 'Next step in workflow' },
    { name: 'rows', type: PortType.OUTPUT, dataType: 'any', description: 'Result rows' },
    { name: 'rowCount', type: PortType.OUTPUT, dataType: 'number', description: 'Number of affected rows' },
  ],
  propertySchema: {
    type: 'object',
    properties: {
      name: { type: 'string', title: 'Step Name', default: 'MS SQL Server Query' },
      sql: { type: 'string', title: 'SQL' },
      parameters: { type: 'array', title: 'Parameters', items: {} },
      connectionId: { type: 'string', title: 'Connection Id' },
      connection: { type: 'object', title: 'Connection' },
      connectionString: { type: 'string', title: 'Connection String' },
    },
    required: ['name', 'sql'],
  },
  defaultProperties: { name: 'MS SQL Server Query' },
  uiSchema: {
    'ui:order': ['name', 'sql', 'parameters', 'connectionId', 'connection', 'connectionString', '*'],
    sql: {
      'ui:widget': 'RichEditorWidget',
      'ui:options': { format: 'sql', rows: 6 },
      'ui:help': 'Use @p0, @p1 and so on placeholders for values, bound from Parameters. Supports ${...} templates.',
    },
    parameters: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 3 },
      'ui:help': 'A JSON array of values bound to the placeholders in order, for example ["active", 10]. Strings may use ${...} templates.',
    },
    connectionId: { 'ui:help': 'Named connection. Leave empty to use the service default.' },
    connection: {
      'ui:widget': 'JsonEditorWidget',
      'ui:options': { rows: 6 },
      'ui:help': 'Explicit connection: {"host", "port", "user", "password", "database"}. Values may use ${...} templates.',
    },
    connectionString: { 'ui:help': 'Connection URL. Supports ${...} templates.' },
  },
  tags: ['integration', 'mssql', 'sqlserver', 'sql', 'database'],
  rendering: {
    webgl: {
      type: 'webgl',
      theme: 'circuit',
      circuit: {
        elementType: 'icChip',
        labelPrefix: 'MSSQL',
        colors: { body: 0x1a1a1a, bodyHover: 0x2a2a2a, bodySelected: 0xa91d22, pins: 0x808080, pinsConnected: 0xb87333 },
        features: { hasNotch: true, pinCount: 4 },
        dimensions: { width: 120, height: 80 },
      },
    },
  },
};
