import {
  buildStepUpdate,
  stepFormData,
  withStepSettings,
  withUpdateButton,
} from '../PropertyForm';
import { WorkflowStepDefinition } from '../../../types';

jest.mock('@reactory/client-core/api', () => ({ useReactory: jest.fn() }));
jest.mock('@reactory/client-core/components/reactory/ReactoryForm/ReactoryForm', () => ({ ReactoryForm: () => null }));

const makeStep = (config: Record<string, unknown>, overrides: Partial<WorkflowStepDefinition> = {}): WorkflowStepDefinition => ({
  id: 'step',
  name: 'Step label',
  type: 'service_invoke',
  position: { x: 0, y: 0 },
  size: { width: 200, height: 80 },
  properties: {},
  config,
  inputs: {},
  inputPorts: [],
  outputPorts: [],
  ...overrides,
});

const serviceAliases = { service: ['service', 'serviceId'], params: ['params', 'arguments', 'args'] };
const fileFolds = { options: ['overwrite', 'createParents', 'recursive'] };
const transformAliases = { transformations: { type: ['type', 'operation'] } };

describe('stepFormData', () => {
  it('shows an aliased key under its form name and leaves the other names out', () => {
    const step = makeStep({ serviceId: 'core.UserService@1.0.0', method: 'get', arguments: { id: 1 } });
    expect(stepFormData(step, 'config', { aliases: serviceAliases })).toEqual({
      name: 'Step label',
      service: 'core.UserService@1.0.0',
      method: 'get',
      params: { id: 1 },
    });
  });

  it('prefers the first alias the runtime reads when several are set', () => {
    const step = makeStep({ service: 'a.New@1.0.0', serviceId: 'a.Old@1.0.0', method: 'get' });
    expect(stepFormData(step, 'config', { aliases: serviceAliases }).service).toBe('a.New@1.0.0');
  });

  it('keeps the step label as the name when the config has a name of its own', () => {
    const step = makeStep({ action: 'create', name: 'buy-milk' }, { type: 'todo' });
    expect(stepFormData(step, 'config', { aliases: { itemName: ['name'] } })).toEqual({
      name: 'Step label',
      action: 'create',
      itemName: 'buy-milk',
    });
  });

  it('gathers the keys a free-form step does not list into one field', () => {
    const step = makeStep(
      { service: 'x.Y@1.0.0', method: 'run', enabled: true, continueOnError: false, timeout: undefined },
      { type: 'custom' },
    );
    expect(stepFormData(step, 'config', { freeformField: 'customConfig', schemaKeys: ['name', 'customConfig'] })).toEqual({
      name: 'Step label',
      enabled: true,
      continueOnError: false,
      customConfig: { service: 'x.Y@1.0.0', method: 'run' },
    });
  });

  it('shows top-level keys the runtime folds into an object inside it, unless the object sets them', () => {
    const step = makeStep({ operation: 'write', path: '/tmp/a', overwrite: true, recursive: false, options: { recursive: true } }, { type: 'file_operation' });
    expect(stepFormData(step, 'config', { folds: fileFolds })).toEqual({
      name: 'Step label',
      operation: 'write',
      path: '/tmp/a',
      options: { overwrite: true, recursive: true },
    });
  });

  it('leaves an object out when nothing is folded into it and it is not set', () => {
    const step = makeStep({ operation: 'read', path: '/tmp/a' }, { type: 'file_operation' });
    expect(stepFormData(step, 'config', { folds: fileFolds })).not.toHaveProperty('options');
  });

  it('shows an aliased item key under its form name', () => {
    const step = makeStep(
      { transformations: [{ operation: 'custom', config: {} }, { type: 'sort', operation: 'filter' }, 'raw'] },
      { type: 'data_transformation' },
    );
    expect(stepFormData(step, 'config', { itemAliases: transformAliases }).transformations).toEqual([
      { type: 'custom', config: {} },
      { type: 'sort' },
      'raw',
    ]);
  });

  it('no longer adds command aliases to every step', () => {
    const shown = stepFormData(makeStep({ method: 'get' }), 'config');
    expect(shown).not.toHaveProperty('args');
    expect(shown).not.toHaveProperty('cwd');
    expect(shown).not.toHaveProperty('environment');
  });
});

