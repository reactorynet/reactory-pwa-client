/**
 * InteractionManager - Handle all user interactions on the WebGL canvas
 * 
 * Manages mouse/touch events, hit testing, dragging, selection,
 * and viewport manipulation (pan/zoom).
 */

import * as THREE from 'three';
import {
  IInteractionManager,
  InteractionConfig,
  WebGLCanvasEvents,
  WebGLInteractionEvent,
  WebGLRenderState,
  WebGLDragType,
  HitTestResult,
  HoveredPortInfo,
  DEFAULT_SCENE_CONFIG
} from './types';
import { Point, Bounds, WorkflowStepDefinition } from '../../types';

const PORT_HIT_RADIUS = 15;
const CONNECTION_HIT_DISTANCE = 10;
/** Pixels a wheel "line" scrolls, for wheels that report lines rather than pixels. */
const WHEEL_LINE_HEIGHT = 16;
/**
 * How far one wheel event zooms: a mouse notch (deltaY 100, capped at 40)
 * zooms about 22%; a trackpad pinch sends many small deltas.
 */
const WHEEL_ZOOM_SPEED = 0.005;
const WHEEL_ZOOM_MAX_DELTA = 40;
/** Pointer travel, in pixels, beyond which a press is a drag rather than a click. */
const CLICK_TOLERANCE = 5;

interface PortTarget {
  stepId: string;
  portId: string;
  portType: 'input' | 'output';
  position: Point;
}

interface StepTarget {
  id: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface ConnectionTarget {
  id: string;
  /** Polyline the connection is drawn along */
  points: Point[];
}

/**
 * Flat hit-test geometry derived from one render state. Building it once per
 * state, instead of searching the step list for both ends of every connection
 * on every hit test, keeps a hit test linear in the size of the workflow.
 */
interface HitTargets {
  steps: WebGLRenderState['steps'];
  connections: WebGLRenderState['connections'];
  stepGeometry: WebGLRenderState['stepGeometry'];
  connectionPaths: WebGLRenderState['connectionPaths'];
  portTargets: PortTarget[];
  stepTargets: StepTarget[];
  connectionTargets: ConnectionTarget[];
}

export class InteractionManager implements IInteractionManager {
  private canvas: HTMLCanvasElement | null = null;
  private camera: THREE.OrthographicCamera | null = null;
  private scene: THREE.Scene | null = null;
  private config: InteractionConfig;
  
  // Event handlers
  private eventHandlers: Partial<WebGLCanvasEvents> = {};
  
  // Current render state (for hit testing)
  private renderState: WebGLRenderState | null = null;
  private hitTargets: HitTargets | null = null;

  // What the pointer was last reported over, and the cursor last applied, so
  // hover handlers and style writes only run when something actually changes.
  private hoverKey = 'none';
  private cursor = '';
  private readonly scratchVector = new THREE.Vector3();

  // Interaction state
  private isDragging = false;
  private dragType: WebGLDragType = 'none';
  private dragStartPosition: Point = { x: 0, y: 0 };
  private dragStartWorldPosition: Point = { x: 0, y: 0 };
  private lastMousePosition: Point = { x: 0, y: 0 };
  private draggedStepId: string | null = null;
  private draggedStepInitialPosition: Point = { x: 0, y: 0 };
  
  // Selection rectangle
  private selectionStart: Point | null = null;
  private selectionCurrent: Point | null = null;
  
  // Double-click detection
  private lastClickTime = 0;
  private lastClickPosition: Point = { x: 0, y: 0 };
  
  // Touch handling
  private touchStartDistance = 0;
  private touchStartZoom = 1;
  
  /** The element the wheel listener is on: the canvas's container, so the labels over the canvas scroll it too. */
  private wheelTarget: HTMLElement | null = null;

  // Bound event handlers (for cleanup)
  private boundHandlers: {
    mousedown?: (e: MouseEvent) => void;
    mousemove?: (e: MouseEvent) => void;
    mouseup?: (e: MouseEvent) => void;
    wheel?: (e: WheelEvent) => void;
    click?: (e: MouseEvent) => void;
    contextmenu?: (e: MouseEvent) => void;
    touchstart?: (e: TouchEvent) => void;
    touchmove?: (e: TouchEvent) => void;
    touchend?: (e: TouchEvent) => void;
  } = {};
  
