import * as THREE from 'three';
import { ConnectionRenderer } from '../ConnectionRenderer';
import type { ConnectionGeometryData } from '../types';

function connection(overrides: Partial<ConnectionGeometryData> = {}): ConnectionGeometryData {
  return {
    id: 'c',
    startPoint: { x: 100, y: 50 },
    endPoint: { x: 400, y: 250 },
    controlPoints: [],
    color: 0,
    width: 2,
    selected: false,
    hasError: false,
    ...overrides,
  } as ConnectionGeometryData;
}

describe('ConnectionRenderer', () => {
  it('reports the curve it draws, in workflow coordinates, for hit testing', () => {
    const scene = new THREE.Scene();
    const renderer = new ConnectionRenderer({ curveSegments: 20 });
    renderer.initialize(scene);
    const data = connection();

    renderer.updateConnections([data]);
    const path = renderer.getConnectionPath(data);

    expect(path).toHaveLength(21);
    expect(path[0]).toEqual(data.startPoint);
    expect(path[20].x).toBeCloseTo(data.endPoint.x);
    expect(path[20].y).toBeCloseTo(data.endPoint.y);
    // The curve leaves the start horizontally, so it is not the straight chord
    const mid = path[10];
    expect(mid.x).toBeCloseTo(250);
    expect(mid.y).toBeCloseTo(150);
    expect(path[5].y).toBeLessThan(data.startPoint.y + (data.endPoint.y - data.startPoint.y) * 0.25);

    // The drawn ribbon runs along the same points, with y flipped for three
    const drawnYs: number[] = [];
    scene.traverse(object => {
      const position = (object as THREE.Mesh).geometry?.getAttribute?.('position');
      if (object instanceof THREE.Mesh && position) {
        for (let i = 0; i < position.count; i++) drawnYs.push(-position.getY(i));
      }
    });
    expect(Math.min(...drawnYs)).toBeLessThanOrEqual(data.startPoint.y);
    expect(Math.max(...drawnYs)).toBeGreaterThanOrEqual(data.endPoint.y - 1);

    renderer.dispose();
  });

  it('follows control points when the connection carries them', () => {
    const renderer = new ConnectionRenderer({ curveSegments: 10 });
    const start = { x: 0, y: 0 };
    const end = { x: 100, y: 0 };
    const path = renderer.getConnectionPath(connection({
      startPoint: start,
      endPoint: end,
      controlPoints: [{ x: 0, y: 80 }, { x: 100, y: 80 }],
    }));

    expect(path[5].x).toBeCloseTo(50);
    expect(path[5].y).toBeCloseTo(60);
  });
});
