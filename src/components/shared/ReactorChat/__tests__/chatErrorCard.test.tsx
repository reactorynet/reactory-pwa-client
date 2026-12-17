import { renderHook, act } from '@testing-library/react';
import { ToolApprovalMode } from '../types';
import useGraph from '../hooks/graphql/useGraph';
import useChatFactory from '../hooks/useChatFactory';
import { createMockReactorySDK } from '../../../reactory/form-engine/testing/mockReactorySDK';

/**
 * What a failed turn puts in the transcript.
 *
 * In SSE mode the server reports a failed turn on two channels with the same
 * text: an SSE `error` event (`{ type: 'error', data: { code, message } }`) and
 * the send mutation's `ReactorErrorResponse`. The event used to reach the card
 * through `String(event)`, so the transcript showed "[object Object]" next to a
 * second card with the real message.
 *
 * `useSSE` is real here: the frames go through its parser, as they do in the
 * browser. Only the EventSource and the GraphQL layer are fakes.
 */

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

  open() {
    this.readyState = FakeEventSource.OPEN;
    this.onopen?.();
  }

  emit(type: string, owner: string, data: unknown) {
    const event = { data: JSON.stringify({ type, conversationId: owner, sessionId: owner, data }) } as MessageEvent;
    for (const cb of this.listeners[type] || []) cb(event);
  }
}

const PROVIDER_MESSAGE = 'Error sending message after 3 attempts';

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
      content: 'Hello',
      timestamp: new Date('2026-12-15T09:00:00.000Z'),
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

const errorResponse = (message: string) => ({
  __typename: 'ReactorErrorResponse',
  code: 'MESSAGE_ERROR',
  message,
  details: null,
  timestamp: new Date('2026-12-15T09:01:00.000Z'),
  recoverable: true,
  suggestion: null,
});

const sseErrorData = (message: string) => ({
  code: 'MESSAGE_ERROR',
  message,
  details: { conversationId: 'sess-1', recoverable: true },
});

const renderChat = () => {
  const options = {
    reactory,
    persona,
    protocol: 'sse' as const,
    existingSession: { chatState: chatState(), isInitialized: true },
    sessionLogger,
  };
  return renderHook(() => useChatFactory(options as unknown as Parameters<typeof useChatFactory>[0]));
};

type ChatResult = ReturnType<typeof renderChat>['result'];

const errorCards = (result: ChatResult) =>
  result.current.chatState.history.filter((message) => (message.role as string) === 'error');

/** What the transcript shows as "<persona> is thinking...". */
const pendingPlaceholders = (result: ChatResult) =>
  result.current.chatState.history.filter((message) => message.content === 'Processing...');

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
  graph.sendMessage.mockImplementation(async () => initiateSse());
  graph.getConversation.mockImplementation(async (id: string) => ({ id, history: [], processing: false }));
  graph.listConversations.mockResolvedValue([]);
  graph.initializeChat.mockResolvedValue('sess-1');
  graph.deleteChatSession.mockResolvedValue(true);
  jest.spyOn(document, 'hasFocus').mockReturnValue(true);
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
  jest.useFakeTimers();
  jest.setSystemTime(new Date('2026-12-15T10:00:00.000Z'));
});

