export type PanelSide = 'left' | 'right';

export interface PanelWidths {
  left: number;
  right: number;
}

export const DEFAULT_PANEL_WIDTHS: PanelWidths = { left: 320, right: 350 };

export const MIN_PANEL_WIDTH: Record<PanelSide, number> = { left: 180, right: 220 };

// The canvas keeps this much room so a step stays reachable for selection and
// dragging however wide the panels are made.
export const MIN_CANVAS_WIDTH = 240;

// Each resize handle takes a few pixels of the row as well.
const HANDLE_WIDTH = 5;

const STORAGE_KEY = 'reactory.workflowDesigner.panelWidths';

/**
 * The width a panel may take: at least its minimum, and at most what is left of
 * the designer's row once the other panel and the canvas's minimum are taken.
 * The limit follows the row, not a fixed number, so a panel can be dragged to
 * half the window or more on any screen.
 */
export const clampPanelWidth = (
  side: PanelSide,
  requested: number,
  rowWidth: number,
  otherPanelWidth: number,
): number => {
  const min = MIN_PANEL_WIDTH[side];
  const max = rowWidth - otherPanelWidth - MIN_CANVAS_WIDTH - HANDLE_WIDTH * 2;
  return Math.round(Math.max(min, Math.min(max, requested)));
};

const isWidth = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value > 0;

export const loadPanelWidths = (): PanelWidths => {
  try {
    const saved = globalThis.localStorage?.getItem(STORAGE_KEY);
    if (!saved) return DEFAULT_PANEL_WIDTHS;
    const parsed: unknown = JSON.parse(saved);
    if (typeof parsed !== 'object' || parsed === null) return DEFAULT_PANEL_WIDTHS;
    const { left, right } = parsed as Record<string, unknown>;
    return {
      left: isWidth(left) ? left : DEFAULT_PANEL_WIDTHS.left,
      right: isWidth(right) ? right : DEFAULT_PANEL_WIDTHS.right,
    };
  } catch {
    // Storage can be unavailable (private mode, quota); the defaults still work.
    return DEFAULT_PANEL_WIDTHS;
  }
};

export const savePanelWidths = (widths: PanelWidths): void => {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(widths));
  } catch {
    // Not worth interrupting a drag over; the width just won't be remembered.
  }
};
