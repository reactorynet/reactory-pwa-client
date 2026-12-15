/**
 * VertexColorBuffer - collects many small flat shapes into one geometry
 *
 * The circuit theme draws each step and trace from dozens of tiny meshes.
 * Drawing them one mesh (and one material) at a time cost thousands of draw
 * calls, so the renderers bake those shapes into a few geometries that carry
 * their colour per vertex and share a single material.
 */

import * as THREE from 'three';

export interface VertexRange {
  start: number;
  count: number;
}

export class VertexColorBuffer {
  private readonly positions: number[] = [];
  private readonly colors: number[] = [];
  private readonly scratchColor = new THREE.Color();
  private readonly scratchVector = new THREE.Vector3();

  constructor(readonly colorSize: 3 | 4 = 3) {}

  get vertexCount(): number {
    return this.positions.length / 3;
  }

  private pushVertex(x: number, y: number, z: number, color: THREE.Color, alpha: number): void {
    this.positions.push(x, y, z);
    this.colors.push(color.r, color.g, color.b);
    if (this.colorSize === 4) this.colors.push(alpha);
  }

  private range(start: number): VertexRange {
    return { start, count: this.vertexCount - start };
  }

  /** A filled circle, matching THREE.CircleGeometry's triangle fan. */
  addCircle(cx: number, cy: number, z: number, radius: number, segments: number, colorHex: number, alpha = 1): VertexRange {
    const start = this.vertexCount;
    const color = this.scratchColor.setHex(colorHex);
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      this.pushVertex(cx, cy, z, color, alpha);
      this.pushVertex(cx + Math.cos(a0) * radius, cy + Math.sin(a0) * radius, z, color, alpha);
      this.pushVertex(cx + Math.cos(a1) * radius, cy + Math.sin(a1) * radius, z, color, alpha);
    }
    return this.range(start);
  }

  /** A rectangle of the given width centred on the line from (x0, y0) to (x1, y1). */
  addSegment(x0: number, y0: number, x1: number, y1: number, width: number, z: number, colorHex: number, alpha = 1): VertexRange {
    const start = this.vertexCount;
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (length === 0) return this.range(start);
    const nx = (-(y1 - y0) / length) * (width / 2);
    const ny = ((x1 - x0) / length) * (width / 2);
    const color = this.scratchColor.setHex(colorHex);
    this.pushVertex(x0 - nx, y0 - ny, z, color, alpha);
    this.pushVertex(x1 - nx, y1 - ny, z, color, alpha);
    this.pushVertex(x1 + nx, y1 + ny, z, color, alpha);
    this.pushVertex(x0 - nx, y0 - ny, z, color, alpha);
    this.pushVertex(x1 + nx, y1 + ny, z, color, alpha);
    this.pushVertex(x0 + nx, y0 + ny, z, color, alpha);
    return this.range(start);
  }

  /** The triangles of an existing mesh geometry, transformed by `matrix`. */
  addTriangles(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.Color, alpha = 1): VertexRange {
    const start = this.vertexCount;
    const position = geometry.getAttribute('position');
    if (!position) return this.range(start);
    const index = geometry.getIndex();
    const count = index ? index.count : position.count;
    for (let i = 0; i < count; i++) {
      const vertex = index ? index.getX(i) : i;
      const v = this.scratchVector.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
      this.pushVertex(v.x, v.y, v.z, color, alpha);
    }
    return this.range(start);
  }

  /** The points of a THREE.Line, as pairs for THREE.LineSegments. */
  addLineStrip(geometry: THREE.BufferGeometry, matrix: THREE.Matrix4, color: THREE.Color): VertexRange {
    const start = this.vertexCount;
    const position = geometry.getAttribute('position');
    if (!position) return this.range(start);
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    for (let i = 0; i < position.count - 1; i++) {
      a.fromBufferAttribute(position, i).applyMatrix4(matrix);
      b.fromBufferAttribute(position, i + 1).applyMatrix4(matrix);
      this.pushVertex(a.x, a.y, a.z, color, 1);
      this.pushVertex(b.x, b.y, b.z, color, 1);
    }
    return this.range(start);
  }

  copyPositions(range: VertexRange): Float32Array {
    return Float32Array.from(this.positions.slice(range.start * 3, (range.start + range.count) * 3));
  }

  toGeometry(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, this.colorSize));
    geometry.computeBoundingSphere();
    return geometry;
  }
}

const rangeColor = new THREE.Color();

/** Recolours one baked shape in place without rebuilding its geometry. */
export function setRangeColor(geometry: THREE.BufferGeometry, range: VertexRange, colorHex: number): void {
  const attribute = geometry.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!attribute || range.count === 0) return;
  rangeColor.setHex(colorHex);
  for (let i = range.start; i < range.start + range.count; i++) {
    attribute.setXYZ(i, rangeColor.r, rangeColor.g, rangeColor.b);
  }
  attribute.addUpdateRange(range.start * attribute.itemSize, range.count * attribute.itemSize);
  attribute.needsUpdate = true;
}
