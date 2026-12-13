import { convertYamlToDesignerDefinition } from '../utils';
import type { WorkflowDefinition } from '../types';

function convert(steps: Record<string, unknown>[], connections: Record<string, unknown>[]): WorkflowDefinition {
  return convertYamlToDesignerDefinition({
    nameSpace: 'test',
    name: 'SavedConnections',
    version: '1.0.0',
    steps,
    designer: { connections },
  });
}

const saved = (sourceStepId: string, targetStepId: string, sourcePort = 'next') => ({
  id: `${sourceStepId}-${targetStepId}`,
  sourceStepId,
  sourcePort: `${sourceStepId}_${sourcePort}_control_output`,
  targetStepId,
  targetPort: `${targetStepId}_previous_control_input`,
});

const log = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: 'log', config: { message: id }, ...extra });

const between = (definition: WorkflowDefinition, source: string, target: string) =>
  definition.connections.filter(c => c.sourceStepId === source && c.targetStepId === target);

const unconnected = (definition: WorkflowDefinition) => {
  const touched = new Set(definition.connections.flatMap(c => [c.sourceStepId, c.targetStepId]));
  return definition.steps.filter(step => !touched.has(step.id)).map(step => step.id);
};

describe('convertYamlToDesignerDefinition saved connections', () => {
  // The shape of an old designer save: every step at the top level, with the
  // saved set missing one of them.
  const flatSteps = [
    { id: '__start__', type: 'start' },
    log('a'),
    log('b'),
    log('dropped'),
    log('c'),
    { id: '__end__', type: 'end' },
  ];
  const flatSaved = [saved('__start__', 'a'), saved('a', 'b'), saved('b', 'c'), saved('c', '__end__')];

  it('wires a step the saved set never mentions from its place in the YAML', () => {
    const definition = convert(flatSteps, flatSaved);

    expect(unconnected(definition)).toEqual([]);
    expect(between(definition, 'b', 'dropped')).toHaveLength(1);
    expect(between(definition, 'dropped', 'c')).toHaveLength(1);
  });

  it('keeps the saved wiring of the steps the set mentions', () => {
    const definition = convert(flatSteps, flatSaved);

    expect(between(definition, 'b', 'c')).toHaveLength(1);
    expect(definition.connections.filter(c => c.sourceStepId !== 'dropped' && c.targetStepId !== 'dropped'))
      .toHaveLength(flatSaved.length);
  });

  it('does not add the inferred wiring between steps the set mentions', () => {
    const definition = convert([log('a'), log('b'), log('c')], [saved('a', 'c'), saved('c', 'b')]);

    expect(between(definition, 'a', 'b')).toHaveLength(0);
    expect(between(definition, 'b', 'c')).toHaveLength(0);
    expect(definition.connections.filter(c => c.sourceStepId !== '__start__')).toHaveLength(2);
  });

  it('wires an unmentioned step from its dependsOn', () => {
    const definition = convert(
      [log('a'), log('b'), log('late', { dependsOn: 'a' })],
      [saved('a', 'b')],
    );

    expect(between(definition, 'a', 'late')).toHaveLength(1);
    expect(between(definition, 'b', 'late')).toHaveLength(0);
  });

  it('wires an unmentioned branch step from its branch port', () => {
    const definition = convert(
      [{ id: 'check', type: 'condition', config: { condition: 'vars.ok', thenSteps: [log('yes')], elseSteps: [log('no')] } }],
      [saved('check', 'yes', 'true')],
    );

    const [edge] = between(definition, 'check', 'no');
    expect(edge?.sourcePortId).toBe('check_false_control_output');
  });

  it('does not wire an unmentioned last step into End', () => {
    const definition = convert(
      [{ id: '__start__', type: 'start' }, log('a'), log('tail'), { id: '__end__', type: 'end' }],
      [saved('__start__', 'a'), saved('a', '__end__')],
    );

    expect(between(definition, 'a', 'tail')).toHaveLength(1);
    expect(between(definition, 'tail', '__end__')).toHaveLength(0);
  });
});
