/**
 * CircuitTraceRenderer - Renders connections as PCB traces
 *
 * Creates copper-colored traces that follow Manhattan routing (horizontal
 * and vertical segments) like real PCB traces on a circuit board.
 */

import * as THREE from 'three';
import { CIRCUIT_COLORS, CIRCUIT_DIMENSIONS } from './CircuitTheme';
import { VertexColorBuffer, setRangeColor, type VertexRange } from './VertexColorBuffer';
import type { ConnectionGeometryData } from './types';
import type { Point } from '../../types';

const SOLDER_PAD_HOLE_COLOR = 0x1a1a1a;
const CIRCLE_SEGMENTS = 16;

interface TraceMesh {
  id: string;
  mesh: THREE.Mesh;
  geometryKey: string;
  /** Segments and corners, which take the trace's state colour; the solder pads after them stay copper. */
  stateRange: VertexRange;
  stateColor: number;
  isHovered: boolean;
  isSelected: boolean;
  hasError: boolean;
}

export interface CircuitTraceRendererOptions {
  /** Called whenever the renderer changes the scene by itself (the pulsing preview trace). */
  onChange?: () => void;
}

export class CircuitTraceRenderer {
  private readonly scene: THREE.Scene;
  private readonly tracesGroup: THREE.Group;
  private readonly traces: Map<string, TraceMesh> = new Map();
  private readonly onChange?: () => void;

  // Every trace is one mesh coloured per vertex, so all of them share this material.
  private readonly traceMaterial: THREE.MeshBasicMaterial;

  /**
   * Transform a point to Three.js coordinate system (negate Y)
   */
  private toThreeCoords(point: Point): Point {
    return { x: point.x, y: -point.y };
  }

  constructor(scene: THREE.Scene, options: CircuitTraceRendererOptions = {}) {
    this.scene = scene;
    this.onChange = options.onChange;
    this.tracesGroup = new THREE.Group();
    this.tracesGroup.name = 'CircuitTraces';
    this.tracesGroup.position.z = -1; // Behind components
    this.scene.add(this.tracesGroup);

    this.traceMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  }

  /**
   * Update all traces
   */
  updateTraces(connections: ConnectionGeometryData[]): void {
    const currentIds = new Set(connections.map(c => c.id));

    // Remove traces that no longer exist
    for (const [id, trace] of this.traces) {
      if (!currentIds.has(id)) {
        this.tracesGroup.remove(trace.mesh);
        trace.mesh.geometry.dispose();
        this.traces.delete(id);
      }
    }

    // Update or create traces
    connections.forEach(connection => {
      const existing = this.traces.get(connection.id);

      if (existing) {
        this.updateTrace(existing, connection);
      } else {
        const trace = this.createTrace(connection);
        this.traces.set(connection.id, trace);
        this.tracesGroup.add(trace.mesh);
      }
    });
  }

  /**
   * Create a new trace with Manhattan routing
   */
  private createTrace(connection: ConnectionGeometryData): TraceMesh {
    const stateColor = this.getStateColor(connection.selected, connection.hasError, false);
    const { geometry, stateRange } = this.buildTraceGeometry(connection, stateColor);
    const mesh = new THREE.Mesh(geometry, this.traceMaterial);
    mesh.name = `trace_${connection.id}`;

    return {
      id: connection.id,
      mesh,
      geometryKey: this.getGeometryKey(connection),
      stateRange,
      stateColor,
      isHovered: false,
      isSelected: connection.selected,
      hasError: connection.hasError,
    };
  }

  private getTraceWidth(selected: boolean): number {
    return selected ? CIRCUIT_DIMENSIONS.traceWidthSelected : CIRCUIT_DIMENSIONS.traceWidth;
  }

  private getGeometryKey(connection: ConnectionGeometryData): string {
    const { startPoint, endPoint } = connection;
    return `${startPoint.x},${startPoint.y},${endPoint.x},${endPoint.y},${this.getTraceWidth(connection.selected)}`;
  }

  /**
   * Bake a trace's segments, rounded corners and solder pads into one geometry.
   */
  private buildTraceGeometry(
    connection: ConnectionGeometryData,
    stateColor: number
  ): { geometry: THREE.BufferGeometry; stateRange: VertexRange } {
    const buffer = new VertexColorBuffer(3);
    const width = this.getTraceWidth(connection.selected);
    const waypoints = this
      .calculateManhattanRoute(connection.startPoint, connection.endPoint)
      .map(point => this.toThreeCoords(point));

    for (let i = 0; i < waypoints.length - 1; i++) {
      const start = waypoints[i];
      const end = waypoints[i + 1];
      buffer.addSegment(start.x, start.y, end.x, end.y, width, 0, stateColor);
      if (i > 0) {
        buffer.addCircle(start.x, start.y, 0.1, width / 2, CIRCLE_SEGMENTS, stateColor);
      }
    }
    const stateRange: VertexRange = { start: 0, count: buffer.vertexCount };

    for (const point of [connection.startPoint, connection.endPoint]) {
      const pad = this.toThreeCoords(point);
      buffer.addCircle(pad.x, pad.y, 0.2, CIRCUIT_DIMENSIONS.pinRadius * 1.5, CIRCLE_SEGMENTS, CIRCUIT_COLORS.traceCopper);
      buffer.addCircle(pad.x, pad.y, 0.3, CIRCUIT_DIMENSIONS.pinRadius * 0.5, CIRCLE_SEGMENTS, SOLDER_PAD_HOLE_COLOR);
    }

    return { geometry: buffer.toGeometry(), stateRange };
  }

