import * as THREE from 'three';
import { CircuitLabelRenderer, CircuitLabelOptions } from '../CircuitLabelRenderer';

// Stands in for three's CSS2DRenderer (shipped as untransformed ESM): it positions
// each object through its element's transform, appends it, and drops the element
// when the object leaves the scene, which is all the label renderer relies on.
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
    setSize() {}
    render(scene: THREE.Scene) {
      scene.traverse((object: THREE.Object3D & { isCSS2DObject?: boolean; element?: HTMLElement }) => {
        if (!object.isCSS2DObject || !object.element) return;
        object.element.style.display = object.visible ? '' : 'none';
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

function setup() {
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera();
  const container = document.createElement('div');
  document.body.appendChild(container);
  const onChange = jest.fn();
  const renderer = new CircuitLabelRenderer({ onChange });
  renderer.initialize(scene, container, camera);
  renderers.push(renderer);
  const render = () => renderer.render(camera);
  return { renderer, scene, container, onChange, render };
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

  it('leaves labels in place while the view moves and asks for a frame when it stops', () => {
    const { renderer, container, onChange, render } = setup();
    renderer.updateLabel('a', { x: 200, y: 100 }, options());
    render();
    const label = labelElement(container, 'a');
    const before = label.style.transform;

    renderer.setInteracting(true);
    renderer.updateLabel('a', { x: 600, y: 400 }, options());
    render();
    expect(label.style.transform).toBe(before);

    onChange.mockClear();
    renderer.setInteracting(false);
    expect(onChange).toHaveBeenCalled();
    render();
    expect(label.style.transform).not.toBe(before);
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
