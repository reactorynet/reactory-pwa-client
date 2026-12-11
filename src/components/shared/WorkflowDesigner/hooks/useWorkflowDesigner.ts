import { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import {
  WorkflowDefinition,
  WorkflowStepDefinition,
  WorkflowConnection,
  CanvasViewport,
  SelectionState,
  DragState,
  ValidationResult,
  HistoryState,
  HistoryAction,
  UseWorkflowDesignerReturn,
  DragType
} from '../types';
import {
  generateId,
  validateWorkflow
} from '../utils';
import { CANVAS_DEFAULTS } from '../constants';

interface UseWorkflowDesignerOptions {
  workflowId?: string;
  initialDefinition?: WorkflowDefinition;
  autoSave?: boolean;
  autoSaveInterval?: number;
  maxHistorySize?: number;
  onSave?: (definition: WorkflowDefinition) => Promise<void>;
  onLoad?: (workflowId: string) => Promise<WorkflowDefinition>;
  onValidationChange?: (result: ValidationResult) => void;
}

interface HistoryStore {
  entries: HistoryAction[];
  index: number;
}

type HistoryLabel = Pick<HistoryAction, 'type' | 'description'>;

type ValidationFinding = ValidationResult['errors'][number];

// Findings get a fresh random id on every validation run, so compare what they say.
function sameFindings(a: ValidationFinding[], b: ValidationFinding[]): boolean {
  if (a.length !== b.length) return false;
  return a.every((finding, i) => {
    const other = b[i];
    return finding.type === other.type
      && finding.severity === other.severity
      && finding.message === other.message
      && finding.stepId === other.stepId
      && finding.connectionId === other.connectionId
      && finding.path === other.path
      && finding.propertyPath === other.propertyPath;
  });
}

// Structural sharing keeps unchanged branches identical, so only the parts an
// edit copied are compared value by value; that keeps this cheap even for
// multi-megabyte definitions.
function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (a instanceof Date || b instanceof Date) {
    return a instanceof Date && b instanceof Date && a.getTime() === b.getTime();
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, i) => sameContent(item, b[i]));
  }
  const aRecord = a as Record<string, unknown>;
  const bRecord = b as Record<string, unknown>;
  const keys = Object.keys(aRecord);
  if (keys.length !== Object.keys(bRecord).length) return false;
  return keys.every(key => Object.prototype.hasOwnProperty.call(bRecord, key) && sameContent(aRecord[key], bRecord[key]));
}

function sameValidationResult(a: ValidationResult, b: ValidationResult): boolean {
  return a.isValid === b.isValid
    && sameFindings(a.errors, b.errors)
    && sameFindings(a.warnings, b.warnings)
    && sameFindings(a.infos ?? [], b.infos ?? []);
}

/**
 * Designer state is immutable with structural sharing: an edit copies only the
 * arrays and objects on the path to the change, and every other step keeps its
 * identity. History entries therefore hold references to whole definitions
 * without copying them, and "dirty" is a reference comparison. Large YAML
 * workflows produce multi-megabyte definitions, so deep copies or
 * serialisation per edit (or per mouse move) are not affordable here.
 * Callers must never mutate a definition, step or connection in place.
 */