  constructor(config: Partial<InteractionConfig> = {}) {
    this.config = { ...DEFAULT_SCENE_CONFIG.interaction, ...config };
  }
  
  /**
   * Initialize interaction handling
   */
  initialize(
    canvas: HTMLCanvasElement,
    camera: THREE.OrthographicCamera,
    scene: THREE.Scene,
    config?: Partial<InteractionConfig>
  ): void {
    this.canvas = canvas;
    this.camera = camera;
    this.scene = scene;
    
    if (config) {
      this.config = { ...this.config, ...config };
    }
    
    this.setupEventListeners();
  }
  
  /**
   * Set event handlers
   */
  setEventHandlers(handlers: Partial<WebGLCanvasEvents>): void {
    this.eventHandlers = { ...this.eventHandlers, ...handlers };
  }
  
  /**
   * Update render state for hit testing
   */
  updateRenderState(state: WebGLRenderState): void {
    this.renderState = state;
  }
  
  /**
   * Setup all event listeners
   */
  private setupEventListeners(): void {
    if (!this.canvas) return;
    
    // Mouse events
    this.boundHandlers.mousedown = this.handleMouseDown.bind(this);
    this.boundHandlers.mousemove = this.handleMouseMove.bind(this);
    this.boundHandlers.mouseup = this.handleMouseUp.bind(this);
    this.boundHandlers.wheel = this.handleWheel.bind(this);
    this.boundHandlers.click = this.handleClick.bind(this);
    this.boundHandlers.contextmenu = this.handleContextMenu.bind(this);
    
    this.canvas.addEventListener('mousedown', this.boundHandlers.mousedown);
    window.addEventListener('mousemove', this.boundHandlers.mousemove);
    window.addEventListener('mouseup', this.boundHandlers.mouseup);
    this.wheelTarget = this.canvas.parentElement ?? this.canvas;
    this.wheelTarget.addEventListener('wheel', this.boundHandlers.wheel, { passive: false });
    this.canvas.addEventListener('click', this.boundHandlers.click);
    this.canvas.addEventListener('contextmenu', this.boundHandlers.contextmenu);
    
    // Touch events
    this.boundHandlers.touchstart = this.handleTouchStart.bind(this);
    this.boundHandlers.touchmove = this.handleTouchMove.bind(this);
    this.boundHandlers.touchend = this.handleTouchEnd.bind(this);
    
    this.canvas.addEventListener('touchstart', this.boundHandlers.touchstart, { passive: false });
    window.addEventListener('touchmove', this.boundHandlers.touchmove, { passive: false });
    window.addEventListener('touchend', this.boundHandlers.touchend);
    
    // Prevent default drag behavior
    this.canvas.style.touchAction = 'none';
  }
  
