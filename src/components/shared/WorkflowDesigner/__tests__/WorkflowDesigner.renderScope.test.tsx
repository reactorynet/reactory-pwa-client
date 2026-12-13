import React from 'react';
import { render, act, fireEvent, screen } from '@testing-library/react';
import { createMockReactorySDK } from '../../../reactory/form-engine/testing/mockReactorySDK';
import WorkflowDesigner from '../WorkflowDesigner';
import {
  PortType,
  PropertiesPanelProps,
  WorkflowCanvasProps,
  WorkflowDefinition,
  WorkflowStepDefinition,
} from '../types';

// Every heavy child is replaced by a stub that counts its renders. The panel and
// library stubs are memoized like the real components, so a render counted here
// means the designer handed them a changed prop.
const mockRenders = { canvas: 0, properties: 0, library: 0, userHome: 0, serverFiles: 0 };
const mockLatest: { canvas?: WorkflowCanvasProps; properties?: PropertiesPanelProps } = {};

// Like the real registry, hand out the same stub component for a name every
// time; a new component type per render would remount the whole designer.
const stubComponents = new Map<string | symbol, React.ComponentType>();
const stubLibrary = new Proxy({}, {
  get: (_target, name) => {
    if (!stubComponents.has(name)) {
      // Clicks and labels pass through, so a test can press a toolbar button.
      const Stub = React.forwardRef<HTMLDivElement, { children?: React.ReactNode; onClick?: () => void; 'aria-label'?: string }>(
        ({ children, onClick, 'aria-label': label }, ref) => <div ref={ref} onClick={onClick} aria-label={label}>{children}</div>
      );
      Stub.displayName = String(name);
      stubComponents.set(name, Stub as unknown as React.ComponentType);
    }
    return stubComponents.get(name);
  },
});

const mockSdk = Object.assign(createMockReactorySDK(), {
  muiTheme: { palette: { mode: 'light', primary: {}, secondary: {}, background: { default: '#fff', paper: '#fff' }, text: {} } },
  getComponents: () => ({ Material: { MaterialCore: stubLibrary, MaterialIcons: stubLibrary } }),
});

jest.mock('@reactory/client-core/api', () => ({
  useReactory: () => mockSdk,
}));

jest.mock('../renderers/WebGLRenderer', () => {
  const { memo } = jest.requireActual('react');
  return {
    WorkflowWebGLCanvas: memo((props: WorkflowCanvasProps) => {
      mockRenders.canvas++;
      mockLatest.canvas = props;
      return null;
    }),
  };
});

jest.mock('../components/Panels/PropertiesPanel', () => {
  const { memo } = jest.requireActual('react');
  return {
    __esModule: true,
    default: memo((props: PropertiesPanelProps) => {
      mockRenders.properties++;
      mockLatest.properties = props;
      return null;
    }),
  };
});

jest.mock('../components/Panels/StepLibraryPanel', () => {
  const { memo } = jest.requireActual('react');
  return { __esModule: true, default: memo(() => { mockRenders.library++; return null; }) };
});

jest.mock('../../UserHomeFolder/UserHomeFolder', () => ({
  __esModule: true,
  default: () => { mockRenders.userHome++; return null; },
}));

jest.mock('../../ServerFileExplorer', () => ({
  ServerFileExplorer: () => { mockRenders.serverFiles++; return null; },
}));

