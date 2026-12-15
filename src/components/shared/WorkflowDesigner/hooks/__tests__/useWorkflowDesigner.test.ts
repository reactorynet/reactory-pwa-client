import { renderHook, act } from '@testing-library/react';
import { useWorkflowDesigner } from '../useWorkflowDesigner';
import { PortType, WorkflowDefinition, WorkflowStepDefinition } from '../../types';

function makeStep(id: string, y: number, payloadSize = 0): WorkflowStepDefinition {
  const config = { payload: 'x'.repeat(payloadSize), nested: { level: { value: id } } };
  return {
    id,
    name: `Step ${id}`,
    type: 'task',
    position: { x: 100, y },
    size: { width: 200, height: 100 },
    config,
    inputs: {},
    properties: { ...config },
    inputPorts: [{ id: `${id}_in`, name: 'in', type: PortType.CONTROL_INPUT, position: { x: 0, y: 0 } }],
    outputPorts: [{ id: `${id}_out`, name: 'out', type: PortType.CONTROL_OUTPUT, position: { x: 0, y: 0 } }],
  };
}

function makeDefinition(stepCount: number, payloadSize = 0): WorkflowDefinition {
  const steps = Array.from({ length: stepCount }, (_, i) => makeStep(`s${i}`, i * 150, payloadSize));
  return {
    id: 'test.Workflow@1.0.0',
    name: 'Workflow',
    version: '1.0.0',
    namespace: 'test',
    description: '',
    tags: [],
    steps,
    connections: steps.slice(1).map((step, i) => ({
      id: `c${i}`,
      sourceStepId: steps[i].id,
      sourcePortId: `${steps[i].id}_out`,
      targetStepId: step.id,
      targetPortId: `${step.id}_in`,
    })),
    variables: [],
    configuration: {},
    metadata: { canvas: { zoom: 1, panX: 0, panY: 0 }, ui: { selectedItems: [] }, yamlSource: 'steps: []' },
  } as WorkflowDefinition;
}

function setup(definition: WorkflowDefinition, extra: Partial<Parameters<typeof useWorkflowDesigner>[0]> = {}) {
  return renderHook(() => useWorkflowDesigner({ initialDefinition: definition, ...extra }));
}

