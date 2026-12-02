import { act, renderHook } from '@testing-library/react';
import Reactory from '@reactorynet/reactory-core';
import useSSE from '../hooks/useSSE';
import { createMockReactorySDK } from '../../../reactory/form-engine/testing/mockReactorySDK';

class Source {
  static instances: Source[] = [];
  readyState = 1;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: (() => void) | null = null;
  onopen: (() => void) | null = null;
  listeners: Record<string, Array<(event: MessageEvent) => void>> = {};
  constructor(public url: string) { Source.instances.push(this); }
  close() { this.readyState = 2; }
  addEventListener(type: string, cb: (event: MessageEvent) => void) {
    (this.listeners[type] ||= []).push(cb);
  }
  emit(type: string, conversationId: string, data: unknown = {}, lastEventId = '') {
    const event = { lastEventId, data: JSON.stringify({ type, conversationId, sessionId: conversationId, data }) } as MessageEvent;
    for (const cb of this.listeners[type] || []) cb(event);
  }
}
const reactory = Object.assign(createMockReactorySDK(), {
  debug: jest.fn(), error: jest.fn(),
}) as unknown as Reactory.Client.ReactorySDK;
const opts = (id: string) => ({ endpoint: `http://localhost/stream/${id}`, sessionId: id });
const latest = () => Source.instances[Source.instances.length - 1];
const originalSource = global.EventSource;
beforeEach(() => {
  jest.useFakeTimers();
  Source.instances = [];
  global.EventSource = Source as unknown as typeof EventSource;
});
afterEach(() => { jest.useRealTimers(); global.EventSource = originalSource; });

it('does not deliver a replaced source into the latest callback, even for the same conversation', () => {
  const old = jest.fn(), next = jest.fn();
  const { result, rerender } = renderHook(({ onToken }) => useSSE({ reactory, onToken }), { initialProps: { onToken: old } });
  act(() => result.current.connect(opts('a')));
  const sourceA = latest();
  rerender({ onToken: next });
  act(() => result.current.connect(opts('a')));
  act(() => sourceA.emit('token', 'a', { delta: 'stale' }));
  expect(next).not.toHaveBeenCalled();
  act(() => latest().emit('token', 'a', { delta: 'current' }));
  expect(next).toHaveBeenCalledTimes(1);
});

it('does not let a stale error close the replacement source or schedule retries', () => {
  const onReconnecting = jest.fn();
  const { result } = renderHook(() => useSSE({ reactory, onReconnecting }));
  act(() => result.current.connect(opts('a')));
  const sourceA = latest();
  act(() => result.current.connect(opts('b')));
  act(() => sourceA.onerror?.());
  expect(latest().readyState).toBe(1);
  expect(onReconnecting).not.toHaveBeenCalled();
});

it('discards the old drip queue when connect replaces a stream directly', () => {
  const onToken = jest.fn();
  const { result } = renderHook(() => useSSE({ reactory, onToken }));
  act(() => result.current.connect(opts('a')));
  act(() => latest().emit('token', 'a', { content: 'old words '.repeat(120) }));
  onToken.mockClear();
  act(() => result.current.connect(opts('b')));
  act(() => jest.advanceTimersByTime(200));
  expect(onToken).not.toHaveBeenCalled();
});

it('ignores all stale data, open, error and recovery callbacks after disconnect', () => {
  const onMessage = jest.fn(), onHeartbeat = jest.fn(), onResync = jest.fn(), onConnectionOpened = jest.fn();
  const { result } = renderHook(() => useSSE({ reactory, onMessage, onHeartbeat, onResync }));
  act(() => result.current.connect({ ...opts('a'), onConnectionOpened }));
  const sourceA = latest();
  act(() => result.current.disconnect());
  act(() => {
    sourceA.emit('complete', 'a', { content: 'stale' });
    sourceA.emit('heartbeat', 'a');
    sourceA.emit('resync', 'a');
    sourceA.onopen?.();
    sourceA.onerror?.();
    jest.advanceTimersByTime(31_000);
  });
  expect(onMessage).not.toHaveBeenCalled();
  expect(onHeartbeat).not.toHaveBeenCalled();
  expect(onResync).not.toHaveBeenCalled();
  expect(onConnectionOpened).not.toHaveBeenCalled();
  expect(Source.instances).toHaveLength(1);
});

