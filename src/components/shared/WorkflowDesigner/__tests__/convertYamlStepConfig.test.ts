import { convertYamlToDesignerDefinition } from '../utils';
import { getStepDefinition } from '../components/Steps';

// The server returns null for the step-level fields a YAML step leaves out.
const fromServer = (step: Record<string, unknown>) => ({
  enabled: null, continueOnError: null, timeout: null, condition: null, ...step,
});

function convert(steps: Record<string, unknown>[]) {
  return convertYamlToDesignerDefinition({
    nameSpace: 'test',
    name: 'StepConfig',
    version: '1.0.0',
    steps: steps.map(fromServer),
  });
}

function configOf(definition: ReturnType<typeof convert>, id: string): Record<string, unknown> {
  return definition.steps.find(step => step.id === id)!.config as Record<string, unknown>;
}

describe('convertYamlToDesignerDefinition step config', () => {
  it('keeps the expression of condition and while steps', () => {
    const definition = convert([
      { id: 'check', type: 'condition', config: { condition: 'vars.ready', thenSteps: [], elseSteps: [] } },
      { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [] } },
    ]);

    expect(configOf(definition, 'check').condition).toBe('vars.ready');
    expect(configOf(definition, 'poll').condition).toBe('vars.n < 3');
  });

  it('keeps a timeout that lives in the step config', () => {
    const definition = convert([{ id: 'build', type: 'cli_command', config: { command: 'make', timeout: 5000 } }]);

    expect(configOf(definition, 'build').timeout).toBe(5000);
  });

  it('uses step-level values when the step has them', () => {
    const definition = convert([{ id: 'slow', type: 'log', timeout: 30, condition: 'vars.verbose', config: { message: 'hi' } }]);

    expect(configOf(definition, 'slow')).toMatchObject({ timeout: 30, condition: 'vars.verbose' });
  });

  it('puts a condition step expression in the field its form edits', () => {
    const definition = convert([{ id: 'check', type: 'condition', config: { condition: 'vars.ready', thenSteps: [] } }]);
    const step = definition.steps.find(item => item.id === 'check')!;
    const schema = getStepDefinition(step.type)!.propertySchema as { properties: Record<string, unknown>; required: string[] };

    expect(Object.keys(schema.properties)).toContain('condition');
    // The runtime treats a missing condition as false, so the form may leave it empty.
    expect(schema.required).not.toContain('condition');
  });
});
