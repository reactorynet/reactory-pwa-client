import { convertYamlToDesignerDefinition } from '../utils';
import { layoutDefinition } from '../utils/layoutDefinition';
import type { WorkflowDefinition, WorkflowStepDefinition } from '../types';

const log = (id: string) => ({ id, type: 'log', config: { message: id } });
const condition = (id: string, thenSteps: unknown[]) => ({ id, type: 'condition', config: { condition: 'vars.ok', thenSteps } });

// Start and End as the server adds them, and every kind of container.
const STEPS = [
  { id: '__start__', name: 'Start', type: 'start' },
  log('load'),
  { id: 'check', type: 'condition', config: { condition: 'vars.ok', thenSteps: [log('yes1'), log('yes2')], elseSteps: [log('no')] } },
  {
    id: 'fan',
    type: 'parallel',
    config: { branches: [{ name: 'a', steps: [log('a1')] }, { name: 'b', steps: [log('b1'), log('b2')] }] },
  },
  { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('tick')] } },
  { id: 'order', type: 'saga', config: { steps: [log('reserve')], compensate: [log('release')] } },
  log('report'),
  { id: '__end__', name: 'End', type: 'end' },
];

function convert(steps: unknown[]): WorkflowDefinition {
  return convertYamlToDesignerDefinition({ nameSpace: 'test', name: 'Relayout', version: '1.0.0', steps });
}

/** The same steps with a saved layout: everything stacked in one column, as an old sidecar has it. */
function withSavedColumn(steps: unknown[]): unknown[] {
  let y = 0;
  const place = (list: any[]): any[] => list.map(step => {
    const config = step.config && {
      ...step.config,
      ...(step.config.thenSteps && { thenSteps: place(step.config.thenSteps) }),
      ...(step.config.elseSteps && { elseSteps: place(step.config.elseSteps) }),
      ...(step.config.steps && { steps: place(step.config.steps) }),
      ...(step.config.compensate && { compensate: place(step.config.compensate) }),
      ...(step.config.branches && { branches: step.config.branches.map((b: any) => ({ ...b, steps: place(b.steps) })) }),
    };
    y += 150;
    return { ...step, ...(config && { config }), designer: { position: { x: 100, y } } };
  });
  return place(steps as any[]);
}

function positions(definition: WorkflowDefinition): Record<string, { x: number; y: number }> {
  return Object.fromEntries(definition.steps.map(step => [step.id, step.position]));
}

function overlaps(definition: WorkflowDefinition): string[] {
  const boxes = definition.steps.map(step => ({ id: step.id, ...step.position, w: step.size.width, h: step.size.height }));
  return boxes.flatMap((a, i) => boxes.slice(i + 1)
    .filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
    .map(b => `${a.id}~${b.id}`));
}

function logStep(id: string, metadata?: Record<string, unknown>): WorkflowStepDefinition {
  return {
    id, name: id, type: 'log', position: { x: 0, y: 0 }, size: { width: 200, height: 100 },
    config: {}, inputs: {}, properties: {}, inputPorts: [], outputPorts: [], metadata,
  };
}

describe('layoutDefinition', () => {
  it('lays a workflow with a saved layout out as if nothing were saved', () => {
    const saved = convert(withSavedColumn(STEPS));
    const unsaved = convert(STEPS);
    expect(positions(saved)).not.toEqual(positions(unsaved));

    expect(positions(layoutDefinition(saved))).toEqual(positions(unsaved));
  });

  it('changes nothing but positions', () => {
    const saved = convert(withSavedColumn(STEPS));
    const laidOut = layoutDefinition(saved);

    expect(laidOut.connections).toBe(saved.connections);
    laidOut.steps.forEach((step, index) => {
      expect({ ...step, position: null }).toEqual({ ...saved.steps[index], position: null });
    });
  });

  it('returns the same definition when every step is already in place', () => {
    const unsaved = convert(STEPS);

    expect(layoutDefinition(unsaved)).toBe(unsaved);
  });

  it('places steps added in the designer and steps in an unknown branch without overlaps', () => {
    const loaded = convert(STEPS);
    const definition: WorkflowDefinition = {
      ...loaded,
      steps: [
        ...loaded.steps,
        logStep('added'),
        logStep('stray', { parentStepId: 'check', branchName: 'maybe' }),
        logStep('orphan', { parentStepId: 'missing', branchName: 'then' }),
      ],
    };

    const laidOut = layoutDefinition(definition);
    const placed = positions(laidOut);
    const rightmost = Math.max(...laidOut.steps.filter(step => step.id !== 'stray').map(step => step.position.x));

    expect(overlaps(laidOut)).toEqual([]);
    // A step with no container, or one that is gone, joins the top-level chain.
    expect(placed.added.x).toBe(100);
    expect(placed.orphan.x).toBe(100);
    expect(placed.stray.x).toBeGreaterThan(rightmost);
  });

  it('moves branches aside where the drawn wires leave a container for the next step', () => {
    const loaded = convert([condition('guard', [log('work')]), log('next')]);
    const unwired: WorkflowDefinition = {
      ...loaded,
      connections: loaded.connections.filter(c => !(c.sourceStepId === 'guard' && c.targetStepId === 'next')),
    };

    expect(positions(layoutDefinition(loaded)).work.x).toBe(350);
    expect(positions(layoutDefinition(unwired)).work.x).toBe(100);
  });

  it('places steps whose containers nest each other in a cycle apart from the rest', () => {
    const definition: WorkflowDefinition = {
      ...convert([log('first')]),
      steps: [
        logStep('first'),
        { ...logStep('a', { parentStepId: 'b', branchName: 'then' }), type: 'condition' },
        { ...logStep('b', { parentStepId: 'a', branchName: 'then' }), type: 'condition' },
      ],
    };

    expect(overlaps(layoutDefinition(definition))).toEqual([]);
  });
});
