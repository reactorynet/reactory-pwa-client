import React from 'react';
import { render, act, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';

// Audit harness: real ReactorChat, usePersonas and useChatFactory. Only visual
// children, unrelated services and transport boundaries are stubbed. Tests
// assert the repaired behaviour across actual component navigation flows.
const panels: Record<string, any> = {};
const noop = () => {};
const Wrapper = ({ children, onClick, ...props }: any) => <div onClick={onClick} aria-label={props['aria-label']}>{children}</div>;
const Button = ({ children, onClick, ...props }: any) => <button onClick={onClick} aria-label={props['aria-label']}>{children}</button>;
const material = {
  MaterialCore: new Proxy({ IconButton: Button, Button } as any, { get: (obj, key) => obj[key] || Wrapper }),
  MaterialIcons: new Proxy({}, { get: () => () => null }),
};
const personaA = { id: 'agent-a', name: 'Agent A', tools: [], macros: [] };
const personaB = { id: 'agent-b', name: 'Agent B', tools: [], macros: [] };
const row = (id: string, personaId = 'agent-a', extra = {}) => ({
  id, personaId, history: [{ id: `${id}-message`, role: 'assistant', content: `Transcript ${id}` }],
  tools: [], macros: [], vars: {}, ...extra,
});
const graph = { getConversation: jest.fn(), sendMessage: jest.fn(), listConversations: jest.fn(), startChatSession: jest.fn() };
const sdk: any = {
  getComponents: () => ({ React, Material: material }),
  getComponent: () => null,
  getUser: () => ({ loggedIn: { user: { id: 'audit-user' } } }),
  utils: { uuid: () => `id-${Math.random()}` },
  i18n: { t: (_: string, options: any) => options?.defaultValue || '' },
  isDevelopmentMode: () => false,
  log: jest.fn(), error: jest.fn(), info: jest.fn(), debug: jest.fn(), warning: jest.fn(),
  graphqlQuery: jest.fn(), graphqlMutation: jest.fn(),
  amq: { $pub: { def: jest.fn() } },
};
const panelState = { items: [], isOpen: false };
const panelActions = { getState: () => panelState, updateItem: noop };
const speech = { state: {}, stopPlayback: noop };
const providers = { providers: [], getModelById: () => null };
const macros = { macros: [], findMacroByAlias: () => null, findMacroByName: () => null };
const sse = { connect: jest.fn(), disconnect: jest.fn(), rearm: () => false, connected: false, isStreaming: false };

jest.doMock('@reactory/client-core/api', () => ({ useReactory: () => sdk }));
jest.doMock('@reactory/client-core/components/hooks/useFeatureFlag', () => ({ __esModule: true, default: () => ({ isEnabled: false }) }));
jest.doMock('../hooks/graphql/useGraph', () => ({ __esModule: true, default: () => graph }));
jest.doMock('../hooks/useMacros', () => ({ __esModule: true, default: () => macros }));
jest.doMock('../hooks/useProviders', () => ({ useProviders: () => providers }));
jest.doMock('../hooks/useSessionLogger', () => ({ __esModule: true, default: () => undefined }));
jest.doMock('../hooks/useSSE', () => ({ __esModule: true, default: () => sse, StreamingEventType: {} }));
jest.doMock('../hooks/useSessionStreamHub', () => ({ __esModule: true, default: () => ({ backgroundSessions: [], clearUnread: noop }) }));
jest.doMock('../hooks/useSpeechServices', () => ({ __esModule: true, default: () => speech }));
jest.doMock('../hooks/useSidePanel', () => ({ __esModule: true, default: () => ({ panelState, setPanelState: noop, actions: panelActions, togglePanel: noop }) }));
jest.doMock('../hooks/useScrollToBottom', () => ({ __esModule: true, default: (props: any) => {
  panels.ChatList = props;
  return <div data-testid="transcript">{props.messages.map((m: any) => m.content).join('|')}</div>;
} }));
for (const name of ['PersonaSelectionPanel', 'ToolsPanel', 'ChatHistoryPanel', 'ChatDataEditorDialog', 'ChatTransferDialog', 'ChatInput', 'FilesPanel/FilesPanel', 'FileExplorerSidebar/FileExplorerSidebar', 'TodosPanel', 'SubAgentsPanel', 'ToolIterationLimitBanner', 'NetworkStatusIndicator', 'ChatStatusIndicator', 'PendingToolCallsBanner', 'DebugPanel', 'SidePanel', 'RecordingAudioBar', 'AgentToolWindowBar', 'ActiveSessionsAvatarStack']) {
  jest.doMock(`../components/${name}`, () => ({ __esModule: true, default: (props: any) => { panels[name] = props; return null; } }));
}
jest.doMock('../components/NeuralBrainBackground', () => ({ __esModule: true, default: () => null, graphSignature: () => '', toolResultSignature: () => '' }));
const ReactorChat = require('../ReactorChat').default;
let navigate: ReturnType<typeof useNavigate>;
let currentUrl: string;
const LocationObserver = () => {
  navigate = useNavigate();
  const location = useLocation();
  currentUrl = location.pathname + location.search;
  return null;
};
const flush = async () => { await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); }); };
const mount = async (url: string) => {
  const view = render(<MemoryRouter initialEntries={[url]}><LocationObserver /><ReactorChat /></MemoryRouter>);
  await flush();
  return view;
};
function deferred() {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => { resolve = done; });
  return { promise, resolve };
}
beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(panels).forEach(k => delete panels[k]);
  graph.getConversation.mockImplementation(async (id: string) => row(id));
  graph.listConversations.mockResolvedValue([]);
  graph.sendMessage.mockImplementation(async ({ chatSessionId }: any) => ({ __typename: 'ReactorInitiateSSE', sessionId: chatSessionId, endpoint: '/sse', headers: {} }));
  graph.startChatSession.mockResolvedValue({ __typename: 'ReactorChatState', id: 'created-chat' });
  sdk.graphqlQuery.mockImplementation(async (query: string) => ({ data: query.includes('GetReactorPersonas') ? { ReactorPersonas: [personaA, personaB] } : { ReactorPendingClientToolCalls: [] } }));
  sdk.graphqlMutation.mockResolvedValue({});
});
afterEach(cleanup);

