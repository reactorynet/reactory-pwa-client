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
  startChatSession: jest.fn(),
  setChatModelProvider: jest.fn(),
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


it('single-flights empty conversation creation with Send', async () => {
  const pending = deferred<any>();
  graph.startChatSession.mockReturnValue(pending.promise);
  const { result } = renderChat({ existingSession: undefined, protocol: 'graphql' });
  let create!: Promise<string | null>, send!: Promise<any>;
  act(() => { create = result.current.ensureThinkingSession(); send = result.current.sendMessage('Hello', ''); });
  await flush();
  expect(graph.startChatSession).toHaveBeenCalledTimes(1);
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'created' }); await Promise.all([create, send]); });
  expect(result.current.chatState.id).toBe('created');
  expect(result.current.isInitialized).toBe(true);
});

it('does not initialize an abandoned creation after navigation', async () => {
  const pending = deferred<any>();
  graph.startChatSession.mockReturnValue(pending.promise);
  const { result } = renderChat({ existingSession: undefined, protocol: 'graphql' });
  let create!: Promise<string | null>;
  act(() => { create = result.current.ensureThinkingSession(); });
  await flush();
  await act(async () => { await result.current.loadChat('other'); });
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'abandoned' }); await create; });
  expect(result.current.chatState.id).toBe('other');
  expect(await create).toBeNull();
});

it('keeps the confirmed model and blocks Send while persistence is unresolved', async () => {
  const pending = deferred<any>();
  graph.setChatModelProvider.mockReturnValue(pending.promise);
  const { result } = renderChat({ protocol: 'graphql' });
  act(() => { result.current.setModelOverride({ modelId: 'next', providerId: 'p' }); });
  expect(result.current.modelOverride).toBeNull();
  expect(result.current.busy).toBe(true);
  expect(result.current.agentBusy).toBe(false);
  await act(async () => { await result.current.sendMessage('Hello', 'sess-1'); });
  expect(graph.sendMessage).not.toHaveBeenCalled();
  await act(async () => { pending.resolve({ __typename: 'ReactorErrorResponse', message: 'Denied' }); });
  expect(result.current.modelOverride).toBeNull();
  expect(result.current.busy).toBe(false);
});

it.each(['graphql', 'sse'])('creates once in %s mode, blocks model selection, and releases busy', async protocol => {
  const pending = deferred<any>();
  graph.startChatSession.mockReturnValue(pending.promise);
  const { result } = renderChat({ existingSession: undefined, protocol });
  let a!: Promise<any>, b!: Promise<any>;
  act(() => { a = result.current.ensureThinkingSession(); b = result.current.ensureThinkingSession(); });
  expect(result.current.busy).toBe(true);
  expect(result.current.agentBusy).toBe(false);
  act(() => { result.current.setModelOverride({ providerId: 'p', modelId: 'other' }); });
  expect(result.current.modelOverride).toBeNull();
  await flush();
  expect(graph.startChatSession).toHaveBeenCalledTimes(1);
  await act(async () => { pending.resolve(protocol === 'sse' ? initiateSse() : { __typename: 'ReactorChatState', id: 'sess-1' }); await Promise.all([a, b]); });
  expect(await a).toBe('sess-1'); expect(await b).toBe('sess-1');
  expect(result.current.busy).toBe(false); expect(result.current.isInitialized).toBe(true);
  await act(async () => { expect(await result.current.ensureThinkingSession()).toBe('sess-1'); });
  expect(graph.startChatSession).toHaveBeenCalledTimes(1);
});

it('leaves an abandoned creation uninitialized while navigation is still loading', async () => {
  const pending = deferred<any>(), load = deferred<any>();
  graph.startChatSession.mockReturnValue(pending.promise);
  graph.getConversation.mockReturnValue(load.promise);
  const { result } = renderChat({ existingSession: undefined, protocol: 'graphql' });
  let create!: Promise<any>, loading!: Promise<any>;
  act(() => { create = result.current.ensureThinkingSession(); }); await flush();
  act(() => { loading = result.current.loadChat('other'); });
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'abandoned' }); await create; });
  expect(result.current.isInitialized).toBe(false);
  expect(result.current.chatState.id).not.toBe('abandoned');
  await act(async () => { load.resolve({ id: 'other', history: [] }); await loading; });
});