it.each(['start', 'token', 'reasoning', 'tool_call', 'complete', 'error', 'shell', 'awaiting_client_tool', 'resync'])(
  'rejects a foreign %s envelope before notifying activity or changing state', (type) => {
    const onStreamActivity = jest.fn(), onMessage = jest.fn(), onError = jest.fn(), onResync = jest.fn();
    const { result } = renderHook(() => useSSE({ reactory, onStreamActivity, onMessage, onError, onResync }));
    act(() => result.current.connect(opts('b')));
    act(() => latest().emit(type, 'a', { delta: 'foreign' }));
    expect(onStreamActivity).not.toHaveBeenCalled();
    expect(onMessage).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
    expect(onResync).not.toHaveBeenCalled();
    expect(result.current.isStreaming).toBe(false);
  },
);

it('fences a still-open source as soon as the host switches conversation', () => {
  const onToken = jest.fn(), onHeartbeat = jest.fn();
  const { result, rerender } = renderHook(({ conversationId }) => useSSE({ reactory, conversationId, onToken, onHeartbeat }), {
    initialProps: { conversationId: 'a' },
  });
  act(() => result.current.connect(opts('a')));
  rerender({ conversationId: 'b' });
  act(() => { latest().emit('token', 'a', { delta: 'stale' }); latest().onopen?.(); });
  expect(onToken).not.toHaveBeenCalled();
  expect(onHeartbeat).not.toHaveBeenCalled();
});

it('keeps simultaneous hook instances isolated', () => {
  const a = jest.fn(), b = jest.fn();
  const { result } = renderHook(() => ({ a: useSSE({ reactory, onToken: a }), b: useSSE({ reactory, onToken: b }) }));
  act(() => { result.current.a.connect(opts('a')); result.current.b.connect(opts('b')); });
  act(() => { Source.instances[0].emit('token', 'a', { delta: 'A' }); Source.instances[1].emit('token', 'b', { delta: 'B' }); });
  expect(a).toHaveBeenCalledTimes(1);
  expect(b).toHaveBeenCalledTimes(1);
  expect(a.mock.calls[0][0].conversationId).toBe('a');
  expect(b.mock.calls[0][0].conversationId).toBe('b');
});

it('fails closed on unlabelled content frames', () => {
  const onToken = jest.fn(), onStreamActivity = jest.fn();
  const { result } = renderHook(() => useSSE({ reactory, onToken, onStreamActivity }));
  act(() => result.current.connect(opts('a')));
  act(() => latest().onmessage?.({ data: JSON.stringify({ type: 'token', data: { delta: 'unowned' } }) } as MessageEvent));
  expect(onToken).not.toHaveBeenCalled();
  expect(onStreamActivity).not.toHaveBeenCalled();
});

it('fences the pre-reconnect source after a replacement is opened', () => {
  const onToken = jest.fn(), onReconnected = jest.fn();
  const { result } = renderHook(() => useSSE({ reactory, onToken, onReconnected }));
  act(() => result.current.connect(opts('a')));
  const first = latest();
  act(() => first.onerror?.());
  act(() => jest.advanceTimersByTime(2_000));
  const replacement = latest();
  expect(replacement).not.toBe(first);
  act(() => { first.emit('token', 'a', { delta: 'old' }); first.onopen?.(); first.onerror?.(); });
  expect(onToken).not.toHaveBeenCalled();
  expect(replacement.readyState).toBe(1);
  act(() => { replacement.onopen?.(); replacement.emit('token', 'a', { delta: 'new' }); });
  expect(onReconnected).toHaveBeenCalledTimes(1);
  expect(onToken).toHaveBeenCalledTimes(1);
});

