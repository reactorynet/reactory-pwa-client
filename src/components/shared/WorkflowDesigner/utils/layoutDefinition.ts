/**
 * Auto layout on demand: places every step of a designer definition with the
 * branch-aware layout, ignoring the positions it has, saved ones included.
 */

import type { Point, WorkflowDefinition, WorkflowStepDefinition } from '../types';
import { layoutYamlSteps, type YamlStep } from './yamlAutoLayout';

/** The grid convertYamlToDesignerDefinition lays a workflow out on. */
const GRID = {
  stepSize: { width: 200, height: 100 },
  gapX: 50,
  gapY: 50,
  origin: { x: 100, y: 100 },
};

/**
 * The branch names the converter gives a container's chains, in the order it
 * flattens them, and the YAML config key each chain lives under.
 */
const CHAIN_KEYS: Record<string, Array<[branchName: string, configKey: string]>> = {
  condition: [['then', 'thenSteps'], ['else', 'elseSteps']],
  for_each: [['loop_body', 'steps']],
  while: [['loop_body', 'steps']],
  saga: [['saga_body', 'steps'], ['compensate', 'compensate']],
};

const parentOf = (step: WorkflowStepDefinition): string | undefined => {
  const parentId = step.metadata?.parentStepId;
  return typeof parentId === 'string' ? parentId : undefined;
};

const branchOf = (step: WorkflowStepDefinition): string => {
  const branchName = step.metadata?.branchName;
  return typeof branchName === 'string' ? branchName : '';
};

export function layoutDefinition(definition: WorkflowDefinition): WorkflowDefinition {
  const steps = definition.steps;
  if (steps.length === 0) return definition;

  // The first step with an id is the one connections and selection refer to.
  const byId = new Map<string, WorkflowStepDefinition>();
  steps.forEach(step => { if (!byId.has(step.id)) byId.set(step.id, step); });

  // A container's chains, each in the order the steps appear in the definition,
  // which is the order the converter flattened them in.
  const chains = new Map<WorkflowStepDefinition, Map<string, WorkflowStepDefinition[]>>();
  const topLevel: WorkflowStepDefinition[] = [];
  steps.forEach(step => {
    const parentId = parentOf(step);
    const parent = parentId !== undefined ? byId.get(parentId) : undefined;
    if (!parent || parent === step) {
      topLevel.push(step);
      return;
    }
    const byBranch = chains.get(parent) ?? new Map<string, WorkflowStepDefinition[]>();
    chains.set(parent, byBranch);
    const chain = byBranch.get(branchOf(step)) ?? [];
    byBranch.set(branchOf(step), chain);
    chain.push(step);
  });

  // The layout moves a container's branches aside when the container is wired
  // to the step after it; the wires drawn now say which are.
  const wiredFrom = new Map<string, string[]>();
  definition.connections.forEach(connection => {
    const sources = wiredFrom.get(connection.targetStepId) ?? [];
    wiredFrom.set(connection.targetStepId, sources);
    sources.push(connection.sourceStepId);
  });

  // Rebuild the YAML shape the layout reads; a step nested under itself
  // through its ancestors is left for the spare column below.
  const stepFor = new Map<YamlStep, WorkflowStepDefinition>();
  const visiting = new Set<WorkflowStepDefinition>();
  const toYaml = (step: WorkflowStepDefinition): YamlStep => {
    const yamlStep: YamlStep = {
      id: step.id,
      type: step.type,
      dependsOn: wiredFrom.get(step.id) ?? [],
      designer: { size: step.size },
    };
    stepFor.set(yamlStep, step);
    const byBranch = chains.get(step);
    if (!byBranch || visiting.has(step)) return yamlStep;
    visiting.add(step);
    const chainOf = (branchName: string) => (byBranch.get(branchName) ?? []).filter(child => !visiting.has(child)).map(toYaml);
    const config: Record<string, unknown> = {};
    if (step.type === 'parallel') {
      config.branches = [...byBranch.keys()].map(branchName => ({ name: branchName, steps: chainOf(branchName) }));
    } else {
      (CHAIN_KEYS[step.type] ?? []).forEach(([branchName, configKey]) => { config[configKey] = chainOf(branchName); });
    }
    visiting.delete(step);
    yamlStep.config = config;
    return yamlStep;
  };

  const layout = layoutYamlSteps(topLevel.map(toYaml), {
    resolveType: type => type,
    ...GRID,
  });

  const placed = new Map<WorkflowStepDefinition, Point>();
  layout.positions.forEach((position, yamlStep) => {
    const step = stepFor.get(yamlStep);
    if (step && !placed.has(step)) placed.set(step, position);
  });

  // Steps in a branch their container does not have (a condition's third
  // branch, say) get a column of their own to the right of the rest.
  const unplaced = steps.filter(step => !placed.has(step));
  if (unplaced.length > 0) {
    const right = Math.max(
      GRID.origin.x,
      ...[...placed].map(([step, position]) => position.x + step.size.width),
    );
    let y = GRID.origin.y;
    unplaced.forEach(step => {
      placed.set(step, { x: right + GRID.stepSize.width + GRID.gapX, y });
      y += step.size.height + GRID.gapY;
    });
  }

  let changed = false;
  const laidOut = steps.map(step => {
    const position = placed.get(step)!;
    if (position.x === step.position.x && position.y === step.position.y) return step;
    changed = true;
    return { ...step, position };
  });
  return changed ? { ...definition, steps: laidOut } : definition;
}
