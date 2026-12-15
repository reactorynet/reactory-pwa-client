import { convertYamlToDesignerDefinition } from '../utils';
import type { WorkflowDefinition } from '../types';

function convert(steps: Record<string, unknown>[], connections?: Record<string, unknown>[]): WorkflowDefinition {
  return convertYamlToDesignerDefinition({
    nameSpace: 'test',
    name: 'SagaBodies',
    version: '1.0.0',
    steps,
    ...(connections ? { designer: { connections } } : {}),
  });
}

const log = (id: string) => ({ id, type: 'log', config: { message: id } });
const at = (x: number, y: number) => ({ designer: { position: { x, y } } });

function overlaps(definition: WorkflowDefinition): string[] {
  const boxes = definition.steps.map(step => ({ id: step.id, ...step.position, w: step.size.width, h: step.size.height }));
  return boxes.flatMap((a, i) => boxes.slice(i + 1)
    .filter(b => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h)
    .map(b => `${a.id}/${b.id}`));
}

function enteredFrom(definition: WorkflowDefinition, containerId: string, portName: string, targetId: string): boolean {
  const container = definition.steps.find(step => step.id === containerId)!;
  const port = container.outputPorts.find(item => item.name === portName);
  return Boolean(port) && definition.connections.some(c =>
    c.sourceStepId === containerId && c.sourcePortId === port!.id && c.targetStepId === targetId);
}

describe('convertYamlToDesignerDefinition saga bodies', () => {
  it('shows the saga body and its compensation steps, each entered from its own port', () => {
    const definition = convert([
      { id: 'order', type: 'saga', config: { steps: [log('reserve'), log('charge')], compensate: [log('refund'), log('release')] } },
      log('ship'),
    ]);
    const meta = (id: string) => definition.steps.find(step => step.id === id)?.metadata;

    expect(meta('reserve')).toMatchObject({ parentStepId: 'order', branchName: 'saga_body' });
    expect(meta('refund')).toMatchObject({ parentStepId: 'order', branchName: 'compensate' });
    expect(enteredFrom(definition, 'order', 'saga_body', 'reserve')).toBe(true);
    expect(enteredFrom(definition, 'order', 'compensate', 'refund')).toBe(true);
    expect(definition.connections).toContainEqual(expect.objectContaining({ sourceStepId: 'reserve', targetStepId: 'charge' }));
    expect(definition.connections).toContainEqual(expect.objectContaining({ sourceStepId: 'refund', targetStepId: 'release' }));
    expect(overlaps(definition)).toEqual([]);
  });

  it('reads compensation steps listed under compensateSteps', () => {
    const definition = convert([{ id: 'order', type: 'saga', config: { steps: [log('reserve')], compensateSteps: [log('release')] } }]);

    expect(enteredFrom(definition, 'order', 'compensate', 'release')).toBe(true);
  });

  it('gives an unsaved saga body its own column beside a saved layout, wired despite saved connections', () => {
    const definition = convert([
      { ...log('first'), ...at(100, 100) },
      { id: 'order', type: 'saga', config: { steps: [log('reserve')], compensate: [log('release')] }, ...at(100, 250) },
      { ...log('ship'), ...at(100, 400) },
    ], [{ id: 'saved', sourceStepId: 'first', sourcePort: 'first_out', targetStepId: 'order', targetPort: 'order_in' }]);
    const position = (id: string) => definition.steps.find(step => step.id === id)!.position;

    expect(position('reserve')).toEqual({ x: 500, y: 250 });
    expect(position('release').x).toBe(500);
    expect(position('release').y).toBeGreaterThan(250);
    expect(enteredFrom(definition, 'order', 'saga_body', 'reserve')).toBe(true);
    expect(enteredFrom(definition, 'order', 'compensate', 'release')).toBe(true);
    expect(overlaps(definition)).toEqual([]);
  });
});
