import { parse as parseYaml, stringify as stringifyYaml } from 'yaml';
import { overlayDesignerOntoYaml } from '../useGraphQL';
import { convertYamlToDesignerDefinition } from '../../utils';
import type { WorkflowDefinition, WorkflowStepDefinition } from '../../types';

const SOURCE = {
  nameSpace: 'test',
  name: 'SaveOverlay',
  version: '1.0.0',
  steps: [
    { id: 'greet', name: 'Greet', type: 'log', config: { message: 'hello', level: 'info' }, inputs: { who: 'world' } },
    { id: 'slow', type: 'cli_command', timeout: 30, config: { command: 'sleep 1' } },
    { id: 'build', type: 'cli_command', config: { command: 'make', timeout: 5000 } },
    {
      id: 'check',
      type: 'condition',
      config: {
        condition: 'vars.ready',
        thenSteps: [{ id: 'yes', type: 'log', config: { message: 'ready' } }],
        elseSteps: [{ id: 'no', type: 'log', config: { message: 'not ready' } }],
      },
    },
    {
      id: 'poll',
      type: 'while',
      config: {
        condition: 'vars.n < 3',
        steps: [{ id: 'tick', type: 'set_variable', config: { name: 'n', value: 'next' } }],
      },
    },
    {
      id: 'order',
      type: 'saga',
      config: {
        steps: [{ id: 'reserve', type: 'log', config: { message: 'reserve stock' } }],
        compensate: [{ id: 'release', type: 'log', config: { message: 'release stock' } }],
      },
    },
    { id: 'batch', type: 'group', steps: [{ id: 'inner', type: 'log', config: { message: 'not shown' } }] },
  ],
};

/**
 * Load the way the designer does: the server returns the parsed steps with
 * Start and End added and null for the step fields the YAML leaves out.
 */
function load(source: Record<string, unknown> = SOURCE): WorkflowDefinition {
  const yamlSource = stringifyYaml(source);
  const parsed = parseYaml(yamlSource);
  const fromServer = (step: Record<string, unknown>) => ({
    enabled: null, continueOnError: null, timeout: null, condition: null, inputs: null, ...step,
  });
  const steps = parsed.steps.map(fromServer);
  if (!steps.some((step: any) => step.type === 'start' || step.id === '__start__')) {
    steps.unshift({ id: '__start__', name: 'Start', type: 'start' });
  }
  if (!steps.some((step: any) => step.type === 'end' || step.id === '__end__')) {
    steps.push({ id: '__end__', name: 'End', type: 'end' });
  }
  return convertYamlToDesignerDefinition({ ...parsed, steps, yamlSource });
}

function editStep(
  definition: WorkflowDefinition,
  id: string,
  edit: (step: WorkflowStepDefinition) => WorkflowStepDefinition,
): WorkflowDefinition {
  return { ...definition, steps: definition.steps.map(step => (step.id === id ? edit(step) : step)) };
}

function editConfig(definition: WorkflowDefinition, id: string, changes: Record<string, unknown>): WorkflowDefinition {
  return editStep(definition, id, step => ({
    ...step,
    config: { ...(step.config as Record<string, unknown>), ...changes },
    properties: { ...(step.properties || {}), ...changes },
  }));
}

function removeStep(definition: WorkflowDefinition, id: string): WorkflowDefinition {
  return { ...definition, steps: definition.steps.filter(step => step.id !== id) };
}

function allSteps(steps: any[] = []): any[] {
  return steps.flatMap(step => [
    step,
    ...allSteps(step.config?.thenSteps),
    ...allSteps(step.config?.elseSteps),
    ...allSteps(step.config?.steps),
    ...allSteps(step.config?.compensate),
    ...allSteps(step.steps),
  ]);
}

function findStep(saved: any, id: string): any {
  return allSteps(saved.steps).find(step => step.id === id);
}

function withoutLayout(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutLayout);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).filter(([key]) => key !== 'designer').map(([key, item]) => [key, withoutLayout(item)])
    );
  }
  return value;
}

