/**
 * useWebGLCanvas - React hook for managing the WebGL workflow canvas
 * 
 * Provides a clean React interface to the WebGL rendering system,
 * handling initialization, updates, and cleanup.
 */

import { useRef, useEffect, useCallback, useState } from 'react';
import { SceneManager } from './SceneManager';
import { GridRenderer } from './GridRenderer';
import { StepRenderer } from './StepRenderer';
import { ConnectionRenderer } from './ConnectionRenderer';
import { TextRenderer } from './TextRenderer';
import { CSS2DLabelRenderer } from './CSS2DLabelRenderer';
import { InteractionManager } from './InteractionManager';
import { CircuitComponentRenderer } from './CircuitComponentRenderer';
import { CircuitTraceRenderer } from './CircuitTraceRenderer';
import { CircuitLabelRenderer } from './CircuitLabelRenderer';
import { calculateManhattanRoute } from './circuitRouting';
import {
  CIRCUIT_COLORS,
  CIRCUIT_DIMENSIONS,
  getCircuitElement,
  calculateComponentBodyDimensions,
  infoBadgeOffset,
  INFO_BADGE_RADIUS,
} from './CircuitTheme';
import {
  SceneConfig,
  WebGLRendererConfig,
  WebGLRenderState,
  WebGLCanvasEvents,
  StepGeometryData,
  ConnectionGeometryData,
  PortGeometryData,
  WebGLPerformanceMetrics,
  DEFAULT_SCENE_CONFIG,
  DEFAULT_WEBGL_CONFIG
} from './types';
import {
  WorkflowStepDefinition,
  WorkflowConnection,
  CanvasViewport,
  SelectionState,
  ValidationResult,
  StepDefinition,
  Point
} from '../../types';

export type CanvasThemeMode = 'default' | 'circuit';

// Keeps the first item per id, as Array.find did: built-in step types come first
// in the library and win over a custom type that reuses their id.
function indexById<T extends { id: string }>(items: T[]): Map<string, T> {
  const index = new Map<string, T>();
  for (const item of items) {
    if (!index.has(item.id)) index.set(item.id, item);
  }
  return index;
}

export interface UseWebGLCanvasOptions {
  /** Scene configuration */
  sceneConfig?: Partial<SceneConfig>;
  /** WebGL renderer configuration */
  rendererConfig?: Partial<WebGLRendererConfig>;
  /** Show grid */
  showGrid?: boolean;
  /** Show step labels */
  showLabels?: boolean;
  /** Theme mode: 'default' or 'circuit' */
  themeMode?: CanvasThemeMode;
  /** Theme colors */
  theme?: {
    backgroundColor?: number;
    gridPrimaryColor?: number;
    gridSecondaryColor?: number;
    stepColors?: Record<string, number>;
  };
  /** Enable performance monitoring */
  enableMetrics?: boolean;
}

export interface UseWebGLCanvasReturn {
  /** Ref to attach to container element */
  containerRef: React.RefObject<HTMLDivElement>;
  /** Initialize the canvas */
  initialize: () => void;
  /** Update workflow data */
  updateWorkflow: (
    steps: WorkflowStepDefinition[],
    connections: WorkflowConnection[],
    stepLibrary: StepDefinition[]
  ) => void;
  /** Update viewport */
  updateViewport: (viewport: CanvasViewport) => void;
  /** Update selection state */
  updateSelection: (selection: SelectionState) => void;
  /** Update validation results */
  updateValidation: (validation: ValidationResult) => void;
  /** Set connection preview */
  setConnectionPreview: (preview: { startPoint: Point; currentPoint: Point; sourcePortType: 'input' | 'output' } | null) => void;
  /** Set event handlers */
  setEventHandlers: (handlers: Partial<WebGLCanvasEvents>) => void;
  /** Set grid visibility */
  setGridVisible: (visible: boolean) => void;
  /** Show or hide step labels */
  setLabelsVisible: (visible: boolean) => void;
  /** Open or close a step's details card */
  toggleStepInfo: (stepId: string) => void;
  /** Get performance metrics */
  getMetrics: () => WebGLPerformanceMetrics | null;
  /** Convert screen coordinates to world coordinates */
  screenToWorld: (screenPosition: Point) => Point;
  /** Convert world coordinates to screen coordinates */
  worldToScreen: (worldPosition: Point) => Point;
  /** Get current step geometry snapshot (reads ref, no re-render) */
  getStepGeometry: () => StepGeometryData[];
  /** Force render */
  render: () => void;
  /** Dispose resources */
  dispose: () => void;
  /** Check if initialized */
  isInitialized: boolean;
}