it('does not connect SSE after creation was unmounted', async () => {
  const pending = deferred<any>(); graph.startChatSession.mockReturnValue(pending.promise);
  const { result, unmount } = renderChat({ existingSession: undefined });
  let create!: Promise<any>;
  act(() => { create = result.current.ensureThinkingSession(); }); await flush(); unmount();
  await act(async () => { pending.resolve(initiateSse()); await create; });
  expect(await create).toBeNull(); expect(FakeEventSource.instances).toHaveLength(0);
});

it.each([undefined, { __typename: 'ReactorInitiateSSE' }, { __typename: 'ReactorChatState' }])('allows retry after malformed creation %j', async response => {
  graph.startChatSession.mockResolvedValueOnce(response).mockResolvedValueOnce({ __typename: 'ReactorChatState', id: 'retry' });
  const { result } = renderChat({ existingSession: undefined, protocol: 'graphql' });
  await act(async () => { expect(await result.current.ensureThinkingSession()).toBeNull(); });
  expect(result.current.isInitialized).toBe(false); expect(result.current.busy).toBe(false);
  await act(async () => { expect(await result.current.ensureThinkingSession()).toBe('retry'); });
  expect(result.current.isInitialized).toBe(true);
});

it('newChat(resetModel) supersedes ensureThinkingSession with its own creation intent', async () => {
  const old = deferred<any>(), next = deferred<any>();
  graph.startChatSession.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  const { result } = renderChat({ existingSession: undefined, protocol: 'graphql', contextFromSessionId: 'source' });
  let first!: Promise<any>, second!: Promise<any>;
  await act(async () => { result.current.setModelOverride({ modelId: 'old-model', providerId: 'old-provider' }); });
  act(() => { first = result.current.ensureThinkingSession(); }); await flush();
  act(() => { second = result.current.newChat(); }); await flush();
  expect(graph.startChatSession).toHaveBeenCalledTimes(2);
  expect(graph.startChatSession.mock.calls[0][0]).toMatchObject({ personaId: persona.id, modelId: 'old-model', providerId: 'old-provider', contextFromSessionId: 'source' });
  expect(graph.startChatSession.mock.calls[1][0]).toMatchObject({ personaId: persona.id, contextFromSessionId: undefined });
  expect(graph.startChatSession.mock.calls[1][0].modelId).toBeUndefined();
  expect(graph.startChatSession.mock.calls[1][0].providerId).toBeUndefined();
  await act(async () => { old.resolve({ __typename: 'ReactorChatState', id: 'old' }); await first; });
  expect(result.current.busy).toBe(true);
  expect(result.current.agentBusy).toBe(false); expect(result.current.isInitialized).toBe(false);
  await act(async () => { next.resolve({ __typename: 'ReactorChatState', id: 'new' }); await second; });
  expect(await first).toBeNull(); expect(await second).toBe('new');
  expect(result.current.chatState.id).toBe('new'); expect(result.current.modelOverride).toBeNull();
});

it('makes model writes exclusive, confirms canonical IDs, and rolls back failed reset', async () => {
  const pending = deferred<any>(); graph.setChatModelProvider.mockReturnValueOnce(pending.promise);
  const { result } = renderChat({ protocol: 'graphql', persona: { ...persona, providerId: 'default-p', modelId: 'default-m' } });
  act(() => {
    result.current.setModelOverride({ modelId: 'one', providerId: 'p' });
    result.current.setModelOverride({ modelId: 'two', providerId: 'p' });
  });
  expect(graph.setChatModelProvider).toHaveBeenCalledTimes(1);
  expect(result.current.beginThinkingOperation()).toBeNull();
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'sess-1', modelId: 'one', providerId: 'canonical-p', maxTokens: 1234 }); });
  expect(result.current.modelOverride).toEqual({ modelId: 'one', providerId: 'canonical-p' });
  expect(result.current.chatState.maxTokens).toBe(1234);
  graph.setChatModelProvider.mockRejectedValueOnce(new Error('Reset failed'));
  await act(async () => { result.current.setModelOverride(null); });
  expect(graph.setChatModelProvider).toHaveBeenLastCalledWith('sess-1', 'default-m', 'default-p');
  expect(result.current.chatState.modelId).toBe('one');
  expect(result.current.modelOverride).toEqual({ modelId: 'one', providerId: 'canonical-p' });
  expect(JSON.stringify(result.current.chatState.history)).toContain('Reset failed');
  graph.setChatModelProvider.mockResolvedValueOnce({ __typename: 'ReactorChatState', id: 'sess-1', modelId: 'default-m', providerId: 'default-p' });
  await act(async () => { result.current.setModelOverride(null); });
  expect(result.current.modelOverride).toBeNull(); expect(result.current.chatState.modelId).toBe('default-m');
});