describe('overlayDesignerOntoYaml', () => {
  it('saves an unedited workflow as its source, apart from layout', () => {
    const saved = overlayDesignerOntoYaml(load());

    expect(withoutLayout(saved)).toEqual(withoutLayout(SOURCE));
  });

  it('keeps steps the designer never loaded and does not add its Start and End markers', () => {
    const definition = load();
    expect(definition.steps.map(step => step.id)).not.toContain('inner');

    const saved = overlayDesignerOntoYaml(definition);
    const ids = allSteps(saved.steps).map(step => step.id);

    expect(ids).toContain('inner');
    expect(ids).not.toContain('__start__');
    expect(ids).not.toContain('__end__');
  });

  it('does not add the End marker when the only End step ends a branch', () => {
    const source = {
      nameSpace: 'test',
      name: 'BranchEnd',
      version: '1.0.0',
      steps: [
        { id: 'check', type: 'condition', config: { condition: 'vars.ok', thenSteps: [{ id: 'stop', type: 'end' }] } },
        { id: 'work', type: 'log', config: { message: 'working' } },
      ],
    };

    const saved = overlayDesignerOntoYaml(load(source));

    expect(withoutLayout(saved)).toEqual(withoutLayout(source));
  });

  it('writes property edits back to the steps they came from', () => {
    let definition = load();
    definition = editStep(definition, 'greet', step => ({ ...step, name: 'Say hello', inputs: { ...step.inputs, who: 'team' } }));
    definition = editConfig(definition, 'greet', { message: 'hi' });
    definition = editConfig(definition, 'slow', { timeout: 60, enabled: false });
    definition = editStep(definition, 'yes', step => ({ ...step, name: 'Ready' }));
    definition = editConfig(definition, 'check', { condition: 'vars.ready === true' });

    const saved = overlayDesignerOntoYaml(definition);

    expect(findStep(saved, 'greet')).toMatchObject({
      name: 'Say hello',
      config: { message: 'hi', level: 'info' },
      inputs: { who: 'team' },
    });
    const slow = findStep(saved, 'slow');
    expect(slow).toMatchObject({ timeout: 60, enabled: false, config: { command: 'sleep 1' } });
    expect(slow.config).not.toHaveProperty('timeout');
    expect(slow.config).not.toHaveProperty('enabled');
    const check = findStep(saved, 'check');
    expect(check.config.condition).toBe('vars.ready === true');
    expect(check).not.toHaveProperty('condition');
    expect(check.config.thenSteps.map((step: any) => step.name)).toEqual(['Ready']);
    expect(check.config.elseSteps.map((step: any) => step.id)).toEqual(['no']);
  });

  it('writes workflow-level edits', () => {
    const saved = overlayDesignerOntoYaml({ ...load(), description: 'Checks readiness', author: 'Ops' });

    expect(saved).toMatchObject({ description: 'Checks readiness', author: 'Ops' });
    expect(saved).not.toHaveProperty('tags');
  });

  it('writes a timeout or condition back where the source keeps it', () => {
    let definition = load();
    definition = editConfig(definition, 'build', { timeout: 9000 });
    definition = editConfig(definition, 'poll', { condition: 'vars.n < 5' });

    const saved = overlayDesignerOntoYaml(definition);

    expect(findStep(saved, 'build')).toEqual({ id: 'build', type: 'cli_command', config: { command: 'make', timeout: 9000 }, designer: expect.anything() });
    const poll = findStep(saved, 'poll');
    expect(poll.config.condition).toBe('vars.n < 5');
    expect(poll).not.toHaveProperty('condition');
    expect(poll.config.steps.map((step: any) => step.id)).toEqual(['tick']);
  });

  it('keeps a new condition step expression in its config', () => {
    const definition = load();
    const template = definition.steps.find(step => step.id === 'check')!;
    const added: WorkflowStepDefinition = {
      ...template,
      id: 'gate',
      name: 'Gate',
      config: { condition: 'vars.open', timeout: 100 },
      metadata: undefined,
    };

    const saved = overlayDesignerOntoYaml({ ...definition, steps: [...definition.steps, added] });
    const gate = findStep(saved, 'gate');

    expect(gate.config).toEqual({ condition: 'vars.open', timeout: 100 });
    expect(gate).not.toHaveProperty('condition');
  });

  it('removes a value the user cleared', () => {
    const saved = overlayDesignerOntoYaml(editConfig(load(), 'greet', { level: undefined }));

    expect(findStep(saved, 'greet').config).toEqual({ message: 'hello' });
  });

  it('removes only the steps deleted in the designer', () => {
    const withoutNo = overlayDesignerOntoYaml(removeStep(load(), 'no'));
    expect(findStep(withoutNo, 'no')).toBeUndefined();
    expect(findStep(withoutNo, 'tick')).toBeDefined();

    const withoutTick = overlayDesignerOntoYaml(removeStep(load(), 'tick'));
    expect(findStep(withoutTick, 'tick')).toBeUndefined();
    expect(findStep(withoutTick, 'poll').config.steps).toEqual([]);

    const withoutLoop = overlayDesignerOntoYaml(removeStep(load(), 'poll'));
    expect(findStep(withoutLoop, 'poll')).toBeUndefined();
    expect(findStep(withoutLoop, 'tick')).toBeUndefined();
    expect(findStep(withoutLoop, 'inner')).toBeDefined();
  });

  it('writes saga compensation edits and deletions back into the saga', () => {
    const edited = overlayDesignerOntoYaml(editStep(load(), 'release', step => ({ ...step, name: 'Release stock' })));
    const order = findStep(edited, 'order');
    expect(order.config.compensate).toEqual([expect.objectContaining({ id: 'release', name: 'Release stock' })]);
    expect(edited.steps.filter((step: any) => step.id === 'release')).toEqual([]);

    const removed = overlayDesignerOntoYaml(removeStep(load(), 'release'));
    expect(findStep(removed, 'order').config.compensate).toEqual([]);
    expect(findStep(removed, 'reserve')).toBeDefined();
  });

  it('adds a step created in the designer', () => {
    const definition = load();
    const template = definition.steps.find(step => step.id === 'greet')!;
    const added: WorkflowStepDefinition = {
      ...template,
      id: 'farewell',
      name: 'Farewell',
      config: { message: 'bye' },
      metadata: undefined,
    };

    const saved = overlayDesignerOntoYaml({ ...definition, steps: [...definition.steps, added] });

    expect(saved.steps[saved.steps.length - 1]).toMatchObject({ id: 'farewell', name: 'Farewell', config: { message: 'bye' } });
  });
});