it('allows history selection after returning from a child conversation to its parent', async () => {
  graph.getConversation.mockImplementation(async (id: string) => row(id, 'agent-a', id === 'child' ? { parentSessionId: 'parent' } : {}));
  await mount('/chat?sessionId=child&personaId=agent-a');
  await act(async () => { screen.getByLabelText('Back to parent session').click(); });
  await flush();
  expect(currentUrl).toContain('sessionId=parent');
  await act(async () => { panels.ChatHistoryPanel.onChatSelect(row('wanted')); });
  await flush();
  expect(currentUrl).toContain('sessionId=wanted');
  expect(screen.getByTestId('transcript').textContent).toContain('Transcript wanted');
});

it('does not let a slow auto-resume probe replace a later explicit URL selection', async () => {
  const probe = deferred();
  graph.listConversations.mockImplementation((filter: any) => filter.limit === 1 ? probe.promise : Promise.resolve([]));
  await mount('/chat?personaId=agent-a');
  await act(async () => { navigate('/chat?sessionId=wanted&personaId=agent-a'); });
  await flush();
  expect(screen.getByTestId('transcript').textContent).toContain('Transcript wanted');
  await act(async () => { probe.resolve([row('old-latest')]); });
  await flush();
  expect(currentUrl).toContain('sessionId=wanted');
  expect(screen.getByTestId('transcript').textContent).toContain('Transcript wanted');
});

