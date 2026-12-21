import React from 'react';
import { renderHook, act } from '@testing-library/react';
import useGraph from '../hooks/graphql/useGraph';
import useChatFactory from '../hooks/useChatFactory';

jest.mock('../hooks/useMacros', () => ({
  __esModule: true,
  default: () => ({ macros: [], getMacroById: jest.fn(), executeMacro: jest.fn(), parseMacro: jest.fn(), findMacroByAlias: () => null, findMacroByName: () => null }),
}));
jest.mock('../hooks/graphql/useGraph', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('../hooks/useSSE', () => ({
  __esModule: true,
  default: () => ({ connect: jest.fn(), disconnect: jest.fn(), rearm: jest.fn(), connected: false, isStreaming: false, isReconnecting: false, reconnectAttempt: 0 }),
  StreamingEventType: {},
}));

const reactory: any = {
  getUser: () => ({ loggedIn: { user: { id: 'test-user' } } }),
  utils: { uuid: () => `test-${Math.random()}` },
  graphqlMutation: jest.fn().mockResolvedValue({}),
  graphqlQuery: jest.fn().mockResolvedValue({ data: { ReactorPendingClientToolCalls: [] } }),
  log: jest.fn(), debug: jest.fn(), info: jest.fn(), warning: jest.fn(), error: jest.fn(),
  getComponent: () => null, isDevelopmentMode: () => false,
  amq: { $pub: { def: jest.fn() } },
};
const persona: any = { id: 'persona-1', name: 'Reactor', tools: [], macros: [] };
const graph = { getConversation: jest.fn(), sendMessage: jest.fn(), listConversations: jest.fn() };
const conversation = { id: 'target', personaId: persona.id, history: [{ id: 'm1', role: 'assistant', content: 'Saved transcript' }] };
function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => { resolve = done; });
  return { promise, resolve };
}
const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); }); };
beforeEach(() => {
  jest.clearAllMocks();
  (useGraph as jest.Mock).mockReturnValue(graph);
  graph.getConversation.mockResolvedValue(conversation);
  graph.listConversations.mockResolvedValue([]);
  reactory.graphqlMutation.mockResolvedValue({});
});

// Mount after the surrounding StrictMode boundary, just as route navigation does.
it('loads a URL-selected chat after StrictMode navigation mount without switching chats', async () => {
  const response = deferred();
  graph.getConversation.mockReturnValueOnce(response.promise);
  let showChat!: () => void;
  const wrapper = ({ children }: any) => {
    const [visible, setVisible] = React.useState(false);
    showChat = () => setVisible(true);
    return <React.StrictMode>{visible ? children : null}</React.StrictMode>;
  };
  const { result } = renderHook(() => {
    const [routeSessionId, setRouteSessionId] = React.useState('target');
    const chat = useChatFactory({ reactory, persona, protocol: 'graphql' });
    React.useEffect(() => {
      if (chat.chatState.id !== routeSessionId) void chat.loadChat(routeSessionId);
    }, [routeSessionId, chat.chatState.id, chat.loadChat]);
    return { ...chat, setRouteSessionId };
  }, { wrapper });
  act(() => showChat());
  await act(async () => { response.resolve(conversation); });
  await flush();
  expect(graph.getConversation).toHaveBeenCalledTimes(2);
  expect(result.current.chatState.id).toBe('target');
  expect(result.current.chatState.history).toEqual(conversation.history);
  expect(result.current.chatLoading).toBe(false);
  graph.getConversation.mockImplementation(async (id: string) => ({ ...conversation, id }));
  await act(async () => { result.current.setRouteSessionId('other'); });
  await flush();
  expect(result.current.chatState.id).toBe('other');
  expect(result.current.chatLoading).toBe(false);
  await act(async () => { result.current.setRouteSessionId('target'); });
  await flush();
  expect(result.current.chatState.id).toBe('target');
  expect(result.current.chatLoading).toBe(false);
});

it('preserves a loaded transcript when its persona arrives afterwards', async () => {
  const { result, rerender } = renderHook(({ selected }: any) => useChatFactory({ reactory, persona: selected, protocol: 'graphql' }), { initialProps: { selected: null } });
  await act(async () => { await result.current.loadChat('target'); });
  expect(result.current.chatState.id).toBe('target');
  expect(result.current.isInitialized).toBe(true);
  rerender({ selected: persona });
  expect(result.current.chatState.id).toBe('target');
  expect(result.current.chatState.history).toEqual(conversation.history);
  expect(result.current.chatState.persona).toBe(persona);
  expect(result.current.chatState.botId).toBe(persona.id);
  expect(result.current.isInitialized).toBe(true);
});

