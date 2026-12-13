/**
 * CircuitLabelRenderer - Circuit board style labels with detail popups
 *
 * Renders component designators (step IDs) positioned
 * near components, with a detail popup that appears on hover/click.
 */

import * as THREE from 'three';
import { CSS2DRenderer, CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import {
  CIRCUIT_CSS,
  getCircuitElement,
} from './CircuitTheme';
import type { Point } from '../../types';

export interface CircuitLabelOptions {
  /** Component name/title */
  name: string;
  /** Component type (for circuit element mapping) */
  type: string;
  /** Component index (for label generation) */
  index: number;
  /** Whether the component is selected */
  selected?: boolean;
  /** Whether the component has an error */
  hasError?: boolean;
  /** Whether the component has a warning */
  hasWarning?: boolean;
  /** Input port names */
  inputPorts?: string[];
  /** Output port names */
  outputPorts?: string[];
  /** Additional description */
  description?: string;
}

export interface CircuitLabelRendererOptions {
  /** Called when a popup opens or closes, since CSS2D applies visibility when it renders. */
  onChange?: () => void;
  /** Labels are hidden below this zoom level. */
  minZoom?: number;
}

interface PopupData {
  object: CSS2DObject;
  element: HTMLDivElement;
}

interface LabelData {
  id: string;
  options: CircuitLabelOptions;
  position: Point;
  labelObject: CSS2DObject;
  labelElement: HTMLDivElement;
  designatorElement: HTMLSpanElement;
  color: string | null;
  /** Created when the popup is first opened and removed once it has faded out. */
  popup: PopupData | null;
  popupHideTimer: ReturnType<typeof setTimeout> | null;
  isHovered: boolean;
  isPopupVisible: boolean;
  /** Where the anchor was drawn on the last frame, in pixels from the canvas centre. */
  screenX: number;
  screenY: number;
  /** The width the label was last cut to, in pixels, or null when it has room. */
  maxWidth: number | null;
}

const POPUP_FADE_MS = 250;

/**
 * Below this zoom, neighbouring step labels overlap one another and hide the
 * steps they name, so none are shown.
 */
export const MIN_LABEL_ZOOM = 0.35;

/**
 * How far, in screen pixels, a label's anchor may lie outside the canvas while
 * part of the label can still be on it: half the width of a long step id, and
 * half a label's height.
 */
const CULL_MARGIN_X = 200;
const CULL_MARGIN_Y = 30;

/** Labels whose anchors are closer than this vertically, in pixels, share a row: a label is about 30 px tall. */
const LABEL_ROW_HEIGHT = 32;
/** Space kept clear between neighbouring labels in a row, in pixels. */
const LABEL_GAP = 8;
/** Narrowest a label is cut to, so that a few characters of the id stay readable. */
const MIN_LABEL_WIDTH = 40;

export class CircuitLabelRenderer {
  private scene: THREE.Scene | null = null;
  private css2dRenderer: CSS2DRenderer | null = null;
  private readonly labelsGroup: THREE.Group;
  private readonly labels: Map<string, LabelData> = new Map();
  private currentZoom = 1;
  private shown = true;
  private container: HTMLElement | null = null;
  private styleElement: HTMLStyleElement | null = null;
  private activePopup: string | null = null;
  private readonly onChange?: () => void;
  private readonly minZoom: number;
  private readonly projected = new THREE.Vector3();

  private readonly handleDocumentClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target?.closest?.('.circuit-component-popup') &&
        !target?.closest?.('.circuit-label-designator')) {
      this.hideAllPopups();
    }
  };

  constructor(options: CircuitLabelRendererOptions = {}) {
    this.onChange = options.onChange;
    this.minZoom = options.minZoom ?? MIN_LABEL_ZOOM;
    this.labelsGroup = new THREE.Group();
    this.labelsGroup.name = 'CircuitLabels';
  }

  /**
   * Transform a point to Three.js coordinate system (negate Y)
   */
  private toThreeCoords(point: Point): Point {
    return { x: point.x, y: -point.y };
  }

  /**
   * Initialize the renderer
   */
  initialize(
    scene: THREE.Scene,
    container: HTMLElement,
    camera: THREE.Camera
  ): void {
    this.scene = scene;
    this.container = container;

    // Create CSS2D renderer
    this.css2dRenderer = new CSS2DRenderer();
    this.css2dRenderer.setSize(container.clientWidth, container.clientHeight);
    this.css2dRenderer.domElement.style.position = 'absolute';
    this.css2dRenderer.domElement.style.top = '0';
    this.css2dRenderer.domElement.style.left = '0';
    this.css2dRenderer.domElement.style.pointerEvents = 'none';
    this.css2dRenderer.domElement.style.zIndex = '10';
    container.appendChild(this.css2dRenderer.domElement);

    // Inject CSS styles
    this.injectStyles();

    // Add labels group to scene
    this.scene.add(this.labelsGroup);

    // Setup event handling for popups
    this.setupEventHandling();
  }

  /**
   * Inject circuit CSS styles
   */
  private injectStyles(): void {
    if (this.styleElement) return;

    this.styleElement = document.createElement('style');
    this.styleElement.textContent = CIRCUIT_CSS;
    document.head.appendChild(this.styleElement);
  }

  /**
   * Setup event handling for popup interactions
   */
  private setupEventHandling(): void {
    if (!this.container) return;

    // Close popup when clicking elsewhere
    document.addEventListener('click', this.handleDocumentClick);
  }

  /**
   * Update or create a label for a component
   */
  updateLabel(
    id: string,
    position: Point,
    options: CircuitLabelOptions
  ): void {
    let labelData = this.labels.get(id);

    if (labelData) {
      // Update existing
      this.updateLabelContent(labelData, options);
      labelData.position = position;
      this.updateLabelPosition(labelData);
    } else {
      // Create new
      labelData = this.createLabel(id, position, options);
      this.labels.set(id, labelData);
      this.labelsGroup.add(labelData.labelObject);
    }
  }

  /**
   * Create a new label. Its detail popup is built only when it is opened.
   */
  private createLabel(
    id: string,
    position: Point,
    options: CircuitLabelOptions
  ): LabelData {
    // Create label element (small designator)
    const labelElement = document.createElement('div');
    labelElement.className = 'circuit-label';
    const designatorElement = document.createElement('span');
    designatorElement.className = 'circuit-label-designator';
    // Use the actual step ID as the designator label instead of a generated code (S1, X2, etc.)
    designatorElement.textContent = id;
    // A label cut short to fit between its neighbours shows the whole id on hover.
    designatorElement.title = id;
    labelElement.appendChild(designatorElement);

    // Create CSS2D objects
    const labelObject = new CSS2DObject(labelElement);
    labelObject.name = `label_${id}`;

    // Transform position for Three.js coordinate system
    const threePos = this.toThreeCoords(position);

    // Position label below the component (in Three.js coords, "below" means more negative Y)
    labelObject.position.set(threePos.x, threePos.y - 50, 5);

    // Give the label chip a lower stacking order so popups render above it
    labelElement.style.zIndex = '10';

    // Add click handler to show popup
    labelElement.style.pointerEvents = 'auto';
    labelElement.style.cursor = 'pointer';
    labelElement.addEventListener('click', (e) => {
      e.stopPropagation();
      this.togglePopup(id);
    });

    // The hover effect is pure CSS: the element's transform belongs to CSS2D,
    // which positions it, and is not rewritten until the next frame is drawn.
    labelElement.addEventListener('mouseenter', () => {
      const label = this.labels.get(id);
      if (label) label.isHovered = true;
    });

    labelElement.addEventListener('mouseleave', () => {
      const label = this.labels.get(id);
      if (label) label.isHovered = false;
    });

    const labelData: LabelData = {
      id,
      options,
      position,
      labelObject,
      labelElement,
      designatorElement,
      color: null,
      popup: null,
      popupHideTimer: null,
      isHovered: false,
      isPopupVisible: false,
      screenX: 0,
      screenY: 0,
      maxWidth: null,
    };
    this.applyLabelColor(labelData, options);
    return labelData;
  }

  /**
   * Fill a popup element with component details
   */
  private fillPopupElement(popup: HTMLDivElement, options: CircuitLabelOptions, designator: string): void {
    const circuitElement = getCircuitElement(options.type);

    popup.innerHTML = `
      <div class="circuit-popup-header">
        <span class="circuit-popup-designator">${this.escapeHtml(designator)}</span>
        <span class="circuit-popup-title">${this.escapeHtml(options.name)}</span>
      </div>
      <div class="circuit-popup-type">${this.escapeHtml(circuitElement.circuitElement)} • ${this.escapeHtml(options.type)}</div>
      ${options.description ? `<div class="circuit-popup-body">${this.escapeHtml(options.description)}</div>` : ''}
      <div class="circuit-popup-pins">
        ${options.inputPorts && options.inputPorts.length > 0 ? `
          <div class="circuit-popup-pin-group">
            <div class="circuit-popup-pin-label">Inputs</div>
            ${options.inputPorts.map(port => `
              <div class="circuit-popup-pin" title="${this.escapeHtml(port)}">
                <span class="circuit-popup-pin-dot input"></span>
                ${this.escapeHtml(port)}
              </div>
            `).join('')}
          </div>
        ` : ''}
        ${options.outputPorts && options.outputPorts.length > 0 ? `
          <div class="circuit-popup-pin-group">
            <div class="circuit-popup-pin-label">Outputs</div>
            ${options.outputPorts.map(port => `
              <div class="circuit-popup-pin" title="${this.escapeHtml(port)}">
                <span class="circuit-popup-pin-dot output"></span>
                ${this.escapeHtml(port)}
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  /**
   * Create popup element with component details
   */
  private createPopup(labelData: LabelData): PopupData {
    const element = document.createElement('div');
    element.className = 'circuit-component-popup';
    this.fillPopupElement(element, labelData.options, labelData.id);

    // Prevent click from closing popup
    element.addEventListener('click', (e) => e.stopPropagation());

    const object = new CSS2DObject(element);
    object.name = `popup_${labelData.id}`;
    // CSS2D rewrites every element's z-index each frame, ranking objects by
    // renderOrder and then by distance from the camera's centre, so a label
    // near the middle of the view outranked an open card; renderOrder wins.
    object.renderOrder = 1;
    const popup = { object, element };
    this.positionPopup(labelData, popup);
    this.labelsGroup.add(object);
    return popup;
  }

  /**
   * Escape HTML to prevent XSS
   */
  private escapeHtml(text: string): string {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
  }

  private applyLabelColor(labelData: LabelData, options: CircuitLabelOptions): void {
    let color = '#ffffff';
    if (options.selected) {
      color = '#00bcd4';
    } else if (options.hasError) {
      color = '#ff5252';
    } else if (options.hasWarning) {
      color = '#ffab40';
    }
    if (labelData.color !== color) {
      labelData.color = color;
      labelData.labelElement.style.color = color;
    }
  }

  /**
   * Update label content
   */
  private updateLabelContent(labelData: LabelData, options: CircuitLabelOptions): void {
    // Update designator label with the step ID if it doesn't match
    if (labelData.designatorElement.textContent !== labelData.id) {
      labelData.designatorElement.textContent = labelData.id;
    }

    // Update selection state
    this.applyLabelColor(labelData, options);

    labelData.options = options;
    if (labelData.popup) {
      this.fillPopupElement(labelData.popup.element, options, labelData.id);
    }
  }

  /**
   * Update label position
   */
  private updateLabelPosition(labelData: LabelData): void {
    // Transform position for Three.js coordinate system
    const threePos = this.toThreeCoords(labelData.position);

    // Label below component (in Three.js coords)
    labelData.labelObject.position.set(
      threePos.x,
      threePos.y - 50,
      5
    );

    if (labelData.popup) {
      this.positionPopup(labelData, labelData.popup);
    }
  }

  /**
   * Popup to the right of component
   */
  private positionPopup(labelData: LabelData, popup: PopupData): void {
    const threePos = this.toThreeCoords(labelData.position);
    popup.object.position.set(
      threePos.x + 120,
      threePos.y,
      10
    );
  }

  private removePopup(labelData: LabelData): void {
    if (labelData.popupHideTimer) {
      clearTimeout(labelData.popupHideTimer);
      labelData.popupHideTimer = null;
    }
    if (!labelData.popup) return;
    this.labelsGroup.remove(labelData.popup.object);
    labelData.popup.element.remove();
    labelData.popup = null;
  }

  /**
   * Toggle popup visibility
   */
  togglePopup(id: string): void {
    const labelData = this.labels.get(id);
    if (!labelData) return;

    // Hide other popups first
    if (this.activePopup && this.activePopup !== id) {
      this.hidePopup(this.activePopup);
    }

    if (labelData.isPopupVisible) {
      this.hidePopup(id);
    } else {
      this.showPopup(id);
    }
  }

  /**
   * Show popup for a component
   */
  showPopup(id: string): void {
    const labelData = this.labels.get(id);
    if (!labelData) return;

    if (labelData.popupHideTimer) {
      clearTimeout(labelData.popupHideTimer);
      labelData.popupHideTimer = null;
    }
    const popup = labelData.popup ?? this.createPopup(labelData);
    labelData.popup = popup;

    popup.object.visible = true;
    labelData.isPopupVisible = true;
    this.activePopup = id;
    this.onChange?.();

    // Raise above all label chips and re-enable interaction
    popup.element.style.zIndex = '9999';
    popup.element.style.pointerEvents = 'auto';

    // Hide the same-component designator chip so it does not peek
    // through the popup when both happen to overlap in screen space.
    labelData.labelElement.style.visibility = 'hidden';

    // Animate in
    requestAnimationFrame(() => {
      if (labelData.isPopupVisible) popup.element.classList.add('visible');
    });
  }

  /**
   * Hide popup for a component
   */
  hidePopup(id: string): void {
    const labelData = this.labels.get(id);
    if (!labelData?.popup) return;
    const { popup } = labelData;

    labelData.isPopupVisible = false;
    if (this.activePopup === id) {
      this.activePopup = null;
    }

    // Immediately block pointer events so the fading-out popup
    // cannot intercept clicks on labels beneath it
    popup.element.style.pointerEvents = 'none';
    popup.element.style.zIndex = '10';

    // Restore the designator chip
    labelData.labelElement.style.visibility = 'visible';

    popup.element.classList.remove('visible');

    // Remove the popup once the CSS fade-out animation completes.
    if (labelData.popupHideTimer) return;
    labelData.popupHideTimer = setTimeout(() => {
      labelData.popupHideTimer = null;
      if (labelData.isPopupVisible) return;
      this.removePopup(labelData);
      this.onChange?.();
    }, POPUP_FADE_MS);
  }

  /**
   * Hide all popups
   */
  hideAllPopups(): void {
    for (const labelData of this.labels.values()) {
      if (labelData.isPopupVisible) this.hidePopup(labelData.id);
    }
  }

  /**
   * Remove a label
   */
  removeLabel(id: string): void {
    const labelData = this.labels.get(id);
    if (!labelData) return;

    this.removePopup(labelData);
    this.labelsGroup.remove(labelData.labelObject);
    labelData.labelElement.remove();
    if (this.activePopup === id) this.activePopup = null;
    this.labels.delete(id);
  }

  /**
   * Update zoom level, which decides whether labels are shown.
   *
   * CSS2D owns each label's transform and rewrites it on every frame, so the
   * labels keep a constant on-screen size; writing a scale onto all of them
   * on every pan or zoom step only restarted transitions.
   */
  updateZoom(zoom: number): void {
    this.currentZoom = zoom;
  }

  /**
   * Render the CSS2D layer
   */
  render(camera: THREE.Camera): void {
    if (this.css2dRenderer && this.scene) {
      this.cullLabels(camera);
      this.css2dRenderer.render(this.scene, camera);
    }
  }

  /**
   * CSS2D positions, stacks and lays out every visible label on each frame, so
   * only labels that can be seen stay visible: none when zoomed out too far,
   * and otherwise only those on or near the canvas.
   */
  private cullLabels(camera: THREE.Camera): void {
    if (!this.shown || this.currentZoom < this.minZoom) {
      for (const labelData of this.labels.values()) labelData.labelObject.visible = false;
      return;
    }

    const { width, height } = this.css2dRenderer!.getSize();
    const limitX = 1 + (2 * CULL_MARGIN_X) / Math.max(width, 1);
    const limitY = 1 + (2 * CULL_MARGIN_Y) / Math.max(height, 1);

    if (camera.parent === null && camera.matrixWorldAutoUpdate) camera.updateMatrixWorld();
    const visible: LabelData[] = [];
    for (const labelData of this.labels.values()) {
      // The labels group is never moved, so a label's position is its world position.
      const ndc = this.projected.copy(labelData.labelObject.position).project(camera);
      const isVisible = Math.abs(ndc.x) <= limitX && Math.abs(ndc.y) <= limitY;
      labelData.labelObject.visible = isVisible;
      if (!isVisible) continue;
      labelData.screenX = (ndc.x * width) / 2;
      labelData.screenY = (ndc.y * height) / 2;
      visible.push(labelData);
    }
    this.fitLabelWidths(visible);
  }

  /**
   * Steps in a row can sit closer together on screen than their ids are wide,
   * so each label is cut to the room left by its nearest neighbour in the row.
   * Labels are centred on their anchors: two of them cannot meet while each is
   * narrower than the distance between the anchors, less a gap.
   */
  private fitLabelWidths(visible: LabelData[]): void {
    visible.sort((a, b) => a.screenX - b.screenX);
    for (let i = 0; i < visible.length; i++) {
      const label = visible[i];
      let room = Infinity;
      for (let j = i - 1; j >= 0 && label.screenX - visible[j].screenX < room; j--) {
        if (Math.abs(label.screenY - visible[j].screenY) < LABEL_ROW_HEIGHT) {
          room = label.screenX - visible[j].screenX;
        }
      }
      for (let j = i + 1; j < visible.length && visible[j].screenX - label.screenX < room; j++) {
        if (Math.abs(label.screenY - visible[j].screenY) < LABEL_ROW_HEIGHT) {
          room = visible[j].screenX - label.screenX;
        }
      }

      const maxWidth = room === Infinity ? null : Math.max(MIN_LABEL_WIDTH, Math.floor(room - LABEL_GAP));
      if (maxWidth === label.maxWidth) continue;
      label.maxWidth = maxWidth;
      label.designatorElement.style.maxWidth = maxWidth === null ? '' : `${maxWidth}px`;
    }
  }

  /**
   * Resize the renderer
   */
  resize(width: number, height: number): void {
    this.css2dRenderer?.setSize(width, height);
  }

  /**
   * Show or hide every label. Culling decides each label's visibility on every
   * frame, so hiding goes through it rather than through the labels group.
   */
  setVisible(visible: boolean): void {
    if (visible === this.shown) return;
    this.shown = visible;
    if (!visible) this.hideAllPopups();
    this.onChange?.();
  }

  /**
   * Dispose of all resources
   */
  dispose(): void {
    document.removeEventListener('click', this.handleDocumentClick);

    // Remove all labels
    for (const id of Array.from(this.labels.keys())) {
      this.removeLabel(id);
    }

    // Remove labels group from scene
    if (this.scene) {
      this.scene.remove(this.labelsGroup);
    }

    // Remove CSS2D renderer element
    if (this.css2dRenderer) {
      this.css2dRenderer.domElement.remove();
    }

    // Remove style element
    if (this.styleElement) {
      this.styleElement.remove();
    }

    this.scene = null;
    this.css2dRenderer = null;
    this.container = null;
    this.styleElement = null;
  }
}
