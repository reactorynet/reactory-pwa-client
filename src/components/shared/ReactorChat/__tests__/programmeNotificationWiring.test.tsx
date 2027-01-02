import { renderHook, act } from '@testing-library/react';
import { ToolApprovalMode } from '../types';

/**
 * Hook-level coverage for the programme completion notice.
 *
 * `useSSE` is faked so the test can hand `useChatFactory` the exact `notification`
 * frame the server emits (named frame, `data` carrying the programme, the package
 * and the merge), and so the wiring itself — not just the switch case — is
 * observable. The same shape is used by the `gh` path, the push path and a
 * re-arm, and a reconnect replays it, so the dedupe has to hold here and not only
 * in the reducer.
 */

let capturedSSEOptions: any = null;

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

jest.mock('../hooks/useSSE', () => ({
  __esModule: true,
  default: (options: any) => {
    capturedSSEOptions = options;
    return {
      connect: jest.fn(),
      disconnect: jest.fn(),
      markTurnSettled: jest.fn(),
      rearm: jest.fn(() => false),
      isStreaming: false,
      connected: true,
      eventSource: null,
      currentStreamingMessage: '',
      isReconnecting: false,
      reconnectAttempt: 0,
    };
  },
  StreamingEventType: {
    TOKEN: 'token',
    REASONING: 'reasoning',
    TOOL_CALL: 'tool_call',
    COMPLETE: 'complete',
    ERROR: 'error',
    TOOL_ITERATION_LIMIT: 'tool_iteration_limit',
    INTERRUPTED: 'interrupted',
    RETRY: 'retry',
    COMPACTION: 'compaction',
    SHELL: 'shell',
    START: 'start',
    AWAITING_CLIENT_TOOL: 'awaiting_client_tool',
    NOTIFICATION: 'notification',
  },
}));

jest.mock('../hooks/graphql/useGraph', () => ({
  __esModule: true,
  default: jest.fn(() => ({
    sendMessage: jest.fn().mockResolvedValue({
      __typename: 'ReactorInitiateSSE',
      sessionId: 'sess-1',
      endpoint: 'http://localhost/sse',
      token: 't',
      headers: {},
    }),
    getConversation: jest.fn().mockResolvedValue({ id: 'sess-1', history: [], processing: false }),
    listConversations: jest.fn().mockResolvedValue([]),
    initializeChat: jest.fn().mockResolvedValue('sess-1'),
    executeMacro: jest.fn(),
    rateMessage: jest.fn(),
    deleteChatSession: jest.fn().mockResolvedValue(true),
    updateChatData: jest.fn(),
    setSystemPrompt: jest.fn(),
  })),
}));

import useChatFactory from '../hooks/useChatFactory';

const graphqlMutation = jest.fn();
const graphqlQuery = jest.fn();

const reactory: any = {
  getUser: () => ({ loggedIn: { id: 'user-1', roles: ['USER'], user: { id: 'user-1' } } }),
  utils: { uuid: () => `uuid-${Math.random().toString(36).slice(2)}` },
  graphqlMutation,
  graphqlQuery,
  log: jest.fn(),
  debug: jest.fn(),
  info: jest.fn(),
  warning: jest.fn(),
  error: jest.fn(),
  getComponent: () => null,
  isDevelopmentMode: () => false,
  amq: { $pub: { def: jest.fn() } },
};

const sessionLogger: any = { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() };

const persona: any = { id: 'persona-1', name: 'Reactor', tools: [], macros: [] };

const makeChatState = (overrides: Record<string, any> = {}) => ({
  id: 'sess-1',
  persona,
  history: [
    {
      id: 'm1',
      role: 'assistant',
      content: 'Programme launched.',
      timestamp: new Date('2027-01-01T10:00:00.000Z'),
      sessionId: 'sess-1',
    },
  ],
  macros: [],
  tools: [],
  toolApprovalMode: ToolApprovalMode.AUTO,
  ...overrides,
});