  /**
   * Calculate routing waypoints with 45° diagonal support
   * Creates cleaner PCB-style traces with optional diagonal segments
   */
  private calculateManhattanRoute(start: Point, end: Point): Point[] {
    const waypoints: Point[] = [start];

    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    // Minimum distance for routing decisions
    const minDist = 30;
    const diagonalLength = Math.min(absDx, absDy);

    if (absDx < minDist && absDy < minDist) {
      // Very close - direct diagonal line
      waypoints.push(end);
    } else if (absDy < minDist) {
      // Nearly horizontal - straight line
      waypoints.push(end);
    } else if (absDx < minDist) {
      // Nearly vertical - straight line
      waypoints.push(end);
    } else if (absDx > absDy * 2) {
      // Much more horizontal: horizontal -> 45° diagonal -> horizontal
      const diag = Math.min(diagonalLength, 40);
      const dirY = dy > 0 ? 1 : -1;
      const dirX = dx > 0 ? 1 : -1;

      // First horizontal segment
      const firstH = (absDx - diag) / 2;
      waypoints.push({ x: start.x + firstH * dirX, y: start.y });

      // Diagonal segment
      waypoints.push({ x: start.x + firstH * dirX + diag * dirX, y: start.y + diag * dirY });

      // Continue with remaining vertical if needed
      if (absDy > diag) {
        waypoints.push({ x: start.x + firstH * dirX + diag * dirX, y: end.y });
      }

      waypoints.push(end);
    } else if (absDy > absDx * 2) {
      // Much more vertical: vertical -> 45° diagonal -> vertical
      const diag = Math.min(diagonalLength, 40);
      const dirY = dy > 0 ? 1 : -1;
      const dirX = dx > 0 ? 1 : -1;

      // First vertical segment
      const firstV = (absDy - diag) / 2;
      waypoints.push({ x: start.x, y: start.y + firstV * dirY });

      // Diagonal segment
      waypoints.push({ x: start.x + diag * dirX, y: start.y + firstV * dirY + diag * dirY });

      // Continue with remaining horizontal if needed
      if (absDx > diag) {
        waypoints.push({ x: end.x, y: start.y + firstV * dirY + diag * dirY });
      }

      waypoints.push(end);
    } else {
      // Roughly equal: use 45° diagonal in the middle
      const dirY = dy > 0 ? 1 : -1;
      const dirX = dx > 0 ? 1 : -1;

      // Horizontal start segment
      const horzStart = (absDx - absDy) / 2;
      if (horzStart > 10) {
        waypoints.push({ x: start.x + horzStart * dirX, y: start.y });
      }

      // Full 45° diagonal to the end height
      waypoints.push({ x: end.x - (horzStart > 10 ? horzStart * dirX : 0), y: end.y });

      waypoints.push(end);
    }

    return waypoints;
  }

  /**
   * Get the trace colour for a connection state
   */
  private getStateColor(selected: boolean, hasError: boolean, isHover: boolean): number {
    if (selected) return CIRCUIT_COLORS.traceSelected;
    if (isHover) return CIRCUIT_COLORS.traceHover;
    if (hasError) return CIRCUIT_COLORS.traceError;
    return CIRCUIT_COLORS.traceCopper;
  }

  /**
   * Create a single trace segment (used by the preview trace)
   */
  private createTraceSegment(
    start: Point,
    end: Point,
    width: number,
    material: THREE.Material
  ): THREE.Mesh {
    // Transform to Three.js coordinate system
    const threeStart = this.toThreeCoords(start);
    const threeEnd = this.toThreeCoords(end);

    const dx = threeEnd.x - threeStart.x;
    const dy = threeEnd.y - threeStart.y;
    const length = Math.hypot(dx, dy);
    const angle = Math.atan2(dy, dx);

    // Create rectangle geometry
    const geometry = new THREE.PlaneGeometry(length, width);
    const mesh = new THREE.Mesh(geometry, material);

    // Position at midpoint and rotate
    mesh.position.set(
      threeStart.x + dx / 2,
      threeStart.y + dy / 2,
      0
    );
    mesh.rotation.z = angle;

    return mesh;
  }

  /**
   * Create a rounded corner pad (used by the preview trace)
   */
  private createCornerPad(point: Point, width: number, material: THREE.Material): THREE.Mesh {
    const threePoint = this.toThreeCoords(point);
    const geometry = new THREE.CircleGeometry(width / 2, 16);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(threePoint.x, threePoint.y, 0.1);
    return mesh;
  }

