import React from 'react';
import { render, act } from '@testing-library/react';
import { createMockReactorySDK } from '../../../../../reactory/form-engine/testing/mockReactorySDK';
import WorkflowWebGLCanvas from '../WorkflowWebGLCanvas';
import type { WebGLCanvasEvents } from '../types';
import {
  CanvasViewport,
  DragType,
  WorkflowCanvasProps,
  WorkflowDefinition,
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

const definition = {
  id: 'test.Viewport@1.0.0',
  name: 'Viewport',
  version: '1.0.0',
  namespace: 'test',
  steps: [],
  connections: [],
  variables: [],
} as unknown as WorkflowDefinition;

const initialViewport: CanvasViewport = { zoom: 1, panX: 0, panY: 0, bounds: { x: 0, y: 0, width: 800, height: 600 } };

function makeProps(viewport: CanvasViewport = initialViewport): WorkflowCanvasProps {
  return {
    definition,
    stepLibrary: [],
    viewport,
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

function lastAppliedViewport(): CanvasViewport {
  const calls = mockCanvas.updateViewport.mock.calls;
  return calls[calls.length - 1][0];
}

const nextFrame = () => act(() => { jest.advanceTimersByTime(20); });

describe('WorkflowWebGLCanvas viewport', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('pans the scene on every move but reports one viewport per frame', () => {
    const props = makeProps();
    render(<WorkflowWebGLCanvas {...props} />);
    mockCanvas.updateViewport.mockClear();

    act(() => {
      for (let i = 0; i < 5; i++) handlers().onCanvasDrag!({ x: 10, y: 4 });
    });

    expect(mockCanvas.updateViewport).toHaveBeenCalledTimes(5);
    expect(lastAppliedViewport()).toMatchObject({ zoom: 1, panX: 50, panY: 20 });
    expect(props.onViewportChange).not.toHaveBeenCalled();

    nextFrame();

    expect(props.onViewportChange).toHaveBeenCalledTimes(1);
    expect(props.onViewportChange).toHaveBeenCalledWith(expect.objectContaining({ zoom: 1, panX: 50, panY: 20 }));
  });

  it('does not re-apply the viewport it reported when the designer passes it back', () => {
    const props = makeProps();
    const { rerender } = render(<WorkflowWebGLCanvas {...props} />);

    act(() => { handlers().onCanvasDrag!({ x: 10, y: 0 }); });
    nextFrame();
    const reported = (props.onViewportChange as jest.Mock).mock.calls[0][0];
    mockCanvas.updateViewport.mockClear();

    rerender(<WorkflowWebGLCanvas {...props} viewport={reported} />);

    expect(mockCanvas.updateViewport).not.toHaveBeenCalled();
  });

  it('keeps panning from where the scene is when the designer lags behind', () => {
    const props = makeProps();
    const { rerender } = render(<WorkflowWebGLCanvas {...props} />);

    act(() => { handlers().onCanvasDrag!({ x: 10, y: 0 }); });
    nextFrame();
    const firstReport = (props.onViewportChange as jest.Mock).mock.calls[0][0];

    act(() => { handlers().onCanvasDrag!({ x: 10, y: 0 }); });
    rerender(<WorkflowWebGLCanvas {...props} viewport={firstReport} />);
    nextFrame();

    expect(props.onViewportChange).toHaveBeenLastCalledWith(expect.objectContaining({ panX: 20 }));
    expect(lastAppliedViewport()).toMatchObject({ panX: 20 });
  });

  it('lets a viewport change from outside the canvas win over a pending pan', () => {
    const props = makeProps();
    const { rerender } = render(<WorkflowWebGLCanvas {...props} />);

    act(() => { handlers().onCanvasDrag!({ x: 30, y: 30 }); });
    const zoomedOut: CanvasViewport = { ...initialViewport, zoom: 0.5 };
    rerender(<WorkflowWebGLCanvas {...props} viewport={zoomedOut} />);
    nextFrame();

    expect(lastAppliedViewport()).toBe(zoomedOut);
    expect(props.onViewportChange).not.toHaveBeenCalled();

    act(() => { handlers().onCanvasDrag!({ x: 5, y: 0 }); });
    expect(lastAppliedViewport()).toMatchObject({ zoom: 0.5, panX: 5, panY: 0 });
  });

  it('zooms from the latest viewport when wheel events arrive within one frame', () => {
    const props = makeProps();
    render(<WorkflowWebGLCanvas {...props} />);

    act(() => {
      handlers().onZoom!(0.5, { x: 0, y: 0 });
      handlers().onZoom!(0.5, { x: 0, y: 0 });
    });
    nextFrame();

    expect(props.onViewportChange).toHaveBeenCalledTimes(1);
    expect(props.onViewportChange).toHaveBeenCalledWith(expect.objectContaining({ zoom: 2.25 }));
  });

  it('keeps the point under the pointer in place while zooming', () => {
    const start: CanvasViewport = { ...initialViewport, zoom: 0.05, panX: 300, panY: 40 };
    render(<WorkflowWebGLCanvas {...makeProps(start)} />);
    const pointer = { x: 500, y: 300 };
    const worldUnder = (v: CanvasViewport) => ({ x: (pointer.x - v.panX) / v.zoom, y: (pointer.y - v.panY) / v.zoom });
    const before = worldUnder(start);

    act(() => { handlers().onZoom!(0.25, pointer); });

    const after = lastAppliedViewport();
    expect(after.zoom).toBeCloseTo(0.0625);
    expect(worldUnder(after).x).toBeCloseTo(before.x);
    expect(worldUnder(after).y).toBeCloseTo(before.y);
  });

  it('zooms out from a 5% fit without jumping in, and no further', () => {
    render(<WorkflowWebGLCanvas {...makeProps({ ...initialViewport, zoom: 0.05 })} />);

    act(() => { handlers().onZoom!(-0.2, { x: 400, y: 300 }); });
    expect(lastAppliedViewport().zoom).toBeCloseTo(0.05);

    act(() => { handlers().onZoom!(0.2, { x: 400, y: 300 }); });
    expect(lastAppliedViewport().zoom).toBeCloseTo(0.06);
  });

  it('scrolls the view by the wheel distance and opens a step card from its badge', () => {
    render(<WorkflowWebGLCanvas {...makeProps()} />);

    act(() => { handlers().onPan!({ x: 0, y: -120 }); });
    expect(lastAppliedViewport()).toMatchObject({ zoom: 1, panX: 0, panY: -120 });

    handlers().onStepInfoClick!('a');
    expect(mockCanvas.toggleStepInfo).toHaveBeenCalledWith('a');
  });
});
