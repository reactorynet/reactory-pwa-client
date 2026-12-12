/**
 * Branch-aware auto layout for YAML workflows that have no saved layout.
 *
 * A chain of steps runs top to bottom in one column. The steps a container
 * runs (a condition's then and else, parallel branches, a loop body, a saga
 * body and its compensation) start on the row below it, side by side, each
 * column as wide as everything nested in it, so nested chains cannot collide.
 * Very long workflows wrap their chains into further columns so that
 * zoom-to-fit stays usable.
 */

import type { Point, Size } from '../types';

export interface YamlLayoutOptions {
  /** Maps a YAML step type to the designer's type (e.g. `conditional` → `condition`). */
  resolveType: (yamlType: string) => string;
  /** Size of a step that saves none of its own. */
  stepSize: Size;
  /** Space between columns. */
  gapX: number;
  /** Space between rows. */
  gapY: number;
  /** Top-left corner of the layout. */
  origin: Point;
}

/** A parsed YAML step; the layout reads only its type, nesting and size. */
export type YamlStep = Record<string, unknown>;

export interface YamlLayout {
  /** Keyed by the YAML step object, so steps that share an id are still placed apart. */
  positions: Map<YamlStep, Point>;
  /** Where a step appended to the top-level chain goes, e.g. a synthesized End. */
  tail: Point;
  width: number;
  height: number;
}

/**
 * The view the wrap height is chosen for: the designer canvas measured in a
 * 1440×900 window with the step library and properties panels open. Only the
 * proportions matter.
 */
const REFERENCE_VIEW: Size = { width: 760, height: 814 };
/**
 * Below this zoom-to-fit a step is a dot of a few pixels, so the layout wraps
 * long chains instead; above it a single spine reads better than wires that
 * jump back to the top of the next column.
 */
const WRAP_BELOW_FIT = 0.1;
/** A wrapped column holds at least this many rows. */
const MIN_WRAP_ROWS = 20;
/** Extra space between wrapped columns, to tell them apart from branches. */
const WRAP_EXTRA_GAP = 50;
/** Wrap heights tried at most; a coarser stride keeps huge workflows quick to load. */
const MAX_WRAP_TRIES = 300;

const isRecord = (value: unknown): value is YamlStep =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const stepList = (value: unknown): YamlStep[] => (Array.isArray(value) ? value.filter(isRecord) : []);
const typeOf = (yamlStep: YamlStep): string => (typeof yamlStep.type === 'string' ? yamlStep.type : '');

/**
 * The chains of a YAML step in the order the converter flattens and wires
 * them; keep in step with `flattenSteps` in utils.ts.
 */
function branchesOf(yamlStep: YamlStep, designerType: string): YamlStep[][] {
  const config = yamlStep.config;
  if (!isRecord(config)) return [];
  const chains: unknown[] = [];
  if (designerType === 'condition') {
    chains.push(config.thenSteps, config.elseSteps);
  } else if (designerType === 'for_each' || designerType === 'while') {
    chains.push(config.steps);
  } else if (designerType === 'saga') {
    chains.push(config.steps, config.compensate ?? config.compensateSteps);
  } else if (designerType === 'parallel' && Array.isArray(config.branches)) {
    config.branches.forEach(branch => chains.push(isRecord(branch) ? branch.steps : undefined));
  }
  return chains.map(stepList).filter(steps => steps.length > 0);
}

interface Block {
  yamlStep: YamlStep;
  size: Size;
  /** Rows (as space) the step itself takes. */
  ownHeight: number;
  /** How far right of the step its branches start. */
  indent: number;
  branches: Chain[];
  width: number;
  height: number;
}

interface Column { blocks: Block[]; width: number; height: number }

interface Chain { columns: Column[]; width: number; height: number }