it('reconciles a URL change skipped while cross-persona history refresh was pending', async () => {
  const refresh = deferred();
  await mount('/chat?sessionId=original&personaId=agent-a');
  graph.listConversations.mockReturnValue(refresh.promise);
  graph.getConversation.mockImplementation(async (id: string) => row(id, 'agent-b'));
  await act(async () => { panels.ChatHistoryPanel.onChatSelect(row('selected', 'agent-b')); });
  await flush();
  await act(async () => { navigate('/chat?sessionId=wanted&personaId=agent-b'); });
  await flush();
  await act(async () => { refresh.resolve([]); });
  await flush();
  expect(currentUrl).toContain('sessionId=wanted');
  expect(screen.getByTestId('transcript').textContent).toContain('Transcript wanted');
});

it('does not replace a loaded parent transcript with the persona cache during reconciliation', async () => {
  await mount('/chat?sessionId=cached-a&personaId=agent-a');
  await act(async () => { panels.PersonaSelectionPanel.onPersonaSelect(personaB); });
  await flush();
  graph.getConversation.mockImplementation(async (id: string) => row(id, id === 'child-b' ? 'agent-b' : 'agent-a', id === 'child-b' ? { parentSessionId: 'parent-a' } : {}));
  await act(async () => { panels.ActiveSessionsAvatarStack.onSelectSession('child-b', 'agent-b'); });
  await flush();
  await act(async () => { screen.getByLabelText('Back to parent session').click(); });
  await flush();
  expect(currentUrl).toContain('sessionId=parent-a');
  expect(screen.getByTestId('transcript').textContent).toContain('Transcript parent-a');
});

it('reports a missing conversation instead of silently showing the outgoing transcript', async () => {
  await mount('/chat?sessionId=original&personaId=agent-a');
  graph.getConversation.mockResolvedValue(null);
  await act(async () => { navigate('/chat?sessionId=missing&personaId=agent-a'); });
  await flush();
  expect(screen.getByTestId('transcript').textContent).not.toBe('Transcript original');
});

it('does not create a new conversation when the resume probe fails', async () => {
  graph.listConversations.mockImplementation((filter: any) => filter.limit === 1 ? Promise.reject(new Error('network unavailable')) : Promise.resolve([]));
  await mount('/chat?personaId=agent-a');
  expect(graph.startChatSession).not.toHaveBeenCalled();
});

it('does not make auto-resume wait for the history-panel display query', async () => {
  const display = deferred();
  graph.listConversations.mockImplementation((filter: any) => {
    if (filter.limit === 1) return Promise.resolve([row('latest')]);
    if (filter.personaId) return display.promise;
    return Promise.resolve([]);
  });
  await mount('/chat?personaId=agent-a');
  expect(graph.getConversation).toHaveBeenCalledWith('latest');
});

it('clears the loading skeleton when New Chat supersedes a pending conversation load', async () => {
  const old = deferred();
  graph.getConversation.mockImplementation((id: string) => id === 'pending' ? old.promise : Promise.resolve(row(id)));
  await mount('/chat?sessionId=pending&personaId=agent-a');
  await act(async () => {
    await panels.AgentToolWindowBar.actions.find((a: any) => a.label === 'New Chat').onClick();
  });
  await flush();
  expect(currentUrl).toContain('created-chat');
  expect(screen.getByTestId('transcript').textContent).toContain('Transcript created-chat');
});

it('does not merge an earlier-history response into a different conversation', async () => {
  const older = deferred();
  graph.getConversation.mockImplementation(async (id: string) => row(id, 'agent-a', { historyWindow: { oldestId: 'oldest', hasMoreBefore: true } }));
  await mount('/chat?sessionId=original&personaId=agent-a');
  sdk.graphqlQuery.mockImplementation(async (query: string) => query.includes('query ReactorConversationHistory(') ? older.promise : { data: {} });
  let loading!: Promise<void>;
  act(() => { loading = panels.ChatList.onLoadEarlier(); });
  await act(async () => { navigate('/chat?sessionId=wanted&personaId=agent-a'); });
  await flush();
  await act(async () => {
    older.resolve({ data: { ReactorConversationHistory: { id: 'original', items: [{ id: 'old-original', role: 'assistant', content: 'FOREIGN ORIGINAL HISTORY' }], window: {} } } });
    await loading;
  });
  expect(screen.getByTestId('transcript').textContent).not.toContain('FOREIGN ORIGINAL HISTORY');
});