// Older designer saves keep a step's whole config in `inputs`, as a JSON
// string or an object, and repeat a container's nested steps at the top level.
const CHECK_INPUTS = {
  condition: '${vars.count} > 0',
  thenSteps: [{ id: 'fetch', type: 'service_invoke', config: { service: 'inbox', method: 'list' } }],
  elseSteps: [{ id: 'none', type: 'log', config: { message: 'nothing new' } }],
  enabled: true,
  inputs: null,
};

const INPUTS_SOURCE = {
  nameSpace: 'test',
  name: 'InputsAsConfig',
  version: '1.0.0',
  steps: [
    { id: '__start__', type: 'start', name: 'Start', inputs: '{"name":"Start"}' },
    { id: 'check', type: 'condition', name: 'Check', inputs: JSON.stringify(CHECK_INPUTS) },
    { id: 'fetch', type: 'service_invoke', name: 'Fetch', inputs: { service: 'inbox', method: 'list', params: { page: 1 } } },
    { id: 'none', type: 'log', name: 'None', inputs: '{"message":"nothing new","level":"info"}' },
    { id: '__end__', type: 'end', name: 'End', inputs: '{"name":"End","returnValue":"success"}' },
  ],
};

describe('overlayDesignerOntoYaml with steps whose config is in their inputs', () => {
  const configOf = (definition: WorkflowDefinition, id: string) =>
    definition.steps.find(step => step.id === id)?.config as Record<string, unknown>;

  it('shows the inputs of a step with an empty config as its config', () => {
    const definition = load(INPUTS_SOURCE);

    expect(configOf(definition, 'check')).toMatchObject({ condition: '${vars.count} > 0', thenSteps: CHECK_INPUTS.thenSteps });
    expect(configOf(definition, 'fetch')).toMatchObject({ service: 'inbox', method: 'list', params: { page: 1 } });
    expect(configOf(definition, 'none')).toMatchObject({ message: 'nothing new', level: 'info' });
    expect(configOf(definition, '__end__')).toMatchObject({ returnValue: 'success' });
  });

  it('saves an unedited workflow as its source', () => {
    const saved = overlayDesignerOntoYaml(load(INPUTS_SOURCE));

    expect(withoutLayout(saved)).toEqual(withoutLayout(INPUTS_SOURCE));
  });

  it('moves the inputs into the config on an edit, keeping the keys left alone', () => {
    const definition = load(INPUTS_SOURCE);

    const saved = overlayDesignerOntoYaml(editConfig(definition, 'check', { condition: '${vars.count} > 1' }));
    const check = saved.steps.find((step: any) => step.id === 'check');
    expect(check).not.toHaveProperty('inputs');
    expect(check.config).toEqual({ ...CHECK_INPUTS, condition: '${vars.count} > 1' });

    const savedFetch = overlayDesignerOntoYaml(editConfig(definition, 'fetch', { method: 'sync' }));
    const fetch = savedFetch.steps.find((step: any) => step.id === 'fetch');
    expect(fetch).not.toHaveProperty('inputs');
    expect(fetch.config).toEqual({ service: 'inbox', method: 'sync', params: { page: 1 } });
    expect(findStep(savedFetch, 'check').inputs).toBe(INPUTS_SOURCE.steps[1].inputs);
    expect(savedFetch.steps.find((step: any) => step.id === 'none').inputs).toBe(INPUTS_SOURCE.steps[3].inputs);
  });

  it('loads the saved workflow with the same steps as before', () => {
    const before = load(INPUTS_SOURCE);
    const saved = overlayDesignerOntoYaml(editConfig(before, 'check', { condition: '${vars.count} > 1' }));

    const after = load(saved);

    expect(after.steps.map(step => step.id)).toEqual(before.steps.map(step => step.id));
    expect(configOf(after, 'check').condition).toBe('${vars.count} > 1');
  });
});
