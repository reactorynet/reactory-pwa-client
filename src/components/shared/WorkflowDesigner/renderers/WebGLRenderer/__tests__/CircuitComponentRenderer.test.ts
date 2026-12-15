import * as THREE from 'three';
import { CircuitComponentRenderer } from '../CircuitComponentRenderer';
import { CIRCUIT_COLORS, getCircuitElement, infoBadgeOffset, INFO_BADGE_RADIUS } from '../CircuitTheme';
import type { PortGeometryData, StepGeometryData } from '../types';

function port(id: string): PortGeometryData {
  return { id, localPosition: { x: 0, y: 0 }, worldPosition: { x: 0, y: 0 }, color: 0, connected: false, hovered: false };
}

function step(id: string, stepType: string, overrides: Partial<StepGeometryData> = {}): StepGeometryData {
  return {
    id,
    stepType,
    position: { x: 100, y: 100 },
    size: { width: 200, height: 100 },
    color: 0,
    borderColor: 0,
    selected: false,
    hasError: false,
    hasWarning: false,
    label: id,
    inputPorts: [port(`${id}_in`)],
    outputPorts: [port(`${id}_out_a`), port(`${id}_out_b`)],
    ...overrides,
  };
}

function componentGroup(scene: THREE.Scene, id: string): THREE.Group {
  return scene.getObjectByName(`component_${id}`) as THREE.Group;
}

function drawables(group: THREE.Object3D): Array<THREE.Mesh | THREE.Line> {
  return group.children.filter((c): c is THREE.Mesh | THREE.Line => c instanceof THREE.Mesh || c instanceof THREE.Line);
}

function vertexColor(geometry: THREE.BufferGeometry, index: number): number {
  const colors = geometry.getAttribute('color');
  return new THREE.Color(colors.getX(index), colors.getY(index), colors.getZ(index)).getHex();
}

const ELEMENT_TYPES = ['start', 'end', 'task', 'condition', 'parallel', 'user_activity', 'telemetry', 'delay', 'filter', 'graphql', 'mystery'];