it('does not merge archived history from the outgoing conversation into the new one', async () => {
  const archived = deferred();
  await mount('/chat?sessionId=original&personaId=agent-a');
  sdk.graphqlQuery.mockImplementation(async (query: string) => query.includes('query ReactorConversationArchivedHistory(') ? archived.promise : { data: {} });
  let loading!: Promise<void>;
  act(() => { loading = panels.ChatList.onLoadArchived(); });
  await act(async () => { navigate('/chat?sessionId=wanted&personaId=agent-a'); });
  await flush();
  await act(async () => {
    archived.resolve({ data: { ReactorConversationArchivedHistory: { id: 'original', items: [{ id: 'archived-original', role: 'assistant', content: 'FOREIGN ARCHIVE' }], window: {} } } });
    await loading;
  });
  expect(screen.getByTestId('transcript').textContent).not.toContain('FOREIGN ARCHIVE');
});

it('resumes when the sessionId is removed without changing the persona', async () => {
  await mount('/chat?sessionId=original&personaId=agent-a');
  graph.listConversations.mockResolvedValue([row('latest')]);
  await act(async () => { navigate('/chat?personaId=agent-a'); });
  await flush();
  // A bare persona route must settle on a concrete conversation URL, not leave
  // an implicit session that is invisible to browser back/forward navigation.
  expect(currentUrl).toMatch(/sessionId=/);
});
it('releases the old load skeleton if a superseding New Chat request fails', async () => {
  const old = deferred();
  graph.getConversation.mockReturnValue(old.promise);
  graph.startChatSession.mockRejectedValueOnce(new Error('creation failed'));
  await mount('/chat?sessionId=pending&personaId=agent-a');
  await act(async () => {
    try { await panels.AgentToolWindowBar.actions.find((a: any) => a.label === 'New Chat').onClick(); }
    catch { /* expected creation failure, but UI must leave its old skeleton */ }
  });
  await act(async () => { old.resolve(row('pending')); });
  await flush();
  expect(screen.queryByTestId('transcript')).not.toBeNull();
});

it('allows an explicit history click to recover a stale active conversation', async () => {
  await mount('/chat?sessionId=original&personaId=agent-a');
  graph.getConversation.mockClear();
  await act(async () => { panels.ChatHistoryPanel.onChatSelect(row('original')); });
  await flush();
  expect(graph.getConversation).toHaveBeenCalledWith('original');
});

it('loads an explicit conversation even when its URL persona is no longer in the catalog', async () => {
  await mount('/chat?sessionId=wanted&personaId=removed-agent');
  expect(graph.getConversation).toHaveBeenCalledWith('wanted');
});

it('does not navigate back into chat after an auto-resume probe resolves after unmount', async () => {
  const probe = deferred();
  graph.listConversations.mockImplementation((filter: any) => filter.limit === 1 ? probe.promise : Promise.resolve([]));
  const view = await mount('/chat?personaId=agent-a');
  view.rerender(<MemoryRouter initialEntries={['/chat?personaId=agent-a']}><LocationObserver /></MemoryRouter>);
  await act(async () => { navigate('/elsewhere'); });
  await act(async () => { probe.resolve([row('old-latest')]); });
  await flush();
  expect(currentUrl).toBe('/elsewhere');
});

