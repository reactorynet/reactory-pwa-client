import React from 'react';
import { render } from '@testing-library/react';

// A stand-in for xterm's Terminal that reproduces the failure: `open()` queues a
// timer that reads the renderer, and `dispose()` clears it, so disposing before
// that timer runs throws the same "reading 'dimensions'" error the real one does.
const instances: FakeTerminal[] = [];
class FakeTerminal {
  cols = 80;
  rows = 24;
  disposed = false;
  timerErrors: Error[] = [];
  private renderer: { dimensions: object } | undefined = { dimensions: {} };

  constructor() {
    instances.push(this);
  }

  loadAddon(): void {}

  open(): void {
    setTimeout(() => {
      try {
        if (!this.renderer) throw new TypeError("Cannot read properties of undefined (reading 'dimensions')");
        void this.renderer.dimensions;
      } catch (error) {
        this.timerErrors.push(error as Error);
      }
    });
  }

  onData(): { dispose: () => void } {
    return { dispose: () => undefined };
  }

  write(): void {}

  dispose(): void {
    this.disposed = true;
    this.renderer = undefined;
  }
}

jest.mock('@xterm/xterm', () => ({ Terminal: jest.fn().mockImplementation(() => new FakeTerminal()) }));
jest.mock('@xterm/addon-fit', () => ({ FitAddon: jest.fn().mockImplementation(() => ({ fit: jest.fn() })) }));

// eslint-disable-next-line import/first
import ShellTerminal from '../ShellTerminal';

class NoopResizeObserver {
  observe(): void {}
  disconnect(): void {}
}

describe('ShellTerminal', () => {
  beforeEach(() => {
    instances.length = 0;
    jest.useFakeTimers();
    (global as unknown as { ResizeObserver: unknown }).ResizeObserver = NoopResizeObserver;
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('lets the scroll-area sync queued by open() run before the terminal is disposed', () => {
    const { unmount } = render(<ShellTerminal shellSessionId="s1" subscribe={() => () => undefined} />);

    // Unmount in the same task as the mount, as StrictMode's double mount does.
    unmount();
    const [term] = instances;
    expect(term.disposed).toBe(false);

    jest.runAllTimers();

    expect(term.timerErrors).toEqual([]);
    expect(term.disposed).toBe(true);
  });
});
