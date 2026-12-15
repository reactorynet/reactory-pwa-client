import * as THREE from 'three';
import { InteractionManager } from '../InteractionManager';
import type { HitTestResult, StepGeometryData, WebGLRenderState } from '../types';
import { PortType, type Point, type WorkflowConnection, type WorkflowStepDefinition } from '../../../types';

const WIDTH = 800;
const HEIGHT = 600;

// An orthographic camera framed like the designer's at zoom 1 and no pan, so a
// screen pixel is a world unit.
function makeCamera(): THREE.OrthographicCamera {
  const camera = new THREE.OrthographicCamera(-WIDTH / 2, WIDTH / 2, HEIGHT / 2, -HEIGHT / 2, 0.1, 10000);
  camera.position.set(WIDTH / 2, -HEIGHT / 2, 1000);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  return camera;
}

function makeCanvas() {
  const canvas = document.createElement('canvas');
  const rect = { left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT, x: 0, y: 0, toJSON: () => ({}) };
  const getRect = jest.fn(() => rect as DOMRect);
  canvas.getBoundingClientRect = getRect;
  return { canvas, getRect };
}

function makeStep(id: string, x: number, y: number, ports = 1): WorkflowStepDefinition {
  return {
    id,
    name: id,
    type: 'task',
    position: { x, y },
    size: { width: 200, height: 100 },
    config: {},
    inputs: {},
    properties: {},
    inputPorts: Array.from({ length: ports }, (_, i) => ({ id: `${id}_in${i}`, name: 'in', type: PortType.CONTROL_INPUT, position: { x: 0, y: 0 } })),
    outputPorts: Array.from({ length: ports }, (_, i) => ({ id: `${id}_out${i}`, name: 'out', type: PortType.CONTROL_OUTPUT, position: { x: 0, y: 0 } })),
  };
}

function geometryFor(step: WorkflowStepDefinition): StepGeometryData {
  const port = (id: string, x: number, y: number) => ({ id, localPosition: { x: 0, y: 0 }, worldPosition: { x, y }, color: 0, connected: false, hovered: false });
  const n = step.inputPorts.length;
  return {
    id: step.id,
    stepType: step.type,
    position: step.position,
    size: step.size!,
    color: 0,
    borderColor: 0,
    selected: false,
    hasError: false,
    hasWarning: false,
    label: step.name,
    inputPorts: step.inputPorts.map((p, i) => port(p.id, step.position.x + 5, step.position.y + (100 / (n + 1)) * (i + 1))),
    outputPorts: step.outputPorts.map((p, i) => port(p.id, step.position.x + 195, step.position.y + (100 / (n + 1)) * (i + 1))),
  };
}

function makeState(steps: WorkflowStepDefinition[], connections: WorkflowConnection[]): WebGLRenderState {
  return {
    steps,
    connections,
    stepGeometry: steps.map(geometryFor),
    viewport: { zoom: 1, panX: 0, panY: 0, bounds: { x: 0, y: 0, width: WIDTH, height: HEIGHT } },
    selection: { selectedSteps: new Set(), selectedConnections: new Set() },
    validation: { isValid: true, errors: [], warnings: [], infos: [] },
  } as unknown as WebGLRenderState;
}

function connect(id: string, source: string, target: string): WorkflowConnection {
  return { id, sourceStepId: source, sourcePortId: `${source}_out0`, targetStepId: target, targetPortId: `${target}_in0` };
}

// The hit test as it was before hit targets were cached: same priorities, same geometry.
function referenceHit(state: WebGLRenderState, p: Point): { type: string; id?: string; portId?: string } {
  for (const step of state.stepGeometry || state.steps) {
    for (const port of step.inputPorts) {
      const pos = (port as { worldPosition: Point }).worldPosition;
      if (Math.hypot(p.x - pos.x, p.y - pos.y) < 15) return { type: 'port', id: step.id, portId: port.id };
    }
    for (const port of step.outputPorts) {
      const pos = (port as { worldPosition: Point }).worldPosition;
      if (Math.hypot(p.x - pos.x, p.y - pos.y) < 15) return { type: 'port', id: step.id, portId: port.id };
    }
  }
  for (let i = state.steps.length - 1; i >= 0; i--) {
    const s = state.steps[i];
    if (p.x >= s.position.x && p.x <= s.position.x + 200 && p.y >= s.position.y && p.y <= s.position.y + 100) {
      return { type: 'step', id: s.id };
    }
  }
  for (const c of state.connections) {
    const source = state.steps.find(s => s.id === c.sourceStepId);
    const target = state.steps.find(s => s.id === c.targetStepId);
    if (!source || !target) continue;
    const start = { x: source.position.x + 200, y: source.position.y + 50 };
    const end = { x: target.position.x, y: target.position.y + 50 };
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSq = dx * dx + dy * dy;
    const t = lengthSq === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - start.x) * dx + (p.y - start.y) * dy) / lengthSq));
    if (Math.hypot(p.x - (start.x + t * dx), p.y - (start.y + t * dy)) < 10) return { type: 'connection', id: c.id };
  }
  return { type: 'canvas' };
}

