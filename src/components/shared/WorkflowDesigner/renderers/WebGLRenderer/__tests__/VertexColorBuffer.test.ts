import * as THREE from 'three';
import { VertexColorBuffer, setRangeColor } from '../VertexColorBuffer';

function triangleArea(positions: ArrayLike<number>, firstVertex: number): number {
  const i = firstVertex * 3;
  const ax = positions[i], ay = positions[i + 1];
  const bx = positions[i + 3], by = positions[i + 4];
  const cx = positions[i + 6], cy = positions[i + 7];
  return ((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
}

describe('VertexColorBuffer', () => {
  it('builds circles and segments as front-facing triangles', () => {
    const buffer = new VertexColorBuffer(3);
    const circle = buffer.addCircle(10, 20, 0.5, 4, 16, 0xff0000);
    const segment = buffer.addSegment(0, 0, 100, 0, 6, 0, 0x00ff00);
    const geometry = buffer.toGeometry();
    const positions = geometry.getAttribute('position').array;

    expect(circle).toEqual({ start: 0, count: 48 });
    expect(segment).toEqual({ start: 48, count: 6 });
    for (let v = 0; v < buffer.vertexCount; v += 3) {
      expect(triangleArea(positions, v)).toBeGreaterThan(0);
    }
    const ys = Array.from({ length: 6 }, (_, i) => positions[(48 + i) * 3 + 1]);
    expect(Math.max(...ys) - Math.min(...ys)).toBeCloseTo(6);
  });

  it('skips zero-length segments', () => {
    const buffer = new VertexColorBuffer(3);
    expect(buffer.addSegment(5, 5, 5, 5, 4, 0, 0xffffff)).toEqual({ start: 0, count: 0 });
  });

  it('copies indexed geometry through its index and keeps the material colour', () => {
    const buffer = new VertexColorBuffer(3);
    const circle = new THREE.CircleGeometry(5, 8);
    const material = new THREE.MeshBasicMaterial({ color: 0x336699 });
    const matrix = new THREE.Matrix4().makeTranslation(100, 50, 2);

    const range = buffer.addTriangles(circle, matrix, material.color);
    const geometry = buffer.toGeometry();
    const colors = geometry.getAttribute('color');
    const positions = geometry.getAttribute('position');

    expect(range.count).toBe(circle.getIndex()!.count);
    expect(colors.getX(0)).toBeCloseTo(material.color.r);
    expect(colors.getY(0)).toBeCloseTo(material.color.g);
    expect(colors.getZ(0)).toBeCloseTo(material.color.b);
    expect(positions.getZ(0)).toBe(2);
    for (let i = 0; i < range.count; i++) {
      expect(Math.hypot(positions.getX(i) - 100, positions.getY(i) - 50)).toBeLessThanOrEqual(5.0001);
    }
  });

  it('stores per-vertex alpha in an RGBA buffer', () => {
    const buffer = new VertexColorBuffer(4);
    buffer.addCircle(0, 0, 0, 1, 4, 0xffffff, 0.4);
    const colors = buffer.toGeometry().getAttribute('color');
    expect(colors.itemSize).toBe(4);
    expect(colors.getW(0)).toBeCloseTo(0.4);
  });

  it('recolours only the given range and flags it for upload', () => {
    const buffer = new VertexColorBuffer(3);
    const first = buffer.addCircle(0, 0, 0, 1, 4, 0x000000);
    buffer.addCircle(5, 5, 0, 1, 4, 0x000000);
    const geometry = buffer.toGeometry();
    const colors = geometry.getAttribute('color') as THREE.BufferAttribute;
    const version = colors.version;

    setRangeColor(geometry, first, 0xffffff);

    expect(colors.getX(first.start)).toBeCloseTo(1);
    expect(colors.getX(first.start + first.count - 1)).toBeCloseTo(1);
    expect(colors.getX(first.start + first.count)).toBe(0);
    expect(colors.version).toBeGreaterThan(version);
    expect(colors.updateRanges).toEqual([{ start: 0, count: first.count * 3 }]);
  });
});