export function layoutYamlSteps(yamlSteps: unknown, options: YamlLayoutOptions): YamlLayout {
  const { resolveType, stepSize, gapX, gapY, origin } = options;
  const rowPitch = stepSize.height + gapY;

  const sizeOf = (yamlStep: YamlStep): Size => {
    const saved = isRecord(yamlStep.designer) ? yamlStep.designer.size : undefined;
    if (!isRecord(saved)) return stepSize;
    const { width, height } = saved;
    return typeof width === 'number' && typeof height === 'number' && width > 0 && height > 0
      ? { width, height }
      : stepSize;
  };

  // A step that runs after a container is wired from the container; the
  // container's branches move right so that wire runs down a free column
  // rather than through them. Loop and saga bodies always sit to the right.
  const wiredOnward = (list: YamlStep[], index: number): boolean => {
    const next = list[index + 1];
    return Boolean(next) && !next.dependsOn && resolveType(typeOf(next)) !== 'end';
  };

  function measureBlock(yamlStep: YamlStep, hasNext: boolean, wrapHeight: number): Block {
    const designerType = resolveType(typeOf(yamlStep));
    const size = sizeOf(yamlStep);
    const ownHeight = size.height + gapY;
    const branches = branchesOf(yamlStep, designerType).map(steps => measureChain(steps, wrapHeight));
    if (branches.length === 0) {
      return { yamlStep, size, ownHeight, indent: 0, branches, width: size.width, height: ownHeight };
    }
    const indented = hasNext || designerType === 'for_each' || designerType === 'while' || designerType === 'saga';
    const indent = indented ? size.width + gapX : 0;
    const branchesWidth = branches.reduce((sum, chain) => sum + chain.width, 0) + (branches.length - 1) * gapX;
    return {
      yamlStep,
      size,
      ownHeight,
      indent,
      branches,
      width: Math.max(size.width, indent + branchesWidth),
      height: ownHeight + Math.max(...branches.map(chain => chain.height)),
    };
  }

  function measureChain(list: YamlStep[], wrapHeight: number): Chain {
    const columns: Column[] = [];
    let column: Column = { blocks: [], width: 0, height: 0 };
    list.forEach((yamlStep, index) => {
      const block = measureBlock(yamlStep, wiredOnward(list, index), wrapHeight);
      if (column.blocks.length > 0 && column.height + block.height > wrapHeight) {
        columns.push(column);
        column = { blocks: [], width: 0, height: 0 };
      }
      column.blocks.push(block);
      column.width = Math.max(column.width, block.width);
      column.height += block.height;
    });
    columns.push(column);
    return {
      columns,
      width: columns.reduce((sum, col) => sum + col.width, 0) + (columns.length - 1) * (gapX + WRAP_EXTRA_GAP),
      height: Math.max(...columns.map(col => col.height)),
    };
  }

  const fitFor = (chain: Chain): number => Math.min(
    REFERENCE_VIEW.width / (chain.width + 2 * gapX),
    REFERENCE_VIEW.height / (chain.height + 2 * gapY),
  );

  const steps = stepList(yamlSteps);
  let chain = measureChain(steps, Infinity);
  if (steps.length > 0 && fitFor(chain) < WRAP_BELOW_FIT) {
    // Try wrap heights from the tallest down, row by row, and keep the one
    // zoom-to-fit shows largest; a tie keeps the taller, with fewer wraps.
    const minHeight = MIN_WRAP_ROWS * rowPitch;
    const rows = Math.max(0, Math.floor((chain.height - minHeight) / rowPitch));
    const stride = Math.max(1, Math.ceil(rows / MAX_WRAP_TRIES)) * rowPitch;
    for (let wrapHeight = minHeight + rows * rowPitch; wrapHeight >= minHeight; wrapHeight -= stride) {
      const candidate = measureChain(steps, wrapHeight);
      if (fitFor(candidate) > fitFor(chain)) chain = candidate;
    }
  }

  const positions = new Map<YamlStep, Point>();

  function placeChain(placed: Chain, x: number, y: number): Point {
    let columnX = x;
    let tail: Point = { x, y };
    placed.columns.forEach(column => {
      let rowY = y;
      column.blocks.forEach(block => {
        placeBlock(block, columnX, rowY);
        rowY += block.height;
      });
      tail = { x: columnX, y: rowY };
      columnX += column.width + gapX + WRAP_EXTRA_GAP;
    });
    return tail;
  }

  function placeBlock(block: Block, x: number, y: number): void {
    if (!positions.has(block.yamlStep)) positions.set(block.yamlStep, { x, y });
    let branchX = x + block.indent;
    block.branches.forEach(branch => {
      placeChain(branch, branchX, y + block.ownHeight);
      branchX += branch.width + gapX;
    });
  }

  const tail = placeChain(chain, origin.x, origin.y);
  return { positions, tail, width: chain.width, height: chain.height };
}
