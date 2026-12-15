import * as THREE from 'three';
import { CircuitLabelRenderer, CircuitLabelOptions, MIN_LABEL_ZOOM } from '../CircuitLabelRenderer';

// Stands in for three's CSS2DRenderer (shipped as untransformed ESM): it positions
// each visible object through its element's transform and appends it, hides an
// invisible one without adding it to the page, and drops the element when the
// object leaves the scene, which is all the label renderer relies on.
jest.mock('three/examples/jsm/renderers/CSS2DRenderer.js', () => {
  const ActualTHREE = jest.requireActual('three');
  class CSS2DObject extends ActualTHREE.Object3D {
    readonly isCSS2DObject = true;
    constructor(readonly element: HTMLElement) {
      super();
      this.addEventListener('removed', () => element.remove());
    }
  }
  class CSS2DRenderer {
    readonly domElement = document.createElement('div');
    private size = { width: 0, height: 0 };
    getSize() { return { ...this.size }; }
    setSize(width: number, height: number) { this.size = { width, height }; }
    render(scene: THREE.Scene) {
      scene.traverse((object: THREE.Object3D & { isCSS2DObject?: boolean; element?: HTMLElement }) => {
        if (!object.isCSS2DObject || !object.element) return;
        object.element.style.display = object.visible ? '' : 'none';
        if (!object.visible) return;
        object.element.style.transform = `translate(${object.position.x}px, ${-object.position.y}px)`;
        if (object.element.parentNode !== this.domElement) this.domElement.appendChild(object.element);
      });
    }
  }
  return { CSS2DObject, CSS2DRenderer };
});

function options(overrides: Partial<CircuitLabelOptions> = {}): CircuitLabelOptions {
  return { name: 'Guard inputs', type: 'cli_command', index: 0, inputPorts: ['in'], outputPorts: ['out'], ...overrides };
}

const renderers: CircuitLabelRenderer[] = [];

const CANVAS = { width: 800, height: 600 };

// An 800x600 canvas at zoom 1, centred on the world origin, as SceneManager
// sets the camera up: one world unit is one pixel.
function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    -CANVAS.width / 2, CANVAS.width / 2, CANVAS.height / 2, -CANVAS.height / 2, 0.1, 2000
  );
  camera.position.set(0, 0, 1000);
  const container = document.createElement('div');
  document.body.appendChild(container);
  const onChange = jest.fn();
  const renderer = new CircuitLabelRenderer({ onChange });
  renderer.initialize(scene, container, camera);
  renderer.resize(CANVAS.width, CANVAS.height);
  renderers.push(renderer);
  const render = () => renderer.render(camera);
  return { renderer, scene, container, camera, onChange, render };
}

function designator(container: HTMLElement, id: string): HTMLElement {
  return labelElement(container, id).querySelector<HTMLElement>('.circuit-label-designator')!;
}

function isShown(container: HTMLElement, id: string): boolean {
  const label = labelElement(container, id);
  return Boolean(label) && label.style.display !== 'none';
}

function popups(container: HTMLElement) {
  return container.querySelectorAll('.circuit-component-popup');
}

function labelElement(container: HTMLElement, id: string): HTMLElement {
  return Array.from(container.querySelectorAll<HTMLElement>('.circuit-label'))
    .find(el => el.textContent === id)!;
}

function css2dObjects(scene: THREE.Scene): number {
  let count = 0;
  scene.traverse(o => { if ((o as { isCSS2DObject?: boolean }).isCSS2DObject) count++; });
  return count;
}