export function useWorkflowDesigner(options: UseWorkflowDesignerOptions): UseWorkflowDesignerReturn {
  const {
    workflowId,
    initialDefinition,
    autoSave = false,
    autoSaveInterval = 30000,
    maxHistorySize = 50,
    onSave,
    onLoad,
    onValidationChange
  } = options;

  const createDefaultDefinition = useCallback((): WorkflowDefinition => ({
    id: workflowId || generateId(),
    name: 'Untitled Workflow',
    version: '1.0.0',
    namespace: 'user',
    description: '',
    tags: [],
    steps: [],
    connections: [],
    variables: [],
    configuration: {
      timeout: 300000,
      maxRetries: 3,
      priority: 5
    },
    metadata: {
      canvas: {
        zoom: CANVAS_DEFAULTS.ZOOM_DEFAULT,
        panX: 0,
        panY: 0,
        gridSize: CANVAS_DEFAULTS.GRID_SIZE,
        snapToGrid: true
      },
      ui: {
        selectedItems: [],
        collapsedPanels: []
      }
    }
  }), [workflowId]);

  const [definition, setDefinition] = useState<WorkflowDefinition>(
    () => initialDefinition || createDefaultDefinition()
  );
  const [savedDefinition, setSavedDefinition] = useState<WorkflowDefinition>(definition);
  // An edit that is reverted by hand (a step dragged away and back) leaves an
  // equal but new definition, which should not count as unsaved.
  const isDirty = useMemo(
    () => definition !== savedDefinition && !sameContent(definition, savedDefinition),
    [definition, savedDefinition]
  );

  const [viewport, setViewport] = useState<CanvasViewport>({
    zoom: definition.metadata?.canvas?.zoom || CANVAS_DEFAULTS.ZOOM_DEFAULT,
    panX: definition.metadata?.canvas?.panX || 0,
    panY: definition.metadata?.canvas?.panY || 0,
    bounds: { x: 0, y: 0, width: 0, height: 0 }
  });

  const [selection, setSelection] = useState<SelectionState>({
    selectedSteps: new Set(definition.metadata?.ui?.selectedItems || []),
    selectedConnections: new Set()
  });

  const [dragState, setDragState] = useState<DragState>({
    isDragging: false,
    dragType: DragType.NONE
  });

  const [validationResult, setValidationResult] = useState<ValidationResult>({
    isValid: true,
    errors: [],
    warnings: [],
    infos: []
  });

  const [isSaving, setIsSaving] = useState(false);

  // History lives in a ref so that several edits in one event handler (e.g.
  // deleting a multi-selection) see each other's entries instead of a stale
  // index captured by a render closure.
  const historyRef = useRef<HistoryStore>({ entries: [], index: -1 });
  const [historyState, setHistoryState] = useState<HistoryState>({
    canUndo: false,
    canRedo: false,
    currentIndex: -1,
    maxHistorySize
  });

  const definitionRef = useRef(definition);
  const viewportRef = useRef(viewport);
  const selectionRef = useRef(selection);
  const autoSaveTimeoutRef = useRef<NodeJS.Timeout | undefined>(undefined);

  useEffect(() => {
    definitionRef.current = definition;
  }, [definition]);

  const validationResultRef = useRef(validationResult);

  useEffect(() => {
    const errors = validateWorkflow(definition);
    const result: ValidationResult = {
      isValid: errors.length === 0,
      errors: errors.filter(e => e.severity === 'error'),
      warnings: errors.filter(e => e.severity === 'warning'),
      infos: errors.filter(e => e.severity === 'info')
    };

    // Most edits (a moved step, a changed property) leave the findings as they
    // were; keeping the previous result avoids a second full designer render.
    if (!sameValidationResult(validationResultRef.current, result)) {
      validationResultRef.current = result;
      setValidationResult(result);
    }
    onValidationChange?.(validationResultRef.current);
  }, [definition, onValidationChange]);

  useEffect(() => {
    if (!autoSave || !isDirty || !onSave) return;

    if (autoSaveTimeoutRef.current) {
      clearTimeout(autoSaveTimeoutRef.current);
    }

    autoSaveTimeoutRef.current = setTimeout(() => {
      save();
    }, autoSaveInterval);

    return () => {
      if (autoSaveTimeoutRef.current) {
        clearTimeout(autoSaveTimeoutRef.current);
      }
    };
  }, [autoSave, isDirty, autoSaveInterval]);

  const publishHistory = useCallback(() => {
    const { entries, index } = historyRef.current;
    const canUndo = index >= 0;
    const canRedo = index < entries.length - 1;
    setHistoryState(prev => (
      prev.canUndo === canUndo &&
      prev.canRedo === canRedo &&
      prev.currentIndex === index &&
      prev.maxHistorySize === maxHistorySize
        ? prev
        : { canUndo, canRedo, currentIndex: index, maxHistorySize }
    ));
  }, [maxHistorySize]);

  const clearHistory = useCallback(() => {
    historyRef.current = { entries: [], index: -1 };
    publishHistory();
  }, [publishHistory]);

  const addToHistory = useCallback((action: Omit<HistoryAction, 'timestamp'>) => {
    const { entries, index } = historyRef.current;
    const next = entries.slice(0, index + 1);
    next.push({ ...action, timestamp: new Date() });
    if (next.length > maxHistorySize) {
      next.splice(0, next.length - maxHistorySize);
    }
    historyRef.current = { entries: next, index: next.length - 1 };
    publishHistory();
  }, [maxHistorySize, publishHistory]);

  // Viewport metadata is synced into the definition lazily before save.
  const setViewportState = useCallback((newViewport: CanvasViewport) => {
    setViewport(newViewport);
    viewportRef.current = newViewport;
  }, []);

  const setSelectionState = useCallback((newSelection: SelectionState) => {
    setSelection(newSelection);
    selectionRef.current = newSelection;
  }, []);

  const applyDefinition = useCallback((next: WorkflowDefinition) => {
    definitionRef.current = next;
    setDefinition(next);
  }, []);

  const commit = useCallback((next: WorkflowDefinition, label: HistoryLabel) => {
    const previous = definitionRef.current;
    if (next === previous) return;
    applyDefinition(next);
    addToHistory({ ...label, undoData: previous, redoData: next });
  }, [applyDefinition, addToHistory]);

  const updateDefinition = useCallback((updater: WorkflowDefinition | ((prev: WorkflowDefinition) => WorkflowDefinition)) => {
    const next = typeof updater === 'function' ? updater(definitionRef.current) : updater;
    commit(next, { type: 'update_definition', description: 'Update workflow definition' });
  }, [commit]);

  const updateStep = useCallback((stepId: string, updates: Partial<WorkflowStepDefinition>) => {
    const current = definitionRef.current;
    const stepIndex = current.steps.findIndex(s => s.id === stepId);
    if (stepIndex === -1) return;

    const oldStep = current.steps[stepIndex];
    const steps = current.steps.slice();
    steps[stepIndex] = { ...oldStep, ...updates };

    commit({ ...current, steps }, { type: 'update_step', description: `Update step "${oldStep.name}"` });
  }, [commit]);

  const addStep = useCallback((step: WorkflowStepDefinition) => {
    const current = definitionRef.current;
    commit(
      { ...current, steps: [...current.steps, step] },
      { type: 'add_step', description: `Add step "${step.name}"` }
    );
  }, [commit]);

  const removeStep = useCallback((stepId: string) => {
    const current = definitionRef.current;
    const removedStep = current.steps.find(s => s.id === stepId);
    if (!removedStep) return;

    commit({
      ...current,
      steps: current.steps.filter(s => s.id !== stepId),
      connections: current.connections.filter(
        conn => conn.sourceStepId !== stepId && conn.targetStepId !== stepId
      )
    }, { type: 'remove_step', description: `Remove step "${removedStep.name}"` });

    const currentSelection = selectionRef.current;
    if (currentSelection.selectedSteps.has(stepId)) {
      setSelectionState({
        ...currentSelection,
        selectedSteps: new Set([...currentSelection.selectedSteps].filter(id => id !== stepId))
      });
    }
  }, [commit, setSelectionState]);

  const addConnection = useCallback((connection: WorkflowConnection) => {
    const current = definitionRef.current;
    commit(
      { ...current, connections: [...current.connections, connection] },
      { type: 'add_connection', description: 'Add connection' }
    );
  }, [commit]);

  const removeConnection = useCallback((connectionId: string) => {
    const current = definitionRef.current;
    if (!current.connections.some(c => c.id === connectionId)) return;

    commit(
      { ...current, connections: current.connections.filter(c => c.id !== connectionId) },
      { type: 'remove_connection', description: 'Remove connection' }
    );

    const currentSelection = selectionRef.current;
    if (currentSelection.selectedConnections.has(connectionId)) {
      setSelectionState({
        ...currentSelection,
        selectedConnections: new Set([...currentSelection.selectedConnections].filter(id => id !== connectionId))
      });
    }
  }, [commit, setSelectionState]);

  const syncMetadataToDefinition = useCallback((): WorkflowDefinition => {
    const def = definitionRef.current;
    const canvas = def.metadata?.canvas ?? {};
    const ui = def.metadata?.ui ?? {};
    const v = viewportRef.current;
    const selectedItems = [...selectionRef.current.selectedSteps];

    const canvasChanged =
      canvas.zoom !== v.zoom ||
      canvas.panX !== v.panX ||
      canvas.panY !== v.panY;

    const previousItems = ui.selectedItems ?? [];
    const selectionChanged =
      previousItems.length !== selectedItems.length ||
      previousItems.some((id, i) => id !== selectedItems[i]);

    if (!canvasChanged && !selectionChanged) return def;

    const updated: WorkflowDefinition = {
      ...def,
      metadata: {
        ...def.metadata,
        canvas: { ...canvas, zoom: v.zoom, panX: v.panX, panY: v.panY },
        ui: { ...ui, selectedItems }
      }
    };
    applyDefinition(updated);
    return updated;
  }, [applyDefinition]);

  const save = useCallback(async () => {
    if (!onSave) return;

    try {
      setIsSaving(true);
      const toSave = syncMetadataToDefinition();
      await onSave(toSave);
      setSavedDefinition(toSave);
    } catch (error) {
      console.error('Failed to save workflow:', error);
      throw error;
    } finally {
      setIsSaving(false);
    }
  }, [onSave, syncMetadataToDefinition]);

  // A definition read from storage is the new saved state: nothing to undo
  // back to and nothing unsaved yet.
  const replaceDefinition = useCallback((next: WorkflowDefinition) => {
    applyDefinition(next);
    setSavedDefinition(next);
    clearHistory();
  }, [applyDefinition, clearHistory]);

  const load = useCallback(async (loadWorkflowId: string) => {
    if (!onLoad) return;

    try {
      const loadedDefinition = await onLoad(loadWorkflowId);
      replaceDefinition(loadedDefinition);

      const canvas = loadedDefinition.metadata?.canvas;
      if (canvas) {
        setViewportState({
          ...viewportRef.current,
          zoom: canvas.zoom || CANVAS_DEFAULTS.ZOOM_DEFAULT,
          panX: canvas.panX || 0,
          panY: canvas.panY || 0
        });
      }

      const selectedItems = loadedDefinition.metadata?.ui?.selectedItems;
      if (selectedItems) {
        setSelectionState({
          ...selectionRef.current,
          selectedSteps: new Set(selectedItems)
        });
      }
    } catch (error) {
      console.error('Failed to load workflow:', error);
      throw error;
    }
  }, [onLoad, replaceDefinition, setViewportState, setSelectionState]);

  const undo = useCallback(() => {
    const { entries, index } = historyRef.current;
    if (index < 0) return;

    historyRef.current = { entries, index: index - 1 };
    applyDefinition(entries[index].undoData as WorkflowDefinition);
    publishHistory();
  }, [applyDefinition, publishHistory]);

  const redo = useCallback(() => {
    const { entries, index } = historyRef.current;
    if (index >= entries.length - 1) return;

    historyRef.current = { entries, index: index + 1 };
    applyDefinition(entries[index + 1].redoData as WorkflowDefinition);
    publishHistory();
  }, [applyDefinition, publishHistory]);

  const validate = useCallback(() => validationResultRef.current, []);

  const reset = useCallback(() => {
    replaceDefinition(createDefaultDefinition());
    setViewportState({
      zoom: CANVAS_DEFAULTS.ZOOM_DEFAULT,
      panX: 0,
      panY: 0,
      bounds: { x: 0, y: 0, width: 0, height: 0 }
    });
    setSelectionState({
      selectedSteps: new Set(),
      selectedConnections: new Set()
    });
    setDragState({
      isDragging: false,
      dragType: DragType.NONE
    });
  }, [createDefaultDefinition, replaceDefinition, setViewportState, setSelectionState]);

  return {
    definition,
    viewport,
    selection,
    dragState,
    validationResult,
    historyState,
    isDirty,
    isSaving,
    updateDefinition,
    replaceDefinition,
    updateStep,
    addStep,
    removeStep,
    addConnection,
    removeConnection,
    setViewport: setViewportState,
    setSelection: setSelectionState,
    setDragState,
    save,
    load,
    undo,
    redo,
    validate,
    reset
  };
}
