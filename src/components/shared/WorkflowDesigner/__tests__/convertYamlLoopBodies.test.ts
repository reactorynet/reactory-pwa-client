import { convertYamlToDesignerDefinition } from '../utils';
import type { WorkflowDefinition } from '../types';

function convert(steps: Record<string, unknown>[], connections?: Record<string, unknown>[]): WorkflowDefinition {
  return convertYamlToDesignerDefinition({
    nameSpace: 'test',
    name: 'LoopBodies',
    version: '1.0.0',
    steps,
    ...(connections ? { designer: { connections } } : {}),
  });
}

const saved = (sourceStepId: string, targetStepId: string) => ({
  id: `${sourceStepId}-${targetStepId}`, sourceStepId, sourcePort: `${sourceStepId}_out`, targetStepId, targetPort: `${targetStepId}_in`,
});

const log = (id: string) => ({ id, type: 'log', config: { message: id } });

describe('convertYamlToDesignerDefinition loop bodies', () => {
  it('shows the steps inside a while loop, entered from its loop body port', () => {
    const definition = convert([
      { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('tick'), log('tock')] } },
    ]);
    const tick = definition.steps.find(step => step.id === 'tick');
    const poll = definition.steps.find(step => step.id === 'poll')!;

    expect(tick?.metadata).toMatchObject({ parentStepId: 'poll', branchName: 'loop_body' });
    expect(definition.steps.map(step => step.id)).toContain('tock');
    const loopBodyPort = poll.outputPorts.find(port => port.name === 'loop_body')!;
    expect(definition.connections).toContainEqual(expect.objectContaining({
      sourceStepId: 'poll', sourcePortId: loopBodyPort.id, targetStepId: 'tick',
    }));
    expect(definition.connections).toContainEqual(expect.objectContaining({ sourceStepId: 'tick', targetStepId: 'tock' }));
  });

  it('leaves room for nested steps so no two steps overlap', () => {
    const definition = convert([
      {
        id: 'outer',
        type: 'condition',
        config: {
          condition: 'vars.ready',
          thenSteps: [
            { id: 'inner', type: 'condition', config: { condition: 'vars.ok', thenSteps: [log('a'), log('b')], elseSteps: [log('c')] } },
            log('after'),
          ],
        },
      },
      { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('tick'), log('tock')] } },
      log('done'),
    ]);
    expect(definition.steps.map(step => step.id)).toEqual(expect.arrayContaining(['a', 'b', 'c', 'after', 'tick', 'tock', 'done']));

    const boxes = definition.steps.map(step => ({
      id: step.id, x: step.position.x, y: step.position.y, w: step.size.width, h: step.size.height,
    }));
    const overlapping = boxes.flatMap((a, i) => boxes.slice(i + 1)
      .filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
      .map(b => `${a.id}/${b.id}`));

    expect(overlapping).toEqual([]);
  });

  describe('with connections saved before loop bodies were shown', () => {
    const steps = [
      log('first'),
      { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('tick'), log('tock')] } },
      log('loose'),
    ];
    const between = (definition: WorkflowDefinition, source: string, target: string) =>
      definition.connections.filter(c => c.sourceStepId === source && c.targetStepId === target);

    it('wires the loop body steps the saved set does not mention', () => {
      const definition = convert(steps, [saved('first', 'poll'), saved('first', 'loose')]);

      expect(between(definition, 'first', 'poll')).toHaveLength(1);
      expect(between(definition, 'poll', 'tick')).toHaveLength(1);
      expect(between(definition, 'tick', 'tock')).toHaveLength(1);
      // Steps the saved set mentions keep only their saved wiring.
      expect(between(definition, 'poll', 'loose')).toHaveLength(0);
    });

    it('does not repeat wiring a later save recorded', () => {
      const definition = convert(steps, [saved('first', 'poll'), saved('poll', 'tick'), saved('tick', 'tock'), saved('poll', 'loose')]);

      expect(between(definition, 'poll', 'tick')).toHaveLength(1);
      expect(between(definition, 'tick', 'tock')).toHaveLength(1);
      expect(definition.connections.filter(c => c.sourceStepId !== '__start__')).toHaveLength(4);
    });
  });

  describe('with a layout saved before loop bodies were shown', () => {
    const at = (x: number, y: number) => ({ designer: { position: { x, y } } });
    const overlaps = (definition: WorkflowDefinition) => {
      const boxes = definition.steps.map(step => ({ id: step.id, ...step.position, w: step.size.width, h: step.size.height }));
      return boxes.flatMap((a, i) => boxes.slice(i + 1)
        .filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
        .map(b => `${a.id}/${b.id}`));
    };

    it('places each unsaved body in its own column beside the saved steps, level with its loop', () => {
      const definition = convert([
        { ...log('first'), ...at(100, 100) },
        { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('tick'), log('tock')] }, ...at(100, 250) },
        { ...log('next'), ...at(100, 400) },
        { id: 'retry', type: 'while', config: { condition: 'vars.again', steps: [log('again')] }, ...at(600, 400) },
      ]);
      const position = (id: string) => definition.steps.find(step => step.id === id)!.position;

      expect(position('tick')).toEqual({ x: 1000, y: 250 });
      expect(position('tock').x).toBe(1000);
      expect(position('tock').y).toBeGreaterThan(250);
      expect(position('again')).toEqual({ x: 1400, y: 400 });
      expect(position('next')).toEqual({ x: 100, y: 400 });
      expect(overlaps(definition)).toEqual([]);
    });

    it('does not leave room for a moved body in the main column', () => {
      const withBody = convert([
        { ...log('first'), ...at(100, 100) },
        { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('a'), log('b'), log('c')] }, ...at(100, 250) },
        log('unplaced'),
      ]);
      const withoutBody = convert([
        { ...log('first'), ...at(100, 100) },
        { id: 'poll', type: 'while', config: { condition: 'vars.n < 3' }, ...at(100, 250) },
        log('unplaced'),
      ]);
      const y = (definition: WorkflowDefinition) => definition.steps.find(step => step.id === 'unplaced')!.position.y;

      expect(y(withBody)).toBe(y(withoutBody));
    });

    it('puts an unplaced End just below the lowest saved step', () => {
      const definition = convert([
        { ...log('first'), ...at(100, 100) },
        { id: 'check', type: 'condition', config: { condition: 'vars.ok', thenSteps: [log('a'), log('b'), log('c')] }, ...at(100, 250) },
        { ...log('early'), ...at(100, 400) },
        { ...log('late'), ...at(480, 900) },
        { id: '__end__', name: 'End', type: 'end' },
      ], [saved('early', '__end__'), saved('first', 'check'), saved('check', 'early'), saved('early', 'late')]);

      expect(definition.steps.find(step => step.id === '__end__')!.position).toEqual({ x: 480, y: 1050 });
      expect(overlaps(definition).filter(pair => pair.includes('__end__'))).toEqual([]);
    });

    it('keeps the saved position of a body step', () => {
      const definition = convert([
        { ...log('first'), ...at(100, 100) },
        { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [{ ...log('tick'), ...at(400, 300) }] }, ...at(100, 250) },
      ]);

      expect(definition.steps.find(step => step.id === 'tick')!.position).toEqual({ x: 400, y: 300 });
    });
  });
});