it('has a recovery path for a conversation request that never settles', async () => {
  jest.useFakeTimers();
  try {
    graph.getConversation.mockReturnValue(new Promise(() => {}));
    await mount('/chat?sessionId=pending&personaId=agent-a');
    await act(async () => { jest.advanceTimersByTime(120_000); });
    // Waiting indefinitely must not hide both the transcript and any retry UI.
    expect(screen.queryByTestId('transcript') || screen.queryByRole('button', { name: /retry|try again/i })).not.toBeNull();
  } finally {
    jest.useRealTimers();
  }
});
it('retries a timed-out target and ignores the original late response', async () => {
  jest.useFakeTimers();
  try {
    const original = deferred();
    graph.getConversation.mockReturnValueOnce(original.promise);
    await mount('/chat?sessionId=wanted&personaId=agent-a');
    await act(async () => { jest.advanceTimersByTime(30_001); });
    expect(screen.getByRole('button', { name: /retry loading/i })).toBeTruthy();
    await act(async () => { screen.getByRole('button', { name: /retry loading/i }).click(); });
    await flush();
    expect(screen.getByTestId('transcript').textContent).toBe('Transcript wanted');
    await act(async () => { original.resolve(row('wanted', 'agent-a', { history: [{ id: 'late', role: 'assistant', content: 'STALE' }] })); });
    expect(screen.getByTestId('transcript').textContent).toBe('Transcript wanted');
  } finally { jest.useRealTimers(); }
});

it('loads browser back and forward targets without starting auto-resume', async () => {
  await mount('/chat?sessionId=first&personaId=agent-a');
  await act(async () => { navigate('/chat?sessionId=second&personaId=agent-b'); });
  await flush();
  await act(async () => { navigate(-1); });
  await flush();
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript first');
  await act(async () => { navigate(1); });
  await flush();
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript second');
  expect(graph.startChatSession).not.toHaveBeenCalled();
});

it('creates exactly one chat for an empty persona-only route and uses its requested owner', async () => {
  await mount('/chat?personaId=agent-b');
  expect(graph.startChatSession).toHaveBeenCalledTimes(1);
  expect(graph.startChatSession).toHaveBeenCalledWith(expect.objectContaining({ personaId: 'agent-b' }));
  expect(currentUrl).toContain('sessionId=created-chat');
});

it('retries a failed persona catalog without creating a chat on the failed read', async () => {
  sdk.graphqlQuery.mockRejectedValueOnce(new Error('catalog offline'));
  await mount('/chat?personaId=agent-a');
  expect(graph.startChatSession).not.toHaveBeenCalled();
  await act(async () => { screen.getByRole('button', { name: /retry loading/i }).click(); });
  await flush();
  expect(currentUrl).toContain('sessionId=created-chat');
  expect(graph.startChatSession).toHaveBeenCalledTimes(1);
});

it('ignores an earlier-history response across an A-B-A round trip', async () => {
  const older = deferred();
  graph.getConversation.mockImplementation(async (id: string) => row(id, 'agent-a', { historyWindow: { oldestId: 'oldest', hasMoreBefore: true } }));
  await mount('/chat?sessionId=a&personaId=agent-a');
  sdk.graphqlQuery.mockImplementation(async (query: string) => query.includes('query ReactorConversationHistory(') ? older.promise : { data: {} });
  let loading!: Promise<void>;
  act(() => { loading = panels.ChatList.onLoadEarlier(); });
  await act(async () => { navigate('/chat?sessionId=b&personaId=agent-a'); });
  await flush();
  await act(async () => { navigate('/chat?sessionId=a&personaId=agent-a'); });
  await flush();
  await act(async () => {
    older.resolve({ data: { ReactorConversationHistory: { id: 'a', items: [{ id: 'stale', role: 'assistant', content: 'STALE PAGE' }], window: {} } } });
    await loading;
  });
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript a');
});