it('displays the transcript and resolves loading without waiting for capability sync', async () => {
  const sync = deferred();
  reactory.graphqlMutation.mockReturnValueOnce(sync.promise);
  const { result } = renderHook(() => useChatFactory({ reactory, persona, protocol: 'graphql' }));
  let loading!: Promise<void>;
  act(() => { loading = result.current.loadChat('target'); });
  await flush();
  expect(result.current.chatState.id).toBe('target');
  expect(result.current.chatLoading).toBe(false);
  await loading;
  expect(graph.getConversation).toHaveBeenCalledTimes(1);
  await act(async () => { sync.resolve({}); });
  expect(result.current.chatLoading).toBe(false);
});

it('shares the pending load promise with duplicate callers', async () => {
  const response = deferred();
  graph.getConversation.mockReturnValueOnce(response.promise);
  const { result } = renderHook(() => useChatFactory({ reactory, persona, protocol: 'graphql' }));
  let first!: Promise<void>, second!: Promise<void>;
  let finished = false;
  act(() => {
    first = result.current.loadChat('target');
    second = result.current.loadChat('target');
    void second.then(() => { finished = true; });
  });
  await flush();
  expect(first).toBe(second);
  expect(finished).toBe(false);
  expect(graph.getConversation).toHaveBeenCalledTimes(1);
  await act(async () => { response.resolve(conversation); await second; });
  expect(finished).toBe(true);
  expect(result.current.chatLoading).toBe(false);
});

it('allows retrying the same session after a failed load', async () => {
  graph.getConversation.mockRejectedValueOnce(new Error('temporary failure'));
  const { result } = renderHook(() => useChatFactory({ reactory, persona, protocol: 'graphql' }));
  await act(async () => { await result.current.loadChat('target'); });
  expect(result.current.chatLoading).toBe(false);
  await act(async () => { await result.current.loadChat('target'); });
  expect(graph.getConversation).toHaveBeenCalledTimes(2);
  expect(result.current.chatState.id).toBe('target');
  expect(result.current.chatLoading).toBe(false);
});

it('still resets the session for an explicit switch to a different persona', async () => {
  const { result, rerender } = renderHook(({ selected }: any) => useChatFactory({ reactory, persona: selected, protocol: 'graphql' }), { initialProps: { selected: persona } });
  await act(async () => { await result.current.loadChat('target'); });
  const other = { ...persona, id: 'other-persona' };
  rerender({ selected: other });
  expect(result.current.chatState.id).toBeNull();
  expect(result.current.chatState.persona).toBe(other);
  expect(result.current.isInitialized).toBe(false);
});
it('retains the newly selected persona when an earlier load closure completes', async () => {
  const response = deferred();
  graph.getConversation.mockReturnValueOnce(response.promise);
  const { result, rerender } = renderHook(({ selected }: any) => useChatFactory({ reactory, persona: selected, protocol: 'graphql' }), { initialProps: { selected: persona } });
  let loading!: Promise<void>;
  act(() => { loading = result.current.loadChat('other-chat'); });
  const other = { ...persona, id: 'other-persona' };
  rerender({ selected: other });
  await act(async () => {
    response.resolve({ ...conversation, id: 'other-chat', personaId: other.id });
    await loading;
  });
  expect(result.current.chatState.id).toBe('other-chat');
  expect(result.current.chatState.persona).toBe(other);
  expect(result.current.chatState.botId).toBe(other.id);
  expect(result.current.chatState.history).toEqual(conversation.history);
});

it('establishes SSE even while capability sync is pending, and tolerates sync failure', async () => {
  let reject!: (error: Error) => void;
  const sync = new Promise((_, fail) => { reject = fail; });
  reactory.graphqlMutation.mockReturnValueOnce(sync);
  graph.sendMessage.mockResolvedValue({ __typename: 'ReactorInitiateSSE', sessionId: 'target', endpoint: '/sse', headers: {} });
  const { result } = renderHook(() => useChatFactory({ reactory, persona, protocol: 'sse' }));
  await act(async () => { await result.current.loadChat('target'); });
  expect(result.current.chatLoading).toBe(false);
  expect(graph.sendMessage).toHaveBeenCalledWith(expect.objectContaining({ chatSessionId: 'target', message: '', streamingMode: 'SSE' }));
  await act(async () => { reject(new Error('sync failed')); });
  expect(result.current.chatState.history).toEqual(conversation.history);
  expect(result.current.chatLoading).toBe(false);
});