it.each([null, { __typename: 'ReactorChatState', id: 'wrong' }, { __typename: 'ReactorErrorResponse', message: 'Not allowed' }])('rejects unconfirmed model result %j', async response => {
  graph.setChatModelProvider.mockResolvedValueOnce(response);
  const { result } = renderChat({ protocol: 'graphql' });
  await act(async () => { result.current.setModelOverride({ modelId: 'new', providerId: 'p' }); });
  expect(result.current.modelOverride).toBeNull(); expect(result.current.busy).toBe(false);
});

it('ignores old model completion after navigation and does not release a new thinking operation', async () => {
  const pending = deferred<any>(); graph.setChatModelProvider.mockReturnValueOnce(pending.promise);
  const { result } = renderChat({ protocol: 'graphql' });
  act(() => { result.current.setModelOverride({ modelId: 'old', providerId: 'p' }); });
  await act(async () => { await result.current.loadChat('other'); });
  let release!: () => void;
  act(() => { release = result.current.beginThinkingOperation()!; });
  expect(release).toEqual(expect.any(Function));
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'sess-1', modelId: 'old', providerId: 'p' }); });
  expect(result.current.chatState.id).toBe('other'); expect(result.current.chatState.modelId).not.toBe('old');
  expect(result.current.busy).toBe(true);
  expect(result.current.agentBusy).toBe(false);
  await act(async () => { await result.current.sendMessage('blocked', 'other'); });
  expect(graph.sendMessage).not.toHaveBeenCalled();
  act(() => release()); expect(result.current.busy).toBe(false);
});

it('waits for outstanding model persistence before reloading the same session', async () => {
  const pending = deferred<any>(); graph.setChatModelProvider.mockReturnValueOnce(pending.promise);
  const { result } = renderChat({ protocol: 'graphql' });
  act(() => { result.current.setModelOverride({ modelId: 'first', providerId: 'p' }); });
  await act(async () => { await result.current.loadChat('b'); });
  const calls = graph.getConversation.mock.calls.length;
  let reload!: Promise<void>;
  act(() => { reload = result.current.loadChat('sess-1'); });
  expect(result.current.busy).toBe(true);
  expect(result.current.agentBusy).toBe(false);
  act(() => { result.current.setModelOverride({ modelId: 'second', providerId: 'p' }); });
  expect(graph.setChatModelProvider).toHaveBeenCalledTimes(1);
  await act(async () => { await result.current.sendMessage('blocked', 'sess-1'); });
  expect(graph.sendMessage).not.toHaveBeenCalled();
  expect(graph.getConversation).toHaveBeenCalledTimes(calls);
  graph.getConversation.mockResolvedValueOnce({ id: 'sess-1', history: [], modelId: 'first', providerId: 'p' });
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'sess-1', modelId: 'first', providerId: 'p' }); await reload; });
  expect(result.current.chatState.modelId).toBe('first');
});

it('invalidates creation when the owning persona changes', async () => {
  const pending = deferred<any>(); graph.startChatSession.mockReturnValueOnce(pending.promise);
  const options: any = { reactory, persona, protocol: 'graphql', sessionLogger };
  const { result, rerender } = renderHook(({ owner }) => useChatFactory({ ...options, persona: owner }), { initialProps: { owner: persona } });
  let creation!: Promise<any>;
  act(() => { creation = result.current.ensureThinkingSession(); }); await flush();
  rerender({ owner: { ...persona, id: 'other-persona' } });
  await act(async () => { pending.resolve({ __typename: 'ReactorChatState', id: 'abandoned' }); await creation; });
  expect(await creation).toBeNull(); expect(result.current.isInitialized).toBe(false);
  expect(result.current.chatState.id).not.toBe('abandoned');
});