it('does not let a superseded creation redirect a later selection', async () => {
  const creation = deferred();
  await mount('/chat?sessionId=original&personaId=agent-a');
  graph.startChatSession.mockReturnValueOnce(creation.promise);
  let creating!: Promise<void>;
  act(() => { creating = panels.AgentToolWindowBar.actions.find((a: any) => a.label === 'New Chat').onClick(); });
  await act(async () => { navigate('/chat?sessionId=wanted&personaId=agent-a'); });
  await flush();
  await act(async () => { creation.resolve({ __typename: 'ReactorChatState', id: 'late-created' }); await creating; });
  await flush();
  expect(currentUrl).toContain('sessionId=wanted');
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript wanted');
});

it('restarts a pending resume probe when the host scope changes', async () => {
  const old = deferred();
  graph.listConversations.mockImplementation((filter: any) => {
    if (filter.limit !== 1) return Promise.resolve([]);
    return filter.edges?.[0]?.value === 'one' ? old.promise : Promise.resolve([row('scope-two')]);
  });
  const view = render(<MemoryRouter initialEntries={['/chat?personaId=agent-a']}><LocationObserver /><ReactorChat useCase="content" autoResume edges={[{ name: 'document', value: 'one', edge_type: 'content' }]} /></MemoryRouter>);
  await flush();
  view.rerender(<MemoryRouter initialEntries={['/chat?personaId=agent-a']}><LocationObserver /><ReactorChat useCase="content" autoResume edges={[{ name: 'document', value: 'two', edge_type: 'content' }]} /></MemoryRouter>);
  await flush();
  await act(async () => { old.resolve([row('scope-one')]); });
  await flush();
  expect(currentUrl).toContain('sessionId=scope-two');
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript scope-two');
});
it('does not apply outgoing vars or file refreshes after navigation', async () => {
  const vars = deferred(), files = deferred();
  await mount('/chat?sessionId=original&personaId=agent-a');
  sdk.graphqlQuery.mockImplementation((query: string) => {
    if (query.includes('query ReactorConversation(') && query.includes('vars')) return vars.promise;
    if (query.includes('query ReactorConversation(') && query.includes('files')) return files.promise;
    return Promise.resolve({ data: {} });
  });
  let refreshVars!: Promise<void>, refreshFiles!: Promise<void>;
  act(() => {
    refreshVars = panels.TodosPanel.onRefreshVars();
    refreshFiles = panels['FilesPanel/FilesPanel'].onRefreshChatState();
  });
  await act(async () => { navigate('/chat?sessionId=wanted&personaId=agent-a'); });
  await flush();
  await act(async () => {
    vars.resolve({ data: { ReactorConversation: { id: 'original', vars: { foreign: true } } } });
    files.resolve({ data: { ReactorConversation: { id: 'original', files: [{ id: 'foreign-file' }] } } });
    await Promise.all([refreshVars, refreshFiles]);
  });
  expect(panels.ChatList.chatState.id).toBe('wanted');
  expect(panels.ChatList.chatState.vars.foreign).toBeUndefined();
  expect(panels.ChatList.chatState.files).toEqual([]);
});

it('recovers from a missing conversation using the visible retry action', async () => {
  graph.getConversation.mockResolvedValueOnce(null);
  await mount('/chat?sessionId=wanted&personaId=agent-a');
  expect(screen.getByRole('button', { name: /retry loading/i })).toBeTruthy();
  await act(async () => { screen.getByRole('button', { name: /retry loading/i }).click(); });
  await flush();
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript wanted');
  expect(screen.queryByRole('button', { name: /retry loading/i })).toBeNull();
});

it('loads correctly when navigation mounts the complete component beneath StrictMode', async () => {
  let open!: () => void;
  const App = () => {
    const [shown, setShown] = React.useState(false);
    open = () => setShown(true);
    return <MemoryRouter initialEntries={['/chat?sessionId=wanted&personaId=agent-a']}><React.StrictMode><LocationObserver />{shown && <ReactorChat />}</React.StrictMode></MemoryRouter>;
  };
  render(<App />);
  await act(async () => { open(); });
  await flush();
  expect(screen.getByTestId('transcript').textContent).toBe('Transcript wanted');
  expect(graph.startChatSession).not.toHaveBeenCalled();
});