describe('buildStepUpdate', () => {
  it('writes an aliased edit back under the name the step already uses', () => {
    const step = makeStep({ serviceId: 'a.Old@1.0.0', method: 'get' });
    const binding = { aliases: serviceAliases };
    const shown = stepFormData(step, 'config', binding);
    const updated = buildStepUpdate(step, 'config', shown, { ...shown, service: 'a.New@1.0.0' }, binding);
    expect(updated?.config).toEqual({ serviceId: 'a.New@1.0.0', method: 'get' });
  });

  it('writes a new aliased value under the canonical name', () => {
    const step = makeStep({ method: 'get' });
    const binding = { aliases: serviceAliases };
    const shown = stepFormData(step, 'config', binding);
    const updated = buildStepUpdate(step, 'config', shown, { ...shown, params: { id: '${input.id}' } }, binding);
    expect(updated?.config).toEqual({ method: 'get', params: { id: '${input.id}' } });
  });

  it('writes an aliased config name without touching the step label', () => {
    const step = makeStep({ action: 'create', name: 'buy-milk' }, { type: 'todo' });
    const binding = { aliases: { itemName: ['name'] } };
    const shown = stepFormData(step, 'config', binding);
    const updated = buildStepUpdate(step, 'config', shown, { ...shown, itemName: 'buy-bread' }, binding);
    expect(updated?.config).toEqual({ action: 'create', name: 'buy-bread' });
    expect(updated?.name).toBe('Step label');
  });

  it('writes free-form keys back to the top of the config and marks removed ones for deletion', () => {
    const step = makeStep({ service: 'x.Y@1.0.0', method: 'run' }, { type: 'custom' });
    const binding = { freeformField: 'customConfig', schemaKeys: ['name', 'customConfig'] };
    const shown = stepFormData(step, 'config', binding);
    const updated = buildStepUpdate(step, 'config', shown, { ...shown, customConfig: { service: 'x.Z@1.0.0', note: 'moved' } }, binding);
    expect(updated?.config).toEqual({ service: 'x.Z@1.0.0', method: undefined, note: 'moved' });
    expect(Object.prototype.hasOwnProperty.call(updated?.config, 'method')).toBe(true);
  });

  it('writes a folded key into its object and drops the top-level copy', () => {
    const step = makeStep({ operation: 'write', path: '/tmp/a', overwrite: true }, { type: 'file_operation' });
    const binding = { folds: fileFolds };
    const shown = stepFormData(step, 'config', binding);
    const updated = buildStepUpdate(step, 'config', shown, { ...shown, options: { overwrite: true, createParents: true } }, binding);
    expect(updated?.config).toEqual({ operation: 'write', path: '/tmp/a', overwrite: undefined, options: { overwrite: true, createParents: true } });
    expect(Object.prototype.hasOwnProperty.call(updated?.config, 'overwrite')).toBe(true);
  });

  it('writes nothing for a folded key the user did not change', () => {
    const step = makeStep({ operation: 'write', path: '/tmp/a', overwrite: true }, { type: 'file_operation' });
    const binding = { folds: fileFolds };
    const shown = stepFormData(step, 'config', binding);
    expect(buildStepUpdate(step, 'config', {}, shown, binding)).toBeNull();
  });

  it('writes an edited list with the item field names the form shows', () => {
    const step = makeStep({ transformations: [{ operation: 'custom', config: { function: 'unique' } }] }, { type: 'data_transformation' });
    const binding = { itemAliases: transformAliases };
    const shown = stepFormData(step, 'config', binding);
    const edited = [{ type: 'custom', config: { function: 'flatten' } }];
    expect(buildStepUpdate(step, 'config', shown, { ...shown, transformations: edited }, binding)?.config).toEqual({ transformations: edited });
  });

  it('writes nothing when the form reports what the step already holds', () => {
    const step = makeStep({ serviceId: 'a.Old@1.0.0', method: 'get' });
    const binding = { aliases: serviceAliases };
    const shown = stepFormData(step, 'config', binding);
    expect(buildStepUpdate(step, 'config', {}, shown, binding)).toBeNull();
  });
});

describe('withStepSettings', () => {
  const schema = { type: 'object', properties: { name: { type: 'string' }, url: { type: 'string' } } };

  it('adds Enabled and Continue on error, and names them in a closed field order', () => {
    const result = withStepSettings('api_call', schema, { 'ui:order': ['name', 'url'] });
    expect(Object.keys(result.schema.properties as object)).toEqual(['name', 'url', 'enabled', 'continueOnError']);
    expect(result.uiSchema['ui:order']).toEqual(['name', 'url', 'enabled', 'continueOnError']);
  });

  it('names them after the wildcard, below fields a dependency adds', () => {
    const uiSchema = { 'ui:order': ['name', '*'] };
    expect(withStepSettings('api_call', schema, uiSchema).uiSchema['ui:order']).toEqual(['name', '*', 'enabled', 'continueOnError']);
  });

  it('explains each setting once, as help', () => {
    const result = withStepSettings('api_call', schema, {});
    expect(result.uiSchema.enabled).toEqual({ 'ui:help': 'A disabled step is skipped when the workflow runs.' });
    expect((result.schema.properties as Record<string, { description?: string }>).enabled.description).toBeUndefined();
  });

  it('adds nothing to Start and End', () => {
    expect(withStepSettings('start', schema, {}).schema).toBe(schema);
    expect(withStepSettings('end', schema, {}).schema).toBe(schema);
  });

  it('keeps a definition that declares a setting itself', () => {
    const own = { type: 'object', properties: { enabled: { type: 'boolean', title: 'On' } } };
    const result = withStepSettings('log', own, {});
    expect((result.schema.properties as Record<string, { title?: string }>).enabled.title).toBe('On');
    expect(result.schema.properties).toHaveProperty('continueOnError');
  });
});

describe('withUpdateButton', () => {
  it('labels the submit button Update', () => {
    const uiSchema = withUpdateButton({ 'ui:order': ['name'] });
    expect((uiSchema['ui:options'] as { submitProps: { text: string } }).submitProps.text).toBe('Update');
    expect(uiSchema['ui:order']).toEqual(['name']);
  });

  it('lets a step definition keep its own button label', () => {
    const uiSchema = withUpdateButton({ 'ui:options': { submitProps: { text: 'Apply' }, showRefresh: false } });
    const options = uiSchema['ui:options'] as { submitProps: { text: string }; showRefresh: boolean };
    expect(options.submitProps.text).toBe('Apply');
    expect(options.showRefresh).toBe(false);
  });
});
