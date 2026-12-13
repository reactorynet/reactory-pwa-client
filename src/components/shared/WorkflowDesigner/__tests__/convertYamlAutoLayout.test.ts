import { convertYamlToDesignerDefinition } from '../utils';
import type { WorkflowDefinition } from '../types';

const log = (id: string) => ({ id, type: 'log', config: { message: id } });
const condition = (id: string, thenSteps: unknown[], elseSteps: unknown[] = []) => ({
  id, type: 'condition', config: { condition: 'vars.ok', thenSteps, elseSteps },
});

function convert(steps: unknown[]): WorkflowDefinition {
  return convertYamlToDesignerDefinition({ nameSpace: 'test', name: 'AutoLayout', version: '1.0.0', steps });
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

function extent(definition: WorkflowDefinition): { width: number; height: number } {
  const xs = definition.steps.flatMap(step => [step.position.x, step.position.x + step.size.width]);
  const ys = definition.steps.flatMap(step => [step.position.y, step.position.y + step.size.height]);
  return { width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
}

describe('convertYamlToDesignerDefinition auto layout', () => {
  it('keeps a plain chain in one column', () => {
    const placed = positions(convert([log('a'), log('b'), log('c')]));

    expect(placed.a).toEqual({ x: 100, y: 100 });
    expect(placed.b).toEqual({ x: 100, y: 250 });
    expect(placed.c).toEqual({ x: 100, y: 400 });
    expect(placed.__start__).toEqual({ x: 100, y: -50 });
    expect(placed.__end__).toEqual({ x: 100, y: 550 });
  });

  it('puts then and else side by side right of a condition that has a next step, and the next step below both', () => {
    const placed = positions(convert([
      condition('check', [log('yes1'), log('yes2')], [log('no')]),
      log('after'),
    ]));

    expect(placed.check).toEqual({ x: 100, y: 100 });
    expect(placed.yes1).toEqual({ x: 350, y: 250 });
    expect(placed.yes2).toEqual({ x: 350, y: 400 });
    expect(placed.no).toEqual({ x: 600, y: 250 });
    // The wire from check to after runs down the free column at x = 100.
    expect(placed.after).toEqual({ x: 100, y: 550 });
  });

  it('puts the then branch straight below a condition that ends its chain', () => {
    const placed = positions(convert([
      log('first'),
      condition('guard', [log('work')], [log('skip')]),
    ]));

    expect(placed.guard).toEqual({ x: 100, y: 250 });
    expect(placed.work).toEqual({ x: 100, y: 400 });
    expect(placed.skip).toEqual({ x: 350, y: 400 });
    expect(placed.__end__).toEqual({ x: 100, y: 550 });
  });

  it('places parallel branches in adjacent columns, each as wide as what it nests', () => {
    const placed = positions(convert([
      {
        id: 'fan',
        type: 'parallel',
        config: {
          branches: [
            { name: 'a', steps: [condition('aCheck', [log('aYes')], [log('aNo')]), log('aDone')] },
            { name: 'b', steps: [log('b1')] },
          ],
        },
      },
      log('join'),
    ]));

    expect(placed.fan).toEqual({ x: 100, y: 100 });
    expect(placed.aCheck).toEqual({ x: 350, y: 250 });
    expect(placed.aYes).toEqual({ x: 600, y: 400 });
    expect(placed.aNo).toEqual({ x: 850, y: 400 });
    expect(placed.aDone).toEqual({ x: 350, y: 550 });
    // Branch a spans x 350..1050, so branch b starts after it.
    expect(placed.b1).toEqual({ x: 1100, y: 250 });
    expect(placed.join).toEqual({ x: 100, y: 700 });
  });

  it('packs a short else branch beside a then branch that only widens further down', () => {
    const placed = positions(convert([
      condition('check', [log('t1'), log('t2'), condition('inner', [log('x')], [log('y')])], [log('no')]),
      log('after'),
    ]));

    expect(placed.inner).toEqual({ x: 350, y: 550 });
    expect(placed.x).toEqual({ x: 350, y: 700 });
    expect(placed.y).toEqual({ x: 600, y: 700 });
    // The then branch is one step wide in the rows beside and below "no".
    expect(placed.no).toEqual({ x: 600, y: 250 });
    expect(placed.after).toEqual({ x: 100, y: 850 });
  });

  it('keeps a branch a clear row above another branch it is packed beside', () => {
    const placed = positions(convert([
      condition('check', [condition('inner', [log('x')], [log('y')])], [log('no')]),
      log('after'),
    ]));

    // At x = 600, "no" would sit straight above "y", one row up, and read as the step before it.
    expect(placed.y).toEqual({ x: 600, y: 400 });
    expect(placed.no).toEqual({ x: 850, y: 250 });
  });

  it('moves branches aside only when the container is wired to the next step', () => {
    const placed = positions(convert([
      log('first'),
      condition('guard', [log('work')], [log('skip')]),
      { ...log('dependsOnGuard'), dependsOn: ['guard'] },
      condition('gate', [log('go')]),
      { ...log('dependsOnFirst'), dependsOn: 'first' },
    ]));

    expect(placed.work.x).toBe(350);
    expect(placed.go.x).toBe(100);
  });

  it('indents loop and saga bodies right of their container even when nothing follows', () => {
    const placed = positions(convert([
      { id: 'poll', type: 'while', config: { condition: 'vars.n < 3', steps: [log('tick'), log('tock')] } },
      {
        id: 'order',
        type: 'saga',
        config: { steps: [log('reserve'), log('charge')], compensate: [log('release')] },
      },
    ]));

    expect(placed.poll).toEqual({ x: 100, y: 100 });
    expect(placed.tick).toEqual({ x: 350, y: 250 });
    expect(placed.tock).toEqual({ x: 350, y: 400 });
    expect(placed.order).toEqual({ x: 100, y: 550 });
    expect(placed.reserve).toEqual({ x: 350, y: 700 });
    expect(placed.charge).toEqual({ x: 350, y: 850 });
    expect(placed.release).toEqual({ x: 600, y: 700 });
  });

  it('never overlaps deeply nested branches', () => {
    let counter = 0;
    const id = (prefix: string) => `${prefix}${counter++}`;
    const nest = (depth: number): unknown[] => (depth === 0
      ? [log(id('leaf')), log(id('leaf'))]
      : [
        log(id('s')),
        condition(id('c'), nest(depth - 1), depth % 2 ? nest(depth - 2 < 0 ? 0 : depth - 2) : []),
        { id: id('w'), type: 'while', config: { condition: 'x', steps: nest(depth - 1) } },
        { id: id('p'), type: 'parallel', config: { branches: [{ name: 'l', steps: nest(depth - 1) }, { name: 'r', steps: [log(id('r'))] }] } },
        log(id('s')),
      ]);
    const definition = convert(nest(4));

    expect(definition.steps.length).toBeGreaterThan(100);
    expect(overlaps(definition)).toEqual([]);
  });

  it('wraps a very long workflow into columns that zoom-to-fit can show', () => {
    const steps = Array.from({ length: 600 }, (_, i) => log(`step${i}`));
    const definition = convert(steps);
    const { width, height } = extent(definition);
    const columns = new Set(definition.steps.map(step => step.position.x));

    expect(overlaps(definition)).toEqual([]);
    expect(columns.size).toBeGreaterThan(1);
    // The designer canvas (760 x 814 at a 1440 x 900 window) shows it all above the 5% minimum zoom.
    expect(Math.min(760 / width, 814 / height)).toBeGreaterThan(0.05);
    // Each column holds at least 20 rows.
    const perColumn = [...columns].map(x => definition.steps.filter(step => step.position.x === x).length);
    expect(Math.min(...perColumn.slice(0, -1))).toBeGreaterThanOrEqual(20);
    // The chain continues at the top of the next column.
    const first = definition.steps.find(step => step.id === 'step0')!.position;
    const wrapped = definition.steps.find(step => step.position.x > first.x && step.id.startsWith('step'))!;
    expect(wrapped.position.y).toBe(first.y);
  });

  it('keeps a workflow that fits at a readable zoom in one column', () => {
    const definition = convert(Array.from({ length: 30 }, (_, i) => log(`step${i}`)));

    expect(new Set(definition.steps.map(step => step.position.x))).toEqual(new Set([100]));
  });

  it('places steps that share an id apart', () => {
    const definition = convert([log('same'), condition('check', [log('same')]), log('after')]);

    expect(overlaps(definition)).toEqual([]);
  });

  it('leaves the layout of a workflow with any saved position to the saved-layout rules', () => {
    const placed = positions(convert([
      { ...log('saved'), designer: { position: { x: 700, y: 100 } } },
      condition('check', [log('yes')], [log('no')]),
      log('after'),
    ]));

    expect(placed.saved).toEqual({ x: 700, y: 100 });
    // The single auto column, as before the branch-aware layout.
    expect(placed.check.x).toBe(100);
    expect(placed.yes.x).toBe(100);
    expect(placed.no.x).toBe(100);
    expect(placed.after.x).toBe(100);
  });
});