describe('useWorkflowDesigner', () => {
  it('updates one step without copying or mutating the rest of the definition', () => {
    const initial = makeDefinition(50, 10_000);
    const snapshot = JSON.stringify(initial);
    const { result } = setup(initial);

    act(() => { result.current.updateStep('s10', { position: { x: 300, y: 1500 } }); });

    const next = result.current.definition;
    expect(next).not.toBe(initial);
    expect(next.steps[10].position).toEqual({ x: 300, y: 1500 });
    expect(next.steps[10].config).toBe(initial.steps[10].config);
    next.steps.forEach((step, i) => {
      if (i !== 10) expect(step).toBe(initial.steps[i]);
    });
    expect(next.connections).toBe(initial.connections);
    expect(next.metadata).toBe(initial.metadata);
    expect(JSON.stringify(initial)).toBe(snapshot);
  });

  it('undoes and redoes back to the exact previous definitions and tracks dirty state by identity', () => {
    const initial = makeDefinition(5);
    const { result } = setup(initial);
    expect(result.current.isDirty).toBe(false);

    act(() => { result.current.updateStep('s1', { name: 'Renamed' }); });
    const edited = result.current.definition;
    expect(result.current.isDirty).toBe(true);
    expect(result.current.historyState).toMatchObject({ canUndo: true, canRedo: false, currentIndex: 0 });

    act(() => { result.current.undo(); });
    expect(result.current.definition).toBe(initial);
    expect(result.current.isDirty).toBe(false);
    expect(result.current.historyState).toMatchObject({ canUndo: false, canRedo: true, currentIndex: -1 });

    act(() => { result.current.redo(); });
    expect(result.current.definition).toBe(edited);
    expect(result.current.isDirty).toBe(true);
  });

  it('records every edit made within a single event handler', () => {
    const initial = makeDefinition(6);
    const { result } = setup(initial);

    act(() => {
      result.current.removeStep('s1');
      result.current.removeStep('s2');
      result.current.removeStep('s3');
    });

    expect(result.current.definition.steps.map(s => s.id)).toEqual(['s0', 's4', 's5']);
    expect(result.current.historyState.currentIndex).toBe(2);

    act(() => { result.current.undo(); });
    expect(result.current.definition.steps.map(s => s.id)).toEqual(['s0', 's3', 's4', 's5']);
    act(() => { result.current.undo(); });
    act(() => { result.current.undo(); });
    expect(result.current.definition).toBe(initial);
  });

  it('removes a step together with its connections', () => {
    const initial = makeDefinition(3);
    const { result } = setup(initial);

    act(() => { result.current.removeStep('s1'); });

    expect(result.current.definition.steps.map(s => s.id)).toEqual(['s0', 's2']);
    expect(result.current.definition.connections).toEqual([]);
  });

  it('caps history at maxHistorySize, dropping the oldest entries', () => {
    const initial = makeDefinition(2);
    const { result } = setup(initial, { maxHistorySize: 3 });

    for (let i = 1; i <= 5; i++) {
      act(() => { result.current.updateStep('s0', { position: { x: i, y: 0 } }); });
    }
    expect(result.current.historyState).toMatchObject({ canUndo: true, currentIndex: 2, maxHistorySize: 3 });

    act(() => { result.current.undo(); });
    act(() => { result.current.undo(); });
    act(() => { result.current.undo(); });
    expect(result.current.historyState.canUndo).toBe(false);
    expect(result.current.definition.steps[0].position).toEqual({ x: 2, y: 0 });
  });

  it('starts a new branch of history after undo followed by an edit', () => {
    const initial = makeDefinition(2);
    const { result } = setup(initial);

    act(() => { result.current.updateStep('s0', { name: 'A' }); });
    act(() => { result.current.updateStep('s0', { name: 'B' }); });
    act(() => { result.current.undo(); });
    act(() => { result.current.updateStep('s0', { name: 'C' }); });

    expect(result.current.historyState).toMatchObject({ canRedo: false, currentIndex: 1 });
    act(() => { result.current.undo(); });
    expect(result.current.definition.steps[0].name).toBe('A');
  });

  it('saves the definition with the current viewport and selection and marks it clean', async () => {
    const initial = makeDefinition(3);
    const onSave = jest.fn().mockResolvedValue(undefined);
    const { result } = setup(initial, { onSave });

    act(() => {
      result.current.updateStep('s0', { name: 'Edited' });
      result.current.setViewport({ zoom: 0.5, panX: 10, panY: 20, bounds: { x: 0, y: 0, width: 0, height: 0 } });
      result.current.setSelection({ selectedSteps: new Set(['s2']), selectedConnections: new Set() });
    });
    await act(async () => { await result.current.save(); });

    expect(onSave).toHaveBeenCalledTimes(1);
    const saved: WorkflowDefinition = onSave.mock.calls[0][0];
    expect(saved.metadata?.canvas).toMatchObject({ zoom: 0.5, panX: 10, panY: 20 });
    expect(saved.metadata?.ui?.selectedItems).toEqual(['s2']);
    expect(saved.metadata?.yamlSource).toBe('steps: []');
    expect(saved.steps[0].name).toBe('Edited');
    expect(initial.metadata?.canvas).toEqual({ zoom: 1, panX: 0, panY: 0 });
    expect(result.current.definition).toBe(saved);
    expect(result.current.isDirty).toBe(false);
  });

  it('keeps the validation result when an edit leaves the findings unchanged', () => {
    const initial = makeDefinition(3);
    initial.steps[2] = { ...initial.steps[2], name: initial.steps[1].name };
    const onValidationChange = jest.fn();
    const { result } = setup(initial, { onValidationChange });
    const flagged = result.current.validationResult;
    const validate = result.current.validate;
    expect(flagged.errors.map(e => e.stepId)).toEqual(['s1', 's2']);

    act(() => { result.current.updateStep('s0', { position: { x: 900, y: 0 } }); });
    expect(result.current.validationResult).toBe(flagged);
    expect(onValidationChange).toHaveBeenLastCalledWith(flagged);

    act(() => { result.current.updateStep('s2', { name: 'Unique' }); });
    expect(result.current.validationResult).not.toBe(flagged);
    expect(result.current.validationResult.errors).toEqual([]);
    expect(onValidationChange).toHaveBeenLastCalledWith(result.current.validationResult);

    expect(result.current.validate).toBe(validate);
    expect(result.current.validate()).toBe(result.current.validationResult);
  });

  it('is not dirty once an edit has been reversed by hand', () => {
    const initial = makeDefinition(3);
    const { result } = setup(initial);
    const start = initial.steps[1].position;

    act(() => { result.current.updateStep('s1', { position: { x: 900, y: 40 } }); });
    expect(result.current.isDirty).toBe(true);

    act(() => { result.current.updateStep('s1', { position: { ...start } }); });
    expect(result.current.definition).not.toBe(initial);
    expect(result.current.isDirty).toBe(false);

    act(() => { result.current.updateStep('s1', { config: { ...initial.steps[1].config, payload: 'changed' } }); });
    expect(result.current.isDirty).toBe(true);
  });

  it('adopts a replaced definition as saved, with nothing to undo back to', () => {
    const { result } = setup(makeDefinition(1));
    const loaded = makeDefinition(4);

    act(() => { result.current.replaceDefinition(loaded); });
    expect(result.current.definition).toBe(loaded);
    expect(result.current.isDirty).toBe(false);
    expect(result.current.historyState.canUndo).toBe(false);

    act(() => { result.current.updateStep('s2', { name: 'Edited' }); });
    act(() => { result.current.undo(); });
    expect(result.current.definition).toBe(loaded);
    expect(result.current.historyState.canUndo).toBe(false);
  });

  it('saves the viewport and selection that load, reset and step removal leave behind', async () => {
    const loaded = makeDefinition(3);
    loaded.metadata = { ...loaded.metadata, canvas: { zoom: 2, panX: 30, panY: 40 }, ui: { selectedItems: ['s1'] } };
    const onSave = jest.fn().mockResolvedValue(undefined);
    const onLoad = jest.fn().mockResolvedValue(loaded);
    const { result } = setup(makeDefinition(2), { onSave, onLoad });

    act(() => { result.current.setViewport({ zoom: 0.5, panX: 5, panY: 5, bounds: { x: 0, y: 0, width: 0, height: 0 } }); });
    await act(async () => { await result.current.load('test.Loaded@1.0.0'); });
    await act(async () => { await result.current.save(); });
    expect(onSave.mock.calls[0][0].metadata).toMatchObject({ canvas: { zoom: 2, panX: 30, panY: 40 }, ui: { selectedItems: ['s1'] } });

    act(() => { result.current.removeStep('s1'); });
    await act(async () => { await result.current.save(); });
    expect(onSave.mock.calls[1][0].metadata.ui.selectedItems).toEqual([]);

    act(() => { result.current.reset(); });
    act(() => { result.current.addStep(makeStep('new', 0)); });
    await act(async () => { await result.current.save(); });
    expect(onSave.mock.calls[2][0].metadata).toMatchObject({ canvas: { zoom: 1, panX: 0, panY: 0 }, ui: { selectedItems: [] } });
  });

  it('ignores updates for unknown steps and connections without adding history', () => {
    const initial = makeDefinition(2);
    const { result } = setup(initial);

    act(() => {
      result.current.updateStep('missing', { name: 'x' });
      result.current.removeStep('missing');
      result.current.removeConnection('missing');
    });

    expect(result.current.definition).toBe(initial);
    expect(result.current.historyState.canUndo).toBe(false);
  });
});
