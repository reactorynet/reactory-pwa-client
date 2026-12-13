import { ALL_STEP_DEFINITIONS } from '..';
import { StepDefinition } from '../../../types';
import { schemaFieldKeys } from '../conditionalFields';
import { withStepSettings } from '../../Panels/PropertyForm';
import { getDefaultFormState, orderProperties, retrieveSchema } from '@reactory/client-core/components/reactory/form/utils';

jest.mock('@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm', () => ({ ReactoryForm: () => null }));

/**
 * The config keys real workflows use, per step type, gathered from the YAML in
 * the workflow catalog (reactory-data) and the server modules. A form binds a
 * step only if each of these keys has a field, so a renamed or missing field
 * shows up here rather than as an empty form.
 */
const CATALOG_CONFIG_KEYS: Record<string, string[]> = {
  agent_conversation: [
    'attemptDelayMs', 'instructions', 'maxAttempts', 'maxToolIterations', 'message', 'model', 'personaId',
    'promptKey', 'promptMergeStrategy', 'promptVariables', 'provider', 'providerConfig', 'sessionId',
    'toolApprovalMode', 'toolCallId', 'toolName',
  ],
  api_call: ['body', 'expectedStatusCodes', 'headers', 'method', 'response', 'url'],
  cli_command: ['args', 'command', 'cwd', 'env', 'expectedExitCodes', 'failOnError', 'output', 'shell', 'timeout'],
  condition: ['condition', 'elseSteps', 'thenSteps'],
  cross_instance_variable: ['action', 'key', 'scope', 'source', 'sourcePath'],
  custom: ['action', 'method', 'note', 'params', 'service'],
  data_transformation: ['input', 'outputVariable', 'transformations'],
  delay: ['duration', 'message', 'reason'],
  email: ['body', 'subject', 'to'],
  end: ['reason'],
  file_operation: ['content', 'encoding', 'operation', 'options', 'overwrite', 'path'],
  for_each: ['indexVariable', 'itemVariable', 'items', 'maxConcurrency', 'steps'],
  graph_query: ['depth', 'limit', 'nameSpace', 'operation', 'projectName', 'rootId', 'term'],
  graphql_query: ['query', 'variables'],
  invoke_workflow: ['input', 'timeout', 'waitForCompletion', 'workflowId'],
  log: ['data', 'level', 'message'],
  mongo_query: ['collection', 'filter', 'limit', 'operation'],
  parallel: ['branches', 'failFast', 'maxConcurrency'],
  postgres: ['parameters', 'sql'],
  process_conversation: ['conversationId'],
  python_script: ['pythonPath', 'timeout'],
  saga: ['compensate', 'steps'],
  search: ['indexName', 'limit', 'operation', 'query'],
  service_invoke: ['method', 'params', 'service'],
  set_variable: ['action', 'key', 'source', 'sourcePath', 'value'],
  telemetry: ['labels', 'metricName', 'metricType', 'value'],
  temporal_await: ['awaitMode', 'awaitTimeout', 'failOnWorkflowFailure', 'resultPath', 'workflowId'],
  // No workflow uses these yet; listed so that losing their form still fails here.
  temporal_cancel: [],
  temporal_describe: [],
  temporal_query: ['queryType', 'workflowId'],
  temporal_signal: ['args', 'signalName', 'workflowId'],
  temporal_terminate: [],
  temporal_update: [],
  temporal_workflow: [
    'args', 'awaitMode', 'awaitTimeout', 'failOnWorkflowFailure', 'resultPath', 'signalOnStart', 'taskQueue',
    'workflowId', 'workflowType',
  ],
  todo: ['action', 'description', 'listId', 'status', 'title'],
  user_activity: ['activityType', 'assignee', 'fqn', 'message', 'props', 'propsMap', 'timeout'],
  user_lookup: ['email'],
  validation: ['rules', 'stopOnFirstError'],
  wait_event: ['eventKey', 'eventName', 'outputVariable'],
  while: ['condition', 'maxIterations', 'steps'],
};

