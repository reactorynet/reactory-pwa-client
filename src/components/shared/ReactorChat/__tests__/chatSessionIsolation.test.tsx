import { renderHook, act } from '@testing-library/react';
import { ToolApprovalMode } from '../types';
import useGraph from '../hooks/graphql/useGraph';
import useChatFactory from '../hooks/useChatFactory';
import { createMockReactorySDK } from '../../../reactory/form-engine/testing/mockReactorySDK';
jest.mock('../hooks/useMacros', () => ({
  __esModule: true,
  default: () => ({
    getMacroById: jest.fn(),
    executeMacro: jest.fn(),
    parseMacro: jest.fn(),
    macros: [],
    findMacroByAlias: () => null,
    findMacroByName: () => null,
  }),
}));

jest.mock('../hooks/graphql/useGraph', () => ({
  __esModule: true,
  default: jest.fn(),
}));

class FakeEventSource {
  static instances: FakeEventSource[] = [];
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSED = 2;

  url: string;
  readyState = FakeEventSource.CONNECTING;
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

  /** The browser fired `open`; the transport is live. */
  open() {
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
  }

  /** A terminal transport failure, exactly as EventSource reports it. */
  fail() {
    this.readyState = FakeEventSource.CLOSED;
    this.onerror?.();
  }

  emit(type: string, owner: string, data: unknown) {
    const event = { data: JSON.stringify({ type, conversationId: owner, sessionId: owner, data }) } as MessageEvent;
    for (const cb of this.listeners[type] || []) cb(event);
  }

}

const useGraphMock = useGraph as unknown as jest.Mock;

const graph = {
  sendMessage: jest.fn(),
  getConversation: jest.fn(),
  listConversations: jest.fn(),
  initializeChat: jest.fn(),
  executeMacro: jest.fn(),
  rateMessage: jest.fn(),
  deleteChatSession: jest.fn(),
  updateChatData: jest.fn(),
  setSystemPrompt: jest.fn(),
};

const reactory = Object.assign(createMockReactorySDK(), {
  getUser: () => ({ loggedIn: { id: 'user-1', roles: ['USER'], user: { id: 'user-1' } } }),
  utils: { uuid: () => `uuid-${Math.random()}` },
  graphqlMutation: jest.fn().mockResolvedValue({}),
  graphqlQuery: jest.fn().mockResolvedValue({ data: { ReactorPendingClientToolCalls: [] } }),
  debug: jest.fn(), info: jest.fn(), warning: jest.fn(), error: jest.fn(),
  isDevelopmentMode: () => false,
  amq: { $pub: { def: jest.fn() } },
});

const sessionLogger = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };

const persona = { id: 'persona-1', name: 'Reactor', tools: [], macros: [] };

const chatState = () => ({
  id: 'sess-1',
  persona,
  history: [
    {
      id: 'm1',
      role: 'assistant',
      content: 'Working…',
      timestamp: new Date('2026-11-07T09:00:00.000Z'),
      sessionId: 'sess-1',
    },
  ],
  macros: [],
  tools: [],
  toolApprovalMode: ToolApprovalMode.AUTO,
});

const initiateSse = () => ({
  __typename: 'ReactorInitiateSSE',
  sessionId: 'sess-1',
  endpoint: 'http://localhost:4000/reactor-chat/streaming/sse/s1',
  token: 't',
  headers: {},
});

/** A STABLE options object: an identity change re-runs effects inside the hook. */
const renderChat = (overrides: Record<string, unknown> = {}) => {
  const options = {
    reactory,
    persona,
    protocol: 'sse' as const,
    existingSession: { chatState: chatState(), isInitialized: true },
    sessionLogger,
    ...overrides,
  };
  return renderHook(() => useChatFactory(options as unknown as Parameters<typeof useChatFactory>[0]));
};

const latest = (): FakeEventSource => FakeEventSource.instances[FakeEventSource.instances.length - 1];

const flush = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
  });
};

const originalSource = global.EventSource;
beforeEach(() => {
  global.EventSource = FakeEventSource as unknown as typeof EventSource;
  FakeEventSource.instances = [];
  useGraphMock.mockReturnValue(graph);
  jest.clearAllMocks();
  graph.sendMessage.mockImplementation(async ({chatSessionId}: {chatSessionId: string}) => ({ ...initiateSse(), sessionId: chatSessionId }));
  graph.getConversation.mockImplementation(async (id: string) => ({ id, history: [{ id: 'reply', role: 'assistant', content: 'B', sessionId: id }], processing: false }));
  graph.listConversations.mockResolvedValue([]);
  graph.initializeChat.mockResolvedValue('sess-1');
  graph.deleteChatSession.mockResolvedValue(true);
  jest.spyOn(document, 'hasFocus').mockReturnValue(true);
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-11-07T10:00:00.000Z'));
});

