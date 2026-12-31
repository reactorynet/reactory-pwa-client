import React from 'react';
import { render, act, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

/**
 * WP-09 deliverable 3 — the chat toolbar entry point for a new workspace.
 *
 * ReactorChat owns `createWorkspaceOpen` and hands it to the explorer sidebar,
 * which mounts the dialog. The action itself lives in the persona speed dial,
 * which is rendered by `AgentToolWindowBar`; that bar is stubbed here so the
 * actions it is given can be inspected and clicked exactly as a user would.
 */
const panels: Record<string, any> = {};
const noop = () => {};
const Wrapper = ({ children, onClick, ...props }: any) => (
  <div onClick={onClick} aria-label={props['aria-label']}>
    {children}
  </div>
);
const Button = ({ children, onClick, ...props }: any) => (
  <button onClick={onClick} aria-label={props['aria-label']}>
    {children}
  </button>
);
const material = {
  MaterialCore: new Proxy({ IconButton: Button, Button } as any, { get: (obj, key) => obj[key] || Wrapper }),
  MaterialIcons: new Proxy({}, { get: () => () => null }),
};
const persona = { id: 'agent-a', name: 'Agent A', tools: [], macros: [] };
const graph = { getConversation: jest.fn(), sendMessage: jest.fn(), listConversations: jest.fn(), startChatSession: jest.fn() };
const sdk: any = {
  getComponents: () => ({ React, Material: material }),
  getComponent: () => null,
  getUser: () => ({ loggedIn: { user: { id: 'wp09-user' } } }),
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
jest.doMock('../hooks/useScrollToBottom', () => ({ __esModule: true, default: () => <div data-testid="transcript" /> }));
for (const name of ['PersonaSelectionPanel', 'ToolsPanel', 'ChatHistoryPanel', 'ChatDataEditorDialog', 'ChatTransferDialog', 'ChatInput', 'FilesPanel/FilesPanel', 'FileExplorerSidebar/FileExplorerSidebar', 'TodosPanel', 'SubAgentsPanel', 'ToolIterationLimitBanner', 'NetworkStatusIndicator', 'ChatStatusIndicator', 'PendingToolCallsBanner', 'DebugPanel', 'SidePanel', 'RecordingAudioBar', 'AgentToolWindowBar', 'ActiveSessionsAvatarStack']) {
  jest.doMock(`../components/${name}`, () => ({ __esModule: true, default: (props: any) => { panels[name] = props; return null; } }));
}
jest.doMock('../components/NeuralBrainBackground', () => ({ __esModule: true, default: () => null, graphSignature: () => '', toolResultSignature: () => '' }));
const ReactorChat = require('../ReactorChat').default;

const flush = async () => { await act(async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); }); };

const mount = async () => {
  const view = render(
    <MemoryRouter initialEntries={['/chat?personaId=agent-a']}>
      <ReactorChat />
    </MemoryRouter>,
  );
  await flush();
  return view;
};

/** The action the persona speed dial exposes by label. */
const actionLabeled = (label: string) =>
  (panels.AgentToolWindowBar?.actions ?? []).find((action: any) => action.label === label);

beforeEach(() => {
  jest.clearAllMocks();
  Object.keys(panels).forEach((k) => delete panels[k]);
  graph.getConversation.mockResolvedValue(undefined);
  graph.listConversations.mockResolvedValue([]);
  graph.sendMessage.mockResolvedValue({ __typename: 'ReactorInitiateSSE', sessionId: 's', endpoint: '/sse', headers: {} });
  graph.startChatSession.mockResolvedValue({ __typename: 'ReactorChatState', id: 'created-chat' });
  sdk.graphqlQuery.mockImplementation(async (query: string) => ({
    data: query.includes('GetReactorPersonas')
      ? { ReactorPersonas: [persona] }
      : { ReactorPendingClientToolCalls: [] },
  }));
  sdk.graphqlMutation.mockResolvedValue({});
  try { localStorage.clear(); } catch { /* ignore */ }
});
afterEach(cleanup);

describe('ReactorChat — the New workspace entry point (WP-09 deliverable 3)', () => {
  it('offers a New workspace action in the chat toolbar', async () => {
    await mount();

    const action = actionLabeled('New workspace');
    expect(action).toBeDefined();
    expect(typeof action.onClick).toBe('function');
  });

  it('opens the explorer and asks the sidebar for the create-workspace dialog', async () => {
    await mount();
    const action = actionLabeled('New workspace');
    expect(action).toBeDefined();

    const sidebar = () => panels['FileExplorerSidebar/FileExplorerSidebar'];

    // Nothing open to begin with.
    expect(sidebar()).toBeUndefined();

    await act(async () => { action.onClick(); });
    await flush();

    // The explorer is mounted with the dialog requested …
    expect(sidebar()?.open).toBe(true);
    expect(sidebar()?.createWorkspaceOpen).toBe(true);

    // … and it can hand the request back once the dialog closes.
    expect(typeof sidebar()?.onCreateWorkspaceOpenChange).toBe('function');
    await act(async () => { sidebar().onCreateWorkspaceOpenChange(false); });
    await flush();
    expect(sidebar()?.createWorkspaceOpen).toBe(false);
  });
});