// Nested steps the designer draws as nodes of their own.
const STRUCTURAL_KEYS = new Set(['thenSteps', 'elseSteps', 'steps', 'branches', 'compensate', 'compensateSteps']);

// Keys real workflows set that the runtime does not read under that name, so a
// field for them would suggest an effect they do not have.
const NOT_READ_BY_RUNTIME: Record<string, string[]> = {
  // ApiCallStep reads response.expectedStatus.
  api_call: ['expectedStatusCodes'],
};

const REGISTERED_WIDGETS = new Set([
  'EditableTableWidget',
  'JsonEditorWidget',
  'RichEditorWidget',
  'SelectWidget',
  'textarea',
  'password',
  'hidden',
]);
const REGISTERED_FIELDS = new Set(['JsonValueField']);

const definitions = ALL_STEP_DEFINITIONS;
const byId = new Map<string, StepDefinition>(definitions.map((definition) => [definition.id, definition]));

const schemaKeys = (definition: StepDefinition): string[] =>
  Object.keys((definition.propertySchema as { properties?: Record<string, unknown> }).properties || {});

/** Every property schema a form can show, those in dependency branches included. */
const allProperties = (schema: unknown): Array<[string, { type?: string }]> => {
  if (!schema || typeof schema !== 'object') return [];
  const node = schema as { properties?: Record<string, { type?: string }>; dependencies?: Record<string, { oneOf?: unknown[] }> };
  return [
    ...Object.entries(node.properties || {}),
    ...Object.values(node.dependencies || {}).flatMap((dependency) => (dependency.oneOf || []).flatMap(allProperties)),
  ];
};

/** Every uiSchema node, nested ones included, with its path. */
const uiNodes = (node: unknown, path: string[] = []): Array<{ path: string; node: Record<string, unknown> }> => {
  if (!node || typeof node !== 'object' || Array.isArray(node)) return [];
  const record = node as Record<string, unknown>;
  return [
    { path: path.join('.') || '(root)', node: record },
    ...Object.entries(record)
      .filter(([key]) => !key.startsWith('ui:'))
      .flatMap(([key, child]) => uiNodes(child, [...path, key])),
  ];
};

describe('step forms bind the config keys real workflows use', () => {
  it.each(Object.entries(CATALOG_CONFIG_KEYS))('%s', (stepType, keys) => {
    const definition = byId.get(stepType);
    expect(definition).toBeDefined();
    const fields = new Set(schemaFieldKeys(definition!.propertySchema));
    const aliased = new Set([
      ...Object.values(definition!.configAliases || {}).flat(),
      ...Object.values(definition!.configFolds || {}).flat(),
    ]);
    const ignored = new Set(NOT_READ_BY_RUNTIME[stepType] || []);
    const freeform = Boolean(definition!.freeformConfigField);

    const unbound = keys.filter((key) =>
      !fields.has(key) && !aliased.has(key) && !STRUCTURAL_KEYS.has(key) && !ignored.has(key) && !freeform);
    expect(unbound).toEqual([]);
  });
});

// What each module step's validateConfig rejects a config without. Fields that
// are needed only together (message or promptKey, script or scriptPath) or only
// for some operations stay optional in the form and are named in their help.
const RUNTIME_REQUIRED_KEYS: Record<string, string[]> = {
  agent_conversation: ['personaId'],
  cross_instance_variable: ['action', 'key', 'scope'],
  graph_query: ['operation'],
  process_conversation: ['conversationId'],
  python_script: [],
  temporal_await: ['workflowId'],
  temporal_cancel: ['workflowId'],
  temporal_describe: ['workflowId'],
  temporal_query: ['queryType', 'workflowId'],
  temporal_signal: ['signalName', 'workflowId'],
  temporal_terminate: ['workflowId'],
  temporal_update: ['updateName', 'workflowId'],
  temporal_workflow: ['workflowId', 'workflowType'],
};