describe('CircuitComponentRenderer', () => {
  it('draws every element type in at most three baked meshes plus its glow', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents(ELEMENT_TYPES.map((type, i) => step(`s${i}`, type, { position: { x: i * 300, y: 0 } })));

    const shared = new Set<THREE.Material>();
    ELEMENT_TYPES.forEach((type, i) => {
      const group = componentGroup(scene, `s${i}`);
      const parts = drawables(group);
      const baked = parts.filter(p => (p.material as THREE.Material).vertexColors);
      expect(baked.length).toBeGreaterThanOrEqual(1);
      expect(baked.length).toBeLessThanOrEqual(3);
      expect(parts.length - baked.length).toBeLessThanOrEqual(1);
      baked.forEach(p => shared.add(p.material as THREE.Material));
      expect(group.children.every(child => child.children.length === 0)).toBe(true);
    });
    expect(shared.size).toBeLessThanOrEqual(3);
  });

  it('draws each component whole and in step order, so the later step wins equal-depth pixels', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    const ic = step('ic', 'task');
    const q = step('q', 'condition', { position: { x: 300, y: 100 } });

    renderer.updateComponents([ic, q]);
    expect(componentGroup(scene, 'ic').renderOrder).toBeLessThan(componentGroup(scene, 'q').renderOrder);
    // three sorts a group's parts under the group's renderOrder; a part with its
    // own order would split the component and interleave it with its neighbours.
    const parts = [...drawables(componentGroup(scene, 'ic')), ...drawables(componentGroup(scene, 'q'))];
    expect(parts.some(p => p instanceof THREE.LineSegments)).toBe(true);
    expect(parts.every(p => p.renderOrder === 0)).toBe(true);

    renderer.updateComponents([q, ic]);
    expect(componentGroup(scene, 'q').renderOrder).toBeLessThan(componentGroup(scene, 'ic').renderOrder);
  });

  it('keeps translucent details in an RGBA overlay', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents([step('go', 'start')]);

    const overlay = drawables(componentGroup(scene, 'go'))
      .find(p => (p.material as THREE.Material).transparent && (p.material as THREE.Material).vertexColors) as THREE.Mesh;
    const colors = overlay.geometry.getAttribute('color');
    expect(colors.itemSize).toBe(4);
    expect(colors.getW(0)).toBeCloseTo(0.5);
  });

  it('moves a step by moving its group, without touching geometry', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents([step('a', 'task')]);
    const group = componentGroup(scene, 'a');
    const geometries = drawables(group).map(p => p.geometry);

    renderer.updateComponents([step('a', 'task', { position: { x: 400, y: 260 } })]);

    expect(group.position.x).toBe(500);
    expect(group.position.y).toBe(-310);
    expect(drawables(group).map(p => p.geometry)).toEqual(geometries);
  });

  it('recolours the body in place when a step is selected and back when deselected', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents([step('a', 'task')]);
    const solid = drawables(componentGroup(scene, 'a'))[0] as THREE.Mesh;
    const geometry = solid.geometry;

    renderer.updateComponents([step('a', 'task', { selected: true })]);
    expect(solid.geometry).toBe(geometry);
    expect(vertexColor(geometry, 0)).toBe(CIRCUIT_COLORS.componentBodySelected);
    expect(componentGroup(scene, 'a').position.z).toBe(2);

    renderer.updateComponents([step('a', 'task')]);
    expect(vertexColor(geometry, 0)).toBe(CIRCUIT_COLORS.componentBody);
    expect(componentGroup(scene, 'a').position.z).toBe(0);
  });

  it('highlights and enlarges a hovered pin, then restores it', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents([step('a', 'task')]);
    const solid = drawables(componentGroup(scene, 'a'))[0] as THREE.Mesh;
    const positions = solid.geometry.getAttribute('position');
    const before = Float32Array.from(positions.array as Float32Array);

    const extentOfColour = (hex: number) => {
      const xs: number[] = [];
      for (let i = 0; i < positions.count; i++) {
        if (vertexColor(solid.geometry, i) === hex) xs.push(positions.getX(i));
      }
      return { count: xs.length, width: Math.max(...xs) - Math.min(...xs) };
    };

    renderer.setPinHovered('a', 'a_in', true);
    const hovered = extentOfColour(CIRCUIT_COLORS.componentPinHover);
    expect(hovered.count).toBeGreaterThan(0);
    expect(Array.from(positions.array as Float32Array)).not.toEqual(Array.from(before));

    renderer.setPinHovered('a', 'a_in', false);
    expect(extentOfColour(CIRCUIT_COLORS.componentPinHover).count).toBe(0);
    expect(Array.from(positions.array as Float32Array)).toEqual(Array.from(before));

    renderer.setPinHovered('a', 'a_in', true);
    renderer.setPinHovered('a', 'a_in', false);
    renderer.setPinHovered('a', 'a_in', true);
    expect(extentOfColour(CIRCUIT_COLORS.componentPinHover).width).toBeCloseTo(hovered.width);
  });

  it('draws an info badge on every element type where the hit test looks for it', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents(ELEMENT_TYPES.map((type, i) => step(`s${i}`, type, { position: { x: i * 300, y: 0 } })));

    ELEMENT_TYPES.forEach((type, i) => {
      const solid = drawables(componentGroup(scene, `s${i}`)).find(p => p instanceof THREE.Mesh && !(p.material as THREE.Material).transparent)!;
      const positions = solid.geometry.getAttribute('position');
      const badge: THREE.Vector3[] = [];
      for (let v = 0; v < positions.count; v++) {
        if (vertexColor(solid.geometry, v) === CIRCUIT_COLORS.infoBadge) badge.push(new THREE.Vector3().fromBufferAttribute(positions, v));
      }
      expect(badge.length).toBeGreaterThan(0);

      // Group space has y up; the hit test's offset has y down.
      const offset = infoBadgeOffset(200, 100, getCircuitElement(type).circuitElement);
      const xs = badge.map(p => p.x);
      const ys = badge.map(p => p.y);
      expect((Math.min(...xs) + Math.max(...xs)) / 2).toBeCloseTo(offset.x);
      expect((Math.min(...ys) + Math.max(...ys)) / 2).toBeCloseTo(-offset.y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(2 * INFO_BADGE_RADIUS, 0);
      // Inside the step, and in front of the body.
      expect(Math.abs(offset.x) + INFO_BADGE_RADIUS).toBeLessThanOrEqual(100);
      expect(Math.abs(offset.y) + INFO_BADGE_RADIUS).toBeLessThanOrEqual(50);
      expect(Math.min(...badge.map(p => p.z))).toBeGreaterThan(1.1);
    });
  });

  it('disposes the geometry of removed steps', () => {
    const scene = new THREE.Scene();
    const renderer = new CircuitComponentRenderer(scene);
    renderer.updateComponents([step('a', 'task'), step('b', 'end')]);
    const disposals = drawables(componentGroup(scene, 'b')).map(p => jest.spyOn(p.geometry, 'dispose'));

    renderer.updateComponents([step('a', 'task')]);

    expect(componentGroup(scene, 'b')).toBeUndefined();
    disposals.forEach(spy => expect(spy).toHaveBeenCalled());
  });
});