function summarise(hit: HitTestResult): { type: string; id?: string; portId?: string } {
  if (hit.type === 'port') return { type: 'port', id: hit.portInfo!.stepId, portId: hit.portInfo!.portId };
  if (hit.type === 'canvas') return { type: 'canvas' };
  return { type: hit.type, id: hit.id };
}

function seededRandom(seed: number) {
  let value = seed;
  return () => {
    value = (value * 1664525 + 1013904223) % 4294967296;
    return value / 4294967296;
  };
}

function move(x: number, y: number) {
  window.dispatchEvent(new MouseEvent('mousemove', { clientX: x, clientY: y }));
}

describe('InteractionManager', () => {
  let manager: InteractionManager;

  afterEach(() => {
    manager?.dispose();
  });

  function setup(state: WebGLRenderState) {
    const { canvas, getRect } = makeCanvas();
    manager = new InteractionManager();
    manager.initialize(canvas, makeCamera(), new THREE.Scene());
    manager.updateRenderState(state);
    return { canvas, getRect };
  }

  it('hits the same port, step, connection or canvas as before across random layouts', () => {
    const random = seededRandom(42);
    const seen = new Set<string>();
    for (let layout = 0; layout < 5; layout++) {
      const steps = Array.from({ length: 40 }, (_, i) => makeStep(`s${i}`, Math.round(random() * 700), Math.round(random() * 500), 1 + (i % 3)));
      const connections = Array.from({ length: 50 }, (_, i) => connect(`c${i}`, `s${Math.floor(random() * 40)}`, `s${Math.floor(random() * 40)}`));
      connections.push(connect('dangling', 's1', 'missing'));
      const state = makeState(steps, connections);
      setup(state);

      for (let y = 0; y < HEIGHT; y += 7) {
        for (let x = 0; x < WIDTH; x += 7) {
          const hit = manager.hitTest({ x, y });
          expect(summarise(hit)).toEqual(referenceHit(state, hit.worldPosition));
          seen.add(hit.type);
        }
      }
      manager.dispose();
    }
    expect([...seen].sort()).toEqual(['canvas', 'connection', 'port', 'step']);
  });

  it('hits a connection along its drawn path rather than a straight line between its steps', () => {
    const steps = [makeStep('a', 50, 50), makeStep('b', 450, 400)];
    const route = [{ x: 245, y: 100 }, { x: 345, y: 100 }, { x: 345, y: 450 }, { x: 455, y: 450 }];
    const state = { ...makeState(steps, [connect('c', 'a', 'b')]), connectionPaths: [{ id: 'c', points: route }] };
    setup(state);

    expect(manager.hitTest({ x: 345, y: 300 })).toMatchObject({ type: 'connection', id: 'c' });
    expect(manager.hitTest({ x: 300, y: 100 })).toMatchObject({ type: 'connection', id: 'c' });
    // A quarter of the way along the old edge-to-edge line, 45 px from the drawn trace
    const offTrace = { x: 300, y: 187.5 };
    expect(referenceHit(state, offTrace)).toMatchObject({ type: 'connection', id: 'c' });
    expect(manager.hitTest(offTrace).type).toBe('canvas');
  });

  it('finds a step at its new position after the render state changes', () => {
    const steps = [makeStep('a', 100, 100)];
    setup(makeState(steps, []));
    expect(manager.hitTest({ x: 150, y: 150 })).toMatchObject({ type: 'step', id: 'a' });

    manager.updateRenderState(makeState([{ ...steps[0], position: { x: 500, y: 300 } }], []));

    expect(manager.hitTest({ x: 150, y: 150 }).type).toBe('canvas');
    expect(manager.hitTest({ x: 550, y: 350 })).toMatchObject({ type: 'step', id: 'a' });
  });

  it('reports a hovered port once while the pointer stays on it, then clears it once', () => {
    setup(makeState([makeStep('a', 100, 100)], []));
    const onPortHover = jest.fn();
    manager.setEventHandlers({ onPortHover });

    move(305, 150);
    move(306, 151);
    move(304, 149);
    expect(onPortHover).toHaveBeenCalledTimes(1);
    expect(onPortHover).toHaveBeenLastCalledWith(expect.objectContaining({ stepId: 'a', portId: 'a_out0' }));

    move(600, 500);
    move(610, 505);
    expect(onPortHover).toHaveBeenCalledTimes(2);
    expect(onPortHover).toHaveBeenLastCalledWith(null);
  });

  it('does no hit testing for the rest of the page and clears hover when the pointer leaves', () => {
    const { getRect } = setup(makeState([makeStep('a', 100, 100)], []));
    const onPortHover = jest.fn();
    const onStepHover = jest.fn();
    manager.setEventHandlers({ onPortHover, onStepHover });

    move(305, 150);
    const hitTest = jest.spyOn(manager, 'hitTest');
    move(WIDTH + 200, 150);
    move(WIDTH + 210, 160);

    expect(hitTest).not.toHaveBeenCalled();
    expect(onPortHover).toHaveBeenLastCalledWith(null);
    expect(onPortHover).toHaveBeenCalledTimes(2);
    expect(getRect).toHaveBeenCalled();
  });

  it('reads the canvas position once per mouse move, hovering or dragging', () => {
    const { canvas, getRect } = setup(makeState([makeStep('a', 100, 100), makeStep('b', 400, 300)], [connect('c', 'a', 'b')]));
    const onStepDrag = jest.fn();
    manager.setEventHandlers({ onStepDrag });

    getRect.mockClear();
    move(250, 150);
    expect(getRect).toHaveBeenCalledTimes(1);

    canvas.dispatchEvent(new MouseEvent('mousedown', { clientX: 150, clientY: 150, button: 0 }));
    getRect.mockClear();
    move(170, 160);
    expect(getRect).toHaveBeenCalledTimes(1);
    const [stepId, position, delta] = onStepDrag.mock.calls[0];
    expect(stepId).toBe('a');
    expect(position.x).toBeCloseTo(170);
    expect(position.y).toBeCloseTo(160);
    expect(delta.x).toBeCloseTo(20);
    expect(delta.y).toBeCloseTo(10);
    window.dispatchEvent(new MouseEvent('mouseup', { clientX: 170, clientY: 160 }));
  });

  it('sets the cursor from what is under the pointer', () => {
    const { canvas } = setup(makeState([makeStep('a', 100, 100)], []));

    move(150, 150);
    expect(canvas.style.cursor).toBe('move');
    move(305, 150);
    expect(canvas.style.cursor).toBe('pointer');
    move(600, 500);
    expect(canvas.style.cursor).toBe('grab');
  });

  describe('mouse wheel', () => {
    function wheel(target: EventTarget, init: WheelEventInit) {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: 300, clientY: 200, ...init });
      target.dispatchEvent(event);
      return event;
    }

    function setupWheel() {
      const container = document.createElement('div');
      const { canvas } = makeCanvas();
      container.appendChild(canvas);
      document.body.appendChild(container);
      manager = new InteractionManager();
      manager.initialize(canvas, makeCamera(), new THREE.Scene());
      manager.updateRenderState(makeState([makeStep('a', 100, 100)], []));
      const onPan = jest.fn();
      const onZoom = jest.fn();
      manager.setEventHandlers({ onPan, onZoom });
      return { container, canvas, onPan, onZoom };
    }

    afterEach(() => { document.body.innerHTML = ''; });

    it('scrolls the view up and down and keeps the page from scrolling', () => {
      const { canvas, onPan, onZoom } = setupWheel();

      const event = wheel(canvas, { deltaY: 100 });

      expect(event.defaultPrevented).toBe(true);
      expect(onPan).toHaveBeenCalledWith({ x: 0, y: -100 });
      expect(onZoom).not.toHaveBeenCalled();
    });

    it('scrolls sideways with Shift, or with a horizontal swipe', () => {
      const { canvas, onPan } = setupWheel();

      wheel(canvas, { deltaY: 100, shiftKey: true });
      wheel(canvas, { deltaX: 40, shiftKey: true });
      wheel(canvas, { deltaX: 25, deltaY: 10 });

      expect(onPan.mock.calls.map(([delta]) => delta)).toEqual([
        { x: -100, y: 0 }, { x: -40, y: 0 }, { x: -25, y: -10 },
      ]);
    });

    it('scrolls by lines for wheels that report lines', () => {
      const { canvas, onPan } = setupWheel();

      wheel(canvas, { deltaY: 3, deltaMode: 1 });

      expect(onPan).toHaveBeenCalledWith({ x: 0, y: -48 });
    });

    it('zooms about the pointer, in canvas pixels, with Ctrl or Cmd (and trackpad pinches)', () => {
      const { canvas, onPan, onZoom } = setupWheel();

      wheel(canvas, { deltaY: -100, ctrlKey: true });
      wheel(canvas, { deltaY: 100, metaKey: true });
      wheel(canvas, { deltaY: -4, ctrlKey: true });

      expect(onPan).not.toHaveBeenCalled();
      const [[zoomIn, center], [zoomOut], [pinch]] = onZoom.mock.calls;
      expect(center).toEqual({ x: 300, y: 200 });
      expect(zoomIn).toBeCloseTo(Math.exp(0.2) - 1);
      expect(zoomOut).toBeCloseTo(Math.exp(-0.2) - 1);
      expect(pinch).toBeCloseTo(Math.exp(0.02) - 1);
    });

    it('handles the wheel over a label that sits on the canvas', () => {
      const { container, onPan } = setupWheel();
      const label = document.createElement('div');
      container.appendChild(label);

      const event = wheel(label, { deltaY: 50 });

      expect(event.defaultPrevented).toBe(true);
      expect(onPan).toHaveBeenCalledWith({ x: 0, y: -50 });
    });

    it('lets an open details card scroll its own content', () => {
      const { container, onPan } = setupWheel();
      const card = document.createElement('div');
      card.className = 'circuit-component-popup';
      const row = document.createElement('div');
      card.appendChild(row);
      container.appendChild(card);

      const event = wheel(row, { deltaY: 50 });

      expect(event.defaultPrevented).toBe(false);
      expect(onPan).not.toHaveBeenCalled();
    });
  });

  describe('info badge', () => {
    function setupBadge() {
      const state = makeState([makeStep('a', 100, 100)], []);
      state.infoBadges = [{ id: 'a', center: { x: 270, y: 120 }, radius: 12 }];
      const { canvas } = setup(state);
      document.body.appendChild(canvas);
      const handlers = {
        onStepInfoClick: jest.fn(),
        onStepClick: jest.fn(),
        onStepDragStart: jest.fn(),
      };
      manager.setEventHandlers(handlers);
      return { canvas, handlers };
    }

    function click(canvas: HTMLCanvasElement, from: Point, to: Point = from) {
      canvas.dispatchEvent(new MouseEvent('mousedown', { button: 0, clientX: from.x, clientY: from.y, bubbles: true }));
      window.dispatchEvent(new MouseEvent('mouseup', { button: 0, clientX: to.x, clientY: to.y }));
      const event = new MouseEvent('click', { button: 0, clientX: to.x, clientY: to.y, bubbles: true });
      canvas.dispatchEvent(event);
      return event;
    }

    afterEach(() => { document.body.innerHTML = ''; });

    it('opens the details card without selecting or dragging the step, and keeps the click from the page', () => {
      const { canvas, handlers } = setupBadge();
      const pageClick = jest.fn();
      document.addEventListener('click', pageClick);

      click(canvas, { x: 272, y: 118 });

      expect(handlers.onStepInfoClick).toHaveBeenCalledWith('a');
      expect(handlers.onStepClick).not.toHaveBeenCalled();
      expect(handlers.onStepDragStart).not.toHaveBeenCalled();
      expect(pageClick).not.toHaveBeenCalled();
      document.removeEventListener('click', pageClick);
    });

    it('leaves a click elsewhere on the step to select it', () => {
      const { canvas, handlers } = setupBadge();

      const event = click(canvas, { x: 150, y: 170 });

      expect(handlers.onStepInfoClick).not.toHaveBeenCalled();
      expect(handlers.onStepClick).toHaveBeenCalledWith('a', expect.anything());
      expect(event.cancelBubble).toBe(false);
    });

    it('ignores a press that moved off before it was released', () => {
      const { canvas, handlers } = setupBadge();

      click(canvas, { x: 150, y: 170 }, { x: 270, y: 120 });

      expect(handlers.onStepInfoClick).not.toHaveBeenCalled();
    });

    it('shows a pointer over the badge and a move cursor over the rest of the step', () => {
      const { canvas } = setupBadge();

      move(270, 120);
      expect(canvas.style.cursor).toBe('pointer');
      move(150, 170);
      expect(canvas.style.cursor).toBe('move');
    });
  });
});