  /**
   * Handle mouse down
   */
  private handleMouseDown(event: MouseEvent): void {
    event.preventDefault();

    const rect = this.canvas?.getBoundingClientRect();
    const screenPosition = this.getScreenPosition(event, rect);
    const worldPosition = this.screenToWorld(screenPosition, rect);
    const interactionEvent = this.createInteractionEvent(event, screenPosition, worldPosition);
    
    this.dragStartPosition = screenPosition;
    this.dragStartWorldPosition = worldPosition;
    this.lastMousePosition = screenPosition;
    
    // Check for double-click
    const now = Date.now();
    const isDoubleClick = 
      now - this.lastClickTime < this.config.doubleClickThreshold &&
      Math.abs(screenPosition.x - this.lastClickPosition.x) < 5 &&
      Math.abs(screenPosition.y - this.lastClickPosition.y) < 5;
    
    this.lastClickTime = now;
    this.lastClickPosition = screenPosition;
    
    // Perform hit test
    const hitResult = this.hitTestAt(screenPosition, worldPosition);

    // Handlers clear hover feedback when a drag begins; report it afresh afterwards.
    this.hoverKey = 'none';

    if (event.button === 0) { // Left click
      if (hitResult.type === 'step_info') {
        // The badge opens the details card on click (handleClick); it neither selects nor drags.
        return;
      }
      if (hitResult.type === 'step' && hitResult.id) {
        if (isDoubleClick) {
          this.eventHandlers.onStepDoubleClick?.(hitResult.id, interactionEvent);
        } else {
          // Start step drag
          this.isDragging = true;
          this.dragType = 'step';
          this.draggedStepId = hitResult.id;
          
          // Get initial step position
          const step = this.renderState?.steps.find(s => s.id === hitResult.id);
          if (step) {
            this.draggedStepInitialPosition = { ...step.position };
          }
          
          this.eventHandlers.onStepClick?.(hitResult.id, interactionEvent);
          this.eventHandlers.onStepDragStart?.(hitResult.id, worldPosition);
        }
      } else if (hitResult.type === 'port' && hitResult.portInfo) {
        // Start connection drag
        this.isDragging = true;
        this.dragType = 'connection';
        
        this.eventHandlers.onPortDragStart?.(
          hitResult.portInfo.stepId,
          hitResult.portInfo.portId,
          hitResult.portInfo.portType,
          worldPosition
        );
      } else if (hitResult.type === 'connection' && hitResult.id) {
        this.eventHandlers.onConnectionClick?.(hitResult.id, interactionEvent);
      } else if (hitResult.type === 'canvas') {
        if (interactionEvent.modifiers.shift) {
          // Start selection rectangle
          this.isDragging = true;
          this.dragType = 'selection';
          this.selectionStart = worldPosition;
          this.selectionCurrent = worldPosition;
        } else {
          // Start pan
          this.isDragging = true;
          this.dragType = 'pan';
        }
        
        this.eventHandlers.onCanvasClick?.(worldPosition, interactionEvent);
      }
    } else if (event.button === 1) { // Middle click - always pan
      this.isDragging = true;
      this.dragType = 'pan';
    }
  }
  