afterEach(() => {
  global.EventSource = originalSource;
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('ReactorChat error cards', () => {
  it("shows an SSE error event's message, not [object Object]", async () => {
    const { result } = renderChat();
    await flush();

    act(() => latest().emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE)));

    const cards = errorCards(result);
    expect(cards).toHaveLength(1);
    expect(cards[0].content).toBe(PROVIDER_MESSAGE);
    expect(JSON.stringify(result.current.chatState.history)).not.toContain('[object Object]');
  });

  it('keeps the sign-in the server offers with the card, from either arrival', async () => {
    // An expired AWS SSO session: the card offers the sign-in that fixes it.
    const signIn = { providerId: 'bedrock-eu', method: 'AWS_SSO' };
    const { result } = renderChat();
    await flush();

    act(() => latest().emit('error', 'sess-1', {
      ...sseErrorData(PROVIDER_MESSAGE),
      details: { conversationId: 'sess-1', recoverable: true, signIn },
    }));
    expect((errorCards(result)[0] as { signIn?: unknown }).signIn).toEqual(signIn);

    const second = renderChat();
    await flush();
    second.result.current.chatState.history.length = 0;
    graph.sendMessage.mockResolvedValueOnce({
      ...errorResponse(PROVIDER_MESSAGE),
      details: { message: PROVIDER_MESSAGE, meta: { signIn } },
    });
    await act(async () => { await second.result.current.sendMessage('hello', 'sess-1'); });
    expect((errorCards(second.result)[0] as { signIn?: unknown }).signIn).toEqual(signIn);
  });

  it('shows one card when the SSE event arrives before the error response', async () => {
    const { result } = renderChat();
    await flush();
    const stream = latest();
    graph.sendMessage.mockImplementationOnce(async () => {
      stream.emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE));
      return errorResponse(PROVIDER_MESSAGE);
    });

    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });

    const cards = errorCards(result);
    expect(cards).toHaveLength(1);
    expect(cards[0].content).toBe(PROVIDER_MESSAGE);
    expect((cards[0] as { errorCount?: number }).errorCount).toBe(1);
  });

  it('shows one card when the error response arrives before the SSE event', async () => {
    const { result } = renderChat();
    await flush();
    graph.sendMessage.mockResolvedValueOnce(errorResponse(PROVIDER_MESSAGE));

    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });
    act(() => latest().emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE)));

    const cards = errorCards(result);
    expect(cards).toHaveLength(1);
    expect(cards[0].content).toBe(PROVIDER_MESSAGE);
    expect((cards[0] as { errorCount?: number }).errorCount).toBe(1);
  });

  it('shows one card when the turn fails after a fresh SSE handshake', async () => {
    const { result } = renderChat();
    await flush();
    graph.sendMessage.mockResolvedValueOnce(initiateSse());

    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });
    const stream = latest();
    graph.sendMessage.mockImplementationOnce(async () => {
      stream.emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE));
      return errorResponse(PROVIDER_MESSAGE);
    });
    await act(async () => { stream.open(); });
    await flush();

    const cards = errorCards(result);
    expect(cards).toHaveLength(1);
    expect(cards[0].content).toBe(PROVIDER_MESSAGE);
  });

  // A provider that is turned off refuses the turn before it starts, so the card is the
  // first thing to follow the placeholder.
  it.each([
    ['the SSE event arrives first', true],
    ['only the error response arrives', false],
  ])('stops saying the agent is thinking when %s', async (_order, eventFirst) => {
    const { result } = renderChat();
    await flush();
    const stream = latest();
    graph.sendMessage.mockImplementationOnce(async () => {
      if (eventFirst) stream.emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE));
      return errorResponse(PROVIDER_MESSAGE);
    });

    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });

    expect(errorCards(result)).toHaveLength(1);
    expect(pendingPlaceholders(result)).toHaveLength(0);
    expect(result.current.agentBusy).toBe(false);
  });

  it('stops saying the agent is thinking when the turn fails after a fresh SSE handshake', async () => {
    const { result } = renderChat();
    await flush();
    graph.sendMessage.mockResolvedValueOnce(initiateSse());
    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });
    expect(pendingPlaceholders(result)).toHaveLength(1);

    const stream = latest();
    graph.sendMessage.mockImplementationOnce(async () => {
      stream.emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE));
      return errorResponse(PROVIDER_MESSAGE);
    });
    await act(async () => { stream.open(); });
    await flush();

    expect(errorCards(result)).toHaveLength(1);
    expect(pendingPlaceholders(result)).toHaveLength(0);
  });

  it('still reports the same failure on the next turn', async () => {
    const { result } = renderChat();
    await flush();
    const stream = latest();
    const failTurn = async () => {
      stream.emit('error', 'sess-1', sseErrorData(PROVIDER_MESSAGE));
      return errorResponse(PROVIDER_MESSAGE);
    };
    graph.sendMessage.mockImplementationOnce(failTurn).mockImplementationOnce(failTurn);

    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });
    await act(async () => { await result.current.sendMessage('hello again', 'sess-1'); });

    const cards = errorCards(result);
    expect(cards).toHaveLength(2);
    expect(cards.map((card) => card.content)).toEqual([PROVIDER_MESSAGE, PROVIDER_MESSAGE]);
  });

  it('shows the message of a provider error object thrown by the mutation', async () => {
    const { result } = renderChat();
    await flush();
    graph.sendMessage.mockRejectedValueOnce({
      message: PROVIDER_MESSAGE,
      meta: {},
      extensions: {},
      code: 'AI-PROVIDER-500',
    });

    await act(async () => { await result.current.sendMessage('hello', 'sess-1'); });

    const cards = errorCards(result);
    expect(cards).toHaveLength(1);
    expect(cards[0].content).toBe(PROVIDER_MESSAGE);
    expect(JSON.stringify(result.current.chatState.history)).not.toContain('[object Object]');
  });
});
