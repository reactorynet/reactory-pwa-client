import { ALL_STEP_DEFINITIONS } from '..';
import { StepDefinition } from '../../../types';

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
  // No workflow uses these two yet; listed so that losing their form still fails here.
  temporal_cancel: [],
  temporal_describe: [],
  temporal_query: ['queryType', 'workflowId'],
  temporal_signal: ['args', 'signalName', 'workflowId'],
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
  // FileOperationStep folds a top-level overwrite into options.overwrite.
  file_operation: ['overwrite'],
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
    const fields = new Set(schemaKeys(definition!));
    const aliased = new Set(Object.values(definition!.configAliases || {}).flat());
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
      const properties = (definition.propertySchema as { properties?: Record<string, { type?: string }> }).properties || {};
      const uiSchema = (definition.uiSchema || {}) as Record<string, Record<string, unknown> | undefined>;
      const richTextObjects = Object.entries(properties)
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
      const fields = new Set(schemaKeys(definition));
      Object.keys(definition.configAliases || {}).forEach((field) => expect(fields.has(field)).toBe(true));
    },
  );
});
