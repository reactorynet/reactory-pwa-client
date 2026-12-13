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

/**
 * How far a laid-out part reaches left and right in each row, relative to its
 * left edge, so parts placed side by side can be packed by their outlines: a
 * short branch sits close beside a long one that only widens further down.
 * A row the part does not reach has left Infinity and right -Infinity.
 */
interface Outline { left: number[]; right: number[] }

interface Block {
  yamlStep: YamlStep;
  /** Rows the step itself takes. */
  ownRows: number;
  branches: Chain[];
  /** Where each branch starts, right of the step's left edge. */
  branchX: number[];
  rows: number;
  outline: Outline;
}

interface Column { blocks: Block[]; rows: number; outline: Outline }

interface Chain {
  columns: Column[];
  /** Where each wrapped column starts, right of the chain's left edge. */
  columnX: number[];
  rows: number;
  width: number;
  outline: Outline;
}

const emptyOutline = (rows: number): Outline => ({
  left: new Array<number>(rows).fill(Infinity),
  right: new Array<number>(rows).fill(-Infinity),
});

function addOutline(target: Outline, part: Outline, dx: number, firstRow: number): void {
  part.left.forEach((left, row) => {
    target.left[firstRow + row] = Math.min(target.left[firstRow + row], left + dx);
    target.right[firstRow + row] = Math.max(target.right[firstRow + row], part.right[row] + dx);
  });
}

/**
 * The least shift right that keeps `next` at least `gap` clear of `placed`
 * in every row both reach, and in the rows just above and below: a step right
 * above or below another one row away reads as the step before or after it.
 */
function packOffset(placed: Outline, next: Outline, gap: number): number {
  let offset = 0;
  next.left.forEach((left, row) => {
    if (left === Infinity) return;
    for (let near = Math.max(0, row - 1); near <= row + 1 && near < placed.right.length; near++) {
      if (placed.right[near] !== -Infinity) offset = Math.max(offset, placed.right[near] + gap - left);
    }
  });
  return offset;
}

const outlineWidth = (outline: Outline): number => Math.max(0, ...outline.right.filter(Number.isFinite));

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

  // The converter wires a container to the step after it, through the chain
  // or through that step's dependsOn; the container's branches then move right
  // so the wire runs down a free column rather than through them. An End, and
  // a step that depends only on others, are wired from elsewhere. Loop and saga
  // bodies always sit to the right.
  const wiredOnward = (list: YamlStep[], index: number): boolean => {
    const next = list[index + 1];
    if (!next || resolveType(typeOf(next)) === 'end') return false;
    if (!next.dependsOn) return true;
    const dependsOn: unknown[] = Array.isArray(next.dependsOn) ? next.dependsOn : [next.dependsOn];
    return dependsOn.includes(list[index].id);
  };

  function measureBlock(yamlStep: YamlStep, hasNext: boolean, wrapRows: number): Block {
    const designerType = resolveType(typeOf(yamlStep));
    const size = sizeOf(yamlStep);
    const ownRows = Math.max(1, Math.ceil((size.height + gapY) / rowPitch));
    const branches = branchesOf(yamlStep, designerType).map(steps => measureChain(steps, wrapRows));
    const rows = ownRows + Math.max(0, ...branches.map(chain => chain.rows));
    const outline = emptyOutline(rows);
    for (let row = 0; row < ownRows; row++) {
      outline.left[row] = 0;
      outline.right[row] = size.width;
    }

    const indented = hasNext || designerType === 'for_each' || designerType === 'while' || designerType === 'saga';
    const branchesOutline = emptyOutline(rows - ownRows);
    const branchX = branches.map((chain, index) => {
      const x = index === 0
        ? (indented ? size.width + gapX : 0)
        : packOffset(branchesOutline, chain.outline, gapX);
      addOutline(branchesOutline, chain.outline, x, 0);
      return x;
    });
    addOutline(outline, branchesOutline, 0, ownRows);
    return { yamlStep, ownRows, branches, branchX, rows, outline };
  }

  function measureChain(list: YamlStep[], wrapRows: number): Chain {
    const columns: Column[] = [];
    let blocks: Block[] = [];
    let rows = 0;
    const closeColumn = () => {
      const outline = emptyOutline(rows);
      let row = 0;
      blocks.forEach(block => {
        addOutline(outline, block.outline, 0, row);
        row += block.rows;
      });
      columns.push({ blocks, rows, outline });
    };
    list.forEach((yamlStep, index) => {
      const block = measureBlock(yamlStep, wiredOnward(list, index), wrapRows);
      if (blocks.length > 0 && rows + block.rows > wrapRows) {
        closeColumn();
        blocks = [];
        rows = 0;
      }
      blocks.push(block);
      rows += block.rows;
    });
    closeColumn();

    const chainRows = Math.max(...columns.map(column => column.rows));
    const outline = emptyOutline(chainRows);
    const columnX = columns.map((column, index) => {
      const x = index === 0 ? 0 : packOffset(outline, column.outline, gapX + WRAP_EXTRA_GAP);
      addOutline(outline, column.outline, x, 0);
      return x;
    });
    return { columns, columnX, rows: chainRows, width: outlineWidth(outline), outline };
  }

  const fitFor = (chain: Chain): number => Math.min(
    REFERENCE_VIEW.width / (chain.width + 2 * gapX),
    REFERENCE_VIEW.height / (chain.rows * rowPitch + 2 * gapY),
  );

  const steps = stepList(yamlSteps);
  let chain = measureChain(steps, Infinity);
  if (steps.length > 0 && fitFor(chain) < WRAP_BELOW_FIT) {
    // Try wrap heights from the tallest down and keep the one zoom-to-fit
    // shows largest; a tie keeps the taller, with fewer wraps.
    const unwrappedRows = chain.rows;
    const stride = Math.max(1, Math.ceil((unwrappedRows - MIN_WRAP_ROWS) / MAX_WRAP_TRIES));
    for (let wrapRows = unwrappedRows - 1; wrapRows >= MIN_WRAP_ROWS; wrapRows -= stride) {
      const candidate = measureChain(steps, wrapRows);
      if (fitFor(candidate) > fitFor(chain)) chain = candidate;
    }
  }

  const positions = new Map<YamlStep, Point>();

  function placeChain(placed: Chain, x: number, y: number): void {
    placed.columns.forEach((column, index) => {
      let rowY = y;
      column.blocks.forEach(block => {
        placeBlock(block, x + placed.columnX[index], rowY);
        rowY += block.rows * rowPitch;
      });
    });
  }

  function placeBlock(block: Block, x: number, y: number): void {
    if (!positions.has(block.yamlStep)) positions.set(block.yamlStep, { x, y });
    block.branches.forEach((branch, index) => {
      placeChain(branch, x + block.branchX[index], y + block.ownRows * rowPitch);
    });
  }

  placeChain(chain, origin.x, origin.y);

  // A step appended to the chain goes below its last column, in the first row
  // that an earlier column, packed close, does not reach into.
  const lastIndex = chain.columns.length - 1;
  const tailX = chain.columnX[lastIndex];
  let tailRow = chain.columns[lastIndex].rows;
  while (tailRow < chain.rows
    && chain.outline.left[tailRow] < tailX + stepSize.width + gapX
    && chain.outline.right[tailRow] > tailX - gapX) {
    tailRow++;
  }
  const tail = { x: origin.x + tailX, y: origin.y + tailRow * rowPitch };
  return { positions, tail, width: chain.width, height: chain.rows * rowPitch };
}