jest.mock('../../ReactorChat/components/Shell', () => ({ WorkflowShellConsole: () => null }));
jest.mock('../components/Instance/StepStatusOverlay', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/Instance/InstanceLogPanel', () => ({ __esModule: true, default: () => null }));
jest.mock('../components/Instance/InstanceOverviewPanel', () => ({ __esModule: true, default: () => null }));

const mockGraphQL = {
  loading: false,
  error: null,
  getWorkflows: jest.fn(),
  getWorkflow: jest.fn(),
  saveWorkflowDefinition: jest.fn(),
  deleteWorkflowDefinition: jest.fn(),
  validateWorkflowDefinition: jest.fn(),
};
jest.mock('../hooks/useGraphQL', () => ({ useGraphQL: () => mockGraphQL }));

const mockInstance = {
  loading: false,
  error: null,
  instance: null,
  stepStatusMap: {},
  logContent: '',
  logLoading: false,
  logError: null,
  refresh: jest.fn(),
  silentRefresh: jest.fn(),
  refreshLog: jest.fn(),
};
jest.mock('../hooks/useWorkflowInstance', () => ({ useWorkflowInstance: () => mockInstance }));

function makeStep(id: string, y: number): WorkflowStepDefinition {
  return {
    id,
    name: `Step ${id}`,
    type: 'task',
    position: { x: 100, y },
    size: { width: 200, height: 100 },
    config: { command: 'node' },
    inputs: {},
    properties: {},
    inputPorts: [{ id: `${id}_in`, name: 'in', type: PortType.CONTROL_INPUT, position: { x: 0, y: 0 } }],
    outputPorts: [{ id: `${id}_out`, name: 'out', type: PortType.CONTROL_OUTPUT, position: { x: 0, y: 0 } }],
  };
}

function makeDefinition(): WorkflowDefinition {
  const steps = [makeStep('s0', 0), makeStep('s1', 200), makeStep('s2', 400)];
  return {
    id: 'test.Scope@1.0.0',
    name: 'Scope',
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
    metadata: {},
  } as WorkflowDefinition;
}

function counts() {
  return { ...mockRenders };
}

function canvas(): WorkflowCanvasProps {
  return mockLatest.canvas!;
}

function stepInCanvas(id: string): WorkflowStepDefinition {
  return canvas().definition.steps.find(s => s.id === id)!;
}

describe('WorkflowDesigner render scope', () => {
  beforeEach(() => {
    Object.keys(mockRenders).forEach(key => { mockRenders[key as keyof typeof mockRenders] = 0; });
    render(<WorkflowDesigner initialDefinition={makeDefinition()} />);
  });

  it('re-renders only the canvas while the viewport pans', () => {
    const before = counts();

    act(() => { canvas().onViewportChange({ ...canvas().viewport, panX: 40, panY: 10 }); });
    act(() => { canvas().onViewportChange({ ...canvas().viewport, panX: 80, panY: 20 }); });

    expect(counts()).toEqual({ ...before, canvas: before.canvas + 2 });
  });

  it('does nothing when the selected step is selected again', () => {
    act(() => { canvas().onStepSelect('s0', false); });
    const selected = counts();
    expect(mockLatest.properties!.selectedSteps.map(s => s.id)).toEqual(['s0']);

    act(() => { canvas().onStepSelect('s0', false); });

    expect(counts()).toEqual(selected);
  });

  it('renders a moved step once and keeps the panel callbacks stable', () => {
    act(() => { canvas().onStepSelect('s0', false); });
    const panel = mockLatest.properties!;
    const before = counts();

    act(() => { canvas().onStepMove('s0', { x: 500, y: 40 }); });

    expect(mockRenders.canvas).toBe(before.canvas + 1);
    expect(mockRenders.properties).toBe(before.properties + 1);
    expect(mockRenders.library).toBe(before.library);
    const moved = mockLatest.properties!;
    expect(moved.selectedSteps[0].position).toEqual({ x: 500, y: 40 });
    expect(moved.onStepUpdate).toBe(panel.onStepUpdate);
    expect(moved.onConnectionUpdate).toBe(panel.onConnectionUpdate);
    expect(moved.onValidate).toBe(panel.onValidate);
    expect(moved.onDefinitionUpdate).toBe(panel.onDefinitionUpdate);
    expect(moved.validationResult).toBe(panel.validationResult);
  });

  it('keeps the latest position when the panel submits an older copy of the step', () => {
    act(() => { canvas().onStepSelect('s0', false); });
    const staleStep = mockLatest.properties!.selectedSteps[0];

    act(() => { canvas().onStepMove('s0', { x: 500, y: 40 }); });
    act(() => { mockLatest.properties!.onStepUpdate({ ...staleStep, config: { command: 'npm' } }); });

    expect(stepInCanvas('s0')).toMatchObject({ position: { x: 500, y: 40 }, config: { command: 'npm' } });
  });

  it('shows and hides the step labels on the canvas', () => {
    expect(canvas().showLabels).toBe(true);

    fireEvent.click(screen.getByLabelText('Hide Labels'));
    expect(canvas().showLabels).toBe(false);

    fireEvent.click(screen.getByLabelText('Show Labels'));
    expect(canvas().showLabels).toBe(true);
  });

  it('lays every step out again, ignoring the positions it has', () => {
    act(() => { canvas().onStepMove('s1', { x: 700, y: 200 }); });

    fireEvent.click(screen.getByLabelText('Auto Layout'));

    expect(canvas().definition.steps.map(step => step.position)).toEqual([
      { x: 100, y: 100 }, { x: 100, y: 250 }, { x: 100, y: 400 },
    ]);
    expect(canvas().definition.connections).toHaveLength(2);
  });

  it('applies connection edits to the latest definition', () => {
    act(() => { canvas().onStepMove('s1', { x: 700, y: 200 }); });
    const connection = canvas().definition.connections[0];

    act(() => { mockLatest.properties!.onConnectionUpdate({ ...connection, label: 'next' } as typeof connection); });

    expect(canvas().definition.connections[0]).toMatchObject({ id: connection.id, label: 'next' });
    expect(stepInCanvas('s1').position).toEqual({ x: 700, y: 200 });
  });
});