  /**
   * Update an existing trace
   */
  private updateTrace(trace: TraceMesh, connection: ConnectionGeometryData): void {
    trace.isSelected = connection.selected;
    trace.hasError = connection.hasError;
    const stateColor = this.getStateColor(trace.isSelected, trace.hasError, trace.isHovered);
    const geometryKey = this.getGeometryKey(connection);

    // Only traces whose end points (or width) moved need new geometry; during a
    // drag that is the handful attached to the dragged step.
    if (geometryKey !== trace.geometryKey) {
      const { geometry, stateRange } = this.buildTraceGeometry(connection, stateColor);
      trace.mesh.geometry.dispose();
      trace.mesh.geometry = geometry;
      trace.geometryKey = geometryKey;
      trace.stateRange = stateRange;
      trace.stateColor = stateColor;
      return;
    }

    this.updateTraceState(trace, stateColor);
  }

  /**
   * Update trace visual state
   */
  private updateTraceState(trace: TraceMesh, stateColor: number): void {
    if (stateColor === trace.stateColor) return;
    setRangeColor(trace.mesh.geometry, trace.stateRange, stateColor);
    trace.stateColor = stateColor;
  }

  /**
   * Set hover state
   */
  setHovered(connectionId: string, hovered: boolean): void {
    const trace = this.traces.get(connectionId);
    if (trace) {
      trace.isHovered = hovered;
      this.updateTraceState(trace, this.getStateColor(trace.isSelected, trace.hasError, hovered));
    }
  }

  /**
   * Render a preview trace (while dragging a new connection)
   * Uses a brighter gold color with pulsing opacity for visibility
   */
  private previewTrace: THREE.Group | null = null;
  private previewAnimationFrame: number | null = null;
  private previewOpacity = 0.7;
  private previewOpacityDirection = -1;

  showPreviewTrace(start: Point, end: Point): void {
    this.hidePreviewTrace();

    this.previewTrace = new THREE.Group();
    this.previewTrace.name = 'preview_trace';

    const waypoints = this.calculateManhattanRoute(start, end);

    // Create bright preview material - gold/yellow for visibility
    const previewMaterial = new THREE.MeshBasicMaterial({
      color: 0xffd700,  // Bright gold
      transparent: true,
      opacity: 0.8
    });

    // Thicker trace for preview
    const previewWidth = CIRCUIT_DIMENSIONS.traceWidth * 1.5;

    for (let i = 0; i < waypoints.length - 1; i++) {
      const segment = this.createTraceSegment(
        waypoints[i],
        waypoints[i + 1],
        previewWidth,
        previewMaterial
      );
      this.previewTrace.add(segment);

      if (i > 0) {
        const corner = this.createCornerPad(waypoints[i], previewWidth, previewMaterial);
        this.previewTrace.add(corner);
      }
    }

    // Add glowing end point indicator
    const endPos = this.toThreeCoords(end);
    const endIndicator = new THREE.Mesh(
      new THREE.CircleGeometry(12, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd700,
        transparent: true,
        opacity: 0.6
      })
    );
    endIndicator.position.set(endPos.x, endPos.y, 0.5);
    this.previewTrace.add(endIndicator);

    // Inner circle
    const innerIndicator = new THREE.Mesh(
      new THREE.CircleGeometry(6, 16),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    innerIndicator.position.set(endPos.x, endPos.y, 0.6);
    this.previewTrace.add(innerIndicator);

    this.tracesGroup.add(this.previewTrace);

    // Start pulsing animation
    this.startPreviewAnimation();
  }

  private startPreviewAnimation(): void {
    const animate = () => {
      if (!this.previewTrace) return;

      // Pulse opacity between 0.5 and 1.0
      this.previewOpacity += 0.03 * this.previewOpacityDirection;
      if (this.previewOpacity <= 0.5) {
        this.previewOpacity = 0.5;
        this.previewOpacityDirection = 1;
      } else if (this.previewOpacity >= 1.0) {
        this.previewOpacity = 1.0;
        this.previewOpacityDirection = -1;
      }

      // Update all materials in the preview
      this.previewTrace.traverse(child => {
        if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
          child.material.opacity = this.previewOpacity;
        }
      });
      this.onChange?.();

      this.previewAnimationFrame = requestAnimationFrame(animate);
    };

    animate();
  }

  hidePreviewTrace(): void {
    // Cancel animation
    if (this.previewAnimationFrame) {
      cancelAnimationFrame(this.previewAnimationFrame);
      this.previewAnimationFrame = null;
    }

    if (this.previewTrace) {
      this.tracesGroup.remove(this.previewTrace);
      this.previewTrace.traverse(child => {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            child.material.forEach(m => m.dispose());
          } else {
            child.material.dispose();
          }
        }
      });
      this.previewTrace = null;
      this.onChange?.();
    }
  }

  /**
   * Dispose of all resources
   */
  dispose(): void {
    this.hidePreviewTrace();

    for (const trace of this.traces.values()) {
      this.tracesGroup.remove(trace.mesh);
      trace.mesh.geometry.dispose();
    }
    this.traces.clear();

    this.traceMaterial.dispose();

    this.scene.remove(this.tracesGroup);
  }
}