afterEach(() => {
  global.EventSource = originalSource;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

it('drops buffered tokens and reasoning on navigation, including before the new fetch resolves', async () => {
  const { result } = renderChat();
  await flush();
  const sourceA = latest();
  act(() => {
    sourceA.emit('token', 'sess-1', { delta: 'FOREIGN' });
    sourceA.emit('reasoning', 'sess-1', { delta: 'FOREIGN-THINKING' });
  });
  const incoming = deferred<unknown>();
  graph.getConversation.mockReturnValueOnce(incoming.promise);
  let loading!: Promise<void>;
  act(() => { loading = result.current.loadChat('sess-2'); });
  act(() => jest.advanceTimersByTime(60));
  await act(async () => { incoming.resolve({ id: 'sess-2', history: [{ id: 'b', role: 'assistant', content: 'B' }] }); await loading; });
  act(() => jest.advanceTimersByTime(60));
  expect(result.current.chatState.id).toBe('sess-2');
  expect(JSON.stringify(result.current.chatState.history)).not.toContain('FOREIGN');
  act(() => latest().emit('token', 'sess-2', { delta: '-current' }));
  act(() => jest.advanceTimersByTime(60));
  expect(result.current.chatState.history[0].content).toBe('B-current');
});

it('never adopts an out-of-order conversation load or clears the newer loading state', async () => {
  const { result } = renderChat();
  await flush();
  const b = deferred<unknown>(), c = deferred<unknown>();
  graph.getConversation.mockReturnValueOnce(b.promise).mockReturnValueOnce(c.promise);
  let loadB!: Promise<void>, loadC!: Promise<void>;
  act(() => { loadB = result.current.loadChat('b'); loadC = result.current.loadChat('c'); });
  await act(async () => { b.resolve({ id: 'b', history: [] }); await loadB; });
  expect(result.current.chatLoading).toBe(true);
  await act(async () => { c.resolve({ id: 'c', history: [] }); await loadC; });
  expect(result.current.chatState.id).toBe('c');
  expect(graph.sendMessage.mock.calls.some(([input]) => input.chatSessionId === 'b')).toBe(false);
});

it('does not let a late SSE handshake disconnect the selected chat', async () => {
  const { result } = renderChat();
  await flush();
  const pending = deferred<unknown>();
  graph.sendMessage.mockReturnValueOnce(pending.promise);
  await act(async () => { await result.current.loadChat('b'); });
  await act(async () => { await result.current.loadChat('c'); });
  await flush();
  const sourceC = latest(), count = FakeEventSource.instances.length;
  await act(async () => { pending.resolve({ ...initiateSse(), sessionId: 'b' }); });
  expect(FakeEventSource.instances).toHaveLength(count);
  expect(sourceC.readyState).not.toBe(FakeEventSource.CLOSED);
  expect(result.current.chatState.id).toBe('c');
});

it('fences an older load of the same id after an A-B-A navigation', async () => {
  const { result } = renderChat();
  await flush();
  const oldA = deferred<unknown>();
  graph.getConversation.mockReturnValueOnce(oldA.promise);
  let oldLoad!: Promise<void>;
  act(() => { oldLoad = result.current.loadChat('a'); });
  await act(async () => { await result.current.loadChat('b'); });
  await act(async () => { await result.current.loadChat('a'); });
  await act(async () => { oldA.resolve({ id: 'a', history: [{ content: 'STALE', role: 'assistant' }] }); await oldLoad; });
  expect(result.current.chatState.id).toBe('a');
  expect(JSON.stringify(result.current.chatState.history)).not.toContain('STALE');
});

it('drops an old send response after navigation instead of replacing the new transport', async () => {
  const { result } = renderChat();
  await flush();
  const response = deferred<unknown>();
  graph.sendMessage.mockReturnValueOnce(response.promise);
  let sending!: Promise<void>;
  act(() => { sending = result.current.sendMessage('hello', 'sess-1'); });
  await act(async () => { await result.current.loadChat('b'); });
  await flush();
  const count = FakeEventSource.instances.length;
  await act(async () => { response.resolve(initiateSse()); await sending; });
  expect(FakeEventSource.instances).toHaveLength(count);
  expect(result.current.chatState.id).toBe('b');
});

it('does not reconnect a restored session after the user leaves it', async () => {
  const handshake = deferred<unknown>();
  graph.sendMessage.mockReturnValueOnce(handshake.promise);
  const { result } = renderChat();
  await flush();
  await act(async () => { await result.current.loadChat('b'); });
  await flush();
  const count = FakeEventSource.instances.length;
  await act(async () => { handshake.resolve(initiateSse()); });
  expect(FakeEventSource.instances).toHaveLength(count);
  expect(result.current.chatState.id).toBe('b');
});

it('does not reopen an SSE connection after unmount', async () => {
  const handshake = deferred<unknown>();
  graph.sendMessage.mockReturnValueOnce(handshake.promise);
  const { unmount } = renderChat();
  await flush();
  unmount();
  await act(async () => { handshake.resolve(initiateSse()); });
  expect(FakeEventSource.instances).toHaveLength(0);
});

it('does not adopt a new-chat response that arrives after navigation elsewhere', async () => {
  const creation = deferred<unknown>();
  const startChatSession = jest.fn().mockReturnValue(creation.promise);
  useGraphMock.mockReturnValue({ ...graph, startChatSession });
  const { result } = renderChat();
  await flush();
  let creating!: Promise<string | null>;
  act(() => { creating = result.current.newChat(); });
  await act(async () => { await result.current.loadChat('b'); });
  await act(async () => { creation.resolve({ ...initiateSse(), sessionId: 'new' }); await creating; });
  expect(result.current.chatState.id).toBe('b');
});

it('adopts a newly created SSE chat and accepts its first tokens', async () => {
  useGraphMock.mockReturnValue({ ...graph, startChatSession: jest.fn().mockResolvedValue({ ...initiateSse(), sessionId: 'new' }) });
  const { result } = renderChat();
  await flush();
  await act(async () => { await result.current.newChat(); });
  expect(result.current.chatState.id).toBe('new');
  act(() => latest().emit('token', 'new', { delta: 'first answer' }));
  act(() => jest.advanceTimersByTime(60));
  expect(JSON.stringify(result.current.chatState.history)).toContain('first answer');
});

it('keeps the turn busy after an SSE send handshake returns and recovers a silent shell', async () => {
  const { result } = renderChat({ sseLivenessTimeoutMs: 1_000 });
  await flush();
  await act(async () => { await result.current.sendMessage('run a long shell task', 'sess-1'); });
  expect(result.current.agentBusy).toBe(true);
  const first = latest();
  act(() => first.emit('tool_call', 'sess-1', { name: 'shell', id: 'shell-1', arguments: {}, isComplete: false }));
  act(() => first.open());
  const count = FakeEventSource.instances.length;
  act(() => jest.advanceTimersByTime(3_000));
  expect(FakeEventSource.instances.length).toBeGreaterThan(count);
});

it('preserves busy state when loading a conversation with a long-running server turn', async () => {
  const { result } = renderChat();
  await flush();
  graph.getConversation.mockResolvedValueOnce({ id: 'running', history: [], processing: true });
  await act(async () => { await result.current.loadChat('running'); });
  expect(result.current.agentBusy).toBe(true);
});

it('refreshes missed final responses during a quiet shell turn even if heartbeats still arrive', async () => {
  const { result } = renderChat();
  await flush();
  await act(async () => { await result.current.sendMessage('run a long shell task', 'sess-1'); });
  act(() => latest().emit('tool_call', 'sess-1', { name: 'shell', id: 'shell-1', arguments: {}, isComplete: false }));
  graph.getConversation.mockResolvedValue({
    id: 'sess-1', processing: false,
    history: [
      { id: 'user-1', role: 'user', content: 'run a long shell task', timestamp: new Date() },
      { id: 'final-1', role: 'assistant', content: 'Shell finished successfully', timestamp: new Date() },
    ],
  });
  for (let i = 0; i < 6; i++) {
    await act(async () => { jest.advanceTimersByTime(25_000); latest().emit('heartbeat', 'sess-1', {}); });
  }
  expect(graph.getConversation).toHaveBeenCalledWith('sess-1');
  expect(JSON.stringify(result.current.chatState.history)).toContain('Shell finished successfully');
  expect(result.current.agentBusy).toBe(false);
});

it('does not clear busy after handing a tool continuation over to SSE', async () => {
  const continueToolExecution = jest.fn().mockResolvedValue(initiateSse());
  useGraphMock.mockReturnValue({ ...graph, continueToolExecution });
  const { result } = renderChat();
  await flush();
  await act(async () => { await result.current.continueToolExecution(); });
  expect(result.current.agentBusy).toBe(true);
});

it('cannot merge an outgoing reconcile after A-B-A navigation', async () => {
  const { result } = renderChat();
  await flush();
  await act(async () => { await result.current.sendMessage('long task', 'sess-1'); });
  const oldReconcile = deferred<unknown>();
  graph.getConversation.mockReturnValueOnce(oldReconcile.promise);
  await act(async () => { jest.advanceTimersByTime(120_000); });
  await act(async () => { await result.current.loadChat('b'); });
  await act(async () => { await result.current.loadChat('sess-1'); });
  await act(async () => {
    oldReconcile.resolve({ id: 'sess-1', history: [{ id: 'stale-answer', role: 'assistant', content: 'STALE-RECONCILE' }] });
  });
  expect(JSON.stringify(result.current.chatState.history)).not.toContain('STALE-RECONCILE');
});
