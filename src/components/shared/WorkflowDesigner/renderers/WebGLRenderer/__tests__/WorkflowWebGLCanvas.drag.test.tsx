import React from 'react';
import { render, act } from '@testing-library/react';
import { createMockReactorySDK } from '../../../../../reactory/form-engine/testing/mockReactorySDK';
import WorkflowWebGLCanvas from '../WorkflowWebGLCanvas';
import type { WebGLCanvasEvents } from '../types';
import {
  DragType,
  PortType,
  WorkflowCanvasProps,
  WorkflowDefinition,
  WorkflowStepDefinition,
} from '../../../types';

const MockBox = React.forwardRef<HTMLDivElement, { children?: React.ReactNode }>(
  ({ children }, ref) => <div ref={ref}>{children}</div>
);
MockBox.displayName = 'MockBox';

const mockSdk = Object.assign(createMockReactorySDK(), {
  muiTheme: { palette: { background: { paper: '#ffffff' } } },
  getComponents: () => ({ Material: { MaterialCore: { Box: MockBox, Typography: MockBox } } }),
});

jest.mock('@reactory/client-core/api', () => ({
  useReactory: () => mockSdk,
}));

const mockCanvas = {
  containerRef: { current: null },
  initialize: jest.fn(),
  updateWorkflow: jest.fn(),
  updateViewport: jest.fn(),
  updateSelection: jest.fn(),
  updateValidation: jest.fn(),
  setConnectionPreview: jest.fn(),
  setEventHandlers: jest.fn(),
  setGridVisible: jest.fn(),
  setLabelsVisible: jest.fn(),
  toggleStepInfo: jest.fn(),
  getMetrics: jest.fn(() => null),
  screenToWorld: jest.fn((p: unknown) => p),
  worldToScreen: jest.fn((p: unknown) => p),
  getStepGeometry: jest.fn(() => []),
  render: jest.fn(),
  dispose: jest.fn(),
  isInitialized: true,
};

jest.mock('../useWebGLCanvas', () => ({
  useWebGLCanvas: () => mockCanvas,
}));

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

function makeDefinition(steps: WorkflowStepDefinition[]): WorkflowDefinition {
  return {
    id: 'test.Drag@1.0.0',
    name: 'Drag',
    version: '1.0.0',
    namespace: 'test',
    steps,
    connections: [],
    variables: [],
  } as unknown as WorkflowDefinition;
}

function makeProps(definition: WorkflowDefinition): WorkflowCanvasProps {
  return {
    definition,
    stepLibrary: [],
    viewport: { zoom: 1, panX: 0, panY: 0, bounds: { x: 0, y: 0, width: 800, height: 600 } },
    selection: { selectedSteps: new Set(), selectedConnections: new Set() },
    dragState: { isDragging: false, dragType: DragType.NONE },
    validationResult: { isValid: true, errors: [], warnings: [], infos: [] },
    showGrid: true,
    snapToGrid: true,
    readonly: false,
    onStepMove: jest.fn(),
    onStepResize: jest.fn(),
    onStepSelect: jest.fn(),
    onStepDoubleClick: jest.fn(),
    onConnectionCreate: jest.fn(),
    onConnectionSelect: jest.fn(),
    onCanvasClick: jest.fn(),
    onViewportChange: jest.fn(),
    onStepCreate: jest.fn(),
  };
}

function handlers(): Partial<WebGLCanvasEvents> {
  const calls = mockCanvas.setEventHandlers.mock.calls;
  return calls[calls.length - 1][0];
}

function lastRenderedPosition(stepId: string) {
  const calls = mockCanvas.updateWorkflow.mock.calls;
  const steps: WorkflowStepDefinition[] = calls[calls.length - 1][0];
  return steps.find(s => s.id === stepId)?.position;
}

describe('WorkflowWebGLCanvas step drag', () => {
  const stepA = makeStep('a', 100, 100);
  const stepB = makeStep('b', 100, 300);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('previews the drag in the scene and commits a single move on drop', () => {
    const definition = makeDefinition([stepA, stepB]);
    const props = makeProps(definition);
    render(<WorkflowWebGLCanvas {...props} />);
    mockCanvas.updateWorkflow.mockClear();

    act(() => { handlers().onStepDragStart!('a', { x: 110, y: 110 }); });
    act(() => {
      for (let i = 1; i <= 20; i++) {
        handlers().onStepDrag!('a', { x: 110 + i * 3, y: 110 + i }, { x: 3, y: 1 });
      }
    });

    expect(props.onStepMove).not.toHaveBeenCalled();
    expect(mockCanvas.updateWorkflow).not.toHaveBeenCalled();

    act(() => { jest.advanceTimersByTime(20); });

    expect(mockCanvas.updateWorkflow).toHaveBeenCalledTimes(1);
    const previewSteps: WorkflowStepDefinition[] = mockCanvas.updateWorkflow.mock.calls[0][0];
    expect(previewSteps.find(s => s.id === 'a')?.position).toEqual({ x: 160, y: 120 });
    expect(previewSteps.find(s => s.id === 'b')).toBe(stepB);

    act(() => { handlers().onStepDragEnd!('a', { x: 170, y: 130 }); });

    expect(props.onStepMove).toHaveBeenCalledTimes(1);
    expect(props.onStepMove).toHaveBeenCalledWith('a', { x: 160, y: 120 });
  });

  it('does not commit a click or a jitter that stays in the same grid cell', () => {
    const props = makeProps(makeDefinition([stepA, stepB]));
    render(<WorkflowWebGLCanvas {...props} />);

    act(() => { handlers().onStepDragStart!('a', { x: 110, y: 110 }); });
    act(() => { handlers().onStepDrag!('a', { x: 113, y: 112 }, { x: 3, y: 2 }); });
    act(() => { handlers().onStepDragEnd!('a', { x: 113, y: 112 }); });
    act(() => { jest.advanceTimersByTime(20); });

    expect(props.onStepMove).not.toHaveBeenCalled();
  });

  it('commits the latest position when dropped before the preview frame runs', () => {
    const props = makeProps(makeDefinition([stepA, stepB]));
    render(<WorkflowWebGLCanvas {...props} />);
    mockCanvas.updateWorkflow.mockClear();

    act(() => { handlers().onStepDragStart!('a', { x: 110, y: 110 }); });
    act(() => { handlers().onStepDrag!('a', { x: 250, y: 110 }, { x: 140, y: 0 }); });
    act(() => { handlers().onStepDragEnd!('a', { x: 250, y: 110 }); });
    act(() => { jest.advanceTimersByTime(20); });

    expect(props.onStepMove).toHaveBeenCalledWith('a', { x: 240, y: 100 });
    expect(mockCanvas.updateWorkflow).not.toHaveBeenCalled();
  });

  it('keeps the dragged position when the definition changes mid-drag', () => {
    const props = makeProps(makeDefinition([stepA, stepB]));
    const { rerender } = render(<WorkflowWebGLCanvas {...props} />);

    act(() => { handlers().onStepDragStart!('a', { x: 110, y: 110 }); });
    act(() => { handlers().onStepDrag!('a', { x: 210, y: 110 }, { x: 100, y: 0 }); });
    act(() => { jest.advanceTimersByTime(20); });
    expect(lastRenderedPosition('a')).toEqual({ x: 200, y: 100 });

    const renamed = makeDefinition([stepA, { ...stepB, name: 'renamed' }]);
    rerender(<WorkflowWebGLCanvas {...props} definition={renamed} />);

    expect(lastRenderedPosition('a')).toEqual({ x: 200, y: 100 });
  });
});