/** Renders the hook with a STABLE options object (see clientToolPauseWiring). */
const renderChat = (chatStateOverrides: Record<string, any> = {}) => {
  const chatState = makeChatState(chatStateOverrides);
  const options = {
    reactory,
    persona,
    protocol: 'sse' as const,
    existingSession: { chatState, isInitialized: true },
    sessionLogger,
  };
  return renderHook(() => useChatFactory(options as any));
};

const notificationEvent = (overrides: Record<string, any> = {}) => ({
  type: 'notification',
  sessionId: 'sess-1',
  conversationId: '',
  messageId: '',
  timestamp: new Date(),
  data: {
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
  },
});

beforeEach(() => {
  capturedSSEOptions = null;
  graphqlMutation.mockReset();
  graphqlQuery.mockReset();
  graphqlMutation.mockResolvedValue({ data: {} });
  graphqlQuery.mockResolvedValue({ data: {} });
  (reactory.log as jest.Mock).mockClear();
  (sessionLogger.info as jest.Mock).mockClear();
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('useChatFactory — programme completion notice', () => {
  it('wires the SSE callback and records one notice for a completed package', async () => {
    const { result } = renderChat();
    expect(capturedSSEOptions?.onNotification).toBeDefined();

    // Out-of-band frame: conversationId is empty, the session id carries it.
    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent());
    });

    expect(result.current.programmeNotifications).toHaveLength(1);
    expect(result.current.programmeNotifications[0]).toMatchObject({
      programmeId: 'prog-1',
      programmeName: 'Git UI programme',
      packageId: 'WP-10',
      packageTitle: 'Client git UI',
      state: 'succeeded',
      prUrl: 'https://github.com/reactorynet/reactory-pwa-client/pull/200',
      mergedSha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
      sessionId: 'sess-1',
    });
    // The dedupe key is the (programme, package, at) triple when there is no id.
    expect(result.current.programmeNotifications[0].id).toBe('sess-1|prog-1:WP-10:2027-01-02T04:00:00.000Z');
  });

  it('ignores a replayed event — a reconnect must not duplicate the notice', async () => {
    const { result } = renderChat();

    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent());
    });
    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent());
    });

    expect(result.current.programmeNotifications).toHaveLength(1);
  });

  it('keeps a notice per package — a session may run several programmes', async () => {
    const { result } = renderChat();

    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent());
    });
    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent({
        packageId: 'WP-11',
        packageTitle: 'Chat notice',
        at: '2027-01-02T05:00:00.000Z',
      }));
    });
    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent({
        programmeId: 'prog-2',
        programmeName: 'Docs programme',
        packageId: 'WP-1',
      }));
    });

    const packages = result.current.programmeNotifications.map((n: any) => `${n.programmeId}:${n.packageId}`);
    expect(packages).toEqual(['prog-1:WP-10', 'prog-1:WP-11', 'prog-2:WP-1']);
  });

  it('is a notice, not a turn: no message row, no model call, no busy state', async () => {
    const { result } = renderChat();
    const historyBefore = result.current.chatState.history.length;
    const mutationsBefore = graphqlMutation.mock.calls.length;

    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent());
    });

    // The transcript is untouched — the notice is rendered by the UI, and the
    // durable record is the Task the server raised in the owner's task list.
    expect(result.current.chatState.history).toHaveLength(historyBefore);
    expect(result.current.chatState.history[historyBefore - 1].content).toBe('Programme launched.');
    // Nothing was sent: reading a completion notice starts no model turn.
    expect(graphqlMutation.mock.calls.length).toBe(mutationsBefore);
    expect(result.current.agentBusy).toBeFalsy();
    expect(result.current.isStreaming).toBeFalsy();
  });

  it('ignores a notification addressed to another session', async () => {
    const { result } = renderChat();

    await act(async () => {
      await capturedSSEOptions.onNotification({
        ...notificationEvent(),
        sessionId: 'other-session',
        conversationId: '',
      });
    });

    expect(result.current.programmeNotifications).toHaveLength(0);
  });

  it('drops an event that identifies no package', async () => {
    const { result } = renderChat();

    await act(async () => {
      await capturedSSEOptions.onNotification(notificationEvent({ packageId: '', programmeId: '' }));
    });

    expect(result.current.programmeNotifications).toHaveLength(0);
  });
});
