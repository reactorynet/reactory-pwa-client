/**
 * WorkflowWebGLCanvas - React component wrapper for WebGL canvas
 * 
 * Provides the same interface as the DOM-based WorkflowCanvas but
 * uses WebGL for high-performance rendering.
 */

import { useReactory } from "@reactory/client-core/api";
import React, { useEffect, useCallback, useRef, useState, useMemo } from 'react';
import { useWebGLCanvas } from './useWebGLCanvas';
import {
  WorkflowCanvasProps,
  Point,
  Bounds
} from '../../types';
import { HoveredPortInfo, WebGLInteractionEvent } from './types';
import { CANVAS_DEFAULTS } from '../../constants';

export interface WorkflowWebGLCanvasProps extends WorkflowCanvasProps {
  /** Theme colors override */
  themeColors?: {
    backgroundColor?: string;
    gridPrimaryColor?: string;
    gridSecondaryColor?: string;
  };
  /** Enable performance metrics display */
  showMetrics?: boolean;
}

/**
 * Convert hex color string to number
 */
/** Zoom limits for the wheel and pinch; zoom-to-fit also stops at 5%. */
const MIN_ZOOM = 0.05;
const MAX_ZOOM = 3;

function hexToNumber(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

function WorkflowWebGLCanvas(props: Readonly<WorkflowWebGLCanvasProps>) {
  const {
    definition,
    stepLibrary,
    viewport,
    selection,
    dragState,
    validationResult,
    showGrid,
    showLabels = true,
    snapToGrid,
    readonly,
    onStepMove,
    onStepResize: _onStepResize, // Not implemented in WebGL mode yet
    onStepSelect,
    onStepDoubleClick,
    onConnectionCreate,
    onConnectionSelect,
    onCanvasClick,
    onViewportChange,
    onStepCreate,
    onContextMenu,
    themeColors,
    showMetrics = false
  } = props;

  const reactory = useReactory();
  const {
    Material
  } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule
  }>(["material-ui.Material"]);

  const { Box, Typography } = Material.MaterialCore;

  // Get theme colors
  const { background } = reactory.muiTheme.palette;

  // Metrics state
  // Frames are drawn only when something changes, so frames per second says
  // little; the cost of the last frame does.
  const [metrics, setMetrics] = useState<{ frameTime: number; drawCalls: number; steps: number } | null>(null);

  // Port hover/label overlay state
  const [hoveredPort, setHoveredPort] = useState<HoveredPortInfo | null>(null);
  const [isCreatingConnection, setIsCreatingConnection] = useState(false);

  // Initialize WebGL canvas
  const {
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
    dispose,
    isInitialized
  } = useWebGLCanvas({
    showGrid,
    showLabels,
    theme: {
      backgroundColor: themeColors?.backgroundColor 
        ? hexToNumber(themeColors.backgroundColor) 
        : hexToNumber(background.paper || '#fafafa'),
      gridPrimaryColor: themeColors?.gridPrimaryColor
        ? hexToNumber(themeColors.gridPrimaryColor)
        : 0xcccccc,
      gridSecondaryColor: themeColors?.gridSecondaryColor
        ? hexToNumber(themeColors.gridSecondaryColor)
        : 0xe8e8e8
    },
    enableMetrics: showMetrics
  });

  // Ref for connection creation state
  const connectionCreationRef = useRef<{
    isCreating: boolean;
    sourceStepId: string;
    sourcePortId: string;
    sourcePortType: 'input' | 'output';
    startPoint: Point;
  } | null>(null);

  // Ref for step drag offset (absolute drag calculation to prevent stickiness/drifting)
  const stepDragOffsetRef = useRef<Point | null>(null);

  // While a step is dragged its position lives here and is drawn straight into
  // the scene; designer state (and undo history) receives one move on drop.
  // Committing on every mouse move re-rendered the whole designer per event.
  const dragPreviewRef = useRef<{ stepId: string; position: Point; originalPosition: Point } | null>(null);
  const previewFrameRef = useRef<number | null>(null);
  const latestWorkflowRef = useRef({ definition, stepLibrary });
  latestWorkflowRef.current = { definition, stepLibrary };

  const withDragPreview = useCallback((steps: typeof definition.steps) => {
    const preview = dragPreviewRef.current;
    if (!preview) return steps;
    return steps.map(step => (
      step.id === preview.stepId ? { ...step, position: preview.position } : step
    ));
  }, []);

  const cancelPreviewFrame = useCallback(() => {
    if (previewFrameRef.current !== null) {
      cancelAnimationFrame(previewFrameRef.current);
      previewFrameRef.current = null;
    }
  }, []);

  // Pan and wheel zoom move the camera straight away and hand the designer at
  // most one viewport per frame: a designer render for every mouse event was
  // the main cost of panning.
  const liveViewportRef = useRef(viewport);
  const appliedViewportRef = useRef<typeof viewport | null>(null);
  const sentViewportRef = useRef<typeof viewport | null>(null);
  const viewportFrameRef = useRef<number | null>(null);

  const cancelViewportFrame = useCallback(() => {
    if (viewportFrameRef.current !== null) {
      cancelAnimationFrame(viewportFrameRef.current);
      viewportFrameRef.current = null;
    }
  }, []);

  const moveViewport = useCallback((next: typeof viewport) => {
    liveViewportRef.current = next;
    appliedViewportRef.current = next;
    updateViewport(next);

    if (viewportFrameRef.current === null) {
      viewportFrameRef.current = requestAnimationFrame(() => {
        viewportFrameRef.current = null;
        sentViewportRef.current = liveViewportRef.current;
        onViewportChange(liveViewportRef.current);
      });
    }
  }, [updateViewport, onViewportChange]);

  // Initialize on mount
  useEffect(() => {
    initialize();
    
    return () => {
      cancelPreviewFrame();
      cancelViewportFrame();
      dispose();
    };
  }, []);

  // Update workflow data when definition changes
  useEffect(() => {
    if (isInitialized) {
      updateWorkflow(withDragPreview(definition.steps), definition.connections, stepLibrary);
    }
  }, [definition.steps, definition.connections, stepLibrary, isInitialized]);

  // Update viewport. A viewport this canvas sent (or already applied) is skipped;
  // any other one, such as the toolbar's zoom buttons, wins over a pending pan.
  useEffect(() => {
    if (!isInitialized) return;
    if (viewport === sentViewportRef.current || viewport === appliedViewportRef.current) return;

    cancelViewportFrame();
    liveViewportRef.current = viewport;
    appliedViewportRef.current = viewport;
    updateViewport(viewport);
  }, [viewport, isInitialized]);

  // Update selection
  useEffect(() => {
    if (isInitialized) {
      updateSelection(selection);
    }
  }, [selection, isInitialized]);

  // Update validation
  useEffect(() => {
    if (isInitialized) {
      updateValidation(validationResult);
    }
  }, [validationResult, isInitialized]);

  // Update grid visibility
  useEffect(() => {
    if (isInitialized) {
      setGridVisible(showGrid);
    }
  }, [showGrid, isInitialized]);

  useEffect(() => {
    if (isInitialized) {
      setLabelsVisible(showLabels);
    }
  }, [showLabels, isInitialized]);

  // Hand the parent an imperative viewport API once initialised, so external
  // overlays (e.g. instance-mode step-status badges) can project world → screen
  // using the renderer's own camera (including its Y-flip).
  const { onViewportApiReady } = props;
  useEffect(() => {
    if (isInitialized && onViewportApiReady) {
      onViewportApiReady({ worldToScreen, getStepGeometry });
    }
  }, [isInitialized, onViewportApiReady, worldToScreen, getStepGeometry]);

  // Update metrics periodically
  useEffect(() => {
    if (!showMetrics || !isInitialized) return;

    const interval = setInterval(() => {
      const currentMetrics = getMetrics();
      if (currentMetrics) {
        setMetrics({
          frameTime: currentMetrics.frameTime,
          drawCalls: currentMetrics.drawCalls,
          steps: currentMetrics.visibleSteps || definition.steps.length
        });
      }
    }, 500);

    return () => clearInterval(interval);
  }, [showMetrics, isInitialized, definition.steps.length]);

  // Handle step click
  const handleStepClick = useCallback((stepId: string, event: WebGLInteractionEvent) => {
    if (readonly) return;
    onStepSelect(stepId, event.modifiers.ctrl || event.modifiers.meta);
  }, [readonly, onStepSelect]);

  // Handle step double click
  const handleStepDoubleClick = useCallback((stepId: string, event: WebGLInteractionEvent) => {
    onStepDoubleClick(stepId);
  }, [onStepDoubleClick]);

  // Handle step drag
  const handleStepDragStart = useCallback((stepId: string, position: Point) => {
    if (readonly) return;
    onStepSelect(stepId, false);

    // Calculate absolute drag offset to prevent grid-snapping stickiness/drifting
    const step = definition.steps.find(s => s.id === stepId);
    if (step) {
      stepDragOffsetRef.current = {
        x: position.x - step.position.x,
        y: position.y - step.position.y
      };
      dragPreviewRef.current = {
        stepId,
        position: step.position,
        originalPosition: step.position
      };
    }
  }, [readonly, definition.steps, onStepSelect]);

  const handleStepDrag = useCallback((stepId: string, position: Point, delta: Point) => {
    if (readonly) return;

    const preview = dragPreviewRef.current;
    if (preview && preview.stepId === stepId && stepDragOffsetRef.current) {
      let newPosition = {
        x: position.x - stepDragOffsetRef.current.x,
        y: position.y - stepDragOffsetRef.current.y
      };

      // Snap to grid if enabled
      if (snapToGrid) {
        newPosition = {
          x: Math.round(newPosition.x / CANVAS_DEFAULTS.GRID_SIZE) * CANVAS_DEFAULTS.GRID_SIZE,
          y: Math.round(newPosition.y / CANVAS_DEFAULTS.GRID_SIZE) * CANVAS_DEFAULTS.GRID_SIZE
        };
      }

      if (newPosition.x === preview.position.x && newPosition.y === preview.position.y) return;
      preview.position = newPosition;

      if (previewFrameRef.current === null) {
        previewFrameRef.current = requestAnimationFrame(() => {
          previewFrameRef.current = null;
          const { definition: latest, stepLibrary: library } = latestWorkflowRef.current;
          updateWorkflow(withDragPreview(latest.steps), latest.connections, library);
        });
      }
    }
  }, [readonly, snapToGrid, updateWorkflow, withDragPreview]);

  const handleStepDragEnd = useCallback((stepId: string, position: Point) => {
    cancelPreviewFrame();
    const preview = dragPreviewRef.current;
    dragPreviewRef.current = null;
    stepDragOffsetRef.current = null;

    if (preview && (
      preview.position.x !== preview.originalPosition.x ||
      preview.position.y !== preview.originalPosition.y
    )) {
      onStepMove(preview.stepId, preview.position);
    }
  }, [cancelPreviewFrame, onStepMove]);

  // Handle connection click
  const handleConnectionClick = useCallback((connectionId: string, event: WebGLInteractionEvent) => {
    onConnectionSelect(connectionId, event.modifiers.ctrl || event.modifiers.meta);
  }, [onConnectionSelect]);

  // Handle port hover - show port name label
  const handlePortHover = useCallback((portInfo: HoveredPortInfo | null) => {
    setHoveredPort(portInfo);
  }, []);

  // Handle port drag (connection creation)
  const handlePortDragStart = useCallback((
    stepId: string, 
    portId: string, 
    portType: 'input' | 'output', 
    position: Point
  ) => {
    if (readonly) return;

    connectionCreationRef.current = {
      isCreating: true,
      sourceStepId: stepId,
      sourcePortId: portId,
      sourcePortType: portType,
      startPoint: position
    };
    setIsCreatingConnection(true);
    setHoveredPort(null);

    setConnectionPreview({
      startPoint: position,
      currentPoint: position,
      sourcePortType: portType
    });
  }, [readonly, setConnectionPreview]);

  const handlePortDrag = useCallback((position: Point) => {
    if (connectionCreationRef.current?.isCreating) {
      setConnectionPreview({
        startPoint: connectionCreationRef.current.startPoint,
        currentPoint: position,
        sourcePortType: connectionCreationRef.current.sourcePortType
      });
    }
  }, [setConnectionPreview]);

  const handlePortDragEnd = useCallback((
    targetStepId: string | null, 
    targetPortId: string | null, 
    position: Point
  ) => {
    if (connectionCreationRef.current?.isCreating && targetStepId && targetPortId) {
      // Create connection
      const { sourceStepId, sourcePortId, sourcePortType } = connectionCreationRef.current;

      // Determine source and target based on port types
      if (sourcePortType === 'output') {
        onConnectionCreate({
          sourceStepId,
          sourcePortId,
          targetStepId,
          targetPortId
        });
      } else {
        onConnectionCreate({
          sourceStepId: targetStepId,
          sourcePortId: targetPortId,
          targetStepId: sourceStepId,
          targetPortId: sourcePortId
        });
      }
    }

    connectionCreationRef.current = null;
    setConnectionPreview(null);
    setIsCreatingConnection(false);
  }, [onConnectionCreate, setConnectionPreview]);

  // Compute port labels for connection-creation overlay
  // Re-computed when isCreatingConnection changes; worldToScreen reads current camera state
  const connectionModePortLabels = useMemo(() => {
    if (!isCreatingConnection) return [];

    const stepGeoList = getStepGeometry();
    const sourceStepId = connectionCreationRef.current?.sourceStepId;
    const sourcePortId = connectionCreationRef.current?.sourcePortId;

    const labels: Array<{
      key: string;
      name: string;
      screenPos: Point;
      portType: 'input' | 'output';
      isSource: boolean;
    }> = [];

    for (const step of definition.steps) {
      const stepGeo = stepGeoList.find(g => g.id === step.id);
      if (!stepGeo) continue;

      for (const port of step.inputPorts) {
        const portGeo = stepGeo.inputPorts.find(p => p.id === port.id);
        if (!portGeo) continue;
        labels.push({
          key: `${step.id}-${port.id}`,
          name: port.name,
          screenPos: worldToScreen(portGeo.worldPosition),
          portType: 'input',
          isSource: step.id === sourceStepId && port.id === sourcePortId
        });
      }

      for (const port of step.outputPorts) {
        const portGeo = stepGeo.outputPorts.find(p => p.id === port.id);
        if (!portGeo) continue;
        labels.push({
          key: `${step.id}-${port.id}`,
          name: port.name,
          screenPos: worldToScreen(portGeo.worldPosition),
          portType: 'output',
          isSource: step.id === sourceStepId && port.id === sourcePortId
        });
      }
    }

    return labels;
  }, [isCreatingConnection, definition.steps, getStepGeometry, worldToScreen]);

  // Compute hovered port label position and name
  const hoveredPortLabel = useMemo(() => {
    if (!hoveredPort || isCreatingConnection) return null;
    const step = definition.steps.find(s => s.id === hoveredPort.stepId);
    if (!step) return null;
    const allPorts = [...step.inputPorts, ...step.outputPorts];
    const name = allPorts.find(p => p.id === hoveredPort.portId)?.name;
    if (!name) return null;
    return {
      name,
      screenPos: worldToScreen(hoveredPort.position),
      portType: hoveredPort.portType
    };
  }, [hoveredPort, isCreatingConnection, definition.steps, worldToScreen]);

  // Handle canvas interactions
  const handleCanvasClick = useCallback((position: Point, event: WebGLInteractionEvent) => {
    onCanvasClick(position, {
      ctrl: event.modifiers.ctrl,
      shift: event.modifiers.shift,
      alt: event.modifiers.alt,
      meta: event.modifiers.meta
    });
  }, [onCanvasClick]);

  const handleCanvasDrag = useCallback((delta: Point) => {
    const current = liveViewportRef.current;
    moveViewport({
      ...current,
      panX: current.panX + delta.x,
      panY: current.panY + delta.y
    });
  }, [moveViewport]);

  // Handle zoom
  const handleZoom = useCallback((zoomDelta: number, center: Point) => {
    const current = liveViewportRef.current;
    // Zoom-to-fit goes down to 5%; never jump in from below the minimum.
    const minZoom = Math.min(MIN_ZOOM, current.zoom);
    const newZoom = Math.max(minZoom, Math.min(MAX_ZOOM, current.zoom * (1 + zoomDelta)));

    // Keep the point under the pointer (canvas pixels) where it is
    const zoomRatio = newZoom / current.zoom;
    const newPanX = center.x - (center.x - current.panX) * zoomRatio;
    const newPanY = center.y - (center.y - current.panY) * zoomRatio;

    moveViewport({
      ...current,
      zoom: newZoom,
      panX: newPanX,
      panY: newPanY
    });
  }, [moveViewport]);

  // Handle context menu
  const handleStepContextMenu = useCallback((stepId: string, event: WebGLInteractionEvent) => {
    if (onContextMenu && event.originalEvent instanceof MouseEvent) {
      const native = event.originalEvent;
      // Create a synthetic React mouse event from the native event
      // clientX/clientY must be copied explicitly — they are prototype getters and don't survive spread
      const syntheticEvent = {
        ...native,
        nativeEvent: native,
        clientX: native.clientX,
        clientY: native.clientY,
        pageX: native.pageX,
        pageY: native.pageY,
        screenX: native.screenX,
        screenY: native.screenY,
        preventDefault: () => native.preventDefault(),
        stopPropagation: () => native.stopPropagation(),
        isDefaultPrevented: () => native.defaultPrevented,
        isPropagationStopped: () => false,
        persist: () => {}
      } as unknown as React.MouseEvent;
      onContextMenu(syntheticEvent, { type: 'step', id: stepId });
    }
  }, [onContextMenu]);

  const handleConnectionContextMenu = useCallback((connectionId: string, event: WebGLInteractionEvent) => {
    if (onContextMenu && event.originalEvent instanceof MouseEvent) {
      const native = event.originalEvent;
      const syntheticEvent = {
        ...native,
        nativeEvent: native,
        clientX: native.clientX,
        clientY: native.clientY,
        pageX: native.pageX,
        pageY: native.pageY,
        screenX: native.screenX,
        screenY: native.screenY,
        preventDefault: () => native.preventDefault(),
        stopPropagation: () => native.stopPropagation(),
        isDefaultPrevented: () => native.defaultPrevented,
        isPropagationStopped: () => false,
        persist: () => {}
      } as unknown as React.MouseEvent;
      onContextMenu(syntheticEvent, { type: 'connection', id: connectionId });
    }
  }, [onContextMenu]);

  const handleCanvasContextMenu = useCallback((position: Point, event: WebGLInteractionEvent) => {
    if (onContextMenu && event.originalEvent instanceof MouseEvent) {
      const native = event.originalEvent;
      const syntheticEvent = {
        ...native,
        nativeEvent: native,
        clientX: native.clientX,
        clientY: native.clientY,
        pageX: native.pageX,
        pageY: native.pageY,
        screenX: native.screenX,
        screenY: native.screenY,
        preventDefault: () => native.preventDefault(),
        stopPropagation: () => native.stopPropagation(),
        isDefaultPrevented: () => native.defaultPrevented,
        isPropagationStopped: () => false,
        persist: () => {}
      } as unknown as React.MouseEvent;
      onContextMenu(syntheticEvent, { type: 'canvas' });
    }
  }, [onContextMenu]);

  // Handle selection rectangle
  const handleSelectionChange = useCallback((bounds: Bounds | null) => {
    if (bounds) {
      // Find all steps within selection bounds
      const selectedSteps = definition.steps.filter(step => {
        const stepBounds = {
          x: step.position.x,
          y: step.position.y,
          width: step.size?.width || 200,
          height: step.size?.height || 100
        };

        return (
          stepBounds.x < bounds.x + bounds.width &&
          stepBounds.x + stepBounds.width > bounds.x &&
          stepBounds.y < bounds.y + bounds.height &&
          stepBounds.y + stepBounds.height > bounds.y
        );
      });

      // Update selection
      const newSelection = {
        selectedSteps: new Set(selectedSteps.map(s => s.id)),
        selectedConnections: new Set<string>()
      };

      // This would need to be connected to parent state
      console.log('Selection:', newSelection);
    }
  }, [definition.steps]);

  // Set up event handlers
  useEffect(() => {
    if (!isInitialized) return;

    setEventHandlers({
      onStepClick: handleStepClick,
      onStepDoubleClick: handleStepDoubleClick,
      onStepDragStart: handleStepDragStart,
      onStepDrag: handleStepDrag,
      onStepDragEnd: handleStepDragEnd,
      onStepContextMenu: handleStepContextMenu,
      
      onConnectionClick: handleConnectionClick,
      onConnectionContextMenu: handleConnectionContextMenu,
      
      onPortDragStart: handlePortDragStart,
      onPortDrag: handlePortDrag,
      onPortDragEnd: handlePortDragEnd,
      onPortHover: handlePortHover,
      
      onCanvasClick: handleCanvasClick,
      onCanvasDrag: handleCanvasDrag,
      onCanvasContextMenu: handleCanvasContextMenu,
      
      onSelectionChange: handleSelectionChange,
      onZoom: handleZoom,
      onPan: handleCanvasDrag,
      onStepInfoClick: toggleStepInfo
    });
  }, [
    isInitialized,
    handleStepClick,
    handleStepDoubleClick,
    handleStepDragStart,
    handleStepDrag,
    handleStepDragEnd,
    handleStepContextMenu,
    handleConnectionClick,
    handleConnectionContextMenu,
    handlePortDragStart,
    handlePortDrag,
    handlePortDragEnd,
    handlePortHover,
    handleCanvasClick,
    handleCanvasDrag,
    handleCanvasContextMenu,
    handleSelectionChange,
    handleZoom,
    toggleStepInfo,
    setEventHandlers
  ]);

  // Handle drag and drop from step library
  const handleDragOver = useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  }, []);

  const handleDrop = useCallback((event: React.DragEvent) => {
    if (readonly) return;

    event.preventDefault();

    try {
      const dataString = event.dataTransfer.getData('application/json');
      const data = JSON.parse(dataString);

      if (data.type === 'step' && data.stepDefinition) {
        const rect = containerRef.current?.getBoundingClientRect();
        if (rect) {
          const screenPoint = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
          };

          // Convert to world coordinates using the proper coordinate transformation
          const worldPoint = screenToWorld(screenPoint);

          // Snap to grid if enabled
          const position = snapToGrid
            ? {
                x: Math.round(worldPoint.x / CANVAS_DEFAULTS.GRID_SIZE) * CANVAS_DEFAULTS.GRID_SIZE,
                y: Math.round(worldPoint.y / CANVAS_DEFAULTS.GRID_SIZE) * CANVAS_DEFAULTS.GRID_SIZE
              }
            : worldPoint;

          onStepCreate(data.stepDefinition, position);
        }
      }
    } catch (error) {
      console.warn('Failed to handle drop:', error);
    }
  }, [readonly, snapToGrid, onStepCreate, screenToWorld]);

  return (
    <Box
      sx={{
        position: 'absolute',
        inset: 0,
        overflow: 'hidden'
      }}
      onDragOver={handleDragOver}
      onDrop={handleDrop}
    >
      {/* WebGL Canvas Container */}
      <Box
        ref={containerRef}
        data-workflow-canvas="true"
        sx={{
          position: 'absolute',
          inset: 0,
          '& canvas': {
            display: 'block',
            outline: 'none'
          }
        }}
      />

      {/* Performance Metrics Overlay */}
      {showMetrics && metrics && (
        <Box
          sx={{
            position: 'absolute',
            bottom: 8,
            left: 8,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            color: 'white',
            padding: '4px 8px',
            borderRadius: 1,
            fontSize: 12,
            fontFamily: 'monospace',
            zIndex: 100
          }}
        >
          <Typography variant="caption" sx={{ display: 'block' }}>
            Last frame: {metrics.frameTime.toFixed(1)} ms
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            Draw calls: {metrics.drawCalls}
          </Typography>
          <Typography variant="caption" sx={{ display: 'block' }}>
            Steps: {metrics.steps}
          </Typography>
        </Box>
      )}

      {/* Selection Rectangle (rendered via HTML for simplicity) */}
      {dragState.isDragging && dragState.dragType === 'selection' && 
       dragState.startPosition && dragState.currentPosition && (
        <Box
          sx={{
            position: 'absolute',
            left: Math.min(dragState.startPosition.x, dragState.currentPosition.x),
            top: Math.min(dragState.startPosition.y, dragState.currentPosition.y),
            width: Math.abs(dragState.currentPosition.x - dragState.startPosition.x),
            height: Math.abs(dragState.currentPosition.y - dragState.startPosition.y),
            border: '2px dashed #1976d2',
            backgroundColor: 'rgba(25, 118, 210, 0.1)',
            pointerEvents: 'none',
            zIndex: 10
          }}
        />
      )}

      {/* Port name label on hover (idle mode) */}
      {hoveredPortLabel && (
        <Box
          sx={{
            position: 'absolute',
            left: hoveredPortLabel.portType === 'output'
              ? hoveredPortLabel.screenPos.x - 8
              : hoveredPortLabel.screenPos.x + 8,
            top: hoveredPortLabel.screenPos.y,
            transform: hoveredPortLabel.portType === 'output'
              ? 'translate(-100%, -50%)'
              : 'translate(0%, -50%)',
            backgroundColor: 'rgba(0,0,0,0.78)',
            color: '#fff',
            px: '6px',
            py: '2px',
            borderRadius: '4px',
            fontSize: 11,
            fontFamily: 'monospace',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            zIndex: 20
          }}
        >
          {hoveredPortLabel.name}
        </Box>
      )}

      {/* Port labels for all ports during connection creation */}
      {isCreatingConnection && connectionModePortLabels.map(label => (
        <Box
          key={label.key}
          sx={{
            position: 'absolute',
            left: label.portType === 'output'
              ? label.screenPos.x - 8
              : label.screenPos.x + 8,
            top: label.screenPos.y,
            transform: label.portType === 'output'
              ? 'translate(-100%, -50%)'
              : 'translate(0%, -50%)',
            backgroundColor: label.isSource
              ? 'rgba(25,118,210,0.92)'
              : 'rgba(0,0,0,0.72)',
            color: '#fff',
            px: '6px',
            py: '2px',
            borderRadius: '4px',
            fontSize: 11,
            fontFamily: 'monospace',
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            zIndex: 20,
            outline: label.isSource ? '1px solid rgba(255,255,255,0.6)' : 'none'
          }}
        >
          {label.name}
        </Box>
      ))}
    </Box>
  );
}

// Skips designer renders that leave its props unchanged, such as panel resizing.
export default React.memo(WorkflowWebGLCanvas);
