import type { MutableRefObject } from 'react';
import { renderHook, act } from '@testing-library/react';
import { useWebGLCanvas } from '../useWebGLCanvas';
import { calculateManhattanRoute } from '../circuitRouting';
import {
  PortType,
  SelectionState,
  StepDefinition,
  WorkflowStepDefinition,
} from '../../../types';

const mockRender = jest.fn();
const mockScene: {
  resize?: (width: number, height: number) => void;
  canvas?: HTMLCanvasElement;
  viewports: Array<{ bounds: { width: number; height: number } }>;
} = { viewports: [] };
const mockInteraction: { state?: { connectionPaths?: Array<{ id: string; points: Array<{ x: number; y: number }> }> } } = {};
const mockLabels: {
  options?: { onChange?: () => void };
  updateLabel: jest.Mock;
} = { updateLabel: jest.fn() };

jest.mock('../SceneManager', () => {
  const THREE = jest.requireActual('three');
  return {
    SceneManager: class {
      private readonly scene = new THREE.Scene();
      private readonly camera = new THREE.OrthographicCamera();
      private readonly canvas = document.createElement('canvas');
      private container: HTMLElement | null = null;
      initialize(container: HTMLElement) { this.container = container; }
      getScene() { return this.scene; }
      getCamera() { return this.camera; }
      getCanvas() { mockScene.canvas = this.canvas; return this.canvas; }
      getContainer() { return this.container; }
      setPostRenderCallback() {}
      setResizeCallback(callback: (width: number, height: number) => void) { mockScene.resize = callback; }
      private readonly bounds = { x: 0, y: 0, width: 760, height: 814 };
      getViewport() { return { zoom: 1, panX: 0, panY: 0, bounds: this.bounds }; }
      setViewport(viewport: { bounds: { width: number; height: number } }) { mockScene.viewports.push(viewport); }
      render() { mockRender(); }
      getMetrics() { return null; }
      dispose() {}
    },
  };
});

jest.mock('../GridRenderer', () => ({
  GridRenderer: class {
    initialize() {}
    setVisible() {}
    update() {}
    dispose() {}
  },
}));

jest.mock('../InteractionManager', () => ({
  InteractionManager: class {
    initialize() {}
    setEventHandlers() {}
    updateRenderState(state: typeof mockInteraction.state) { mockInteraction.state = state; }
    dispose() {}
  },
}));

jest.mock('../CircuitLabelRenderer', () => ({
  CircuitLabelRenderer: class {
    constructor(options: { onChange?: () => void }) { mockLabels.options = options; }
    initialize() {}
    updateLabel(...args: unknown[]) { mockLabels.updateLabel(...args); }
    removeLabel() {}
    render() {}
    resize() {}
    updateZoom() {}
    setInteracting() {}
    dispose() {}
  },
}));

jest.mock('../StepRenderer', () => ({ StepRenderer: class {} }));
jest.mock('../ConnectionRenderer', () => ({ ConnectionRenderer: class {} }));
jest.mock('../TextRenderer', () => ({ TextRenderer: class {} }));
jest.mock('../CSS2DLabelRenderer', () => ({ CSS2DLabelRenderer: class {} }));

function makeStep(id: string, x: number, y: number): WorkflowStepDefinition {
  return {
    id,
    name: id,
    type: 'task',
    position: { x, y },
    size: { width: 200, height: 100 },
    config: {},
    inputs: {},
    properties: {},
    inputPorts: [{ id: `${id}_in`, name: 'in', type: PortType.CONTROL_INPUT, position: { x: 0, y: 0 } }],
    outputPorts: [{ id: `${id}_out`, name: 'out', type: PortType.CONTROL_OUTPUT, position: { x: 0, y: 0 } }],
  };
}

const library = [{ id: 'task', name: 'Task', description: 'Runs a task' }] as unknown as StepDefinition[];
const viewport = { zoom: 1, panX: 0, panY: 0, bounds: { x: 0, y: 0, width: 800, height: 600 } };
const nextFrame = () => act(() => { jest.advanceTimersByTime(20); });

function setup() {
  const hook = renderHook(() => useWebGLCanvas());
  (hook.result.current.containerRef as MutableRefObject<HTMLDivElement>).current = document.createElement('div');
  act(() => { hook.result.current.initialize(); });
  return hook;
}