describe('CircuitLabelRenderer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    // Each renderer listens for page clicks until it is disposed.
    renderers.splice(0).forEach(renderer => renderer.dispose());
    jest.useRealTimers();
  });

  it('creates no popups until one is opened', () => {
    const { renderer, scene, container, render } = setup();
    ['a', 'b', 'c'].forEach((id, i) => renderer.updateLabel(id, { x: i * 300, y: 0 }, options()));
    render();

    expect(css2dObjects(scene)).toBe(3);
    expect(popups(container)).toHaveLength(0);
  });

  it('opens a popup with the latest details and removes it once it has faded out', () => {
    const { renderer, scene, container, onChange, render } = setup();
    renderer.updateLabel('a', { x: 0, y: 0 }, options({ description: 'Before' }));
    renderer.updateLabel('a', { x: 0, y: 0 }, options({ description: 'After' }));

    renderer.showPopup('a');
    render();
    expect(onChange).toHaveBeenCalled();
    expect(popups(container)).toHaveLength(1);
    expect(popups(container)[0].textContent).toContain('After');

    onChange.mockClear();
    renderer.hidePopup('a');
    jest.advanceTimersByTime(300);

    expect(css2dObjects(scene)).toBe(1);
    expect(popups(container)).toHaveLength(0);
    expect(onChange).toHaveBeenCalled();
  });

  it('keeps the popup when it is reopened while fading out', () => {
    const { renderer, container, render } = setup();
    renderer.updateLabel('a', { x: 0, y: 0 }, options());

    renderer.showPopup('a');
    renderer.hidePopup('a');
    jest.advanceTimersByTime(100);
    renderer.showPopup('a');
    jest.advanceTimersByTime(300);
    render();

    expect(popups(container)).toHaveLength(1);
    expect((popups(container)[0] as HTMLElement).style.display).toBe('');
  });

  it('only closes the open popup when the page is clicked elsewhere', () => {
    const { renderer, container, render } = setup();
    ['a', 'b', 'c'].forEach((id, i) => renderer.updateLabel(id, { x: i * 300, y: 0 }, options()));
    renderer.showPopup('b');
    render();
    const hidePopup = jest.spyOn(renderer, 'hidePopup');

    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    jest.advanceTimersByTime(300);

    expect(hidePopup).toHaveBeenCalledTimes(1);
    expect(hidePopup).toHaveBeenCalledWith('b');
    expect(popups(container)).toHaveLength(0);
  });

  it('leaves the label transform to CSS2D when hovered or zoomed', () => {
    const { renderer, container, render } = setup();
    renderer.updateLabel('a', { x: 200, y: 100 }, options());
    render();
    const label = labelElement(container, 'a');
    const positioned = label.style.transform;

    label.dispatchEvent(new MouseEvent('mouseenter'));
    renderer.updateZoom(0.5);
    label.dispatchEvent(new MouseEvent('mouseleave'));

    expect(positioned).toContain('translate');
    expect(label.style.transform).toBe(positioned);
  });

  it('moves a label with its step on the next frame', () => {
    const { renderer, container, render } = setup();
    renderer.updateLabel('a', { x: 200, y: 100 }, options());
    render();
    const label = labelElement(container, 'a');
    const before = label.style.transform;

    renderer.updateLabel('a', { x: 260, y: 140 }, options());
    render();

    expect(label.style.transform).not.toBe(before);
  });

  it('hides every label while zoomed out past the threshold', () => {
    const { renderer, container, render } = setup();
    ['a', 'b'].forEach((id, i) => renderer.updateLabel(id, { x: i * 100, y: 0 }, options()));
    render();
    expect(isShown(container, 'a') && isShown(container, 'b')).toBe(true);

    renderer.updateZoom(MIN_LABEL_ZOOM - 0.01);
    render();
    expect(isShown(container, 'a') || isShown(container, 'b')).toBe(false);

    renderer.updateZoom(MIN_LABEL_ZOOM);
    render();
    expect(isShown(container, 'a') && isShown(container, 'b')).toBe(true);
  });

  it('hides every label and its open popup while labels are turned off, at any zoom', () => {
    const { renderer, container, onChange, render } = setup();
    ['a', 'b'].forEach((id, i) => renderer.updateLabel(id, { x: i * 300, y: 0 }, options()));
    render();
    renderer.showPopup('a');
    onChange.mockClear();

    renderer.setVisible(false);
    render();
    expect(onChange).toHaveBeenCalled();
    expect(isShown(container, 'a') || isShown(container, 'b')).toBe(false);
    jest.runAllTimers();
    expect(popups(container)).toHaveLength(0);

    renderer.updateZoom(2);
    render();
    expect(isShown(container, 'a') || isShown(container, 'b')).toBe(false);

    renderer.setVisible(true);
    render();
    expect(isShown(container, 'a') && isShown(container, 'b')).toBe(true);
  });

  it('opens a details card while labels are turned off, ranked above every label', () => {
    const { renderer, scene, container, render } = setup();
    ['a', 'b'].forEach((id, i) => renderer.updateLabel(id, { x: i * 300, y: 0 }, options()));
    renderer.setVisible(false);
    render();

    renderer.togglePopup('a');
    render();

    expect(popups(container)).toHaveLength(1);
    expect(isShown(container, 'a') || isShown(container, 'b')).toBe(false);
    const card = scene.getObjectByName('popup_a')!;
    const label = scene.getObjectByName('label_b')!;
    // CSS2D stacks by renderOrder before distance from the camera.
    expect(card.renderOrder).toBeGreaterThan(label.renderOrder);

    renderer.togglePopup('a');
    jest.runAllTimers();
    expect(popups(container)).toHaveLength(0);
  });

  it('never adds a label to the page before it is first shown', () => {
    const { renderer, container, render } = setup();
    renderer.updateZoom(0.05);
    ['a', 'b', 'c'].forEach((id, i) => renderer.updateLabel(id, { x: i * 100, y: 0 }, options()));
    render();

    expect(container.querySelectorAll('.circuit-label')).toHaveLength(0);
  });

  it('shows only labels on or near the canvas, following the view as it pans', () => {
    const { renderer, container, camera, render } = setup();
    // The canvas spans x -400..400 and y -300..300 here; each label sits 50 below its step.
    renderer.updateLabel('centre', { x: 0, y: 0 }, options());
    renderer.updateLabel('pastRightEdge', { x: 550, y: 0 }, options());
    renderer.updateLabel('farRight', { x: 700, y: 0 }, options());
    renderer.updateLabel('pastBottomEdge', { x: 0, y: 270 }, options());
    renderer.updateLabel('farBelow', { x: 0, y: 400 }, options());
    render();

    expect(isShown(container, 'centre')).toBe(true);
    expect(isShown(container, 'pastRightEdge')).toBe(true);
    expect(isShown(container, 'pastBottomEdge')).toBe(true);
    expect(isShown(container, 'farRight')).toBe(false);
    expect(isShown(container, 'farBelow')).toBe(false);

    camera.position.x = 700;
    render();

    expect(isShown(container, 'farRight')).toBe(true);
    expect(isShown(container, 'centre')).toBe(false);
  });

  it('cuts each label to the room left by its nearest neighbour in the row', () => {
    const { renderer, container, render } = setup();
    renderer.updateLabel('a', { x: 0, y: 0 }, options());
    renderer.updateLabel('b', { x: 120, y: 0 }, options());
    renderer.updateLabel('c', { x: 300, y: 10 }, options());
    renderer.updateLabel('nextRow', { x: 60, y: 100 }, options());
    render();

    expect(designator(container, 'a').style.maxWidth).toBe('112px');
    expect(designator(container, 'b').style.maxWidth).toBe('112px');
    expect(designator(container, 'c').style.maxWidth).toBe('172px');
    expect(designator(container, 'nextRow').style.maxWidth).toBe('');
    expect(designator(container, 'a').title).toBe('a');
  });

  it('widens the labels as the view zooms in and frees them once their neighbour moves away', () => {
    const { renderer, container, camera, render } = setup();
    renderer.updateLabel('a', { x: 0, y: 0 }, options());
    renderer.updateLabel('b', { x: 120, y: 0 }, options());
    render();
    expect(designator(container, 'a').style.maxWidth).toBe('112px');

    camera.zoom = 2;
    camera.updateProjectionMatrix();
    render();
    expect(designator(container, 'a').style.maxWidth).toBe('232px');

    renderer.updateLabel('b', { x: 120, y: 100 }, options());
    render();
    expect(designator(container, 'a').style.maxWidth).toBe('');
  });

  it('keeps a few characters of a label whose neighbour is almost on top of it', () => {
    const { renderer, container, render } = setup();
    renderer.updateLabel('a', { x: 0, y: 0 }, options());
    renderer.updateLabel('b', { x: 10, y: 0 }, options());
    render();

    expect(designator(container, 'a').style.maxWidth).toBe('40px');
  });

  it('keeps the popup open while its label is hidden', () => {
    const { renderer, container, render } = setup();
    renderer.updateLabel('a', { x: 0, y: 0 }, options());
    renderer.showPopup('a');

    renderer.updateZoom(0.1);
    render();

    expect(isShown(container, 'a')).toBe(false);
    expect(popups(container)).toHaveLength(1);
    expect((popups(container)[0] as HTMLElement).style.display).toBe('');
  });

  it('shows step ids as text', () => {
    const { renderer, container, render } = setup();
    const id = '<img src=x onerror="alert(1)">';
    renderer.updateLabel(id, { x: 0, y: 0 }, options());
    renderer.showPopup(id);
    render();

    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('.circuit-label-designator')!.textContent).toBe(id);
    expect(container.querySelector('.circuit-popup-designator')!.textContent).toBe(id);
  });

  it('stops listening to page clicks once disposed', () => {
    const added = jest.spyOn(document, 'addEventListener');
    const { renderer } = setup();
    const clickHandler = added.mock.calls.find(([type]) => type === 'click')?.[1];
    const removed = jest.spyOn(document, 'removeEventListener');

    renderer.dispose();

    expect(clickHandler).toBeDefined();
    expect(removed).toHaveBeenCalledWith('click', clickHandler);
  });
});