/**
 * Custom hook for WebGL workflow canvas
 */
export function useWebGLCanvas(options: UseWebGLCanvasOptions = {}): UseWebGLCanvasReturn {
  const {
    sceneConfig = {},
    rendererConfig = {},
    showGrid = true,
    showLabels = true,
    themeMode = 'circuit', // Default to circuit theme
    theme = {},
    enableMetrics = false
  } = options;

  const containerRef = useRef<HTMLDivElement>(null);
  const isInitializedRef = useRef(false);
  // Callers wait for this before drawing and wiring events; as state it re-renders
  // them once the canvas is ready, even when nothing else about them changes.
  const [isInitialized, setIsInitialized] = useState(false);
  // The canvas whose restored WebGL context needs a fresh frame
  const contextCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeModeRef = useRef<CanvasThemeMode>(themeMode);
  // Read when the label renderers are created, which a toggle must not trigger.
  const showLabelsRef = useRef(showLabels);
  showLabelsRef.current = showLabels;
  
  // Core renderers (always used)
  const sceneManagerRef = useRef<SceneManager | null>(null);
  const gridRendererRef = useRef<GridRenderer | null>(null);
  const interactionManagerRef = useRef<InteractionManager | null>(null);
  
  // Default theme renderers
  const stepRendererRef = useRef<StepRenderer | null>(null);
  const connectionRendererRef = useRef<ConnectionRenderer | null>(null);
  const textRendererRef = useRef<TextRenderer | null>(null);
  const css2dLabelRendererRef = useRef<CSS2DLabelRenderer | null>(null);
  
  // Circuit theme renderers
  const circuitComponentRef = useRef<CircuitComponentRenderer | null>(null);
  const circuitTraceRef = useRef<CircuitTraceRenderer | null>(null);
  const circuitLabelRef = useRef<CircuitLabelRenderer | null>(null);
  
  // Current state (for interaction manager)
  const currentStateRef = useRef<WebGLRenderState | null>(null);
  
  // Step index tracker for circuit labels
  const stepIndexMapRef = useRef<Map<string, number>>(new Map());

  // Last label content sent per step, so unchanged labels are not rewritten on every update
  const labelSignatureRef = useRef<Map<string, string>>(new Map());

  // Selection updates redraw with the library of the last workflow update
  const stepLibraryRef = useRef<StepDefinition[]>([]);

  // The scene only changes when one of the update functions below runs, so a
  // frame is drawn on request rather than continuously.
  const renderFrameRef = useRef<number | null>(null);

  const requestRender = useCallback(() => {
    if (renderFrameRef.current !== null) return;
    renderFrameRef.current = requestAnimationFrame(() => {
      renderFrameRef.current = null;
      sceneManagerRef.current?.render();
    });
  }, []);

  /**
   * Initialize all renderers
   */
  const initialize = useCallback(() => {
    if (!containerRef.current || isInitializedRef.current) return;

    themeModeRef.current = themeMode;
    const isCircuitMode = themeMode === 'circuit';

    // Create scene manager
    const mergedSceneConfig = { ...DEFAULT_SCENE_CONFIG, ...sceneConfig };
    const mergedRendererConfig = { ...DEFAULT_WEBGL_CONFIG, ...rendererConfig };
    
    // Apply circuit theme colors if in circuit mode
    if (isCircuitMode) {
      mergedRendererConfig.backgroundColor = CIRCUIT_COLORS.boardBackground;
      mergedSceneConfig.grid.primaryColor = CIRCUIT_COLORS.boardGridMajor;
      mergedSceneConfig.grid.secondaryColor = CIRCUIT_COLORS.boardGrid;
    } else {
      // Apply custom theme to config
      if (theme.backgroundColor !== undefined) {
        mergedRendererConfig.backgroundColor = theme.backgroundColor;
      }
      if (theme.gridPrimaryColor !== undefined) {
        mergedSceneConfig.grid.primaryColor = theme.gridPrimaryColor;
      }
      if (theme.gridSecondaryColor !== undefined) {
        mergedSceneConfig.grid.secondaryColor = theme.gridSecondaryColor;
      }
    }

    const sceneManager = new SceneManager(mergedSceneConfig, mergedRendererConfig);
    sceneManager.initialize(containerRef.current, mergedSceneConfig);
    sceneManagerRef.current = sceneManager;

    const scene = sceneManager.getScene();
    const container = sceneManager.getContainer();
    const camera = sceneManager.getCamera();

    // Create grid renderer
    const gridRenderer = new GridRenderer(mergedSceneConfig.grid);
    gridRenderer.initialize(scene, mergedSceneConfig.grid);
    gridRenderer.setVisible(showGrid);
    gridRendererRef.current = gridRenderer;

    if (isCircuitMode) {
      // === CIRCUIT THEME MODE ===
      
      // Create circuit component renderer (replaces StepRenderer)
      const circuitComponent = new CircuitComponentRenderer(scene);
      circuitComponentRef.current = circuitComponent;
      
      // Create circuit trace renderer (replaces ConnectionRenderer)
      const circuitTrace = new CircuitTraceRenderer(scene, { onChange: requestRender });
      circuitTraceRef.current = circuitTrace;
      
      // Create circuit label renderer (replaces CSS2DLabelRenderer)
      if (container) {
        const circuitLabel = new CircuitLabelRenderer({ onChange: requestRender });
        circuitLabel.initialize(scene, container, camera);
        circuitLabel.setVisible(showLabelsRef.current);
        circuitLabelRef.current = circuitLabel;
        
        // Set up post-render callback for CSS2D
        sceneManager.setPostRenderCallback(() => {
          circuitLabel.render(camera);
        });
        
        // Set up resize callback
        sceneManager.setResizeCallback((width, height) => {
          circuitLabel.resize(width, height);
          requestRender();
        });
      } else {
        sceneManager.setResizeCallback(requestRender);
      }
    } else {
      // === DEFAULT THEME MODE ===
      
      // Create step renderer
      const stepRenderer = new StepRenderer(mergedSceneConfig.steps);
      stepRenderer.initialize(scene, mergedSceneConfig.steps);
      stepRendererRef.current = stepRenderer;

      // Create connection renderer
      const connectionRenderer = new ConnectionRenderer(mergedSceneConfig.connections);
      connectionRenderer.initialize(scene, mergedSceneConfig.connections);
      connectionRendererRef.current = connectionRenderer;

      // Create text renderer (legacy, kept for fallback)
      const textRenderer = new TextRenderer();
      textRenderer.initialize(scene);
      textRendererRef.current = textRenderer;
      textRenderer.setVisible(false);

      // Create CSS2D label renderer for HTML-based node cards
      if (container) {
        const css2dLabelRenderer = new CSS2DLabelRenderer();
        css2dLabelRenderer.initialize(scene, container, camera);
        css2dLabelRenderer.setVisible(showLabelsRef.current);
        css2dLabelRendererRef.current = css2dLabelRenderer;
        
        // Set up post-render callback for CSS2D
        sceneManager.setPostRenderCallback(() => {
          css2dLabelRenderer.render(camera);
        });
        
        // Set up resize callback
        sceneManager.setResizeCallback((width, height) => {
          css2dLabelRenderer.resize(width, height);
          requestRender();
        });
      } else {
        sceneManager.setResizeCallback(requestRender);
      }
    }

    // Create interaction manager (used for both themes)
    const canvas = sceneManager.getCanvas();

    // A lost context comes back empty, and nothing else asks for a frame then.
    canvas?.addEventListener('webglcontextrestored', requestRender);
    contextCanvasRef.current = canvas;
    
    if (canvas) {
      const interactionManager = new InteractionManager(mergedSceneConfig.interaction);
      interactionManager.initialize(canvas, camera, scene, mergedSceneConfig.interaction);
      interactionManagerRef.current = interactionManager;
    }

    isInitializedRef.current = true;
    setIsInitialized(true);

    requestRender();
  }, [sceneConfig, rendererConfig, showGrid, theme, themeMode, requestRender]);

  /**
   * Calculate component body dimensions for port positioning.
   * Uses shared function from CircuitTheme to stay in sync with CircuitComponentRenderer.
   */
  const getComponentBodyDimensions = useCallback((
    stepWidth: number,
    stepHeight: number,
    stepType: string
  ): { bodyHalfWidth: number; bodyHalfHeight: number } => {
    const circuitElement = getCircuitElement(stepType).circuitElement;
    return calculateComponentBodyDimensions(stepWidth, stepHeight, circuitElement);
  }, []);

  /**
   * Convert workflow steps to geometry data
   */
  const stepsToGeometry = useCallback((
    steps: WorkflowStepDefinition[],
    stepLibrary: StepDefinition[],
    selection: SelectionState,
    validation: ValidationResult
  ): StepGeometryData[] => {
    const definitionsByType = indexById(stepLibrary);
    const stepsWithErrors = new Set(validation.errors.map(e => e.stepId));
    const stepsWithWarnings = new Set(validation.warnings.map(e => e.stepId));

    return steps.map(step => {
      const stepDef = definitionsByType.get(step.type);
      const isSelected = selection.selectedSteps.has(step.id);
      const hasError = stepsWithErrors.has(step.id);
      const hasWarning = stepsWithWarnings.has(step.id);

      // Calculate port positions based on actual component body size
      const stepWidth = step.size?.width || 200;
      const stepHeight = step.size?.height || 100;
      const { bodyHalfWidth, bodyHalfHeight } = getComponentBodyDimensions(stepWidth, stepHeight, step.type);
      
      // Pin positioning: small gap from body edge + pin radius
      const pinGap = 4;
      const pinOffset = bodyHalfWidth + pinGap + CIRCUIT_DIMENSIONS.pinRadius;
      
      // Center of step
      const centerX = step.position.x + stepWidth / 2;
      const centerY = step.position.y + stepHeight / 2;
      
      const inputPorts: PortGeometryData[] = step.inputPorts.map((port, index) => {
        // Calculate Y position relative to body height
        const total = step.inputPorts.length;
        const bodyHeight = bodyHalfHeight * 2;
        const portY = total === 1 
          ? bodyHalfHeight 
          : (bodyHeight / (total + 1)) * (index + 1);
        
        return {
          id: port.id,
          localPosition: { x: -pinOffset, y: portY - bodyHalfHeight },
          worldPosition: { 
            x: centerX - pinOffset, 
            y: centerY + (portY - bodyHalfHeight)
          },
          color: 0x4caf50,
          connected: false,
          hovered: false
        };
      });

      const outputPorts: PortGeometryData[] = step.outputPorts.map((port, index) => {
        const total = step.outputPorts.length;
        const bodyHeight = bodyHalfHeight * 2;
        const portY = total === 1 
          ? bodyHalfHeight 
          : (bodyHeight / (total + 1)) * (index + 1);
        
        return {
          id: port.id,
          localPosition: { x: pinOffset, y: portY - bodyHalfHeight },
          worldPosition: { 
            x: centerX + pinOffset, 
            y: centerY + (portY - bodyHalfHeight)
          },
          color: 0x2196f3,
          connected: false,
          hovered: false
        };
      });

      return {
        id: step.id,
        stepType: step.type,
        position: step.position,
        size: { width: stepWidth, height: stepHeight },
        color: stepDef?.color ? Number.parseInt(stepDef.color.replace('#', ''), 16) : 0xe3f2fd,
        borderColor: isSelected ? 0x1976d2 : 0xbdbdbd,
        selected: isSelected,
        hasError,
        hasWarning,
        label: step.name,
        icon: stepDef?.icon,
        inputPorts,
        outputPorts
      };
    });
  }, [getComponentBodyDimensions]);

  /**
   * Convert workflow connections to geometry data.
   * Uses pre-computed StepGeometryData so that each connection line starts
   * and ends at the exact port circle, not the step centre.
   */
  const connectionsToGeometry = useCallback((
    connections: WorkflowConnection[],
    steps: WorkflowStepDefinition[],
    selection: SelectionState,
    validation: ValidationResult,
    stepGeometry: StepGeometryData[]
  ): ConnectionGeometryData[] => {
    const stepsById = indexById(steps);
    const geometryById = indexById(stepGeometry);
    const connectionsWithErrors = new Set(validation.errors.map(e => e.connectionId));

    return connections.map(connection => {
      const sourceStep = stepsById.get(connection.sourceStepId);
      const targetStep = stepsById.get(connection.targetStepId);

      if (!sourceStep || !targetStep) {
        return null;
      }

      const sourceWidth = sourceStep.size?.width || 200;
      const sourceHeight = sourceStep.size?.height || 100;
      const targetWidth = targetStep.size?.width || 200;
      const targetHeight = targetStep.size?.height || 100;

      // Prefer the exact port worldPosition from stepGeometry (already computed per-port),
      // fall back to body-offset centre if the port is not found.
      const sourceGeo = geometryById.get(connection.sourceStepId);
      const targetGeo = geometryById.get(connection.targetStepId);

      const sourcePortGeo = sourceGeo?.outputPorts.find(p => p.id === connection.sourcePortId)
        ?? sourceGeo?.inputPorts.find(p => p.id === connection.sourcePortId);
      const targetPortGeo = targetGeo?.inputPorts.find(p => p.id === connection.targetPortId)
        ?? targetGeo?.outputPorts.find(p => p.id === connection.targetPortId);

      let startPoint: Point;
      if (sourcePortGeo) {
        startPoint = { x: sourcePortGeo.worldPosition.x, y: sourcePortGeo.worldPosition.y };
      } else {
        // Fallback: right edge centre
        const sourceBody = getComponentBodyDimensions(sourceWidth, sourceHeight, sourceStep.type);
        const pinGap = 4;
        const sourcePinOffset = sourceBody.bodyHalfWidth + pinGap + CIRCUIT_DIMENSIONS.pinRadius;
        startPoint = {
          x: sourceStep.position.x + sourceWidth / 2 + sourcePinOffset,
          y: sourceStep.position.y + sourceHeight / 2,
        };
      }

      let endPoint: Point;
      if (targetPortGeo) {
        endPoint = { x: targetPortGeo.worldPosition.x, y: targetPortGeo.worldPosition.y };
      } else {
        // Fallback: left edge centre
        const targetBody = getComponentBodyDimensions(targetWidth, targetHeight, targetStep.type);
        const pinGap = 4;
        const targetPinOffset = targetBody.bodyHalfWidth + pinGap + CIRCUIT_DIMENSIONS.pinRadius;
        endPoint = {
          x: targetStep.position.x + targetWidth / 2 - targetPinOffset,
          y: targetStep.position.y + targetHeight / 2,
        };
      }

      const isSelected = selection.selectedConnections.has(connection.id);
      const hasError = connectionsWithErrors.has(connection.id);

      // Determine connection color
      let connectionColor = 0x666666; // default
      if (hasError) {
        connectionColor = 0xd32f2f; // red for error
      } else if (isSelected) {
        connectionColor = 0x1976d2; // blue for selected
      }

      return {
        id: connection.id,
        startPoint,
        endPoint,
        controlPoints: [],
        color: connectionColor,
        width: isSelected ? 9 : 6,
        selected: isSelected,
        hasError
      };
    }).filter((c): c is ConnectionGeometryData => c !== null);
  }, [getComponentBodyDimensions, stepsToGeometry]);

  /**
   * Update workflow data
   */
  const updateWorkflow = useCallback((
    steps: WorkflowStepDefinition[],
    connections: WorkflowConnection[],
    stepLibrary: StepDefinition[]
  ) => {
    if (!isInitializedRef.current) return;

    stepLibraryRef.current = stepLibrary;
    const selection = currentStateRef.current?.selection || {
      selectedSteps: new Set<string>(), 
      selectedConnections: new Set<string>() 
    };
    const validation: ValidationResult = currentStateRef.current?.validation || { 
      isValid: true, 
      errors: [], 
      warnings: [],
      infos: []
    };

    // Convert to geometry data
    const stepGeometry = stepsToGeometry(steps, stepLibrary, selection, validation);
    const connectionGeometry = connectionsToGeometry(connections, steps, selection, validation, stepGeometry);

    const isCircuitMode = themeModeRef.current === 'circuit';
    
    // Track current step IDs for cleanup
    const currentStepIds = new Set(stepGeometry.map(step => step.id));

    // Remove labels/cards for steps that no longer exist
    if (currentStateRef.current?.steps) {
      const previousStepIds = currentStateRef.current.steps.map(step => step.id);
      previousStepIds.forEach(stepId => {
        if (!currentStepIds.has(stepId)) {
          if (isCircuitMode) {
            circuitLabelRef.current?.removeLabel(stepId);
          } else {
            css2dLabelRendererRef.current?.removeNode(stepId);
            textRendererRef.current?.removeLabel(`step_${stepId}`);
          }
          stepIndexMapRef.current.delete(stepId);
          labelSignatureRef.current.delete(stepId);
        }
      });
    }

    if (isCircuitMode) {
      // === CIRCUIT THEME RENDERING ===
      
      // Update circuit components
      circuitComponentRef.current?.updateComponents(stepGeometry);
      
      // Update circuit traces  
      circuitTraceRef.current?.updateTraces(connectionGeometry);
      
      // Update circuit labels with component designators
      const definitionsByType = indexById(stepLibrary);
      stepGeometry.forEach((step, index) => {
        // Track step index for consistent labeling
        if (!stepIndexMapRef.current.has(step.id)) {
          stepIndexMapRef.current.set(step.id, stepIndexMapRef.current.size);
        }
        const stepIndex = stepIndexMapRef.current.get(step.id) || index;

        // Get step definition for description
        const stepDef = definitionsByType.get(step.stepType);

        // Position is center of the step
        const position = {
          x: step.position.x + step.size.width / 2,
          y: step.position.y + step.size.height / 2
        };
        const inputPorts = step.inputPorts.map(p => p.id);
        const outputPorts = step.outputPorts.map(p => p.id);

        const signature = JSON.stringify([
          position.x, position.y, step.label, step.stepType, stepIndex, step.selected,
          step.hasError, step.hasWarning, stepDef?.description, inputPorts, outputPorts,
        ]);
        if (labelSignatureRef.current.get(step.id) === signature) return;
        labelSignatureRef.current.set(step.id, signature);

        circuitLabelRef.current?.updateLabel(step.id, position, {
          name: step.label,
          type: step.stepType,
          index: stepIndex,
          selected: step.selected,
          hasError: step.hasError,
          hasWarning: step.hasWarning,
          description: stepDef?.description,
          inputPorts,
          outputPorts,
        });
      });
    } else {
      // === DEFAULT THEME RENDERING ===
      
      // Update renderers
      stepRendererRef.current?.updateSteps(stepGeometry);
      connectionRendererRef.current?.updateConnections(connectionGeometry);

      // Update node cards using CSS2DLabelRenderer
      stepGeometry.forEach(step => {
        // Get the step definition for this step type to show subtitle
        const stepDef = stepLibrary.find(def => def.id === step.stepType);
        const subtitle = stepDef?.name || step.stepType;
        
        // Determine background color based on state
        let backgroundColor = '#ffffff';
        if (step.selected) {
          backgroundColor = '#e3f2fd'; // Light blue for selection
        } else if (step.hasError) {
          backgroundColor = '#ffebee'; // Light red for errors
        } else if (step.hasWarning) {
          backgroundColor = '#fff8e1'; // Light amber for warnings
        }
        
        // Position is center of the step
        const position = { 
          x: step.position.x + step.size.width / 2, 
          y: step.position.y + step.size.height / 2 
        };
        
        css2dLabelRendererRef.current?.updateNode(step.id, position, {
          title: step.label,
          subtitle: subtitle,
          backgroundColor,
          selected: step.selected,
          hasError: step.hasError,
          hasWarning: step.hasWarning
        });
      });
    }

    // Update render state for interaction manager
    // Include stepGeometry for accurate hit testing of ports
    // Connections are hit-tested along the path that is actually drawn: the
    // circuit theme routes traces between the ports, the default theme curves.
    const connectionPaths = connectionGeometry.map(connection => ({
      id: connection.id,
      points: isCircuitMode
        ? calculateManhattanRoute(connection.startPoint, connection.endPoint)
        : connectionRendererRef.current?.getConnectionPath(connection)
          ?? [connection.startPoint, connection.endPoint]
    }));

    // Only the circuit theme draws info badges; clicks on them open the details card.
    const infoBadges = isCircuitMode
      ? stepGeometry.map(step => {
        const offset = infoBadgeOffset(step.size.width, step.size.height, getCircuitElement(step.stepType).circuitElement);
        return {
          id: step.id,
          center: {
            x: step.position.x + step.size.width / 2 + offset.x,
            y: step.position.y + step.size.height / 2 + offset.y,
          },
          // A little larger than drawn, so the badge is easy to hit.
          radius: INFO_BADGE_RADIUS + 3,
        };
      })
      : undefined;

    currentStateRef.current = {
      ...currentStateRef.current,
      steps,
      connections,
      stepGeometry,
      connectionPaths,
      infoBadges,
      selection,
      validation
    } as WebGLRenderState;

    interactionManagerRef.current?.updateRenderState(currentStateRef.current);

    requestRender();
  }, [stepsToGeometry, connectionsToGeometry, requestRender]);

  /**
   * Update viewport
   */
  const updateViewport = useCallback((next: CanvasViewport) => {
    if (!isInitializedRef.current) return;

    // The designer's viewport carries placeholder bounds; the canvas size belongs
    // to the scene manager, which keeps it current on resize. Taking the
    // designer's bounds collapsed the camera until the next resize.
    const sceneBounds = sceneManagerRef.current?.getViewport().bounds;
    const viewport = sceneBounds ? { ...next, bounds: sceneBounds } : next;

    sceneManagerRef.current?.setViewport(viewport);
    gridRendererRef.current?.update(viewport);
    
    const isCircuitMode = themeModeRef.current === 'circuit';
    
    if (isCircuitMode) {
      // Update circuit label zoom
      circuitLabelRef.current?.updateZoom(viewport.zoom);
    } else {
      // Update CSS2D label zoom (scales the HTML cards)
      css2dLabelRendererRef.current?.updateZoom(viewport.zoom);
      
      // Legacy text renderer (hidden but kept for fallback)
      textRendererRef.current?.updateZoom(viewport.zoom);
      textRendererRef.current?.updateVisibilityForZoom(viewport.zoom);
    }

    if (currentStateRef.current) {
      currentStateRef.current.viewport = viewport;
    }

    requestRender();
  }, [requestRender]);

  /**
   * Update selection state
   */
  const updateSelection = useCallback((selection: SelectionState) => {
    if (!isInitializedRef.current || !currentStateRef.current) return;

    currentStateRef.current.selection = selection;

    updateWorkflow(
      currentStateRef.current.steps,
      currentStateRef.current.connections,
      stepLibraryRef.current
    );
  }, [updateWorkflow]);

  /**
   * Update validation results
   */
  const updateValidation = useCallback((validation: ValidationResult) => {
    if (!isInitializedRef.current || !currentStateRef.current) return;

    currentStateRef.current.validation = validation;
    requestRender();
  }, [requestRender]);

  /**
   * Set connection preview
   */
  const setConnectionPreview = useCallback((
    preview: { startPoint: Point; currentPoint: Point; sourcePortType: 'input' | 'output' } | null
  ) => {
    if (!isInitializedRef.current) return;

    const isCircuitMode = themeModeRef.current === 'circuit';

    if (preview) {
      if (isCircuitMode) {
        // Use circuit trace renderer for preview
        circuitTraceRef.current?.showPreviewTrace(preview.startPoint, preview.currentPoint);
      } else {
        connectionRendererRef.current?.setPreview({
          sourceStepId: '',
          sourcePortId: '',
          sourcePortType: preview.sourcePortType,
          startPoint: preview.startPoint,
          currentPoint: preview.currentPoint
        });
      }
    } else {
      if (isCircuitMode) {
        circuitTraceRef.current?.hidePreviewTrace();
      } else {
        connectionRendererRef.current?.setPreview(null);
      }
    }

    requestRender();
  }, [requestRender]);

  /**
   * Set event handlers
   */
  const setEventHandlers = useCallback((handlers: Partial<WebGLCanvasEvents>) => {
    interactionManagerRef.current?.setEventHandlers(handlers);
  }, []);

  /**
   * Set grid visibility
   */
  const setGridVisible = useCallback((visible: boolean) => {
    gridRendererRef.current?.setVisible(visible);
    requestRender();
  }, [requestRender]);

  const toggleStepInfo = useCallback((stepId: string) => {
    circuitLabelRef.current?.togglePopup(stepId);
  }, []);

  const setLabelsVisible = useCallback((visible: boolean) => {
    circuitLabelRef.current?.setVisible(visible);
    css2dLabelRendererRef.current?.setVisible(visible);
    requestRender();
  }, [requestRender]);

  /**
   * Get performance metrics
   */
  const getMetrics = useCallback((): WebGLPerformanceMetrics | null => {
    return sceneManagerRef.current?.getMetrics() || null;
  }, []);

  /**
   * Force render
   */
  const render = useCallback(() => {
    sceneManagerRef.current?.render();
  }, []);

  /**
   * Dispose all resources
   */
  const dispose = useCallback(() => {
    if (renderFrameRef.current !== null) {
      cancelAnimationFrame(renderFrameRef.current);
      renderFrameRef.current = null;
    }

    // Dispose all renderers
    interactionManagerRef.current?.dispose();
    
    // Circuit theme renderers
    circuitLabelRef.current?.dispose();
    circuitTraceRef.current?.dispose();
    circuitComponentRef.current?.dispose();
    
    // Default theme renderers
    css2dLabelRendererRef.current?.dispose();
    textRendererRef.current?.dispose();
    connectionRendererRef.current?.dispose();
    stepRendererRef.current?.dispose();
    
    // Core renderers
    gridRendererRef.current?.dispose();
    sceneManagerRef.current?.dispose();

    // Clear refs
    interactionManagerRef.current = null;
    circuitLabelRef.current = null;
    circuitTraceRef.current = null;
    circuitComponentRef.current = null;
    css2dLabelRendererRef.current = null;
    textRendererRef.current = null;
    connectionRendererRef.current = null;
    stepRendererRef.current = null;
    gridRendererRef.current = null;
    sceneManagerRef.current = null;
    stepIndexMapRef.current.clear();
    labelSignatureRef.current.clear();

    contextCanvasRef.current?.removeEventListener('webglcontextrestored', requestRender);
    contextCanvasRef.current = null;
    isInitializedRef.current = false;
    setIsInitialized(false);
    currentStateRef.current = null;
  }, [requestRender]);

  /**
   * Convert screen coordinates to world coordinates (data space)
   */
  const screenToWorld = useCallback((screenPosition: Point): Point => {
    if (interactionManagerRef.current) {
      return interactionManagerRef.current.screenToWorld(screenPosition);
    }
    return screenPosition;
  }, []);

  /**
   * Convert world coordinates to screen coordinates
   */
  const worldToScreen = useCallback((worldPosition: Point): Point => {
    if (interactionManagerRef.current) {
      return interactionManagerRef.current.worldToScreen(worldPosition);
    }
    return worldPosition;
  }, []);

  /**
   * Get the current step geometry snapshot without triggering re-renders
   */
  const getStepGeometry = useCallback((): StepGeometryData[] => {
    return currentStateRef.current?.stepGeometry ?? [];
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      dispose();
    };
  }, [dispose]);

  return {
    containerRef,
    initialize,
    updateWorkflow,
    updateViewport,
    updateSelection,
    updateValidation,
    setConnectionPreview,
    setEventHandlers,
    setGridVisible,
    setLabelsVisible,
    toggleStepInfo,
    getMetrics,
    screenToWorld,
    worldToScreen,
    getStepGeometry,
    render,
    dispose,
    isInitialized
  };
}
