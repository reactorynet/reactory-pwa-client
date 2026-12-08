import * as THREE from 'three';
import { CircuitTraceRenderer } from '../CircuitTraceRenderer';
import { CIRCUIT_COLORS, CIRCUIT_DIMENSIONS } from '../CircuitTheme';
import type { ConnectionGeometryData } from '../types';

function connection(id: string, y: number, overrides: Partial<ConnectionGeometryData> = {}): ConnectionGeometryData {
  return {
    id,
    startPoint: { x: 0, y },
    endPoint: { x: 300, y: y + 120 },
    controlPoints: [],
    color: 0,
    width: 6,
    selected: false,
    hasError: false,
    ...overrides,
  };
}

function traceMeshes(scene: THREE.Scene): Map<string, THREE.Mesh> {
  const meshes = new Map<string, THREE.Mesh>();
  scene.traverse(object => {
    if (object instanceof THREE.Mesh && object.name.startsWith('trace_')) {
      meshes.set(object.name.slice('trace_'.length), object);
    }
  });
  return meshes;
}

function firstVertexColor(mesh: THREE.Mesh): number {
  const colors = mesh.geometry.getAttribute('color');
  return new THREE.Color(colors.getX(0), colors.getY(0), colors.getZ(0)).getHex();
}

function lastVertexColor(mesh: THREE.Mesh): number {
  const colors = mesh.geometry.getAttribute('color');
  const i = colors.count - 1;
  return new THREE.Color(colors.getX(i), colors.getY(i), colors.getZ(i)).getHex();
}

describe('CircuitTraceRenderer', () => {
  it('draws each trace as one mesh sharing a single material', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitTraceRenderer(scene);
    renderer.updateTraces([connection('a', 0), connection('b', 200), connection('c', 400)]);

    const meshes = [...traceMeshes(scene).values()];
    expect(meshes).toHaveLength(3);
    expect(new Set(meshes.map(m => m.material)).size).toBe(1);
    expect(firstVertexColor(meshes[0])).toBe(CIRCUIT_COLORS.traceCopper);
    expect(lastVertexColor(meshes[0])).toBe(0x1a1a1a);
  });

  it('rebuilds only the traces whose end points moved', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitTraceRenderer(scene);
    renderer.updateTraces([connection('a', 0), connection('b', 200)]);
    const before = traceMeshes(scene);
    const oldA = before.get('a')!.geometry;
    const oldB = before.get('b')!.geometry;
    const dispose = jest.spyOn(oldA, 'dispose');

    renderer.updateTraces([connection('a', 0), connection('b', 200)]);
    expect(traceMeshes(scene).get('a')!.geometry).toBe(oldA);

    renderer.updateTraces([connection('a', 0, { endPoint: { x: 340, y: 120 } }), connection('b', 200)]);
    const after = traceMeshes(scene);
    expect(after.get('a')!.geometry).not.toBe(oldA);
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(after.get('b')!.geometry).toBe(oldB);
  });

  it('recolours a trace in place when only its error state changes', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitTraceRenderer(scene);
    renderer.updateTraces([connection('a', 0)]);
    const geometry = traceMeshes(scene).get('a')!.geometry;

    renderer.updateTraces([connection('a', 0, { hasError: true })]);

    const mesh = traceMeshes(scene).get('a')!;
    expect(mesh.geometry).toBe(geometry);
    expect(firstVertexColor(mesh)).toBe(CIRCUIT_COLORS.traceError);
    expect(lastVertexColor(mesh)).toBe(0x1a1a1a);
  });

  it('widens and highlights a selected trace', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitTraceRenderer(scene);
    const straight = { endPoint: { x: 300, y: 0 } };
    const segmentWidth = (mesh: THREE.Mesh) => {
      const ys = Array.from({ length: 6 }, (_, i) => mesh.geometry.getAttribute('position').getY(i));
      return Math.max(...ys) - Math.min(...ys);
    };

    renderer.updateTraces([connection('a', 0, straight)]);
    expect(segmentWidth(traceMeshes(scene).get('a')!)).toBeCloseTo(CIRCUIT_DIMENSIONS.traceWidth);

    renderer.updateTraces([connection('a', 0, { ...straight, selected: true })]);

    const mesh = traceMeshes(scene).get('a')!;
    expect(segmentWidth(mesh)).toBeCloseTo(CIRCUIT_DIMENSIONS.traceWidthSelected);
    expect(firstVertexColor(mesh)).toBe(CIRCUIT_COLORS.traceSelected);
  });

  it('removes and disposes traces that are no longer present', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitTraceRenderer(scene);
    renderer.updateTraces([connection('a', 0), connection('b', 200)]);
    const dispose = jest.spyOn(traceMeshes(scene).get('a')!.geometry, 'dispose');

    renderer.updateTraces([connection('b', 200)]);

    expect([...traceMeshes(scene).keys()]).toEqual(['b']);
    expect(dispose).toHaveBeenCalled();
  });

  describe('preview trace', () => {
    beforeEach(() => jest.useFakeTimers());
    afterEach(() => jest.useRealTimers());

    it('asks for a frame on every pulse until it is hidden', () => {
      const onChange = jest.fn();
      const renderer = new CircuitTraceRenderer(new THREE.Scene(), { onChange });

      renderer.showPreviewTrace({ x: 0, y: 0 }, { x: 200, y: 80 });
      const afterShow = onChange.mock.calls.length;
      jest.advanceTimersByTime(100);
      expect(onChange.mock.calls.length).toBeGreaterThan(afterShow);

      renderer.hidePreviewTrace();
      const afterHide = onChange.mock.calls.length;
      jest.advanceTimersByTime(100);
      expect(onChange.mock.calls.length).toBe(afterHide);
    });
  });
});