describe('module step forms require what the step itself requires', () => {
  it.each(Object.entries(RUNTIME_REQUIRED_KEYS))('%s', (stepType, keys) => {
    const definition = byId.get(stepType);
    expect(definition).toBeDefined();
    const required = ((definition!.propertySchema as { required?: string[] }).required || [])
      .filter((key) => key !== 'name');
    expect([...required].sort()).toEqual(keys);
  });
});

describe('step definitions', () => {
  it.each(definitions.map((definition) => [definition.id, definition] as const))(
    '%s only uses registered widgets and fields',
    (_id, definition) => {
      const unknown = [definition.uiSchema, definition.inputsUiSchema]
        .flatMap((uiSchema) => uiNodes(uiSchema))
        .flatMap(({ path, node }) => {
          const problems: string[] = [];
          const widget = node['ui:widget'];
          const field = node['ui:field'];
          if (typeof widget === 'string' && !REGISTERED_WIDGETS.has(widget)) problems.push(`${path}: widget ${widget}`);
          if (typeof field === 'string' && !REGISTERED_FIELDS.has(field)) problems.push(`${path}: field ${field}`);
          return problems;
        });
      expect(unknown).toEqual([]);
    },
  );

  it.each(definitions.map((definition) => [definition.id, definition] as const))(
    '%s never edits an object or array as rich text',
    (_id, definition) => {
      const uiSchema = (definition.uiSchema || {}) as Record<string, Record<string, unknown> | undefined>;
      const richTextObjects = allProperties(definition.propertySchema)
        .filter(([key, property]) =>
          (property.type === 'object' || property.type === 'array') && uiSchema[key]?.['ui:widget'] === 'RichEditorWidget')
        .map(([key]) => key);
      expect(richTextObjects).toEqual([]);
    },
  );

  it.each(definitions.map((definition) => [definition.id, definition] as const))(
    '%s lists every field it orders',
    (_id, definition) => {
      const order = (definition.uiSchema as { 'ui:order'?: string[] } | undefined)?.['ui:order'];
      if (!order) return;
      const fields = new Set(schemaKeys(definition));
      expect(order.filter((key) => key !== '*' && !fields.has(key))).toEqual([]);
    },
  );

  it.each(definitions.map((definition) => [definition.id, definition] as const))(
    '%s names only config keys it has as aliases',
    (_id, definition) => {
      const fields = new Set(schemaFieldKeys(definition.propertySchema));
      Object.keys({ ...definition.configAliases, ...definition.configFolds, ...definition.configItemAliases })
        .forEach((field) => expect(fields.has(field)).toBe(true));
    },
  );
});

// The fields each operation shows, after the ones every operation shows, as
// the designer's form engine resolves and orders them.
const FIELDS_BY_VALUE: Record<string, Array<[Record<string, string>, string[]]>> = {
  search: [
    [{ operation: 'search' }, ['query', 'fields', 'filters', 'sort', 'limit', 'offset']],
    [{ operation: 'index' }, ['documents']],
    [{ operation: 'createIndex' }, ['searchableAttributes', 'filterableAttributes', 'sortableAttributes']],
    [{ operation: 'deleteIndex' }, []],
  ],
  mongo_write: [
    [{ operation: 'insertOne' }, ['document']],
    [{ operation: 'insertMany' }, ['documents']],
    [{ operation: 'updateOne' }, ['filter', 'update', 'upsert']],
    [{ operation: 'updateMany' }, ['filter', 'update', 'upsert']],
    [{ operation: 'deleteOne' }, ['filter']],
    [{ operation: 'deleteMany' }, ['filter']],
  ],
  file_operation: [
    [{ operation: 'read' }, ['encoding', 'options']],
    [{ operation: 'write' }, ['content', 'encoding', 'options']],
    [{ operation: 'copy' }, ['destination', 'options']],
    [{ operation: 'move' }, ['destination', 'options']],
    [{ operation: 'delete' }, ['options']],
    [{ operation: 'mkdir' }, ['options']],
    [{ operation: 'rmdir' }, ['options']],
    [{ operation: 'exists' }, []],
    [{ operation: 'stat' }, []],
    [{ operation: 'list' }, ['options']],
  ],
  set_variable: [
    [{ action: 'set', source: 'literal' }, ['source', 'value']],
    [{ action: 'set', source: 'step_output' }, ['source', 'sourcePath']],
    [{ action: 'set', source: 'input' }, ['source', 'sourcePath']],
    [{ action: 'set', source: 'env' }, ['source', 'sourcePath']],
    [{ action: 'get' }, []],
    [{ action: 'delete' }, []],
  ],
  todo: [
    [{ action: 'create' }, ['itemName', 'title', 'description', 'status', 'assignee']],
    [{ action: 'update' }, ['todoId', 'title', 'description', 'status', 'assignee']],
    [{ action: 'get' }, ['todoId']],
    [{ action: 'list' }, []],
  ],
};

