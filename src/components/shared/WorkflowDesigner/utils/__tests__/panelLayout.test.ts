/**
 * @jest-environment jsdom
 */
import {
  clampPanelWidth,
  DEFAULT_PANEL_WIDTHS,
  loadPanelWidths,
  MIN_CANVAS_WIDTH,
  MIN_PANEL_WIDTH,
  savePanelWidths,
} from '../panelLayout';

describe('clampPanelWidth', () => {
  it('lets the properties panel grow past half of a wide designer', () => {
    const rowWidth = 1440;
    expect(clampPanelWidth('right', 850, rowWidth, 320)).toBe(850);
  });

  it('keeps room for the canvas and the other panel', () => {
    const rowWidth = 1440;
    const width = clampPanelWidth('right', 5000, rowWidth, 320);
    expect(width).toBeLessThanOrEqual(rowWidth - 320 - MIN_CANVAS_WIDTH);
    expect(width).toBeGreaterThan(rowWidth / 2);
  });

  it('never goes below a panel minimum', () => {
    expect(clampPanelWidth('right', 10, 1440, 320)).toBe(MIN_PANEL_WIDTH.right);
    expect(clampPanelWidth('left', 10, 1440, 350)).toBe(MIN_PANEL_WIDTH.left);
  });
});

describe('panel width storage', () => {
  beforeEach(() => localStorage.clear());

  it('remembers widths between visits', () => {
    savePanelWidths({ left: 300, right: 820 });
    expect(loadPanelWidths()).toEqual({ left: 300, right: 820 });
  });

  it('falls back to the defaults for missing or broken values', () => {
    expect(loadPanelWidths()).toEqual(DEFAULT_PANEL_WIDTHS);
    localStorage.setItem('reactory.workflowDesigner.panelWidths', '{"left":"wide","right":700}');
    expect(loadPanelWidths()).toEqual({ left: DEFAULT_PANEL_WIDTHS.left, right: 700 });
    localStorage.setItem('reactory.workflowDesigner.panelWidths', 'not json');
    expect(loadPanelWidths()).toEqual(DEFAULT_PANEL_WIDTHS);
  });
});