  /**
   * Handle mouse move
   */
  private handleMouseMove(event: MouseEvent): void {
    if (!this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const screenPosition = this.getScreenPosition(event, rect);

    // The listener is on window so drags keep tracking outside the canvas;
    // hovering over the rest of the page has nothing to hit.
    if (!this.isDragging) {
      const insideCanvas = screenPosition.x >= 0 && screenPosition.y >= 0 &&
        screenPosition.x <= rect.width && screenPosition.y <= rect.height;
      const hitResult = insideCanvas
        ? this.hitTestAt(screenPosition, this.screenToWorld(screenPosition, rect))
        : null;
      this.reportHover(hitResult);
      if (hitResult) this.setCursor(this.cursorForHit(hitResult));
      return;
    }

    const worldPosition = this.screenToWorld(screenPosition, rect);
    const delta: Point = {
      x: screenPosition.x - this.lastMousePosition.x,
      y: screenPosition.y - this.lastMousePosition.y
    };

    const lastWorldPosition = this.screenToWorld(this.lastMousePosition, rect);
    const worldDelta: Point = {
      x: worldPosition.x - lastWorldPosition.x,
      y: worldPosition.y - lastWorldPosition.y
    };
    
    switch (this.dragType) {
      case 'pan':
        this.eventHandlers.onCanvasDrag?.(delta);
        break;
        
      case 'step':
        if (this.draggedStepId) {
          this.eventHandlers.onStepDrag?.(this.draggedStepId, worldPosition, worldDelta);
        }
        break;
        
      case 'selection':
        this.selectionCurrent = worldPosition;
        if (this.selectionStart) {
          const bounds: Bounds = {
            x: Math.min(this.selectionStart.x, worldPosition.x),
            y: Math.min(this.selectionStart.y, worldPosition.y),
            width: Math.abs(worldPosition.x - this.selectionStart.x),
            height: Math.abs(worldPosition.y - this.selectionStart.y)
          };
          this.eventHandlers.onSelectionChange?.(bounds);
        }
        break;
        
      case 'connection':
        this.eventHandlers.onPortDrag?.(worldPosition);
        break;
    }

    this.lastMousePosition = screenPosition;
    this.setCursor(this.cursorForDrag());
  }

  /**
   * Tell the hover handlers what the pointer is over, only when that changes:
   * a port hover hands React a new object, so repeating it re-rendered the
   * canvas on every mouse move over the same port.
   */
  private reportHover(hitResult: HitTestResult | null): void {
    let key = 'none';
    if ((hitResult?.type === 'step' || hitResult?.type === 'step_info') && hitResult.id) {
      key = `step:${hitResult.id}`;
    } else if (hitResult?.type === 'connection' && hitResult.id) {
      key = `connection:${hitResult.id}`;
    } else if (hitResult?.type === 'port' && hitResult.portInfo) {
      key = `port:${hitResult.portInfo.stepId}:${hitResult.portInfo.portId}`;
    }
    if (key === this.hoverKey) return;
    this.hoverKey = key;

    if ((hitResult?.type === 'step' || hitResult?.type === 'step_info') && hitResult.id) {
      this.eventHandlers.onStepHover?.(hitResult.id);
    } else if (hitResult?.type === 'connection' && hitResult.id) {
      this.eventHandlers.onConnectionHover?.(hitResult.id);
      this.eventHandlers.onStepHover?.(null);
    } else if (hitResult?.type === 'port' && hitResult.portInfo) {
      this.eventHandlers.onPortHover?.(hitResult.portInfo);
      this.eventHandlers.onStepHover?.(null);
    } else {
      this.eventHandlers.onStepHover?.(null);
      this.eventHandlers.onConnectionHover?.(null);
      this.eventHandlers.onPortHover?.(null);
    }
  }
  
  /**
   * Handle mouse up
   */
  private handleMouseUp(event: MouseEvent): void {
    const screenPosition = this.getScreenPosition(event);
    const worldPosition = this.screenToWorld(screenPosition);
    
    if (this.isDragging) {
      switch (this.dragType) {
        case 'step':
          if (this.draggedStepId) {
            this.eventHandlers.onStepDragEnd?.(this.draggedStepId, worldPosition);
          }
          break;
          
        case 'selection':
          this.eventHandlers.onSelectionChange?.(null);
          this.selectionStart = null;
          this.selectionCurrent = null;
          break;
          
        case 'connection':
          // Check if we're over a compatible port
          const hitResult = this.hitTest(screenPosition);
          if (hitResult.type === 'port' && hitResult.portInfo) {
            this.eventHandlers.onPortDragEnd?.(
              hitResult.portInfo.stepId,
              hitResult.portInfo.portId,
              worldPosition
            );
          } else {
            this.eventHandlers.onPortDragEnd?.(null, null, worldPosition);
          }
          break;
      }
    }
    
    this.isDragging = false;
    this.dragType = 'none';
    this.draggedStepId = null;
  }
  
  /**
   * The wheel scrolls the view as in design tools: up and down, sideways with
   * Shift (or a trackpad's horizontal swipe), and zooms about the pointer with
   * Ctrl or Cmd, which is also how browsers report a trackpad pinch.
   */
  private handleWheel(event: WheelEvent): void {
    // A details card scrolls its own content.
    if ((event.target as HTMLElement | null)?.closest?.('.circuit-component-popup')) return;
    event.preventDefault();

    const unit = event.deltaMode === 1 ? WHEEL_LINE_HEIGHT
      : event.deltaMode === 2 ? (this.canvas?.clientHeight || 600)
        : 1;
    let dx = event.deltaX * unit;
    let dy = event.deltaY * unit;

    if (event.ctrlKey || event.metaKey) {
      const step = Math.max(-WHEEL_ZOOM_MAX_DELTA, Math.min(WHEEL_ZOOM_MAX_DELTA, dy));
      const factor = Math.exp(-step * WHEEL_ZOOM_SPEED);
      this.eventHandlers.onZoom?.(factor - 1, this.getScreenPosition(event));
      return;
    }

    // Some browsers already turn Shift+wheel into a horizontal delta.
    if (event.shiftKey && dx === 0) {
      dx = dy;
      dy = 0;
    }
    this.eventHandlers.onPan?.({ x: dx === 0 ? 0 : -dx, y: dy === 0 ? 0 : -dy });
  }

  /**
   * A click on a step's info badge opens its details card. The click goes no
   * further, or the page-wide listener that closes cards would close it again.
   */
  private handleClick(event: MouseEvent): void {
    if (event.button !== 0 || !this.canvas) return;
    const rect = this.canvas.getBoundingClientRect();
    const screenPosition = this.getScreenPosition(event, rect);
    if (Math.hypot(screenPosition.x - this.dragStartPosition.x, screenPosition.y - this.dragStartPosition.y) > CLICK_TOLERANCE) {
      return;
    }
    const hitResult = this.hitTestAt(screenPosition, this.screenToWorld(screenPosition, rect));
    if (hitResult.type !== 'step_info' || !hitResult.id) return;
    event.stopPropagation();
    this.eventHandlers.onStepInfoClick?.(hitResult.id);
  }
  
  /**
   * Handle context menu
   */
  private handleContextMenu(event: MouseEvent): void {
    event.preventDefault();
    
    const screenPosition = this.getScreenPosition(event);
    const worldPosition = this.screenToWorld(screenPosition);
    const interactionEvent = this.createInteractionEvent(event, screenPosition, worldPosition);
    
    const hitResult = this.hitTest(screenPosition);
    
    if ((hitResult.type === 'step' || hitResult.type === 'step_info') && hitResult.id) {
      this.eventHandlers.onStepContextMenu?.(hitResult.id, interactionEvent);
    } else if (hitResult.type === 'connection' && hitResult.id) {
      this.eventHandlers.onConnectionContextMenu?.(hitResult.id, interactionEvent);
    } else {
      this.eventHandlers.onCanvasContextMenu?.(worldPosition, interactionEvent);
    }
  }
  
  /**
   * Handle touch start
   */
  private handleTouchStart(event: TouchEvent): void {
    event.preventDefault();
    
    if (event.touches.length === 1) {
      // Single touch - treat as mouse down
      const touch = event.touches[0];
      const mouseEvent = this.touchToMouseEvent(touch, 'mousedown');
      this.handleMouseDown(mouseEvent as MouseEvent);
    } else if (event.touches.length === 2) {
      // Two finger touch - prepare for pinch zoom
      const touch1 = event.touches[0];
      const touch2 = event.touches[1];
      
      this.touchStartDistance = Math.hypot(
        touch2.clientX - touch1.clientX,
        touch2.clientY - touch1.clientY
      );
      
      this.touchStartZoom = this.renderState?.viewport.zoom || 1;
    }
  }
  
  /**
   * Handle touch move
   */
  private handleTouchMove(event: TouchEvent): void {
    event.preventDefault();
    
    if (event.touches.length === 1) {
      const touch = event.touches[0];
      const mouseEvent = this.touchToMouseEvent(touch, 'mousemove');
      this.handleMouseMove(mouseEvent as MouseEvent);
    } else if (event.touches.length === 2) {
      // Pinch zoom
      const touch1 = event.touches[0];
      const touch2 = event.touches[1];
      
      const currentDistance = Math.hypot(
        touch2.clientX - touch1.clientX,
        touch2.clientY - touch1.clientY
      );
      
      const scale = currentDistance / this.touchStartDistance;
      const newZoom = this.touchStartZoom * scale;
      const currentZoom = this.renderState?.viewport.zoom || 1;

      // The pinch's midpoint stays put; onZoom takes canvas pixels and a relative change.
      const touch1Position = this.getScreenPosition(touch1);
      const touch2Position = this.getScreenPosition(touch2);
      const center = {
        x: (touch1Position.x + touch2Position.x) / 2,
        y: (touch1Position.y + touch2Position.y) / 2,
      };

      this.eventHandlers.onZoom?.(newZoom / currentZoom - 1, center);
    }
  }
  
  /**
   * Handle touch end
   */
  private handleTouchEnd(event: TouchEvent): void {
    if (event.touches.length === 0) {
      const touch = event.changedTouches[0];
      const mouseEvent = this.touchToMouseEvent(touch, 'mouseup');
      this.handleMouseUp(mouseEvent as MouseEvent);
    }
  }
  
  /**
   * Perform hit test at screen position
   */
  hitTest(screenPosition: Point): HitTestResult {
    return this.hitTestAt(screenPosition, this.screenToWorld(screenPosition));
  }

  /**
   * Rebuild the flat hit-test geometry when the render state's steps,
   * connections or port geometry change.
   */
  private getHitTargets(state: WebGLRenderState): HitTargets {
    const cached = this.hitTargets;
    if (cached && cached.steps === state.steps && cached.connections === state.connections &&
        cached.stepGeometry === state.stepGeometry && cached.connectionPaths === state.connectionPaths) {
      return cached;
    }

    // Port positions come from the step geometry when available, which places
    // them on the component's pins.
    const portTargets: PortTarget[] = [];
    for (const step of state.stepGeometry || state.steps) {
      for (const port of step.inputPorts) {
        portTargets.push({
          stepId: step.id,
          portId: port.id,
          portType: 'input',
          position: (port as { worldPosition?: Point }).worldPosition || {
            x: step.position.x,
            y: step.position.y + (step.size?.height || 100) / 2
          }
        });
      }
      for (const port of step.outputPorts) {
        portTargets.push({
          stepId: step.id,
          portId: port.id,
          portType: 'output',
          position: (port as { worldPosition?: Point }).worldPosition || {
            x: step.position.x + (step.size?.width || 200),
            y: step.position.y + (step.size?.height || 100) / 2
          }
        });
      }
    }

    const stepTargets: StepTarget[] = state.steps.map(step => ({
      id: step.id,
      left: step.position.x,
      top: step.position.y,
      right: step.position.x + (step.size?.width || 200),
      bottom: step.position.y + (step.size?.height || 100)
    }));

    const connectionTargets: ConnectionTarget[] = [];
    if (state.connectionPaths) {
      for (const path of state.connectionPaths) {
        if (path.points.length > 0) connectionTargets.push({ id: path.id, points: path.points });
      }
    } else {
      // Without drawn paths, approximate each connection by the line between
      // the facing edges of its steps.
      const stepsById = new Map<string, WorkflowStepDefinition>();
      for (const step of state.steps) {
        if (!stepsById.has(step.id)) stepsById.set(step.id, step);
      }
      for (const connection of state.connections) {
        const sourceStep = stepsById.get(connection.sourceStepId);
        const targetStep = stepsById.get(connection.targetStepId);
        if (!sourceStep || !targetStep) continue;
        connectionTargets.push({
          id: connection.id,
          points: [
            {
              x: sourceStep.position.x + (sourceStep.size?.width || 200),
              y: sourceStep.position.y + (sourceStep.size?.height || 100) / 2
            },
            {
              x: targetStep.position.x,
              y: targetStep.position.y + (targetStep.size?.height || 100) / 2
            }
          ]
        });
      }
    }

    this.hitTargets = {
      steps: state.steps,
      connections: state.connections,
      stepGeometry: state.stepGeometry,
      connectionPaths: state.connectionPaths,
      portTargets,
      stepTargets,
      connectionTargets
    };
    return this.hitTargets;
  }

  /**
   * Hit test in priority order: ports (smallest targets), then the top-most
   * step, then connections, then the canvas.
   */
  private hitTestAt(screenPosition: Point, worldPosition: Point): HitTestResult {
    if (!this.renderState) {
      return {
        type: 'canvas',
        worldPosition,
        screenPosition,
        distance: Infinity
      };
    }

    const { portTargets, stepTargets, connectionTargets } = this.getHitTargets(this.renderState);

    for (const port of portTargets) {
      const dist = Math.hypot(
        worldPosition.x - port.position.x,
        worldPosition.y - port.position.y
      );
      if (dist < PORT_HIT_RADIUS) {
        return {
          type: 'port',
          portInfo: {
            stepId: port.stepId,
            portId: port.portId,
            portType: port.portType,
            position: port.position
          },
          worldPosition,
          screenPosition,
          distance: dist
        };
      }
    }

    // A badge lies inside its step, so it is checked before the steps.
    const badges = this.renderState.infoBadges ?? [];
    for (let i = badges.length - 1; i >= 0; i--) {
      const badge = badges[i];
      const dist = Math.hypot(worldPosition.x - badge.center.x, worldPosition.y - badge.center.y);
      if (dist <= badge.radius) {
        return { type: 'step_info', id: badge.id, worldPosition, screenPosition, distance: dist };
      }
    }

    // Later steps are drawn on top, so check them first
    for (let i = stepTargets.length - 1; i >= 0; i--) {
      const step = stepTargets[i];
      if (
        worldPosition.x >= step.left &&
        worldPosition.x <= step.right &&
        worldPosition.y >= step.top &&
        worldPosition.y <= step.bottom
      ) {
        return {
          type: 'step',
          id: step.id,
          worldPosition,
          screenPosition,
          distance: 0
        };
      }
    }

    for (const connection of connectionTargets) {
      const curveDistance = this.distanceToPolyline(worldPosition, connection.points);
      if (curveDistance < CONNECTION_HIT_DISTANCE) {
        return {
          type: 'connection',
          id: connection.id,
          worldPosition,
          screenPosition,
          distance: curveDistance
        };
      }
    }

    // Canvas (nothing hit)
    return {
      type: 'canvas',
      worldPosition,
      screenPosition,
      distance: Infinity
    };
  }
  
  private distanceToPolyline(point: Point, points: Point[]): number {
    if (points.length === 1) return Math.hypot(point.x - points[0].x, point.y - points[0].y);
    let nearest = Infinity;
    for (let i = 0; i < points.length - 1; i++) {
      nearest = Math.min(nearest, this.pointToBezierDistance(point, points[i], points[i + 1]));
    }
    return nearest;
  }

  /**
   * Calculate approximate distance from point to bezier curve
   */
  private pointToBezierDistance(point: Point, start: Point, end: Point): number {
    // Simplified: use distance to line segment
    // For more accuracy, sample the bezier curve
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const lengthSq = dx * dx + dy * dy;
    
    if (lengthSq === 0) {
      return Math.hypot(point.x - start.x, point.y - start.y);
    }
    
    const t = Math.max(0, Math.min(1,
      ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSq
    ));
    
    const projX = start.x + t * dx;
    const projY = start.y + t * dy;
    
    return Math.hypot(point.x - projX, point.y - projY);
  }
  
  /**
   * Convert screen coordinates to world coordinates
   */
  screenToWorld(screenPosition: Point, rect?: DOMRect): Point {
    if (!this.camera || !this.canvas) {
      return screenPosition;
    }
    
    // Reading the canvas rect forces layout, so callers handling one event pass it in.
    const canvasRect = rect ?? this.canvas.getBoundingClientRect();
    const x = screenPosition.x / canvasRect.width * 2 - 1;
    const y = -(screenPosition.y / canvasRect.height * 2 - 1);
    
    const vector = this.scratchVector.set(x, y, 0);
    vector.unproject(this.camera);
    
    return { x: vector.x, y: -vector.y };
  }
  
  /**
   * Convert world coordinates to screen coordinates
   */
  worldToScreen(worldPosition: Point): Point {
    if (!this.camera || !this.canvas) {
      return worldPosition;
    }
    
    const vector = new THREE.Vector3(worldPosition.x, -worldPosition.y, 0);
    vector.project(this.camera);
    
    const rect = this.canvas.getBoundingClientRect();
    
    return {
      x: (vector.x + 1) / 2 * rect.width,
      y: (-vector.y + 1) / 2 * rect.height
    };
  }
  
  /**
   * Get screen position from mouse event
   */
  private getScreenPosition(event: MouseEvent | Touch, rect?: DOMRect): Point {
    if (!this.canvas) return { x: 0, y: 0 };
    
    const canvasRect = rect ?? this.canvas.getBoundingClientRect();
    return {
      x: event.clientX - canvasRect.left,
      y: event.clientY - canvasRect.top
    };
  }
  
  /**
   * Create interaction event object
   */
  private createInteractionEvent(
    event: MouseEvent | TouchEvent,
    screenPosition: Point,
    worldPosition: Point
  ): WebGLInteractionEvent {
    const mouseEvent = event as MouseEvent;
    
    return {
      originalEvent: event,
      screenPosition,
      worldPosition,
      modifiers: {
        ctrl: mouseEvent.ctrlKey || false,
        shift: mouseEvent.shiftKey || false,
        alt: mouseEvent.altKey || false,
        meta: mouseEvent.metaKey || false
      },
      button: mouseEvent.button || 0
    };
  }
  
  /**
   * Convert touch to mouse event (simplified)
   */
  private touchToMouseEvent(touch: Touch, type: string): Partial<MouseEvent> {
    return {
      clientX: touch.clientX,
      clientY: touch.clientY,
      button: 0,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
      metaKey: false,
      preventDefault: () => {},
      type
    };
  }
  
  private cursorForDrag(): string {
    switch (this.dragType) {
      case 'pan':
        return 'grabbing';
      case 'step':
        return 'move';
      case 'selection':
        return 'crosshair';
      case 'connection':
        return 'pointer';
      default:
        return 'default';
    }
  }

  private cursorForHit(hitResult: HitTestResult): string {
    switch (hitResult.type) {
      case 'step':
        return 'move';
      case 'step_info':
      case 'port':
      case 'connection':
        return 'pointer';
      default:
        return 'grab';
    }
  }

  private setCursor(cursor: string): void {
    if (!this.canvas || cursor === this.cursor) return;
    this.cursor = cursor;
    this.canvas.style.cursor = cursor;
  }
  
  /**
   * Get current selection bounds (if selecting)
   */
  getSelectionBounds(): Bounds | null {
    if (!this.selectionStart || !this.selectionCurrent) {
      return null;
    }
    
    return {
      x: Math.min(this.selectionStart.x, this.selectionCurrent.x),
      y: Math.min(this.selectionStart.y, this.selectionCurrent.y),
      width: Math.abs(this.selectionCurrent.x - this.selectionStart.x),
      height: Math.abs(this.selectionCurrent.y - this.selectionStart.y)
    };
  }
  
  /**
   * Dispose resources
   */
  dispose(): void {
    if (this.canvas) {
      // Remove all event listeners
      if (this.boundHandlers.mousedown) {
        this.canvas.removeEventListener('mousedown', this.boundHandlers.mousedown);
      }
      if (this.boundHandlers.mousemove) {
        window.removeEventListener('mousemove', this.boundHandlers.mousemove);
      }
      if (this.boundHandlers.mouseup) {
        window.removeEventListener('mouseup', this.boundHandlers.mouseup);
      }
      if (this.boundHandlers.wheel) {
        this.wheelTarget?.removeEventListener('wheel', this.boundHandlers.wheel);
      }
      if (this.boundHandlers.click) {
        this.canvas.removeEventListener('click', this.boundHandlers.click);
      }
      if (this.boundHandlers.contextmenu) {
        this.canvas.removeEventListener('contextmenu', this.boundHandlers.contextmenu);
      }
      if (this.boundHandlers.touchstart) {
        this.canvas.removeEventListener('touchstart', this.boundHandlers.touchstart);
      }
      if (this.boundHandlers.touchmove) {
        window.removeEventListener('touchmove', this.boundHandlers.touchmove);
      }
      if (this.boundHandlers.touchend) {
        window.removeEventListener('touchend', this.boundHandlers.touchend);
      }
    }
    
    this.canvas = null;
    this.wheelTarget = null;
    this.camera = null;
    this.scene = null;
    this.renderState = null;
    this.hitTargets = null;
    this.hoverKey = 'none';
    this.cursor = '';
    this.eventHandlers = {};
    this.boundHandlers = {};
  }
}
