import { convertYamlToDesignerDefinition } from '../utils';
import type { WorkflowDefinition } from '../types';

const step = (id: string, x: number, y: number) => ({
  id, type: 'log', config: { message: id }, designer: { position: { x, y } },
});

function positions(steps: Record<string, unknown>[]): Record<string, { x: number; y: number }> {
  const definition: WorkflowDefinition = convertYamlToDesignerDefinition({ nameSpace: 'test', name: 'SavedLayout', version: '1.0.0', steps });
  return Object.fromEntries(definition.steps.map(item => [item.id, item.position]));
}

describe('convertYamlToDesignerDefinition saved layout', () => {
  it('moves a step saved on top of an earlier one to the nearest free spot in its row', () => {
    const placed = positions([step('a', 100, 100), step('b', 100, 100), step('c', 100, 100), step('d', 100, 250)]);

    expect(placed.a).toEqual({ x: 100, y: 100 });
    expect(placed.b).toEqual({ x: 350, y: 100 });
    expect(placed.c).toEqual({ x: 600, y: 100 });
    expect(placed.d).toEqual({ x: 100, y: 250 });
  });

  it('keeps a step whose saved spot is free and moves past it', () => {
    const placed = positions([step('a', 100, 100), step('b', 350, 100), step('c', 100, 100)]);

    expect(placed.b).toEqual({ x: 350, y: 100 });
    expect(placed.c).toEqual({ x: 600, y: 100 });
  });
});