it('keeps monitoring a wire-observed turn when the UI busy flag becomes false', () => {
  const { result, rerender } = renderHook(({ turnActive }) => useSSE({ reactory, turnActive, livenessTimeoutMs: 1_000 }), {
    initialProps: { turnActive: true },
  });
  act(() => result.current.connect(opts('a')));
  act(() => { latest().onopen?.(); latest().emit('tool_call', 'a', { name: 'shell', id: 'shell-1' }); });
  rerender({ turnActive: false });
  act(() => jest.advanceTimersByTime(3_000));
  expect(Source.instances.length).toBeGreaterThan(1);
});

it('does not recycle a truly idle conversation that never observed a turn', () => {
  const { result } = renderHook(() => useSSE({ reactory, turnActive: false, livenessTimeoutMs: 1_000 }));
  act(() => result.current.connect(opts('a')));
  act(() => latest().onopen?.());
  act(() => jest.advanceTimersByTime(20_000));
  expect(Source.instances).toHaveLength(1);
});

it('reactivates recovery after a new start follows an earlier complete on the same stream', () => {
  const { result } = renderHook(() => useSSE({ reactory, turnActive: false, livenessTimeoutMs: 1_000 }));
  act(() => result.current.connect(opts('a')));
  act(() => latest().emit('complete', 'a', { content: 'previous answer' }));
  act(() => latest().emit('start', 'a'));
  act(() => latest().onerror?.());
  act(() => jest.advanceTimersByTime(2_000));
  expect(Source.instances).toHaveLength(2);
});

it('keeps a quiet long shell turn connected while heartbeats continue', () => {
  const onReconnecting = jest.fn();
  const { result } = renderHook(() => useSSE({ reactory, turnActive: false, livenessTimeoutMs: 1_000, onReconnecting }));
  act(() => result.current.connect(opts('a')));
  act(() => latest().emit('tool_call', 'a', { name: 'shell', id: 'shell-1' }));
  for (let i = 0; i < 120; i++) {
    act(() => { jest.advanceTimersByTime(500); latest().emit('heartbeat', 'a'); });
  }
  expect(onReconnecting).not.toHaveBeenCalled();
  expect(Source.instances).toHaveLength(1);
  act(() => jest.advanceTimersByTime(3_000));
  expect(Source.instances.length).toBeGreaterThan(1);
});

it('resumes from the last accepted SSE id and does not advance it for foreign events', () => {
  const { result } = renderHook(() => useSSE({ reactory, turnActive: true }));
  act(() => result.current.connect(opts('a')));
  act(() => {
    latest().emit('token', 'a', { delta: 'accepted' }, 'cursor:42');
    latest().emit('token', 'b', { delta: 'foreign' }, 'foreign:999');
    latest().emit('heartbeat', 'a');
    latest().onerror?.();
  });
  act(() => jest.advanceTimersByTime(2_000));
  expect(new URL(latest().url).searchParams.get('last-event-id')).toBe('cursor:42');
  act(() => result.current.connect(opts('b')));
  expect(new URL(latest().url).searchParams.has('last-event-id')).toBe(false);
  act(() => latest().onerror?.());
  act(() => jest.advanceTimersByTime(2_000));
  expect(new URL(latest().url).searchParams.has('last-event-id')).toBe(false);
});

it('recovers a connection stuck before the open callback while a turn is active', () => {
  const { result } = renderHook(() => useSSE({ reactory, turnActive: true, livenessTimeoutMs: 1_000 }));
  act(() => result.current.connect(opts('a')));
  act(() => jest.advanceTimersByTime(3_000));
  expect(Source.instances.length).toBeGreaterThan(1);
});

it('stops monitoring on authoritative settlement but permits the next turn to reactivate it', () => {
  const { result } = renderHook(() => useSSE({ reactory, turnActive: false, livenessTimeoutMs: 1_000 }));
  act(() => result.current.connect(opts('a')));
  act(() => latest().emit('start', 'a'));
  act(() => result.current.markTurnSettled());
  act(() => jest.advanceTimersByTime(10_000));
  expect(Source.instances).toHaveLength(1);
  act(() => latest().emit('start', 'a'));
  act(() => jest.advanceTimersByTime(3_000));
  expect(Source.instances.length).toBeGreaterThan(1);
});