// The file options each operation reads (FileOperationStep).
const FILE_OPTIONS: Record<string, string[]> = {
  read: ['maxSize'],
  write: ['createParents', 'overwrite', 'mode'],
  copy: ['createParents', 'overwrite', 'recursive'],
  move: ['createParents'],
  delete: ['recursive'],
  mkdir: ['recursive', 'mode'],
  rmdir: ['recursive'],
  list: ['pattern'],
};

const formFor = (stepType: string) => {
  const definition = byId.get(stepType)!;
  return withStepSettings(
    stepType,
    definition.propertySchema as unknown as Record<string, unknown>,
    (definition.uiSchema || {}) as Record<string, unknown>,
  );
};

const shownFields = (stepType: string, formData: Record<string, unknown>): string[] => {
  const { schema, uiSchema } = formFor(stepType);
  const resolved = retrieveSchema(schema, {}, formData) as { properties: Record<string, unknown> };
  return orderProperties(Object.keys(resolved.properties), uiSchema['ui:order']);
};

describe('step forms show only the fields the chosen operation uses', () => {
  const cases = Object.entries(FIELDS_BY_VALUE).flatMap(([stepType, rows]) =>
    rows.map(([formData, fields]) => [stepType, JSON.stringify(formData), formData, fields] as const));

  it.each(cases)('%s %s', (stepType, _label, formData, fields) => {
    const always = ((formFor(stepType).uiSchema['ui:order'] as string[]) || [])
      .filter((key) => key !== '*' && key !== 'enabled' && key !== 'continueOnError');
    expect(shownFields(stepType, formData)).toEqual([...always, ...fields, 'enabled', 'continueOnError']);
  });

  it('lists a branch for every value of each controlling field', () => {
    Object.entries(FIELDS_BY_VALUE).forEach(([stepType, rows]) => {
      const controlling = Object.keys(rows[0][0])[0];
      const property = (byId.get(stepType)!.propertySchema as { properties: Record<string, { enum?: string[] }> }).properties[controlling];
      const covered = new Set(rows.map(([formData]) => formData[controlling]));
      expect([...covered].sort()).toEqual([...(property.enum || [])].sort());
    });
  });

  it.each(Object.entries(FILE_OPTIONS))('file_operation %s shows only the options it reads', (operation, options) => {
    const resolved = retrieveSchema(formFor('file_operation').schema, {}, { operation }) as {
      properties: { options: { properties: Record<string, unknown> } };
    };
    expect(Object.keys(resolved.properties.options.properties)).toEqual(options);
  });

  it('fills in the literal source for a set without one, so its value field shows', () => {
    const { schema } = formFor('set_variable');
    const filled = getDefaultFormState(schema, { action: 'set', key: 'count' }, {}) as Record<string, unknown>;
    expect(filled.source).toBe('literal');
    expect(shownFields('set_variable', filled)).toContain('value');
  });
});