describe('useWebGLCanvas rendering', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    mockRender.mockClear();
    mockLabels.updateLabel.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('draws once after initialising and not again while nothing changes', () => {
    setup();
    expect(mockRender).not.toHaveBeenCalled();

    nextFrame();
    expect(mockRender).toHaveBeenCalledTimes(1);

    act(() => { jest.advanceTimersByTime(1000); });
    expect(mockRender).toHaveBeenCalledTimes(1);
  });

  it('draws a single frame for several changes made before it', () => {
    const { result } = setup();
    nextFrame();

    act(() => {
      result.current.updateWorkflow([makeStep('a', 0, 0)], [], library);
      result.current.updateViewport({ ...viewport, zoom: 0.5 });
      result.current.setGridVisible(false);
      result.current.setConnectionPreview({ startPoint: { x: 0, y: 0 }, currentPoint: { x: 50, y: 50 }, sourcePortType: 'output' });
    });
    nextFrame();

    expect(mockRender).toHaveBeenCalledTimes(2);
  });

  it('draws again when the canvas resizes or a label popup opens', () => {
    setup();
    nextFrame();

    act(() => { mockScene.resize!(1024, 768); });
    nextFrame();
    expect(mockRender).toHaveBeenCalledTimes(2);

    act(() => { mockLabels.options!.onChange!(); });
    nextFrame();
    expect(mockRender).toHaveBeenCalledTimes(3);
  });

  it('drops a pending frame when disposed', () => {
    const { result } = setup();
    act(() => { result.current.dispose(); });
    nextFrame();
    expect(mockRender).not.toHaveBeenCalled();
  });

  it('only rewrites labels whose content or position changed', () => {
    const { result } = setup();
    const steps = [makeStep('a', 0, 0), makeStep('b', 0, 200)];

    act(() => { result.current.updateWorkflow(steps, [], library); });
    expect(mockLabels.updateLabel).toHaveBeenCalledTimes(2);

    act(() => { result.current.updateWorkflow(steps, [], library); });
    expect(mockLabels.updateLabel).toHaveBeenCalledTimes(2);

    act(() => { result.current.updateWorkflow([steps[0], makeStep('b', 40, 200)], [], library); });
    expect(mockLabels.updateLabel).toHaveBeenCalledTimes(3);
    expect(mockLabels.updateLabel.mock.calls[2][0]).toBe('b');
  });

  it('keeps the canvas size when the designer viewport carries placeholder bounds', () => {
    const { result } = setup();

    act(() => {
      result.current.updateViewport({ zoom: 0.5, panX: 10, panY: 20, bounds: { x: 0, y: 0, width: 0, height: 0 } });
    });

    expect(mockScene.viewports[mockScene.viewports.length - 1]).toMatchObject({
      zoom: 0.5,
      panX: 10,
      panY: 20,
      bounds: { width: 760, height: 814 },
    });
  });

  it('keeps step descriptions when only the selection changes', () => {
    const { result } = setup();
    act(() => { result.current.updateWorkflow([makeStep('a', 0, 0)], [], library); });

    const selection: SelectionState = { selectedSteps: new Set(['a']), selectedConnections: new Set() };
    act(() => { result.current.updateSelection(selection); });

    const [, , options] = mockLabels.updateLabel.mock.calls[mockLabels.updateLabel.mock.calls.length - 1];
    expect(options).toMatchObject({ selected: true, description: 'Runs a task' });
  });
  it('reports when it is ready, so a memoized canvas re-renders without a prop change', () => {
    const { result } = renderHook(() => useWebGLCanvas());
    (result.current.containerRef as MutableRefObject<HTMLDivElement>).current = document.createElement('div');
    expect(result.current.isInitialized).toBe(false);

    act(() => { result.current.initialize(); });
    expect(result.current.isInitialized).toBe(true);

    act(() => { result.current.dispose(); });
    expect(result.current.isInitialized).toBe(false);
  });

  it('draws again when the WebGL context is restored, until disposed', () => {
    const { result } = setup();
    nextFrame();
    mockRender.mockClear();

    act(() => { mockScene.canvas!.dispatchEvent(new Event('webglcontextrestored')); });
    nextFrame();
    expect(mockRender).toHaveBeenCalledTimes(1);

    act(() => { result.current.dispose(); });
    act(() => { mockScene.canvas!.dispatchEvent(new Event('webglcontextrestored')); });
    nextFrame();
    expect(mockRender).toHaveBeenCalledTimes(1);
  });

  it('uses the first step definition when a custom type reuses a built-in id', () => {
    const { result } = setup();
    const withDuplicate = [
      { id: 'task', name: 'Task', description: 'Built-in task' },
      { id: 'task', name: 'Custom task', description: 'Custom task' },
    ] as unknown as StepDefinition[];

    act(() => { result.current.updateWorkflow([makeStep('a', 0, 0)], [], withDuplicate); });

    expect(mockLabels.updateLabel.mock.calls[0][2]).toMatchObject({ description: 'Built-in task' });
  });

  it('records the routed path of each connection for hit testing', () => {
    const { result } = setup();
    const steps = [makeStep('a', 0, 0), makeStep('b', 400, 300)];
    const connection = { id: 'c', sourceStepId: 'a', sourcePortId: 'a_out', targetStepId: 'b', targetPortId: 'b_in' };

    act(() => { result.current.updateWorkflow(steps, [connection], library); });

    const paths = mockInteraction.state?.connectionPaths ?? [];
    expect(paths).toHaveLength(1);
    const [path] = paths;
    expect(path.id).toBe('c');
    expect(path.points.length).toBeGreaterThan(2);
    expect(path.points).toEqual(calculateManhattanRoute(path.points[0], path.points[path.points.length - 1]));
  });
});
