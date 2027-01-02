import { renderHook, act } from '@testing-library/react';
import useSSE, { StreamingEventType } from '../hooks/useSSE';

/**
 * Minimal EventSource stand-in, matching the one used by the awaiting-client-tool
 * and reconnect suites.
 */
class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;

  url: string;
  readyState = FakeEventSource.OPEN;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onopen: (() => void) | null = null;
  private listeners: Record<string, Array<(event: MessageEvent) => void>> = {};

  constructor(url: string) {
    this.url = url;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type: string, cb: (event: MessageEvent) => void) {
    (this.listeners[type] = this.listeners[type] || []).push(cb);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  open() {
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
  }

  emit(type: string, data: unknown) {
    const payload = JSON.stringify({ type, sessionId: 's1', conversationId: 's1', data });
    (this.listeners[type] || []).forEach((cb) => cb({ data: payload } as MessageEvent));
  }

  /** Emit a fully-formed frame (used to test session fencing). */
  emitRaw(frame: unknown) {
    const payload = JSON.stringify(frame);
    (this.listeners['message'] || []).forEach((cb) => cb({ data: payload } as MessageEvent));
    (this.listeners[String((frame as any)?.type)] || []).forEach((cb) => cb({ data: payload } as MessageEvent));
  }
}

const reactory: any = {
  debug: jest.fn(),
  log: jest.fn(),
  error: jest.fn(),
};

const connectOpts = {
  endpoint: 'http://localhost:4000/reactor-chat/streaming/sse/s1',
  sessionId: 's1',
};

const latest = (): FakeEventSource => FakeEventSource.instances[FakeEventSource.instances.length - 1];

/** The payload the server ticket (3523352939) sends on package success. */
const programmePayload = (overrides: Record<string, any> = {}) => ({
  programmeId: 'prog-1',
  programmeName: 'Git UI programme',
  packageId: 'WP-10',
  packageTitle: 'Client git UI',
  state: 'succeeded',
  prUrl: 'https://github.com/reactorynet/reactory-pwa-client/pull/200',
  mergedSha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
  programmeState: 'active',
  at: '2027-01-02T04:00:00.000Z',
  ...overrides,
});

/**
 * The programme `notification` event is OUT OF BAND: the reconciler emits it long
 * after the turn that launched the programme ended. The SSE handler must hand it
 * to the chat without treating it as content — no streaming state, no drip queue,
 * no completion — because doing any of that would corrupt a live turn.
 */
describe('SSE programme notification', () => {
  beforeEach(() => {
    (global as any).EventSource = FakeEventSource;
    FakeEventSource.instances = [];
    jest.useFakeTimers();
    reactory.debug.mockClear();
    reactory.log.mockClear();
    reactory.error.mockClear();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const connect = (opts: Record<string, any>) => {
    const hook = renderHook(() => useSSE({ reactory, ...opts }));
    act(() => {
      hook.result.current.connect(connectOpts);
    });
    act(() => {
      latest().open();
    });
    return hook;
  };

  it('calls the registered callback with the payload and does not start streaming', () => {
    const onNotification = jest.fn();
    const onToken = jest.fn();
    const onMessage = jest.fn();
    const onStreamActivity = jest.fn();
    const { result } = connect({ onNotification, onToken, onMessage, onStreamActivity });

    act(() => {
      latest().emit(StreamingEventType.NOTIFICATION, programmePayload());
    });

    expect(onNotification).toHaveBeenCalledTimes(1);
    expect(onNotification.mock.calls[0][0]).toMatchObject({
      type: 'notification',
      data: {
        programmeId: 'prog-1',
        programmeName: 'Git UI programme',
        packageId: 'WP-10',
        packageTitle: 'Client git UI',
        state: 'succeeded',
      },
    });

    // Not content: no streaming state, no token, no completion, not "activity".
    expect(result.current.isStreaming).toBe(false);
    expect(onToken).not.toHaveBeenCalled();
    expect(onMessage).not.toHaveBeenCalled();
    expect(onStreamActivity).not.toHaveBeenCalled();
  });

  it('leaves a turn that is already streaming exactly as it found it', () => {
    const onNotification = jest.fn();
    const onToken = jest.fn();
    const onMessage = jest.fn();
    const { result } = connect({ onNotification, onToken, onMessage });

    act(() => {
      latest().emit('token', { content: 'Working', delta: 'Working' });
    });
    expect(result.current.isStreaming).toBe(true);
    expect(onToken).toHaveBeenCalledTimes(1);

    act(() => {
      latest().emit(StreamingEventType.NOTIFICATION, programmePayload());
    });

    // The notification did not close the stream, did not drip content into it and
    // did not claim a completion.
    expect(result.current.isStreaming).toBe(true);
    expect(onToken).toHaveBeenCalledTimes(1);
    expect(onMessage).not.toHaveBeenCalled();
    expect(onNotification).toHaveBeenCalledTimes(1);
  });

  it('is not an unknown event when no callback is wired', () => {
    const onError = jest.fn();
    connect({ onError });

    act(() => {
      latest().emit(StreamingEventType.NOTIFICATION, programmePayload());
    });

    expect(onError).not.toHaveBeenCalled();
    expect(reactory.debug).not.toHaveBeenCalledWith('useSSE: unknown event', 'notification');
  });

  it('ignores a notification addressed to another session', () => {
    const onNotification = jest.fn();
    connect({ onNotification });

    act(() => {
      latest().emitRaw({
        type: StreamingEventType.NOTIFICATION,
        sessionId: 'someone-else',
        conversationId: '',
        data: programmePayload(),
      });
    });

    expect(onNotification).not.toHaveBeenCalled();
  });
});
