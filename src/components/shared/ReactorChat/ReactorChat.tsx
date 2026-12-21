import { shouldAutoRead } from './language';
import { useReactory } from "@reactory/client-core/api";
import usePersonas from './hooks/usePersonas';
import useChatFactory from './hooks/useChatFactory';
import useSessionLogger from './hooks/useSessionLogger';
// Streaming is now handled via useChatFactory with protocol 'sse'
import ChatList from './hooks/useScrollToBottom';
import useMacros from './hooks/useMacros';
import { useProviders } from './hooks/useProviders';
import { useEffect } from 'react';
import useFeatureFlag from '@reactory/client-core/components/hooks/useFeatureFlag'
import {
  IAIPersona,
  UXChatMessage,
  MacroToolDefinition,
  ToolApprovalMode,
  ChatState,
  ChatDataInput,
  TodoList,
  SidePanelState,
  SubAgentSummary,
  IFileExplorerState,
  HostActions,
  HostEditableField,
  ReactorChatUseCase,
  ReactorConversationEdge,
  TODOS_VAR_KEY,
} from './types';
import PersonaSelectionPanel from './components/PersonaSelectionPanel';
import ToolsPanel from './components/ToolsPanel';
import ChatHistoryPanel from './components/ChatHistoryPanel';
import ChatDataEditorDialog from './components/ChatDataEditorDialog';
import ChatTransferDialog from './components/ChatTransferDialog';
import { resolveChatSelectionTarget, isPersonaSwitch } from './hooks/chatSelection';
import { resolveAutoSessionTarget } from './personaAutoSession';
import ChatInput from './components/ChatInput';
import FilesPanel from './components/FilesPanel/FilesPanel';
import FileExplorerSidebar, { DockSide } from './components/FileExplorerSidebar/FileExplorerSidebar';
import TodosPanel from './components/TodosPanel';
import SubAgentsPanel from './components/SubAgentsPanel';
import ToolIterationLimitBanner from './components/ToolIterationLimitBanner';
import NetworkStatusIndicator from './components/NetworkStatusIndicator';
import ChatStatusIndicator from './components/ChatStatusIndicator';
import PendingToolCallsBanner from './components/PendingToolCallsBanner';
import DebugPanel from './components/DebugPanel';
import SidePanel from './components/SidePanel';
import { useNavigate, useLocation } from 'react-router-dom';
import RecordingAudioBar from "./components/RecordingAudioBar";
import AgentToolWindowBar from './components/AgentToolWindowBar';
import ActiveSessionsAvatarStack from './components/ActiveSessionsAvatarStack';
import useSessionStreamHub from './hooks/useSessionStreamHub';
import useSpeechServices from './hooks/useSpeechServices';
import useSidePanel from './hooks/useSidePanel';
import useChatStatus from './hooks/useChatStatus';
import NeuralBrainBackground, { graphSignature, toolResultSignature } from './components/NeuralBrainBackground';

export default (props) => {
  const { formData } = props;
  const reactory = useReactory();
  const il8n = reactory.i18n;
  const user = reactory.getUser()?.loggedIn?.user;
    
  const {
    mode = 'default',
    primary = reactory?.muiTheme?.palette?.primary || { main: '#1976d2' },
    secondary = reactory?.muiTheme?.palette?.secondary || { main: '#dc004e' },
    background = reactory?.muiTheme?.palette?.background || { default: '#ffffff' },
    text = reactory?.muiTheme?.palette?.text || { primary: '#000000' }  ,
  } = reactory?.muiTheme?.palette ?? {};

  const {
    React,
    Material
  } = reactory.getComponents<{
    React: Reactory.React,
    Material: Reactory.Client.Web.IMaterialModule
  }>(["core.FullScreenModal", "material-ui.Material", "react.React"])

  const { useState, useMemo, useCallback } = React;

  const onMessage = useCallback((message: UXChatMessage) => {
    if (message.content === undefined || message.content === null) return;
    const newMessage: UXChatMessage = {
      ...message,
    } as UXChatMessage;

    newMessage.id ??= reactory.utils.uuid();
    newMessage.timestamp ??= new Date();
    newMessage.role ??= 'assistant';
  }, [reactory.utils.uuid]);

  const onError = useCallback((error: Error) => {

  }, []);

  const {
    personas,
    loading: personasLoading,
    error: personasError,
    selectPersona,
    activePersona: selectedPersona,
    getPersona,
  } = usePersonas({
    reactory,
    onMessage,
    onError,
    intialPersonaId: props?.personaId || null,
  });

  const {
    providers,
    error: providersError,
    providerAuthStatuses,
    saveProviderAuth,
    removeProviderAuth,
    revertProviderAuth,
    saveSessionProviderAuth,
    clearSessionProviderAuth,
    getProviderAuthOverride,
    getModelById,
    startProviderSignIn,
    pollProviderSignIn,
    signOutProvider,
    testProvider,
  } = useProviders();

  const Reactor3DAvatarFeature = useFeatureFlag({ 
    featureId: 'reactor.EnableReactor3DAvatar@1.0.0',
    groupId: 'default',
  });

  // const Reactor3DAvatarFeature = { isEnabled : false };

  const scrollToBottom = useCallback((message: any) => {
    const doScroll = () => {
      const chatContainer = document.querySelector('.chat-container');
      if (chatContainer) {
        chatContainer.scrollTop = chatContainer.scrollHeight;
      }
    };

    if (message?.role === 'assistant') {
      requestAnimationFrame(() => setTimeout(doScroll, 100));
    } else {
      requestAnimationFrame(doScroll);
    }
  }, []);

  // Streaming toggle state
  const [streamingEnabled, setStreamingEnabled] = useState<boolean>(true);

  // Client logging state — persisted to localStorage
  const [clientLoggingEnabled, setClientLoggingEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('reactorChat.clientLogging') === 'true';
    } catch {
      return false;
    }
  });

  const handleToggleClientLogging = useCallback((enabled: boolean) => {
    setClientLoggingEnabled(enabled);
    try {
      localStorage.setItem('reactorChat.clientLogging', String(enabled));
    } catch {
      // localStorage unavailable
    }
  }, []);

  // Session cache: preserves chat state per persona so switching back restores the session
  const sessionCache = React.useRef<Map<string, {
    chatState: ChatState;
    isInitialized: boolean;
    sidePanelState?: SidePanelState;
  }>>(new Map());

  // Track the previous session for context sharing when starting a new session with a different agent
  const previousSessionRef = React.useRef<{
    sessionId: string;
    personaId: string;
  } | null>(null);

  // Look up cached session when persona changes
  const cachedSession = React.useMemo(() => {
    if (selectedPersona?.id) {
      return sessionCache.current.get(selectedPersona.id) || undefined;
    }
    return undefined;
  }, [selectedPersona?.id]);

  // Track the active session ID for the session logger — state so changes trigger re-render
  const [activeSessionId, setActiveSessionId] = React.useState<string | undefined>(cachedSession?.chatState?.id);

  // State to hold custom graph data for the visual neuron background
  const [backgroundGraphData, setBackgroundGraphData] = React.useState<any>(null);
  const backgroundGraphSigRef = React.useRef('');
  /** Whether the active conversation has a graph node yet — drives the poll cadence. */
  const graphNodeFoundRef = React.useRef(false);

  // Fetch the conversation's neighborhood subgraph to feed the neuron
  // background and the side-panel neural graph viewer. Polls while the
  // session is active because ProcessConversationWorkflow re-graphs the
  // conversation ~60s after each completed turn; signature comparison keeps
  // state identity stable (and the WebGL scene intact) when nothing changed.
  React.useEffect(() => {
    graphNodeFoundRef.current = false;
    if (!activeSessionId) {
      backgroundGraphSigRef.current = '';
      setBackgroundGraphData(null);
      return;
    }

    let active = true;
    const fetchGraph = async () => {
      try {
        // 1. Search for the node representing the conversation
        const searchRes = await reactory.graphqlQuery<any, any>(`
          query GetConversationNode($conversationId: String!) {
            ReactorConversationNode(conversationId: $conversationId) {
              id
              name
              type
            }
          }
        `, { conversationId: activeSessionId });

        const node = searchRes.data?.ReactorConversationNode;
        graphNodeFoundRef.current = !!node;
        if (!node || !active) return;

        // 2. Fetch its neighborhood subgraph
        const subgraphRes = await reactory.graphqlQuery<any, any>(`
          query ConversationSubgraph($rootId: Int!) {
            ReactorSubgraph(rootId: $rootId, depth: 2, limit: 120, materialize: true) {
              nodes {
                id
                name
                type
              }
              links {
                id
                sourceId
                targetId
              }
            }
          }
        `, { rootId: node.id });

        if (!active) return;

        const subgraph = subgraphRes.data?.ReactorSubgraph;
        if (subgraph && subgraph.nodes && subgraph.nodes.length > 0) {
          const data = {
            nodes: subgraph.nodes.map((n: any) => ({ id: n.id, name: n.name, type: n.type })),
            edges: subgraph.links.map((l: any) => ({ sourceId: l.sourceId, targetId: l.targetId })),
          };
          const sig = graphSignature(data);
          if (sig !== backgroundGraphSigRef.current) {
            backgroundGraphSigRef.current = sig;
            setBackgroundGraphData(data);
          }
        }
      } catch (err) {
        reactory.log('Failed to fetch background graph data for conversation', { err }, 'warn');
      }
    };

    // Self-scheduling rather than a fixed interval: a conversation is only
    // graphed ~60s after a completed turn, so until a node exists there is
    // nothing to refresh and polling hard just burns round-trips.
    let timer: number | null = null;
    const tick = async () => {
      await fetchGraph();
      if (!active) return;
      timer = window.setTimeout(tick, graphNodeFoundRef.current ? 15000 : 60000);
    };
    tick();

    return () => {
      active = false;
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [activeSessionId, reactory]);

  // Session logger — sends client logs to the server's ChatSessionResourceManager
  // Instantiated before chatFactory so it can be passed in.
  const sessionLogger = useSessionLogger(reactory, {
    enabled: clientLoggingEnabled && reactory.isDevelopmentMode(),
    chatSessionId: activeSessionId,
  });

  // Non-streaming chat factory
  /**
   * What this chat is being used for, and what it is attached to.
   *
   * Defaults to "standalone", which is the plain chat experience and keeps the
   * existing behaviour for every caller that does not set it.
   */
  const useCase: ReactorChatUseCase = props?.useCase || 'standalone';
  const hostEdges: ReactorConversationEdge[] = useMemo(
    () => props?.edges || [],
    // Compared by value: a host that rebuilds the array each render would
    // otherwise re-scope the session on every pass.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [JSON.stringify(props?.edges || [])]
  );

  /**
   * Whether to resume the user's most recent conversation on open.
   *
   * The standalone chat picks up where the user left off, which is what makes
   * it feel continuous. An embedded chat should not: opening the assistant
   * beside a document is a fresh request about that document, and resuming
   * last week's unrelated conversation into it would be wrong. Hosts can
   * override either way.
   */
  const autoResume: boolean =
    props?.autoResume !== undefined ? props.autoResume === true : useCase === 'standalone';

  /**
   * Optional host override for the SSE dead-stream window (ms).
   *
   * Read from props — the same place `personaId` / `autoResume` come from — so a
   * deployment can pin the window without editing `useChatFactory`. Undefined in
   * normal operation, where the window is derived from the server's observed
   * heartbeat cadence.
   */
  const sseLivenessTimeoutMs: number | undefined = (() => {
    const raw = props?.sseLivenessTimeoutMs ?? props?.formData?.sseLivenessTimeoutMs;
    const value = typeof raw === 'string' ? Number(raw) : raw;
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : undefined;
  })();

  const chatFactory = useChatFactory({
    reactory,
    persona: selectedPersona,
    protocol: streamingEnabled ? 'sse' : 'graphql',
    existingSession: cachedSession,
    contextFromSessionId: previousSessionRef.current?.sessionId,
    sessionLogger,
    getProviderAuthOverride,
    useCase,
    edges: hostEdges,
    sseLivenessTimeoutMs,
  });


  const {
    chatState,
    busy,
    agentBusy = false,
    sendMessage,
    sendAudio,
    uploadFile,
    pinUserFileForChat,
    unpinUserFileForChat,
    pinFolderForChat,
    unpinFolderForChat,
    pinGraphPerspectiveForChat,
    newChat,
    loadChat,
    loadEarlierHistory = (async () => {}) as () => Promise<void>,
    loadArchivedHistory = (async () => {}) as () => Promise<void>,
    archivedHistoryLoading = false,
    fetchConversationMeta,
    listRecentChats,
    getMostRecentChatForPersona = async () => null,
    setToolApprovalMode,
    chats,
    chatListFilter,
    chatListStatus,
    refreshChatList,
    commitChatSearch,
    loadMoreChats,
    retryChatList,
    deleteChat,
    updateChatData,
    transferToPersona,
    deleteToolCall,
    isInitialized,
    isStreaming = false,
    currentStreamingMessage = '',
    setChatState,
    modelOverride,
    setModelOverride,
    setMaxToolIterations,
    continueToolExecution,
    interruptExecution,
    toolIterationLimitInfo,
    clearToolIterationLimitInfo,
    compactConversation,
    updateSystemPrompt,
    networkStatus = 'idle' as const,
    networkError = null,
    reconnectAttempt: networkReconnectAttempt = 0,
    retryConnection,
    dismissNetworkError,
    sseConnected = false,
    sseIsReconnecting = false,
    sseDisconnect = undefined as (() => void) | undefined,
    sseReconnect = undefined as (() => void) | undefined,
    pendingToolCallResume = null as any,
    resumePendingToolCalls = (async () => {}) as () => Promise<void>,
    dismissPendingToolCalls = (() => {}) as () => void,
    chatLoading = false,
    waitingClientToolCalls = [],
    hasWaitingClientToolCalls = false,
    drainWaitingClientToolCalls = (async () => {}) as () => Promise<void>,
  } = {
    ...chatFactory,
    currentStreamingMessage: '',
  };

  const executingToolCount = React.useMemo(() => {
    if (!agentBusy || !chatState?.history?.length) return 0;
    const lastMsg = chatState.history[chatState.history.length - 1];
    if (lastMsg?.role === 'assistant' && Array.isArray(lastMsg.tool_calls)) {
      return (lastMsg.tool_calls as any[]).filter(tc => !tc.status || tc.status === 'running' || tc.status === 'pending').length;
    }
    return 0;
  }, [agentBusy, chatState?.history]);

  // Derived chat activity status
  const chatStatusInfo = useChatStatus({
    busy: agentBusy,
    isStreaming,
    toolIterationLimitInfo,
    pendingToolCallResume: !!pendingToolCallResume,
    executingToolCount,
    waitingClientToolCount: waitingClientToolCalls?.length || 0,
  });

  /**
   * The user's most recently touched conversations, across every persona. The
   * FAB stack tracks these rather than `chats`, which is scoped to the selected
   * persona and so only ever showed the current agent's own history.
   */
  const [recentSessions, setRecentSessions] = React.useState<ChatState[]>([]);
  React.useEffect(() => {
    let cancelled = false;
    listRecentChats(10).then((list) => {
      if (!cancelled) setRecentSessions((list || []) as ChatState[]);
    });
    return () => { cancelled = true; };
  }, [listRecentChats, chatState?.id]);

  // Track multi-session and sub-agent background streams and unread statuses
  const {
    backgroundSessions,
    clearUnread,
  } = useSessionStreamHub({
    reactory,
    activeSessionId: chatState?.id,
    activePersonaId: selectedPersona?.id,
    chats,
    recentSessions,
    subAgents: chatState?.chats,
    getPersona,
    // Hand a running turn's status over to the background tracker when the user
    // navigates away, so the session's FAB stays busy through the handover.
    activeSessionStatus:
      chatStatusInfo.status === 'thinking' ||
      chatStatusInfo.status === 'streaming' ||
      chatStatusInfo.status === 'executing_tools'
        ? chatStatusInfo.status
        : 'idle',
    // Loading a conversation needs the socket budget for its GraphQL calls.
    deferConnections: chatLoading,
    sessionLogger,
  });

  const navigate = useNavigate();
  const location = useLocation();

    // Parse query params for personaId and sessionId
  const queryParams = React.useMemo(() => {
    const params = new URLSearchParams(location.search);
    return {
      personaId: params.get('personaId'),
      sessionId: params.get('sessionId'),
    };
  }, [location.search]);

  const autoInitInProgress = React.useRef(false);
  // Track whether the initial chat list has been loaded for the current persona
  const chatListLoadedForPersonaRef = React.useRef<string | null>(null);

  /**
   * Load the conversation list for a specific persona and remember that we did.
   * Used when a selection switches agent, so the history panel shows the new
   * agent's conversations immediately.
   */
  const refreshChatListForPersona = useCallback(
    async (personaId: string) => {
      try {
        // One list state: patch the persona but keep the committed search term,
        // and restart the paging window for the newly scoped list.
        await refreshChatList(
          { personaId, use_case: useCase, edges: hostEdges },
          { preserveWindow: false },
        );
      } catch (error) {
        reactory.log('ReactorChat: Failed to refresh chat list for persona', { error, personaId }, 'warning');
      } finally {
        chatListLoadedForPersonaRef.current = personaId;
      }
    },
    [refreshChatList, useCase, hostEdges, reactory],
  );

  const handleSessionSwitch = useCallback((sessionId: string, personaId?: string) => {
    clearUnread(sessionId);
    if (chatState?.id === sessionId) return;

    // Prefer the caller's explicit persona, then the session's own persona —
    // looked up from the lists we already hold — before falling back to the
    // URL or the current selection. Otherwise switching to a background session
    // owned by another agent would keep this agent on screen.
    const knownSession =
      (backgroundSessions || []).find((s: any) => s.sessionId === sessionId) ||
      (chats || []).find((c: any) => c.id === sessionId) ||
      (recentSessions || []).find((c: any) => c.id === sessionId);

    const target = resolveChatSelectionTarget({
      sessionId,
      explicitPersonaId: personaId,
      chat: knownSession as any,
      queryPersonaId: queryParams.personaId,
      selectedPersonaId: selectedPersona?.id,
    });

    if (!target.sessionId || !target.personaId) return;

    if (isPersonaSwitch(target, selectedPersona?.id)) {
      selectPersona(target.personaId);
      chatListLoadedForPersonaRef.current = null;
      void refreshChatListForPersona(target.personaId);
    }

    navigate({
      pathname: location.pathname,
      search: `?sessionId=${target.sessionId}&personaId=${target.personaId}`,
    });
    loadChat(target.sessionId);
  }, [clearUnread, chatState?.id, backgroundSessions, chats, recentSessions, queryParams.personaId, selectedPersona?.id, selectPersona, refreshChatListForPersona, navigate, location.pathname, loadChat]);

  // Keep session ID in sync so useSessionLogger picks it up
  React.useEffect(() => {
    if (chatState?.id && chatState.id !== activeSessionId) {
      setActiveSessionId(chatState.id);
    }
  }, [chatState?.id, activeSessionId]);

  // ChatList message action callbacks — defined unconditionally to satisfy Rules of Hooks
  const handleRetryMessage = React.useCallback((message: any) => {
    const content = message?.content;
    if (typeof content === 'string') {
      sendMessage(content, chatState?.id);
      return;
    }
    if (Array.isArray(content)) {
      const text = content
        .filter((part: any) => part?.type === 'text' && typeof part.text === 'string')
        .map((part: any) => part.text)
        .join('\n');
      const images = content
        .filter((part: any) => part?.type === 'image_url' && part.image_url?.url)
        .map((part: any) => part.image_url.url as string);
      if (text || images.length > 0) {
        sendMessage(text, chatState?.id, images.length > 0 ? images : undefined);
      }
    }
  }, [sendMessage, chatState?.id]);

  const handleRateMessage = React.useCallback((message: any, rating: any) => {
    reactory.log(`Message rated: ${rating}`, { message });
  }, [reactory]);

  const handleCopyMessage = React.useCallback((message: any) => {
    if (message.content && navigator.clipboard) {
      navigator.clipboard.writeText(message.content).then(() => {
        reactory.log('Message copied to clipboard');
      }).catch((err) => {
        reactory.error('Failed to copy message', err);
      });
    }
  }, [reactory]);

  const handleDismissError = React.useCallback((message: any) => {
    setChatState((prevState) => ({
      ...prevState,
      history: prevState.history.filter((msg) => msg.id !== message.id),
    }));
  }, [setChatState]);

  const handleDeleteToolCall = React.useCallback((message: any, callId: string) => {
    deleteToolCall(callId, message?.id);
  }, [deleteToolCall]);

  // Persist side panel state to server (debounced by useSidePanel)
  const handleSidePanelPersist = React.useCallback((state: SidePanelState) => {
    const sessionId = chatState?.id;
    if (!sessionId) return;
    reactory.graphqlMutation(
      `mutation ReactorSetSidePanelState($chatSessionId: String!, $sidePanelState: ReactorSidePanelStateInput!) {
        ReactorSetSidePanelState(chatSessionId: $chatSessionId, sidePanelState: $sidePanelState) { id }
      }`,
      { chatSessionId: sessionId, sidePanelState: state },
    ).catch((err) => {
      reactory.log(`Failed to persist side panel state: ${err?.message}`, {}, 'warning');
    });
  }, [chatState?.id, reactory]);

  // Side panel for agent-mounted components and forms
  const {
    panelState: sidePanelState,
    setPanelState: setSidePanelState,
    actions: sidePanelActions,
    togglePanel: toggleSidePanel,
  } = useSidePanel(undefined, handleSidePanelPersist);

  // Restore side panel state: prefer server-persisted state (from loadChat),
  // fall back to session cache, then empty state.
  React.useEffect(() => {
    if (selectedPersona?.id) {
      // Server-persisted state is stored in chatState.sidePanelState by loadChat
      const serverState = (chatState as any)?.sidePanelState;
      if (serverState && Array.isArray(serverState.items) && serverState.items.length > 0) {
        setSidePanelState({
          items: serverState.items.map((item: any) => ({
            ...item,
            // Merge persisted props with the reactory SDK instance
            props: { ...(item.props || {}), reactory },
          })),
          activeItemId: serverState.activeItemId,
          isOpen: serverState.isOpen,
        });
        return;
      }
      // Fall back to client session cache
      const cached = sessionCache.current.get(selectedPersona.id);
      if (cached?.sidePanelState) {
        setSidePanelState(cached.sidePanelState);
      } else {
        setSidePanelState({ items: [], activeItemId: undefined, isOpen: false });
      }
    }
  }, [selectedPersona?.id, chatState?.id, (chatState as any)?.sidePanelState, setSidePanelState, reactory]);

  // Inject side panel actions into chatState so client macros can access them
  React.useEffect(() => {
    if (chatState && !chatState.sidePanel) {
      setChatState((prev) => ({ ...prev, sidePanel: sidePanelActions }));
    }
  }, [chatState?.sidePanel, sidePanelActions, setChatState]);

  /**
   * Host bindings, letting the agent read and write the fields of whatever
   * component embedded this chat.
   *
   * Held in a ref and read through a stable accessor: the host re-renders as
   * the user types, and putting the live values straight into chatState would
   * either churn the session state on every keystroke or leave macros holding
   * a stale closure over the first render's props.
   */
  const hostBindingRef = React.useRef<{
    onChange?: (key: string, data: unknown) => void;
    fields?: HostEditableField[] | (() => HostEditableField[]);
  }>({ onChange: props?.onChange, fields: props?.editableFields });

  hostBindingRef.current = {
    onChange: props?.onChange,
    fields: props?.editableFields,
  };

  /**
   * The field list may be given as an array or as an accessor. A host that
   * re-renders as the user types should pass an accessor, so the array
   * identity does not churn through the memoised panels above this chat.
   */
  const readHostFields = (): HostEditableField[] => {
    const { fields } = hostBindingRef.current;
    if (typeof fields === 'function') return fields() || [];
    return fields || [];
  };

  const hostActions: HostActions = useMemo(
    () => ({
      getFields: () => readHostFields(),
      applyChange: (key: string, data: unknown) => {
        const { onChange } = hostBindingRef.current;
        const fields = readHostFields();
        if (typeof onChange !== 'function') {
          return { accepted: false, message: 'The host did not supply an onChange handler.' };
        }

        // The macro checks this too, but the host contract is the last line of
        // defence against a write to a field that was never offered.
        const field = (fields || []).find((f) => f.key === key);
        if (!field) return { accepted: false, message: `"${key}" is not an editable field.` };
        if (field.readOnly) return { accepted: false, message: `"${key}" is read-only.` };

        onChange(key, data);
        return { accepted: true };
      },
    }),
    []
  );

  // Only attached when the host actually offered fields, so a chat that is not
  // embedded in an editing surface advertises no host capability at all.
  const hasHostBinding = typeof props?.onChange === 'function';

  React.useEffect(() => {
    if (!chatState) return;
    if (hasHostBinding && !chatState.hostBindings) {
      setChatState((prev) => ({ ...prev, hostBindings: hostActions } as ChatState));
    }
  }, [chatState?.hostBindings, hasHostBinding, hostActions, setChatState]);

  const {
    findMacroByAlias,
    executeMacro
  } = useMacros({
    reactory,
    chatState,
    onMacroCallResult: (result) => {
    },
    onMacroCallError: (error) => {
    },
    onClientToolComplete: chatFactory.completeClientToolCalls,
  })

  // Voice / speech services
  const speech = useSpeechServices({
    reactory,
    personaId: selectedPersona?.id,
    chatSessionId: chatState?.id,
  });

  const {
    Button,
    Icon,
    IconButton,
    Grid,
    Typography,
    Box,
    List,
    ListItem,
    ListItemText,
    Menu,
    MenuItem,
    Paper,
    Avatar,
    Divider,
    Fab,
    Tooltip,
    Chip,
    Switch,
    Checkbox,
    Badge,
    Skeleton,
  } = Material.MaterialCore;

  const {
    Tune,
    Person,
    Chat,
    Description,
    Star,
    History,
    AttachFile,
    Construction,
    FolderOpen,
    Checklist,
    BugReport,
    AccountTree,
    Terminal,
    Psychology,
    Face,
    ChevronRight,
    NavigateNext,
    ArrowBack,
    SwapHoriz,
  } = Material.MaterialIcons;

  // Memoize the filtered messages to prevent unnecessary re-renders
  const messages = useMemo(() => {
    if (!chatState?.history) {
      // If streaming and we have a partial message, show it
      if (isStreaming && currentStreamingMessage) {
        return [{
          id: 'streaming-temp',
          timestamp: new Date(),
          role: 'assistant',
          content: currentStreamingMessage,
          sessionId: chatState?.id,
          isStreaming: true, // Flag to identify streaming message
        } as UXChatMessage];
      }
      return [];
    }

    const newMessages = chatState.history.map((message: UXChatMessage) => ({
      ...message,
      id: message.id || reactory.utils.uuid(),
      timestamp: message.timestamp || new Date(),
    }));

    // filter out any system messages and tool result messages
    const filteredMessages = newMessages.filter((msg) => {
      // Filter out system messages
      if (msg.role === 'system') return false;

      // Filter out tool result messages (role 'tool')
      if (msg.role === 'tool') return false;

      // Filter out messages that look like tool execution results but have wrong role
      if (msg.role === 'assistant' && msg.content && typeof msg.content === 'string' &&
        (msg.content.includes('Tool 1 (') || msg.content.includes('Multiple tools executed successfully:'))) {
        return false;
      }

      // Filter out assistant messages with no displayable content
      // (e.g. empty continuation responses after tool completion)
      if (msg.role === 'assistant' &&
        (!msg.content || (typeof msg.content === 'string' && msg.content.trim().length === 0)) &&
        (!msg.tool_calls || msg.tool_calls.length === 0) &&
        (!msg.thinking || msg.thinking.trim().length === 0) &&
        (!msg.images || msg.images.length === 0)) {
        return false;
      }

      return true;
    });

    console.log('ReactorChat: Filtered messages:', filteredMessages.map(msg => ({
      id: msg.id,
      role: msg.role,
      content: typeof msg.content === 'string' ? msg.content.substring(0, 50) + '...' : msg.content
    })));

    // Add streaming message if active
    if (isStreaming && currentStreamingMessage) {
      filteredMessages.push({
        id: 'streaming-temp',
        timestamp: new Date(),
        role: 'assistant',
        content: currentStreamingMessage,
        sessionId: chatState?.id,
        isStreaming: true, // Flag to identify streaming message
      } as UXChatMessage);
    }

    return filteredMessages;
  }, [chatState?.history, reactory.utils.uuid, isStreaming, currentStreamingMessage, chatState?.id]);

  // Only scroll when messages actually change
  React.useEffect(() => {
    if (messages.length > 0) {
      scrollToBottom(messages[messages.length - 1]);
    }
  }, [messages.length, scrollToBottom]);


  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [personaPanelOpen, setPersonaPanelOpen] = useState<boolean>(false);
  const [toolsPanelOpen, setToolsPanelOpen] = useState<boolean>(false);
  const [enabledTools, setEnabledTools] = useState<Set<string>>(new Set());
  const [chatHistoryPanelOpen, setChatHistoryPanelOpen] = useState<boolean>(false);
  const [recordingPanelOpen, setRecordingPanelOpen] = useState<boolean>(false);
  const [speechTranscript, setSpeechTranscript] = useState<string>('');
  const [recordingCountdown, setRecordingCountdown] = useState<number | null>(null);
  const [filesPanelOpen, setFilesPanelOpen] = useState<boolean>(false);
  const [todosPanelOpen, setTodosPanelOpen] = useState<boolean>(false);
  const [debugPanelOpen, setDebugPanelOpen] = useState<boolean>(false);
  const [subAgentsPanelOpen, setSubAgentsPanelOpen] = useState<boolean>(false);

  // Manual conversation-metadata editor (title/summary/tags/status icon+colour).
  const [chatDataEditorOpen, setChatDataEditorOpen] = useState<boolean>(false);
  const [chatDataEditorChat, setChatDataEditorChat] = useState<ChatState | null>(null);

  // Explicit "transfer this conversation to another agent" dialog.
  const [chatTransferOpen, setChatTransferOpen] = useState<boolean>(false);

  // Parent session meta for the breadcrumb bar. Only populated when the
  // active session is a sub-agent child (chatState.parentSessionId set).
  const [parentMeta, setParentMeta] = useState<{ id: string; title?: string; personaId?: string } | null>(null);

  React.useEffect(() => {
    const parentId = chatState?.parentSessionId;
    if (!parentId) {
      setParentMeta(null);
      return;
    }
    if (parentMeta?.id === parentId) return;
    let cancelled = false;
    fetchConversationMeta(parentId).then((meta) => {
      if (!cancelled && meta) setParentMeta(meta);
    });
    return () => { cancelled = true; };
  }, [chatState?.parentSessionId, parentMeta?.id, fetchConversationMeta]);

  // File explorer sidebar — docked inline panel (left or right)
  const [fileExplorerOpen, setFileExplorerOpen] = useState<boolean>(
    () => chatState?.fileExplorer?.open ?? false
  );
  const [fileExplorerDock, setFileExplorerDock] = useState<DockSide>(() => {
    if (chatState?.fileExplorer?.dock) return chatState.fileExplorer.dock;
    try {
      const saved = localStorage.getItem('reactorChat.fileExplorerDock');
      return (saved === 'left' || saved === 'right') ? saved : 'right';
    } catch {
      return 'right';
    }
  });
  const [fileExplorerWorkspace, setFileExplorerWorkspace] = useState<string | null>(() => {
    if (chatState?.fileExplorer?.activeWorkspace) return chatState.fileExplorer.activeWorkspace;
    try {
      return localStorage.getItem('reactorChat.activeWorkspace') || null;
    } catch {
      return null;
    }
  });
  const [fileExplorerWorkspaceName, setFileExplorerWorkspaceName] = useState<string | null>(() => {
    if (chatState?.fileExplorer?.activeWorkspaceName) return chatState.fileExplorer.activeWorkspaceName;
    try {
      return localStorage.getItem('reactorChat.activeWorkspaceName') || null;
    } catch {
      return null;
    }
  });

  React.useEffect(() => {
    if (chatState?.fileExplorer) {
      if (chatState.fileExplorer.open !== undefined) setFileExplorerOpen(chatState.fileExplorer.open);
      if (chatState.fileExplorer.dock) setFileExplorerDock(chatState.fileExplorer.dock);
      if (chatState.fileExplorer.activeWorkspace !== undefined) setFileExplorerWorkspace(chatState.fileExplorer.activeWorkspace);
      if (chatState.fileExplorer.activeWorkspaceName !== undefined) setFileExplorerWorkspaceName(chatState.fileExplorer.activeWorkspaceName);
    }
  }, [chatState?.fileExplorer]);

  const updateChatStateFileExplorer = useCallback((updates: Partial<IFileExplorerState>) => {
    setChatState(prev => {
      if (!prev) return prev;
      const currentFe = prev.fileExplorer || {};
      return {
        ...prev,
        fileExplorer: { ...currentFe, ...updates }
      };
    });
  }, [setChatState]);

  const handleFileExplorerToggle = useCallback(() => {
    setFileExplorerOpen(prev => {
      const next = !prev;
      updateChatStateFileExplorer({ open: next });
      return next;
    });
  }, [updateChatStateFileExplorer]);

  const handleFileExplorerClose = useCallback(() => {
    setFileExplorerOpen(false);
    updateChatStateFileExplorer({ open: false });
  }, [updateChatStateFileExplorer]);

  const handleFileExplorerDockChange = useCallback((dock: DockSide) => {
    setFileExplorerDock(dock);
    updateChatStateFileExplorer({ dock });
    try {
      localStorage.setItem('reactorChat.fileExplorerDock', dock);
    } catch {
      // localStorage unavailable — ignore
    }
  }, [updateChatStateFileExplorer]);

  const handleFileExplorerWorkspaceChange = useCallback((workspace: string | null, workspaceName: string | null) => {
    setFileExplorerWorkspace(workspace);
    setFileExplorerWorkspaceName(workspaceName);
    updateChatStateFileExplorer({ activeWorkspace: workspace, activeWorkspaceName: workspaceName });
    try {
      if (workspace) {
        localStorage.setItem('reactorChat.activeWorkspace', workspace);
        localStorage.setItem('reactorChat.activeWorkspaceName', workspaceName || '');
      } else {
        localStorage.removeItem('reactorChat.activeWorkspace');
        localStorage.removeItem('reactorChat.activeWorkspaceName');
      }
    } catch {
      // localStorage unavailable — ignore
    }
  }, [updateChatStateFileExplorer]);

  const [headerOpen, setHeaderOpen] = useState<boolean>(false);
  const [chatMenuAnchor, setChatMenuAnchor] = useState<null | HTMLElement>(null);
  const [chatHistoryOpen, setChatHistoryOpen] = useState(false);
  const [selectedChats, setSelectedChats] = useState([]);

  // Track manual navigation to prevent redundant operations
  const isManualNavigation = React.useRef(false);

  // Reset selectedChats when chat history closes
  React.useEffect(() => {
    if (!chatHistoryOpen) {
      setSelectedChats([]);
    }
  }, [chatHistoryOpen]);

  // Initialize all tools as enabled by default
  React.useEffect(() => {
    if (chatState?.tools && chatState.tools.length > 0) {
      const toolNames = chatState.tools.map(tool => tool.function?.name).filter(Boolean);
      setEnabledTools(new Set(toolNames));
    } else {
      // Clear enabled tools if no tools are available
      setEnabledTools(new Set());
    }
  }, [chatState?.tools, selectedPersona?.id]);

  // Clear panel states when persona or chat session changes
  React.useEffect(() => {
    // Close all panels when persona or session changes
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);

    // Clear other session-related states
    setSelectedChats([]);
    setChatMenuAnchor(null);
    setHeaderOpen(false);
  }, [selectedPersona?.id, chatState?.id]);

  // Set active persona from query param if personas loaded
  React.useEffect(() => {
    if (personas && personas.length > 0 && queryParams.personaId) {
      const found = personas.find(p => p.id === queryParams.personaId);
      if (found && selectedPersona?.id !== found.id) {
        reactory.log(`ReactorChat: Selecting persona from URL param: ${found.name} (${found.id})`);
        selectPersona(found.id);
      }
    }
  }, [personas, queryParams.personaId, selectedPersona?.id, selectPersona]);

  // Reconcile selectedPersona with the loaded session's personaId, but ONLY
  // when the URL is not driving persona selection. This covers the breadcrumb
  // "back to parent" path, where we navigate to `?sessionId=parentId` without
  // a personaId and the loaded parent may own a different persona than the
  // sub-agent we just left. When the URL carries a personaId (agent switch
  // via the persona panel, or sub-agent selection via the Sub-agents panel),
  // the URL-driven effect above is the sole authority — reconciling here too
  // would fight it and cause a selectPersona(A) ↔ selectPersona(B) loop.
  React.useEffect(() => {
    if (!chatState?.personaId) return;
    if (queryParams.personaId) return;
    if (selectedPersona?.id === chatState.personaId) return;
    const found = personas?.find(p => p.id === chatState.personaId);
    if (found) {
      reactory.log(`ReactorChat: Switching persona to match loaded session: ${found.name} (${found.id})`);
      selectPersona(found.id);
    }
  }, [chatState?.personaId, selectedPersona?.id, personas, queryParams.personaId, selectPersona, reactory]);

  // Optionally, load chat session if sessionId is present
  React.useEffect(() => {
    console.log('ReactorChat: Chat loading useEffect triggered', {
      sessionId: queryParams.sessionId,
      currentChatId: chatState?.id,
      agentBusy,
      isManualNavigation: isManualNavigation.current
    });

    // Deliberately NOT gated on agent activity. Switching conversation while a
    // response streams is a legitimate thing to do — `loadChat` tears the old
    // transport down and the session id filter in useChatFactory drops any
    // events still in flight for the session we left.
    if (isManualNavigation.current) {
      console.log('ReactorChat: Skipping chat load - manual navigation in progress');
      return;
    }

    // Resolve the URL persona before loading its conversation. Otherwise the
    // persona-change effect can reset state while this load is committing.
    if (personasLoading || !selectedPersona?.id) return;
    if (queryParams.personaId && selectedPersona.id !== queryParams.personaId) return;

    if (queryParams.sessionId && chatState?.id !== queryParams.sessionId) {
      reactory.log(`ReactorChat: Loading chat from URL param: ${queryParams.sessionId}`);
      loadChat(queryParams.sessionId);
    }
  }, [queryParams.sessionId, queryParams.personaId, personasLoading, selectedPersona?.id, chatState?.id, loadChat]);

  // Load chat list and auto-resume/init when persona changes.
  // The chat list is also refreshed when the history panel is opened.
  useEffect(() => {
    if (!selectedPersona?.id) return;

    // Skip if we already loaded the chat list for this persona
    if (chatListLoadedForPersonaRef.current === selectedPersona.id) return;

    // Skip refresh during manual navigation to prevent redundant calls
    if (isManualNavigation.current) {
      return;
    }

    chatListLoadedForPersonaRef.current = selectedPersona.id;

    (async () => {
      reactory.log(`ReactorChat: Loading chat list for persona: ${selectedPersona?.name || 'none'}`);

      // Two different questions, asked separately and on purpose:
      //
      //   1. DISPLAY  — what should the history panel list? That is the
      //      committed (possibly SEARCH-FILTERED) list, refreshed here so a
      //      persona switch shows the new persona's rows. Its return value is
      //      deliberately ignored below.
      //   2. RESUME   — which conversation should this persona open? That must
      //      be the persona's most recent conversation, resolved from an
      //      UNFILTERED probe. Deriving it from the filtered list would let a
      //      committed search term decide the user's session: an old matching
      //      thread instead of their latest one, or — when nothing matches — a
      //      silently created new conversation.
      //
      // Both are scoped to the host's use case / edges so an embedded chat only
      // ever sees its own conversations.
      const [, recentChat] = await Promise.all([
        refreshChatList(
          { personaId: selectedPersona?.id, use_case: useCase, edges: hostEdges },
          { preserveWindow: false },
        ),
        autoResume
          ? getMostRecentChatForPersona(selectedPersona.id)
          : Promise.resolve(null),
      ]);

      // Auto-initialize session when we have personaId but no sessionId in URL.
      // We check whether the current chatState already belongs to this persona
      // to avoid re-initializing when state is already correct.
      const currentPersonaId = chatState?.persona?.id || chatState?.botId;
      const alreadyOnPersona = currentPersonaId === selectedPersona.id && chatState?.id;

      if (
        selectedPersona?.id &&
        !queryParams.sessionId &&
        !alreadyOnPersona &&
        !autoInitInProgress.current
      ) {
        autoInitInProgress.current = true;
        isManualNavigation.current = true;
        try {
          // Resume the most recent chat if one exists and this use case wants
          // continuity. When it does not, fall through to a fresh session so
          // the host's pre-filled prompt starts a new conversation.
          //
          // `recentChat` is the unfiltered probe result — never the history
          // panel's list, which may be narrowed by a committed search term.
          const target = resolveAutoSessionTarget({ autoResume, recent: recentChat });
          if (target.kind === 'resume') {
            reactory.log(`ReactorChat: Resuming latest session ${target.sessionId}`);
            navigate({
              pathname: location.pathname,
              search: `?sessionId=${target.sessionId}&personaId=${selectedPersona.id}`,
            });
            await loadChat(target.sessionId);
          } else {
            // No existing chats — create a new session
            reactory.log(`ReactorChat: Auto-initializing new session for persona ${selectedPersona.name}`);
            const sessionId = await newChat();
            if (sessionId) {
              navigate({
                pathname: location.pathname,
                search: `?sessionId=${sessionId}&personaId=${selectedPersona.id}`,
              });
              await loadChat(sessionId);
            }
          }
        } catch (error) {
          reactory.error('ReactorChat: Auto-initialization failed', error);
        } finally {
          autoInitInProgress.current = false;
          isManualNavigation.current = false;
        }
      }
    })();
  }, [selectedPersona?.id, refreshChatList, getMostRecentChatForPersona, useCase, hostEdges, autoResume]);

  const handleHeaderToggle = useCallback(() => setHeaderOpen((open) => !open), []);

  const handleChatMenuOpen = useCallback((event: React.MouseEvent<HTMLElement>) => setChatMenuAnchor(event.currentTarget), []);
  const handleChatMenuClose = useCallback((cb?: () => void) => {
    setChatMenuAnchor(null);
    if (cb) {
      cb();
    }
  }, []);

  const handleChatSelect = useCallback((chat) => {
    // A conversation belongs to the persona that owns it. Resolve from the
    // conversation first — NOT the persona already in the URL — otherwise
    // opening agent B's conversation while agent A is selected would only
    // change the session id and render B's history under agent A.
    const target = resolveChatSelectionTarget({
      chat,
      queryPersonaId: queryParams.personaId,
      selectedPersonaId: selectedPersona?.id,
    });

    sessionLogger?.info(`Chat selected: ${chat.id}`, { chatId: chat.id, previousChatId: chatState?.id, personaId: target.personaId }, 'ReactorChat');
    console.log('ReactorChat: handleChatSelect called', {
      chatId: chat.id,
      currentChatId: chatState?.id,
      targetPersonaId: target.personaId,
      currentPersonaId: selectedPersona?.id,
      isManualNavigation: isManualNavigation.current,
      agentBusy
    });

    handleChatMenuClose(async () => {
      if (!target.sessionId || !target.personaId) {
        reactory.error('ReactorChat: Chat is missing a session or persona id', { chat });
        return;
      }

      // Nothing to do only when both the session and the agent already match.
      if (chatState?.id === target.sessionId && selectedPersona?.id === target.personaId) {
        console.log('ReactorChat: Chat already selected, skipping');
        return;
      }

      // Only a navigation already in progress blocks this. It used to also bail
      // when `busy` was set, which meant that while the agent was working the
      // row was silently dead: the handler returned before `navigate()`, so the
      // URL never changed and the URL-driven loader had nothing to pick up once
      // the agent finished. Deleting a chat had no such guard, which is why
      // delete worked and select did not.
      if (isManualNavigation.current) {
        console.log('ReactorChat: Navigation already in progress, skipping');
        return;
      }

      // Mark as manual navigation to prevent useEffect cascades
      isManualNavigation.current = true;
      console.log('ReactorChat: Starting manual navigation for chat', target.sessionId);

      try {
        // Switch the agent first so the header, prompt, tools and history all
        // belong to the same persona as the conversation being opened.
        if (isPersonaSwitch(target, selectedPersona?.id)) {
          console.log('ReactorChat: Switching persona for selected chat', { from: selectedPersona?.id, to: target.personaId });
          selectPersona(target.personaId);
          // Force the per-persona chat list to reload for the new agent.
          chatListLoadedForPersonaRef.current = null;
        }

        navigate({
          pathname: location.pathname,
          search: `?sessionId=${target.sessionId}&personaId=${target.personaId}`,
        });

        // Load the session and only reset the flag once loading completes
        await loadChat(target.sessionId);

        // Refresh the history list for the owning persona so the panel reflects
        // the agent we just switched to without waiting for a manual refresh.
        if (isPersonaSwitch(target, selectedPersona?.id)) {
          await refreshChatListForPersona(target.personaId);
        }
      } catch (error) {
        reactory.error('ReactorChat: Failed to load selected chat', error);
      } finally {
        isManualNavigation.current = false;
        console.log('ReactorChat: Manual navigation flag reset');
      }
    });
  }, [chatState?.id, selectedPersona?.id, queryParams.personaId, navigate, location.pathname, handleChatMenuClose, loadChat, selectPersona, refreshChatListForPersona, reactory, sessionLogger, agentBusy]);

  const handlePersonaPanelToggle = useCallback(() => {
    // Close other panels first
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(false);
    // Then toggle persona panel
    setPersonaPanelOpen(!personaPanelOpen);
  }, [personaPanelOpen]);

  const handlePersonaPanelClose = useCallback(() => {
    setPersonaPanelOpen(false);
  }, []);

  const handleToolsPanelToggle = useCallback(() => {
    // Close other panels first
    setPersonaPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(false);
    // Then toggle tools panel
    setToolsPanelOpen(!toolsPanelOpen);
  }, [toolsPanelOpen]);

  const handleToolsPanelClose = useCallback(() => {
    setToolsPanelOpen(false);
  }, []);

  const handleToolsChange = useCallback((toolNames: string[]) => {
    setEnabledTools(new Set(toolNames));

    setChatState((prev) => {
      if (!prev) return prev;
      const allAvailableTools = prev.persona?.tools || prev.tools || [];
      const updatedTools = allAvailableTools.filter(
        (t) => t.function?.name && toolNames.includes(t.function.name)
      );

      const allAvailableMacros = prev.persona?.macros || prev.macros || [];
      const updatedMacros = allAvailableMacros.filter((m) => {
        if (Array.isArray(m?.tools) && m.tools.length > 0) {
          return m.tools.some((t: any) => toolNames.includes(t.function?.name || t.name));
        }
        return toolNames.includes(m.alias || m.name) || m.runat === 'client';
      });

      return {
        ...prev,
        tools: updatedTools,
        macros: updatedMacros,
      };
    });
    
    const sessionId = chatState?.id;
    if (sessionId) {
      reactory.graphqlMutation(
        `mutation ReactorUpdateChatTools($chatSessionId: String!, $toolNames: [String]!) {
          ReactorUpdateChatTools(chatSessionId: $chatSessionId, toolNames: $toolNames) { id }
        }`,
        { chatSessionId: sessionId, toolNames }
      ).then(() => {
        if (reactory.amq?.$pub?.def) {
          reactory.amq.$pub.def('reactor.tools.changed', {
            chatSessionId: sessionId,
            tools: toolNames,
          }, 'reactor');
          reactory.amq.$pub.def('tools.changed', {
            chatSessionId: sessionId,
            tools: toolNames,
          }, 'reactor');
        }
      }).catch((err) => {
        reactory.log(`Failed to update session tools: ${err?.message}`, {}, 'warning');
      });
    }
  }, [chatState?.id, reactory, setChatState]);

  const handleToolToggle = useCallback((toolName: string) => {
    setEnabledTools(prev => {
      const newSet = new Set(prev);
      if (newSet.has(toolName)) {
        newSet.delete(toolName);
        sessionLogger?.info(`Tool disabled: ${toolName}`, { toolName }, 'ReactorChat');
      } else {
        newSet.add(toolName);
        sessionLogger?.info(`Tool enabled: ${toolName}`, { toolName }, 'ReactorChat');
      }

      const toolNames = Array.from(newSet);

      setChatState((prevState) => {
        if (!prevState) return prevState;
        const allAvailableTools = prevState.persona?.tools || prevState.tools || [];
        const updatedTools = allAvailableTools.filter(
          (t) => t.function?.name && newSet.has(t.function.name)
        );

        const allAvailableMacros = prevState.persona?.macros || prevState.macros || [];
        const updatedMacros = allAvailableMacros.filter((m) => {
          if (Array.isArray(m?.tools) && m.tools.length > 0) {
            return m.tools.some((t: any) => newSet.has(t.function?.name || t.name));
          }
          return newSet.has(m.alias || m.name) || m.runat === 'client';
        });

        return {
          ...prevState,
          tools: updatedTools,
          macros: updatedMacros,
        };
      });
      
      const sessionId = chatState?.id;
      if (sessionId) {
        reactory.graphqlMutation(
          `mutation ReactorUpdateChatTools($chatSessionId: String!, $toolNames: [String]!) {
            ReactorUpdateChatTools(chatSessionId: $chatSessionId, toolNames: $toolNames) { id }
          }`,
          { chatSessionId: sessionId, toolNames }
        ).then(() => {
          if (reactory.amq?.$pub?.def) {
            reactory.amq.$pub.def('reactor.tools.changed', {
              chatSessionId: sessionId,
              tools: toolNames,
            }, 'reactor');
            reactory.amq.$pub.def('tools.changed', {
              chatSessionId: sessionId,
              tools: toolNames,
            }, 'reactor');
          }
        }).catch((err) => {
          reactory.log(`Failed to update session tools: ${err?.message}`, {}, 'warning');
        });
      }

      return newSet;
    });
  }, [chatState?.id, reactory, setChatState, sessionLogger]);

  // Listen for AMQ tools changed events so client immediately re-resolves chat state and tool count on 4x2 action panel
  React.useEffect(() => {
    if (!reactory || !reactory.amq?.$sub?.def) return;

    const handleToolsChangedEvent = (eventData: any) => {
      reactory.log('AMQ: Tools changed event received', eventData);
      const eventSessionId = eventData?.chatSessionId || eventData?.sessionId;
      if (!eventSessionId || eventSessionId === chatState?.id) {
        if (Array.isArray(eventData?.tools)) {
          const toolNames = eventData.tools
            .map((t: any) => (typeof t === 'string' ? t : t.function?.name || t.name))
            .filter(Boolean);
          setEnabledTools(new Set(toolNames));

          setChatState((prev) => {
            if (!prev) return prev;
            const allAvailableTools = prev.persona?.tools || prev.tools || [];
            const updatedTools = allAvailableTools.filter(
              (t) => t.function?.name && toolNames.includes(t.function.name)
            );
            const allAvailableMacros = prev.persona?.macros || prev.macros || [];
            const updatedMacros = allAvailableMacros.filter((m) => {
              if (Array.isArray(m?.tools) && m.tools.length > 0) {
                return m.tools.some((t: any) => toolNames.includes(t.function?.name || t.name));
              }
              return toolNames.includes(m.alias || m.name) || m.runat === 'client';
            });
            return {
              ...prev,
              tools: updatedTools,
              macros: updatedMacros,
            };
          });
        } else if (chatState?.id) {
          loadChat(chatState.id);
        }
      }
    };

    const sub1: any = reactory.amq.$sub.def('reactor.tools.changed', handleToolsChangedEvent, 'reactor');
    const sub2: any = reactory.amq.$sub.def('tools.changed', handleToolsChangedEvent, 'reactor');
    const sub3: any = reactory.amq.$sub.def('tools.changed', handleToolsChangedEvent, 'chat');
    const sub4: any = reactory.amq.$sub.def('session.tools.changed', handleToolsChangedEvent, 'reactor');

    return () => {
      if (sub1 && typeof sub1.unsubscribe === 'function') sub1.unsubscribe();
      if (sub2 && typeof sub2.unsubscribe === 'function') sub2.unsubscribe();
      if (sub3 && typeof sub3.unsubscribe === 'function') sub3.unsubscribe();
      if (sub4 && typeof sub4.unsubscribe === 'function') sub4.unsubscribe();
    };
  }, [reactory, chatState?.id, loadChat, setChatState]);

  const handleChatHistoryPanelToggle = useCallback(() => {
    // Close other panels first
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(false);
    // Then toggle chat history panel
    const willOpen = !chatHistoryPanelOpen;
    setChatHistoryPanelOpen(willOpen);
    // Refresh the chat list when opening the history panel
    if (willOpen) {
      // Refresh with the COMMITTED filter (search term and host scope included)
      // and keep the loaded window: re-opening the panel must not un-filter the
      // list. The one member that is deliberately cleared is the persona: the
      // history panel groups conversations across agents, which is what the old
      // unscoped `listChats({})` call did — the term survives, the persona scope
      // does not.
      void refreshChatList({ personaId: null });
    }
  }, [chatHistoryPanelOpen, refreshChatList]);

  const handleChatHistoryPanelClose = useCallback(() => {
    setChatHistoryPanelOpen(false);
  }, []);

  // Open the manual editor for a conversation from the history panel.
  const handleChatEdit = useCallback((chat: ChatState) => {
    setChatDataEditorChat(chat);
    setChatDataEditorOpen(true);
  }, []);

  const handleChatDataEditorClose = useCallback(() => {
    setChatDataEditorOpen(false);
    setChatDataEditorChat(null);
  }, []);

  const handleChatDataSave = useCallback(
    async (data: ChatDataInput) => {
      const targetId = chatDataEditorChat?.id;
      if (!targetId) return;
      await updateChatData(targetId, data);
      setChatDataEditorOpen(false);
    },
    [chatDataEditorChat?.id, updateChatData],
  );

  const handleChatTransferOpen = useCallback(() => {
    if (!chatState?.id) return;
    setChatTransferOpen(true);
  }, [chatState?.id]);

  const handleChatTransferClose = useCallback(() => {
    setChatTransferOpen(false);
  }, []);

  /**
   * Explicit handover: create a new conversation for the target agent seeded
   * with this one's context, then switch to it. The source conversation is left
   * intact and linked as the new session's parent.
   */
  const handleChatTransfer = useCallback(
    async (targetPersonaId: string) => {
      const targetPersona = personas?.find((p: any) => p.id === targetPersonaId);
      const sourceSessionId = chatState?.id;
      if (!targetPersona || !sourceSessionId) {
        throw new Error('No active conversation to transfer');
      }

      isManualNavigation.current = true;
      try {
        const newSessionId = await transferToPersona(targetPersona, sourceSessionId);
        if (!newSessionId) throw new Error('The transfer did not return a session');

        // Adopt the receiving agent, then navigate to the seeded session.
        selectPersona(targetPersona.id);
        chatListLoadedForPersonaRef.current = null;

        navigate({
          pathname: location.pathname,
          search: `?sessionId=${newSessionId}&personaId=${targetPersona.id}`,
        });

        await loadChat(newSessionId);
        await refreshChatListForPersona(targetPersona.id);

        setChatTransferOpen(false);
      } catch (error) {
        reactory.error('ReactorChat: Failed to transfer conversation', error);
        throw error;
      } finally {
        isManualNavigation.current = false;
      }
    },
    [personas, chatState?.id, transferToPersona, selectPersona, navigate, location.pathname, loadChat, refreshChatListForPersona, reactory],
  );

  // Hoisted out of the JSX: as an inline arrow this prop was new on every
  // render, so ChatHistoryPanel could never be skipped by its memo.
  //
  // Every one of these is a stable callback (the hook returns `useCallback`
  // wrappers over refs), which is what keeps `arePanelPropsEqual` — a shallow
  // `Object.is` comparison — from re-rendering the panel on every parent pass.

  /**
   * Commit a search term into the list state. The panel calls this on Enter and
   * after the typing debounce; it is never called per keystroke.
   */
  const handleChatHistorySearch = useCallback((query: string) => {
    void commitChatSearch(query);
  }, [commitChatSearch]);

  /** Append the next page of conversations. */
  const handleChatHistoryLoadMore = useCallback(() => {
    void loadMoreChats();
  }, [loadMoreChats]);

  /** Retry the last failed history-list request. */
  const handleChatHistoryRetry = useCallback(() => {
    void retryChatList();
  }, [retryChatList]);


  const handleRecordingPanelToggle = useCallback(() => {
    // Close other panels first
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(false);
    // Then toggle recording panel
    setRecordingPanelOpen(!recordingPanelOpen);
  }, [recordingPanelOpen]);

  const handleRecordingPanelClose = useCallback(() => {
    setRecordingPanelOpen(false);
  }, []);

  // Voice mode toggle — starts or ends a voice session
  // Auto-speak responses state — persisted to localStorage
  const [autoSpeakEnabled, setAutoSpeakEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('reactorChat.autoSpeak') === 'true';
    } catch {
      return false;
    }
  });

  const handleAutoSpeakToggle = useCallback(() => {
    setAutoSpeakEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('reactorChat.autoSpeak', String(next));
      } catch {
        // localStorage unavailable
      }
      return next;
    });
  }, []);

  const handleVoiceModeToggle = useCallback(async () => {
    if (!selectedPersona?.id) return;
    sessionLogger?.info('Voice mode toggled', { personaId: selectedPersona.id, chatSessionId: chatState?.id }, 'ReactorChat');
    const wasActive = speech.state.voiceModeActive;
    if (!wasActive) {
      setAutoSpeakEnabled(true);
    }
    await speech.toggleVoiceMode(selectedPersona.id, chatState?.id);
  }, [selectedPersona?.id, chatState?.id, speech]);

  // Track last spoken message ID to avoid repeating speech for the same message
  const lastSpokenMessageIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!shouldAutoRead(autoSpeakEnabled, isStreaming, chatLoading, speech.state.voiceModeActive)) return;
    if (!messages || messages.length === 0) return;

    const lastMsg = messages[messages.length - 1];
    if (!lastMsg || lastMsg.role !== 'assistant') return;
    if (!lastMsg.content || typeof lastMsg.content !== 'string' || !lastMsg.content.trim()) return;
    if (lastMsg.id === 'streaming-temp') return;
    if (lastSpokenMessageIdRef.current === lastMsg.id) return;

    lastSpokenMessageIdRef.current = lastMsg.id;
    speech.speakText(lastMsg.content, lastMsg.voice, 1.0, lastMsg.responseLanguage);
  }, [messages, autoSpeakEnabled, isStreaming, chatLoading, selectedPersona, speech]);

  const clearAutoSendTimer = useCallback(() => {
    if (autoSendTimerRef.current) {
      clearInterval(autoSendTimerRef.current);
      autoSendTimerRef.current = null;
    }
    setRecordingCountdown(null);
  }, []);

  // Called when a recording finishes — sends audio through voice pipeline or as a message
  const handleVoiceRecordingComplete = useCallback(async (audioBlob: Blob) => {
    setSpeechTranscript('');
    clearAutoSendTimer();
    setRecordingCountdown(null);

    if (!speech.state.voiceModeActive) {
      if (chatState?.id) {
        await sendAudio(audioBlob, chatState.id);
      }
      return;
    }

    // Add a user "audio message" placeholder to the chat history
    setChatState((prevState) => ({
      ...prevState,
      history: [...prevState.history, {
        id: reactory.utils.uuid(),
        role: 'user',
        content: '🎤 Voice message',
        timestamp: new Date(),
        sessionId: chatState?.id,
      } as UXChatMessage],
    }));

    await speech.sendVoiceMessage(audioBlob, (aiResponseText, _audioResponse, voiceResponse) => {
      // Add the AI's text response to the chat history
      // (TTS playback is handled automatically by useSpeechServices)
      if (aiResponseText) {
        setChatState((prevState) => ({
          ...prevState,
          history: [...prevState.history, {
            id: reactory.utils.uuid(),
            role: 'assistant',
            content: aiResponseText,
            responseLanguage: voiceResponse?.__typename === 'ReactorVoiceChatMessage' ? voiceResponse.language : undefined,
            voice: voiceResponse?.__typename === 'ReactorVoiceChatMessage' ? voiceResponse.voice : undefined,
            speechProviderId: voiceResponse?.__typename === 'ReactorVoiceChatMessage' ? voiceResponse.providerId : undefined,
            speechEngine: voiceResponse?.__typename === 'ReactorVoiceChatMessage' ? voiceResponse.engine : undefined,
            timestamp: new Date(),
            sessionId: chatState?.id,
          } as UXChatMessage],
        }));
      }
    });
  }, [speech, chatState?.id, setChatState, reactory, sendAudio, clearAutoSendTimer]);

  const handleFilesPanelToggle = useCallback(() => {
    // Close other panels first
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(false);
    // Then toggle files panel
    setFilesPanelOpen(!filesPanelOpen);
  }, [filesPanelOpen]);

  const handleFilesPanelClose = useCallback(() => {
    setFilesPanelOpen(false);
  }, []);

  const handleTodosPanelToggle = useCallback(() => {
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(false);
    setTodosPanelOpen(!todosPanelOpen);
  }, [todosPanelOpen]);

  const handleTodosPanelClose = useCallback(() => {
    setTodosPanelOpen(false);
  }, []);

  const handleSubAgentsPanelToggle = useCallback(() => {
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setDebugPanelOpen(false);
    setSubAgentsPanelOpen(!subAgentsPanelOpen);
  }, [subAgentsPanelOpen]);

  const handleSubAgentsPanelClose = useCallback(() => {
    setSubAgentsPanelOpen(false);
  }, []);

  const handleSelectChildSession = useCallback((child: SubAgentSummary) => {
    if (!child?.id) return;
    if (isManualNavigation.current) return;
    // Load the sub-agent conversation in place. This is NOT a page navigation:
    // we only replace the `sessionId` query param on the current pathname so a
    // minimized/hosted ReactorChat stays exactly where it is. We deliberately
    // DROP the `personaId` param so the URL-driven persona effect stays inert
    // and the reconcile effect switches to the child's persona from the loaded
    // session — the same mechanism handleNavigateToParent relies on. The panel
    // animates itself closed (slide-right) via onClose once selection starts.
    isManualNavigation.current = true;
    navigate({
      pathname: location.pathname,
      search: `?sessionId=${child.id}`,
    }, { replace: true });
    loadChat(child.id)
      .then(() => setActiveSessionId(child.id))
      .catch((error) => {
        reactory.error('ReactorChat: Failed to load sub-agent session', error);
      })
      .finally(() => {
        isManualNavigation.current = false;
      });
  }, [navigate, location.pathname, loadChat, reactory]);

  const handleNavigateToParent = useCallback(() => {
    const parentId = chatState?.parentSessionId;
    if (!parentId) return;
    isManualNavigation.current = true;
    navigate({
      pathname: location.pathname,
      search: `?sessionId=${parentId}`,
    });
    loadChat(parentId);
  }, [chatState?.parentSessionId, navigate, location.pathname, loadChat]);

  const handleDebugPanelToggle = useCallback(() => {
    setPersonaPanelOpen(false);
    setToolsPanelOpen(false);
    setChatHistoryPanelOpen(false);
    setRecordingPanelOpen(false);
    setFilesPanelOpen(false);
    setTodosPanelOpen(false);
    setSubAgentsPanelOpen(false);
    setDebugPanelOpen(!debugPanelOpen);
  }, [debugPanelOpen]);

  const handleDebugPanelClose = useCallback(() => {
    setDebugPanelOpen(false);
  }, []);

  const handleSidePanelToggle = useCallback(() => {
    toggleSidePanel();
  }, [toggleSidePanel]);

  const handleSidePanelClose = useCallback(() => {
    setSidePanelState((prev) => ({ ...prev, isOpen: false }));
  }, [setSidePanelState]);

  const handleSidePanelRemoveItem = useCallback((id: string) => {
    sidePanelActions.removeItem(id);
  }, [sidePanelActions]);

  const handleSidePanelSelectItem = useCallback((id: string) => {
    sidePanelActions.setActiveItem(id);
  }, [sidePanelActions]);

  

  const handleUpdateSystemPrompt = useCallback(async (newPrompt: string) => {
    if (chatState?.id) {
      try {
        //@ts-ignore
        await chatFactory.patchSystemPrompt(chatState.id, newPrompt);
      } catch (err) {
        reactory.log('Failed to patch system prompt on server', { err }, 'error');
      }
    }
    setChatState((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        persona: {
          ...prev.persona,
          persona: newPrompt
        }
      };
    });
  }, [setChatState, chatState?.id, chatFactory]);


  const handleRefreshChatVars = useCallback(async () => {
    if (!chatState?.id) return;
    try {
      const response = await reactory.graphqlQuery<
        { ReactorConversation: { vars?: Record<string, unknown> } | { code: string; message: string } },
        { id: string }
      >(`
        query ReactorConversation($id: String!) {
          ReactorConversation(id: $id) {
            ... on ReactorChatState {
              id
              vars
              systemPrompt
              tokenCount
              maxTokens
              tokenPressure
              toolApprovalMode
            }
            ... on ReactorErrorResponse {
              code
              message
            }
          }
        }
      `, { id: chatState.id });

      const result = response?.data?.ReactorConversation;
      if (result && 'vars' in result) {
        setChatState(prev => ({
          ...prev,
          ...result,
        }));
      }
    } catch (err) {
      reactory.log(`Failed to refresh chat vars: ${err}`, {}, 'warning');
    }
  }, [chatState?.id, reactory, setChatState]);

  // Function to refresh chat state to update file count badge
  const handleRefreshChatState = useCallback(async () => {
    if (chatState?.id) {
      try {
        // Refresh the chat state to get updated file information
        const response = await reactory.graphqlQuery<{
          ReactorConversation: {
            id: string;
            files?: Reactory.Models.IReactoryFile[];
          } | {
            code: string;
            message: string;
          }
        }, { id: string }>(`
          query ReactorConversation($id: String!) {
            ReactorConversation(id: $id) {
              ... on ReactorChatState {
                id
                files {
                  id
                  filename
                  mimetype
                  size
                  path
                  created
                  link
                  alias
                }
              }
              ... on ReactorErrorResponse {
                code
                message
              }
            }
          }
        `, { id: chatState.id });

        if (response?.data?.ReactorConversation && !('code' in response.data.ReactorConversation)) {
          const conversation = response.data.ReactorConversation;
          // Update the chat state with the new file information
          setChatState(prev => ({
            ...prev,
            files: conversation.files || []
          }));
        }
      } catch (error) {
        reactory.error('Failed to refresh chat state', error);
      }
    }
  }, [chatState?.id, reactory]);

  const handleInitializeChat = useCallback(async () => {
    if (!chatState?.id && selectedPersona) {
      reactory.log('Initializing new chat session for file operations');
      await newChat();
      return true;
    }
    return false;
  }, [chatState?.id, selectedPersona, newChat, reactory]);

  const handlePersonaSelect = useCallback((persona: Partial<IAIPersona>) => {
    // Save current session to cache before switching
    if (selectedPersona?.id && chatState?.id) {
      previousSessionRef.current = {
        sessionId: chatState.id,
        personaId: selectedPersona.id,
      };
      sessionCache.current.set(selectedPersona.id, {
        chatState: { ...chatState },
        isInitialized: true,
        sidePanelState: { ...sidePanelState },
      });
    }

    selectPersona(persona.id);
    setPersonaPanelOpen(false);

    // Reset the chat list ref so the auto-init useEffect re-runs for the new persona
    chatListLoadedForPersonaRef.current = null;
    autoInitInProgress.current = false;

    // Navigate to current location with only personaId parameter.
    // The auto-init useEffect will load chat list and resume/create a session.
    const searchQuery = `?personaId=${persona.id}`;
    navigate({
      pathname: location.pathname,
      search: searchQuery
    });
  }, [selectPersona, navigate, location.pathname, selectedPersona?.id, chatState]);

  const handleNewChat = useCallback(async () => {
    // Create a new chat with the existing persona
    if (selectedPersona) {
      reactory.log(`Creating new chat with persona: ${selectedPersona.name}`);
      // Block the chat-loading useEffect from firing loadChat(OLD_ID) while we
      // are in the process of creating a new session. Without this, the effect
      // sees chatState.id === newId but queryParams.sessionId === oldId and
      // eagerly loads the old conversation, overwriting the new one.
      isManualNavigation.current = true;
      try {
        const sessionId = await newChat();
        // Navigate with both sessionId and personaId so the server
        // is immediately aware of client tools
        const searchQuery = sessionId
          ? `?sessionId=${sessionId}&personaId=${selectedPersona.id}`
          : `?personaId=${selectedPersona.id}`;
        navigate({
          pathname: location.pathname,
          search: searchQuery,
        });
        // Reload the full session from the server so tools/macros are in chatState.
        // initializeChat may not fully populate them from the SSE response alone.
        if (sessionId) {
          await loadChat(sessionId);
        }
      } finally {
        isManualNavigation.current = false;
      }
    }
  }, [selectedPersona, newChat, reactory, navigate, location.pathname, loadChat]);

  const handleCannedPrompts = useCallback(() => {
    // TODO: Implement canned prompts logic
    reactory.log('Canned prompts feature - to be implemented');
  }, [reactory]);

  const handleFavoritePersona = useCallback(() => {
    // TODO: Implement favorite persona logic
    reactory.log(`Favorite persona: ${selectedPersona?.name} - to be implemented`);
  }, [selectedPersona, reactory]);

  const [pendingImages, setPendingImages] = useState<string[]>([]);

  const supportsImages = useMemo(() => {
    const activeModelId = modelOverride?.modelId || chatState?.modelId || selectedPersona?.modelId;
    if (!activeModelId) return false;
    const model = getModelById(activeModelId);
    return model?.supportedMediaTypes?.includes('image') ?? false;
  }, [modelOverride?.modelId, chatState?.modelId, selectedPersona?.modelId, getModelById]);

  const supportsImageGeneration = useMemo(() => {
    const activeModelId = modelOverride?.modelId || chatState?.modelId || selectedPersona?.modelId;
    if (!activeModelId) return false;
    const model = getModelById(activeModelId);
    return model?.capabilities?.includes('image-generation') ?? false;
  }, [modelOverride?.modelId, chatState?.modelId, selectedPersona?.modelId, getModelById]);

  // Countdown timer for voice/speech auto-send
  const autoSendTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  const handleStartAutoSendCountdown = useCallback((initialSeconds: number = 5) => {
    if (autoSendTimerRef.current) {
      clearInterval(autoSendTimerRef.current);
    }
    setRecordingCountdown(initialSeconds);

    let remaining = initialSeconds;
    autoSendTimerRef.current = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (autoSendTimerRef.current) {
          clearInterval(autoSendTimerRef.current);
          autoSendTimerRef.current = null;
        }
        setRecordingCountdown(null);
        setSpeechTranscript((currentTranscript) => {
          const trimmed = currentTranscript.trim();
          if (trimmed) {
            sendMessage(trimmed, chatState?.id);
          }
          return '';
        });
      } else {
        setRecordingCountdown(remaining);
      }
    }, 1000);
  }, [sendMessage, chatState?.id]);

  const handleCountdownChange = useCallback((seconds: number | null) => {
    if (seconds == null) {
      clearAutoSendTimer();
    } else {
      handleStartAutoSendCountdown(seconds);
    }
  }, [clearAutoSendTimer, handleStartAutoSendCountdown]);

  const handleStopCountdown = useCallback(() => {
    clearAutoSendTimer();
  }, [clearAutoSendTimer]);

  const handleSendMessage = useCallback((message: string, images?: string[]) => {
    clearAutoSendTimer();
    sendMessage(message, chatState?.id, images);
    setPendingImages([]);
    setSpeechTranscript('');
    setRecordingCountdown(null);
  }, [clearAutoSendTimer, sendMessage, chatState?.id]);

  const handleStreamingToggle = useCallback((enabled: boolean) => {
    setStreamingEnabled(enabled);
    reactory.info(`Streaming mode ${enabled ? 'enabled' : 'disabled'}`);

    // Show user feedback
    if (enabled) {
      reactory.log('Streaming Enabled: Messages will now stream in real-time as they are generated');
    } else {
      reactory.log('Streaming Disabled: Messages will be delivered after complete generation');
    }
  }, [reactory]);

  const onToolExecute = useCallback(async (toolCall: MacroToolDefinition & { args?: any, calledBy?: string, callId?: string }) => {
    if (!toolCall.function) return;
    try {
      const macro = findMacroByAlias(toolCall.function.name);
      const result = await executeMacro(macro, toolCall.args || {}, toolCall.calledBy, toolCall.callId);
      if (result) {
        setChatState((prev) => ({
          ...prev,
          history: [...prev.history, result],
          updated: new Date(),
        }));
      }
    } catch (error) {
      reactory.error(`Error executing tool: ${error.message}`, { toolCall, error });
    }
  }, [findMacroByAlias, executeMacro, reactory]);

  // Utility function to convert camelCase to readable labels
  const toCamelCaseLabel = useCallback((str: string) => {
    if (!str) return '';
    return str
      .replace(/([A-Z])/g, ' $1')
      .replace(/^./, (str) => str.toUpperCase())
      .trim();
  }, []);

  // Helper function to get tool icon
  const getToolIcon = useCallback((tool: any) => {
    if (tool?.function?.icon) return tool.function.icon;
    if (tool?.icon) return tool.icon;
    const toolName = tool.function?.name?.toLowerCase() || tool.name?.toLowerCase() || '';

    // Map tool names to icons
    if (toolName.includes('search') || toolName.includes('find')) return 'search';
    if (toolName.includes('read') || toolName.includes('file')) return 'description';
    if (toolName.includes('write') || toolName.includes('create')) return 'edit';
    if (toolName.includes('delete') || toolName.includes('remove')) return 'delete';
    if (toolName.includes('send') || toolName.includes('email')) return 'send';
    if (toolName.includes('calculate') || toolName.includes('math')) return 'calculate';
    if (toolName.includes('translate')) return 'translate';
    if (toolName.includes('weather')) return 'wb_sunny';
    if (toolName.includes('time') || toolName.includes('date')) return 'schedule';
    if (toolName.includes('location') || toolName.includes('map')) return 'location_on';
    if (toolName.includes('image') || toolName.includes('photo')) return 'image';
    if (toolName.includes('video')) return 'video_library';
    if (toolName.includes('audio') || toolName.includes('sound')) return 'audiotrack';
    if (toolName.includes('database') || toolName.includes('db')) return 'storage';
    if (toolName.includes('api') || toolName.includes('http')) return 'api';
    if (toolName.includes('code') || toolName.includes('script')) return 'code';
    if (toolName.includes('test') || toolName.includes('validate')) return 'bug_report';
    if (toolName.includes('backup') || toolName.includes('export')) return 'backup';
    if (toolName.includes('import') || toolName.includes('load')) return 'upload';

    // Default tool icon
    return 'build';
  }, []);

  // Count total todo items across all lists for the badge
  const todoCount = useMemo(() => {
    if (!chatState?.vars?.[TODOS_VAR_KEY]) return 0;
    const record = chatState.vars[TODOS_VAR_KEY] as Record<string, TodoList>;
    return Object.values(record).reduce((sum, list) => sum + list.items.length, 0);
  }, [chatState?.vars]);

  // check the max width of the screen
  const isNarrowScreen = useMemo(() => {
    const width = window.innerWidth || document.documentElement.clientWidth || document.body.clientWidth;
    return width < 600; // Adjust this value as needed for your design
  }, []);

  // get the theme colors 
  const themeColors = useMemo(() => {
    return {
      primary: (typeof primary === 'string' ? primary : primary?.main) || '#1976d2',
      secondary: (typeof secondary === 'string' ? secondary : secondary?.main) || '#dc004e',
      background: (typeof background === 'string' ? background : background?.default) || '#f5f5f5',
      text: (typeof text === 'string' ? text : text?.primary) || '#000000',
    };
  }, [primary, secondary, background, text]);

  // ── Neural graph viewer (side panel) ────────────────────────────────────────
  // Mounted with live props from this chat instance — theme colors, the
  // conversation subgraph, and the chat history for the agent's graph
  // perspective. The SidePanel renders items with only their stored props, so
  // everything the viewer needs must be provided (and kept fresh) here.
  const NEURAL_GRAPH_PANEL_ID = 'neural-graph-viewer';

  // Pins the active graph perspective (and optional focus node) to the chat
  // session — a background user message server-side, no inference triggered.
  // pinGraphPerspectiveForChat is recreated by useChatFactory on every render,
  // so it is bridged through a ref: the handler identity must stay stable or
  // neuralGraphViewerProps (and the side panel update effect below) would
  // churn on every render and loop.
  const pinGraphPerspectiveRef = React.useRef(pinGraphPerspectiveForChat);
  pinGraphPerspectiveRef.current = pinGraphPerspectiveForChat;
  const handlePinGraphPerspective = useCallback(async (perspective: any, node: any) => {
    const nodeId = node ? Number(node.id) : undefined;
    await pinGraphPerspectiveRef.current({
      label: perspective.label,
      kind: perspective.kind,
      rootId: perspective.rootId,
      nodeId: nodeId !== undefined && !Number.isNaN(nodeId) ? nodeId : undefined,
      nodeName: node?.name,
      nodeType: node?.type,
    });
  }, []);

  /**
   * A `messages` reference for the neural graph that only changes when a tool
   * result does.
   *
   * The graph is derived purely from tool results, but `chatState.history` gets
   * a new array identity on every streamed token. That identity was defeating
   * NeuralBrainBackground's `React.memo` and — through `neuralGraphViewerProps`
   * below — driving `sidePanelActions.updateItem` twenty times a second while
   * the side-panel viewer was mounted.
   */
  const graphMessagesSignature = useMemo(
    () => toolResultSignature(chatState?.history),
    [chatState?.history],
  );
  // Intentionally keyed on the signature, not on the history array itself.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const graphMessages = useMemo(() => chatState?.history, [graphMessagesSignature]);

  const neuralGraphViewerProps = useMemo(() => ({
    reactory,
    backgroundMode: false,
    showLabels: true,
    mode,
    primaryColor: themeColors.primary,
    secondaryColor: themeColors.secondary,
    backgroundColor: mode === 'dark' ? '#0b0d17' : '#f0f2f8',
    graphData: backgroundGraphData,
    messages: graphMessages,
    sessionId: activeSessionId,
    onPinPerspective: handlePinGraphPerspective,
  }), [reactory, mode, themeColors.primary, themeColors.secondary, backgroundGraphData, graphMessages, activeSessionId, handlePinGraphPerspective]);

  const handleNeuralGraphViewerToggle = useCallback(() => {
    const state = sidePanelActions.getState();
    if (state.items.some((i) => i.id === NEURAL_GRAPH_PANEL_ID)) {
      sidePanelActions.setActiveItem(NEURAL_GRAPH_PANEL_ID);
      if (!state.isOpen) sidePanelActions.togglePanel();
      return;
    }
    sidePanelActions.addItem({
      id: NEURAL_GRAPH_PANEL_ID,
      componentFqn: 'reactor.NeuralBackground@1.0.0',
      title: il8n?.t('reactor.client.chat.neuralGraph.title', { defaultValue: 'Neural Graph' }) ?? 'Neural Graph',
      type: 'component',
      props: neuralGraphViewerProps,
      addedAt: new Date(),
      addedBy: 'user-toggle',
    });
  }, [sidePanelActions, neuralGraphViewerProps, il8n]);

  // Keep the mounted viewer's props live as the conversation and graph
  // evolve. Merge over the item's existing props so values set by other
  // writers (e.g. the loadGraphPerspective tool's `perspective`) survive.
  // The no-op guard is load-bearing: updateItem triggers a re-render, so an
  // unconditional update here would recurse (maximum update depth exceeded).
  React.useEffect(() => {
    const state = sidePanelActions.getState();
    const item = state.items.find((i) => i.id === NEURAL_GRAPH_PANEL_ID);
    if (!item) return;
    const upToDate = Object.entries(neuralGraphViewerProps)
      .every(([key, value]) => item.props?.[key] === value);
    if (upToDate) return;
    sidePanelActions.updateItem(NEURAL_GRAPH_PANEL_ID, {
      props: { ...item.props, ...neuralGraphViewerProps },
    });
  }, [sidePanelActions, neuralGraphViewerProps]);

  // ── Persona avatar viewer (side panel) ─────────────────────────────────────
  const PERSONA_AVATAR_PANEL_ID = 'persona-avatar-viewer';

  const personaAvatarViewerProps = useMemo(() => ({
    name: selectedPersona?.name,
    appearance: selectedPersona?.appearance,
    mode,
    primaryColor: themeColors.primary,
    secondaryColor: themeColors.secondary,
    backgroundColor: mode === 'dark' ? '#0b0d17' : '#f0f2f8',
  }), [selectedPersona?.name, selectedPersona?.appearance, mode, themeColors.primary, themeColors.secondary]);

  const handlePersonaAvatarToggle = useCallback(() => {
    const state = sidePanelActions.getState();
    if (state.items.some((i) => i.id === PERSONA_AVATAR_PANEL_ID)) {
      sidePanelActions.setActiveItem(PERSONA_AVATAR_PANEL_ID);
      if (!state.isOpen) sidePanelActions.togglePanel();
      return;
    }
    sidePanelActions.addItem({
      id: PERSONA_AVATAR_PANEL_ID,
      componentFqn: 'reactor.PersonaAvatar@1.0.0',
      title: il8n?.t('reactor.client.chat.personaAvatar.title', { defaultValue: 'Persona Avatar' }) ?? 'Persona Avatar',
      type: 'component',
      props: personaAvatarViewerProps,
      addedAt: new Date(),
      addedBy: 'user-toggle',
    });
  }, [sidePanelActions, personaAvatarViewerProps, il8n]);

  React.useEffect(() => {
    const state = sidePanelActions.getState();
    const item = state.items.find((i) => i.id === PERSONA_AVATAR_PANEL_ID);
    if (!item) return;
    const upToDate = Object.entries(personaAvatarViewerProps)
      .every(([key, value]) => item.props?.[key] === value);
    if (upToDate) return;
    sidePanelActions.updateItem(PERSONA_AVATAR_PANEL_ID, {
      props: { ...item.props, ...personaAvatarViewerProps },
    });
  }, [sidePanelActions, personaAvatarViewerProps]);

  // ── Shell console (side panel) ─────────────────────────────────────────────
  const SHELL_CONSOLE_PANEL_ID = 'shell-macro-console';

  const handleShellConsoleToggle = useCallback(() => {
    const state = sidePanelActions.getState();
    if (state.items.some((i) => i.id === SHELL_CONSOLE_PANEL_ID)) {
      sidePanelActions.setActiveItem(SHELL_CONSOLE_PANEL_ID);
      if (!state.isOpen) sidePanelActions.togglePanel();
      return;
    }
    sidePanelActions.addItem({
      id: SHELL_CONSOLE_PANEL_ID,
      componentFqn: 'reactory.ChatShellConsole@1.0.0',
      title: il8n?.t('reactor.client.chat.shellConsole.title', { defaultValue: 'Shell' }) ?? 'Shell',
      type: 'component',
      props: {},
      addedAt: new Date(),
      addedBy: 'user-toggle',
    });
  }, [sidePanelActions, il8n]);

  // SpeedDial actions for persona and chat tools
  const personaSpeedDialActions = useMemo(() => [   
    {
      key: 'newChat',
      icon: <Chat />,
      title: il8n?.t('reactor.client.persona.newChat', { defaultValue: 'New Chat' }),
      clickHandler: handleNewChat,
    },
    {
      key: 'files',
      icon: (
        <Badge badgeContent={chatState?.files?.length || 0} color="primary">
          <AttachFile />
        </Badge>
      ),
      title: il8n?.t('reactor.client.chat.openfiles', { defaultValue: 'Open files panel' }),
      clickHandler: handleFilesPanelToggle,
    },
    {
      key: 'tools',
      icon: (
        <Badge badgeContent={enabledTools.size} color="primary">
          <Construction />
        </Badge>
      ),
      title: il8n?.t('reactor.client.chat.opentools', { defaultValue: 'Open tools menu' }),
      clickHandler: handleToolsPanelToggle,
    },
    // {
    //   key: 'cannedPrompts',
    //   icon: <Description />,
    //   title: il8n?.t('reactor.client.persona.cannedPrompts', { defaultValue: 'Canned Prompts' }),
    //   clickHandler: handleCannedPrompts,
    // },
    // {
    //   key: 'favorite',
    //   icon: <Star />,
    //   title: il8n?.t('reactor.client.persona.favorite', { defaultValue: 'Favorite' }),
    //   clickHandler: handleFavoritePersona,
    // },
    {
      key: 'chatHistory',
      icon: <History />,
      title: il8n?.t('reactor.client.chat.history', { defaultValue: 'Chat History' }),
      clickHandler: handleChatHistoryPanelToggle,
    },
    {
      key: 'transfer',
      icon: <SwapHoriz />,
      title: il8n?.t('reactor.client.chat.transfer.action', { defaultValue: 'Transfer to another agent' }),
      clickHandler: handleChatTransferOpen,
    },
    {
      key: 'fileExplorer',
      icon: (
        <Badge badgeContent={fileExplorerOpen ? undefined : 0} variant="dot" color="primary" invisible={!fileExplorerOpen}>
          <FolderOpen />
        </Badge>
      ),
      title: il8n?.t('reactor.client.fileExplorer.toggle', { defaultValue: 'My Files' }),
      clickHandler: handleFileExplorerToggle,
    },
    {
      key: 'todos',
      icon: (
        <Badge badgeContent={todoCount} color="primary">
          <Checklist />
        </Badge>
      ),
      title: il8n?.t('reactor.client.chat.todos', { defaultValue: 'Todo Lists' }),
      clickHandler: handleTodosPanelToggle,
    },
    ...((chatState?.chats?.length ?? 0) > 0 ? [{
      key: 'subAgents',
      icon: (
        <Badge badgeContent={chatState?.chats?.length ?? 0} color="primary">
          <AccountTree />
        </Badge>
      ),
      title: il8n?.t('reactor.client.chat.subagents.action', { defaultValue: 'Sub-agent Conversations' }),
      clickHandler: handleSubAgentsPanelToggle,
    }] : []),
    ...(sidePanelState.items.length > 0 ? [{
      key: 'sidePanel',
      icon: (
        <Badge badgeContent={sidePanelState.items.length} color="primary">
          <Icon>dashboard_customize</Icon>
        </Badge>
      ),
      title: il8n?.t('reactor.client.chat.sidePanel', { defaultValue: 'Side Panel' }),
      clickHandler: handleSidePanelToggle,
    }] : []),
    {
      key: 'shellConsole',
      icon: <Terminal />,
      title: il8n?.t('reactor.client.chat.shellConsole', { defaultValue: 'Shell Console' }),
      clickHandler: handleShellConsoleToggle,
    },
    {
      key: 'neuralGraph',
      icon: <Psychology />,
      title: il8n?.t('reactor.client.chat.neuralGraph', { defaultValue: 'Neural Graph Viewer' }),
      clickHandler: handleNeuralGraphViewerToggle,
    },
    ...(Reactor3DAvatarFeature.isEnabled ? [ {
      key: 'personaAvatar',
      icon: <Face />,
      title: il8n?.t('reactor.client.chat.personaAvatar', { defaultValue: 'Persona Avatar' }),
      clickHandler: handlePersonaAvatarToggle,
    }] : []),
    ...(reactory.isDevelopmentMode() ? [{
      key: 'debug',
      icon: <BugReport />,
      title: il8n?.t('reactor.client.chat.debug', { defaultValue: 'Debug Inspector' }),
      clickHandler: handleDebugPanelToggle,
    }] : []),
  ], [chatState, enabledTools, fileExplorerOpen, todoCount, sidePanelState.items.length, Person, Chat, Description, Star, History, SwapHoriz, AttachFile, Construction, FolderOpen, Checklist, BugReport, AccountTree, Terminal, Psychology, Face, il8n, handlePersonaPanelToggle, handleNewChat, handleCannedPrompts, handleFavoritePersona, handleChatHistoryPanelToggle, handleChatTransferOpen, handleFilesPanelToggle, handleToolsPanelToggle, handleFileExplorerToggle, handleTodosPanelToggle, handleSubAgentsPanelToggle, handleSidePanelToggle, handleShellConsoleToggle, handleNeuralGraphViewerToggle, handlePersonaAvatarToggle, handleDebugPanelToggle, reactory]);

  const pendingToolCallCount =
    (waitingClientToolCalls?.length || 0) +
    (pendingToolCallResume?.toolCalls?.length || 0);
  const hasPendingToolCalls =
    hasWaitingClientToolCalls || !!pendingToolCallResume || pendingToolCallCount > 0;

  return (
    <Box
      sx={{
        height: 'calc(100vh - 64px)',
        display: 'flex',
        flexDirection: 'column',
        maxWidth: isNarrowScreen ? '95%' : '100%',
        mx: 'auto',
        p: isNarrowScreen ? 0 : 2,
        minHeight: 0,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Neural brain WebGL background — base layer for the entire chat component */}
      <NeuralBrainBackground
        primaryColor={themeColors.primary}
        secondaryColor={themeColors.secondary}
        mode={mode}
        graphData={backgroundGraphData}
        messages={graphMessages}
      />
      {/* All chat content sits above the background layer */}
      <Box
        sx={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
        }}
      >
      {/* Horizontal row: optional left dock + chat area + optional right dock */}
      <Box
        sx={{
          display: 'flex',
          flexDirection: 'row',
          flex: 1,
          minHeight: 0,
          marginBottom: 0,
          overflow: 'hidden',
        }}
      >
        {/* Left-docked file explorer */}
        {fileExplorerOpen && fileExplorerDock === 'left' && !isNarrowScreen && (
          <FileExplorerSidebar
            open={fileExplorerOpen}
            dock={fileExplorerDock}
            activeWorkspace={fileExplorerWorkspace}
            activeWorkspaceName={fileExplorerWorkspaceName}
            onDockChange={handleFileExplorerDockChange}
            onClose={handleFileExplorerClose}
            onWorkspaceChange={handleFileExplorerWorkspaceChange}
            reactory={reactory}
            chatState={chatState}
            onPinFile={pinUserFileForChat}
            onUnpinFile={unpinUserFileForChat}
            onPinFolder={pinFolderForChat}
            onUnpinFolder={unpinFolderForChat}
            il8n={il8n}
          />
        )}

        {/* Main chat column */}
        <Box
          sx={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minWidth: 0,
            overflow: 'hidden',
          }}
        >
          {/* Minimized attached-files chip strip — visible when file explorer sidebar is open */}
          {fileExplorerOpen && !isNarrowScreen && (
            <FilesPanel
              open={true}
              onClose={handleFilesPanelClose}
              reactory={reactory}
              chatState={chatState}
              selectedPersona={selectedPersona}
              onFileUpload={uploadFile}
              onInitializeChat={handleInitializeChat}
              onRefreshChatState={handleRefreshChatState}
              il8n={il8n}
              minimized={true}
            />
          )}

          {/* Neural brain WebGL chat container */}
          <Box
            sx={{
              position: 'relative',
              flex: 1,
              overflow: 'hidden',
              backgroundColor: 'transparent',
            }}
          >
            {/* Sub-agent breadcrumb — only when this session is a child */}
            {chatState?.parentSessionId && (
              <Box
                sx={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  zIndex: 2,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.5,
                  px: 1.5,
                  py: 0.75,
                  backgroundColor: mode === 'dark' ? 'rgba(5,5,15,0.55)' : 'rgba(238,238,255,0.55)',
                  backdropFilter: 'blur(10px) saturate(120%)',
                  WebkitBackdropFilter: 'blur(10px) saturate(120%)',
                  borderBottom: 1,
                  borderColor: mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)',
                  color: 'text.primary',
                  fontSize: '0.8rem',
                }}
              >
                <Tooltip title={il8n?.t('reactor.client.chat.subagents.backToParent', { defaultValue: 'Back to parent session' })}>
                  <IconButton
                    size="small"
                    onClick={handleNavigateToParent}
                    aria-label="Back to parent session"
                    sx={{ mr: 0.5 }}
                  >
                    <ArrowBack fontSize="small" />
                  </IconButton>
                </Tooltip>
                <AccountTree fontSize="small" sx={{ opacity: 0.7 }} />
                <Box
                  onClick={handleNavigateToParent}
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 0.5,
                    cursor: 'pointer',
                    '&:hover': { opacity: 0.85 },
                    minWidth: 0,
                  }}
                >
                  <Typography variant="caption" sx={{ fontWeight: 600 }}>
                    {il8n?.t('reactor.client.chat.subagents.parent', { defaultValue: 'Parent' })}
                  </Typography>
                  <NavigateNext fontSize="small" sx={{ opacity: 0.6 }} />
                  <Typography variant="caption" noWrap sx={{ maxWidth: 260 }}>
                    {parentMeta?.title
                      || il8n?.t('reactor.client.chat.subagents.untitledParent', { defaultValue: 'Untitled session' })}
                  </Typography>
                  {parentMeta?.personaId && (() => {
                    const parentPersona = getPersona?.(parentMeta.personaId);
                    return parentPersona ? (
                      <Chip
                        label={parentPersona.name}
                        size="small"
                        variant="outlined"
                        sx={{ fontSize: '0.65rem', height: 18 }}
                      />
                    ) : null;
                  })()}
                </Box>
                <Box sx={{ flex: 1 }} />
                <Chip
                  label={il8n?.t('reactor.client.chat.subagents.subAgentBadge', { defaultValue: 'Sub-agent' })}
                  size="small"
                  color="primary"
                  sx={{ fontSize: '0.65rem', height: 18 }}
                />
              </Box>
            )}
            {/* Chat List Panel */}
            <Paper
              elevation={0}
              sx={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                transform: personaPanelOpen
                  ? 'translateX(100%)'
                  : toolsPanelOpen
                    ? 'translateX(-100%)'
                    : 'translateX(0)',
                transition: 'transform 0.3s ease-in-out',
                overflow: 'auto',
                p: 2,
                display: 'flex',
                flexDirection: 'column',
                minHeight: 0,
                zIndex: 1,
                backgroundColor: mode === 'dark' ? 'rgba(5,5,15,0.55)' : 'rgba(238,238,255,0.55)',
                backdropFilter: 'blur(6px) saturate(120%)',
                WebkitBackdropFilter: 'blur(6px) saturate(120%)',
              }}
              style={{
                padding: '0',
                overflow: 'hidden',
                flexGrow: 1,
                minHeight: 0,
              }}
            >
              {chatLoading ? (
                /* Loading skeleton — replaces the message list while a chat
                   session is being fetched so there is no stale-state flash. */
                <Box
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 2,
                    p: 2,
                    height: '100%',
                    justifyContent: 'flex-end',
                  }}
                >
                  {/* Simulate incoming message bubbles from bottom up */}
                  {[0.7, 0.45, 0.85, 0.55, 0.6].map((widthFraction, i) => (
                    <Box
                      key={i}
                      sx={{
                        display: 'flex',
                        justifyContent: i % 2 === 0 ? 'flex-start' : 'flex-end',
                      }}
                    >
                      <Skeleton
                        variant="rounded"
                        width={`${Math.round(widthFraction * 100)}%`}
                        height={i === 2 ? 72 : 44}
                        sx={{
                          borderRadius: i % 2 === 0 ? '4px 16px 16px 16px' : '16px 4px 16px 16px',
                          bgcolor: i % 2 === 0
                            ? `${themeColors.primary}18`
                            : `${themeColors.secondary}18`,
                        }}
                      />
                    </Box>
                  ))}
                  {/* Pulsing "typing" indicator at the bottom */}
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 0.75,
                      pl: 1,
                    }}
                  >
                    {[0, 0.2, 0.4].map((delay) => (
                      <Box
                        key={delay}
                        sx={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          bgcolor: themeColors.primary,
                          opacity: 0.5,
                          animation: 'reactorChatPulse 1.2s ease-in-out infinite',
                          animationDelay: `${delay}s`,
                          '@keyframes reactorChatPulse': {
                            '0%, 100%': { transform: 'scale(0.6)', opacity: 0.3 },
                            '50%': { transform: 'scale(1)', opacity: 0.8 },
                          },
                        }}
                      />
                    ))}
                  </Box>
                </Box>
              ) : (
                <ChatList
                  reactory={reactory}
                  messages={messages}
                  personas={personas}
                  selectedPersona={selectedPersona}
                  chatState={chatState}
                  onRetryMessage={handleRetryMessage}
                  onRateMessage={handleRateMessage}
                  onCopyMessage={handleCopyMessage}
                  onDismissError={handleDismissError}
                  onDeleteToolCall={handleDeleteToolCall}
                  onProviderSignInStart={startProviderSignIn}
                  onProviderSignInPoll={pollProviderSignIn}
                  hasServerEarlier={Boolean(chatState?.historyWindow?.hasMoreBefore)}
                  onLoadEarlier={loadEarlierHistory}
                  hasArchived={
                    Number(chatState?.historyWindow?.archivedCount ?? 0) > 0
                  }
                  archivedCount={chatState?.historyWindow?.archivedCount ?? 0}
                  loadingArchived={archivedHistoryLoading}
                  onLoadArchived={loadArchivedHistory}
                />
              )}
            </Paper>

            {/* Persona Selection Panel */}
            <PersonaSelectionPanel
              open={personaPanelOpen}
              onClose={handlePersonaPanelClose}
              personas={personas}
              selectedPersona={selectedPersona}
              onPersonaSelect={handlePersonaSelect}
              Material={Material}
              il8n={il8n}
              toCamelCaseLabel={toCamelCaseLabel}
            />

            {/* Tools Panel */}
            <ToolsPanel
              open={toolsPanelOpen}
              onClose={handleToolsPanelClose}
              chatState={chatState}
              streamingEnabled={streamingEnabled}
              isStreaming={isStreaming}
              enabledTools={enabledTools}
              onStreamingToggle={handleStreamingToggle}
              onToolApprovalModeChange={setToolApprovalMode}
              onToolToggle={handleToolToggle}
              onToolsChange={handleToolsChange}
              onToolExecute={onToolExecute}
              modelOverride={modelOverride}
              onModelChange={setModelOverride}
              personaModelId={selectedPersona?.modelId}
              personaProviderId={selectedPersona?.providerId}
              providers={providers}
              providersError={providersError?.message}
              providerAuthStatuses={providerAuthStatuses}
              onProviderAuthSave={saveProviderAuth}
              onProviderAuthRemove={removeProviderAuth}
              onProviderAuthRevert={revertProviderAuth}
              onProviderAuthSaveSession={saveSessionProviderAuth}
              onProviderAuthClearSession={clearSessionProviderAuth}
              onProviderSignInStart={startProviderSignIn}
              onProviderSignInPoll={pollProviderSignIn}
              onProviderSignOut={signOutProvider}
              onProviderTest={testProvider}
              chatSessionId={chatState?.id}
              onMaxToolIterationsChange={setMaxToolIterations}
              getToolIcon={getToolIcon}
              Material={Material}
              il8n={il8n}
              toCamelCaseLabel={toCamelCaseLabel}
              reactory={reactory}
            />

            {/* Chat History Panel - Slides up from bottom */}
            <ChatHistoryPanel
              open={chatHistoryPanelOpen}
              onClose={handleChatHistoryPanelClose}
              chats={chats}
              chatState={chatState}
              getPersona={getPersona}
              onChatSelect={handleChatSelect}
              onDeleteChat={deleteChat}
              onEditChat={handleChatEdit}
              onTransferChat={handleChatTransferOpen}
              onSearch={handleChatHistorySearch}
              activeSearchTerm={chatListFilter.search}
              onLoadMore={handleChatHistoryLoadMore}
              onRetry={handleChatHistoryRetry}
              listStatus={chatListStatus}
              Material={Material}
              il8n={il8n}
            />

            {/* Manual conversation-metadata editor */}
            <ChatDataEditorDialog
              open={chatDataEditorOpen}
              chat={chatDataEditorChat}
              onClose={handleChatDataEditorClose}
              onSave={handleChatDataSave}
              Material={Material}
              il8n={il8n}
            />

            {/* Explicit transfer of this conversation to another agent */}
            <ChatTransferDialog
              open={chatTransferOpen}
              personas={personas}
              currentPersonaId={selectedPersona?.id}
              sourceTitle={chatState?.title}
              onClose={handleChatTransferClose}
              onTransfer={handleChatTransfer}
              Material={Material}
              il8n={il8n}
            />

            {/* Files Panel (overlay, only when not using docked explorer) */}
            <FilesPanel
              open={filesPanelOpen}
              onClose={handleFilesPanelClose}
              reactory={reactory}
              chatState={chatState}
              selectedPersona={selectedPersona}
              onFileUpload={uploadFile}
              onInitializeChat={handleInitializeChat}
              onRefreshChatState={handleRefreshChatState}
              il8n={il8n}
            />

            {/* Todos Panel - Slides up from bottom */}
            <TodosPanel
              open={todosPanelOpen}
              onClose={handleTodosPanelClose}
              chatState={chatState}
              onRefreshVars={handleRefreshChatVars}
              Material={Material}
              il8n={il8n}
            />

            {/* Sub-agents Panel - Slides up from bottom (only when parent has children) */}
            <SubAgentsPanel
              open={subAgentsPanelOpen}
              onClose={handleSubAgentsPanelClose}
              chatState={chatState}
              getPersona={getPersona}
              onSelectChild={handleSelectChildSession}
              Material={Material}
              il8n={il8n}
            />

            {/* Debug Panel - Slides up from bottom (dev mode only) */}
            {reactory.isDevelopmentMode() && (
              <DebugPanel
                modelOverride={modelOverride}
                open={debugPanelOpen}
                onClose={handleDebugPanelClose}
                chatState={chatState}
                onRefreshVars={handleRefreshChatVars}
                Material={Material}
                il8n={il8n}
                sseConnected={sseConnected}
                sseIsReconnecting={sseIsReconnecting}
                isStreaming={isStreaming}
                onSseDisconnect={sseDisconnect}
                onSseReconnect={sseReconnect}
                clientLoggingEnabled={clientLoggingEnabled}
                onToggleClientLogging={handleToggleClientLogging}
                sessionLogger={sessionLogger}
                onCompactConversation={compactConversation}
                onUpdateSystemPrompt={updateSystemPrompt}
              />
            )}

            {/* Recording Audio Bar - Slides up from bottom */}
            <RecordingAudioBar
              open={recordingPanelOpen}
              onClose={handleRecordingPanelClose}
              il8n={il8n}
              reactory={reactory}
              voiceModeActive={speech.state.voiceModeActive}
              voiceProcessing={speech.state.processing}
              voicePlaying={speech.state.playing}
              onStopPlayback={speech.stopPlayback}
              onRecordingComplete={handleVoiceRecordingComplete}
              onTranscript={(text) => setSpeechTranscript(text)}
              onCountdownChange={handleCountdownChange}
              onStopCountdown={handleStopCountdown}
              onAutoSend={(text) => {
                const msg = (text || speechTranscript).trim();
                if (msg) {
                  handleSendMessage(msg);
                }
                setSpeechTranscript('');
                clearAutoSendTimer();
                setRecordingPanelOpen(false);
              }}
            />

            {/* Network Status Indicator — floating pill chip, visible to all users */}
            {networkStatus !== 'idle' && (
              <NetworkStatusIndicator
                status={networkStatus}
                networkError={networkError}
                reconnectAttempt={networkReconnectAttempt}
                maxAttempts={0}
                onRetry={retryConnection}
                onDismiss={dismissNetworkError}
                Material={Material}
                il8n={il8n}
              />
            )}
          </Box>
        </Box>

        {/* Right-docked file explorer */}
        {fileExplorerOpen && fileExplorerDock === 'right' && !isNarrowScreen && (
          <FileExplorerSidebar
            open={fileExplorerOpen}
            dock={fileExplorerDock}
            activeWorkspace={fileExplorerWorkspace}
            activeWorkspaceName={fileExplorerWorkspaceName}
            onDockChange={handleFileExplorerDockChange}
            onClose={handleFileExplorerClose}
            onWorkspaceChange={handleFileExplorerWorkspaceChange}
            reactory={reactory}
            chatState={chatState}
            onPinFile={pinUserFileForChat}
            onUnpinFile={unpinUserFileForChat}
            onPinFolder={pinFolderForChat}
            onUnpinFolder={unpinFolderForChat}
            il8n={il8n}
          />
        )}

        {/* Side panel for agent-mounted components/forms */}
        <SidePanel
          open={sidePanelState.isOpen}
          items={sidePanelState.items}
          activeItemId={sidePanelState.activeItemId}
          onClose={handleSidePanelClose}
          onRemoveItem={handleSidePanelRemoveItem}
          onSelectItem={handleSidePanelSelectItem}
          reactory={reactory}
        />
      </Box>

      {/* Mobile drawer version of file explorer */}
      {fileExplorerOpen && isNarrowScreen && (
        <FileExplorerSidebar
          open={fileExplorerOpen}
          dock={fileExplorerDock}
          activeWorkspace={fileExplorerWorkspace}
          activeWorkspaceName={fileExplorerWorkspaceName}
          onDockChange={handleFileExplorerDockChange}
          onClose={handleFileExplorerClose}
          onWorkspaceChange={handleFileExplorerWorkspaceChange}
          reactory={reactory}
          chatState={chatState}
          onPinFile={pinUserFileForChat}
          onUnpinFile={unpinUserFileForChat}
          onPinFolder={pinFolderForChat}
          onUnpinFolder={unpinFolderForChat}
          il8n={il8n}
        />
      )}

      {/* Active background sessions avatar stack */}
      <ActiveSessionsAvatarStack
        sessions={backgroundSessions}
        onSelectSession={handleSessionSwitch}
        mode={mode}
        bottomOffset={
          personaPanelOpen ||
          toolsPanelOpen ||
          chatHistoryPanelOpen ||
          recordingPanelOpen ||
          filesPanelOpen ||
          todosPanelOpen ||
          debugPanelOpen ||
          subAgentsPanelOpen
            ? 112
            : 118
        }
        rightOffset={12}
      />

      {/* Persona agent toolwindow shortcut bar - Bottom Right */}
      <AgentToolWindowBar
        mainSize="medium"
        isBusy={agentBusy || isStreaming || chatStatusInfo.status !== 'idle'}
        statusColor={
          chatStatusInfo.status === 'thinking' ? '#00e5ff' :
          chatStatusInfo.status === 'streaming' ? '#2979ff' :
          chatStatusInfo.status === 'executing_tools' ? '#ff9100' :
          chatStatusInfo.status === 'waiting_focus' ? '#ff9800' :
          chatStatusInfo.status === 'awaiting_tools' ? '#ff9800' :
          '#4caf50'
        }
        mainBadgeContent={
          hasPendingToolCalls
            ? (pendingToolCallCount > 0 ? pendingToolCallCount : '!')
            : undefined
        }
        mainBadgeColor="warning"
        actions={personaSpeedDialActions.map(action => ({
          icon: action.icon,
          label: action.title,
          onClick: action.clickHandler,
          color: 'primary' as const,
        }))}
        mainIcon={
          <Avatar
            src={selectedPersona?.avatar}
            alt={selectedPersona?.name}
            sx={{
              width: filesPanelOpen || personaPanelOpen || toolsPanelOpen || chatHistoryPanelOpen || recordingPanelOpen || todosPanelOpen || debugPanelOpen ? 30 : 36,
              height: filesPanelOpen || personaPanelOpen || toolsPanelOpen || chatHistoryPanelOpen || recordingPanelOpen || todosPanelOpen || debugPanelOpen ? 30 : 36,
              transition: 'all 0.3s ease-in-out',
            }}
          />
        }
        mainLabel="Persona Actions"
        mainColor={
          chatState?.toolApprovalMode === ToolApprovalMode.AUTO ? 'success' :
          chatState?.toolApprovalMode === ToolApprovalMode.SAFE_AUTO ? 'warning' :
          'primary'
        }
        mainSx={
          chatState?.toolApprovalMode === ToolApprovalMode.PROMPT ? {
            bgcolor: '#ed6c02', '&:hover': { bgcolor: '#e65100' },
          } :
          chatState?.toolApprovalMode === ToolApprovalMode.PLAN ? {
            bgcolor: '#9c27b0', '&:hover': { bgcolor: '#7b1fa2' },
          } :
          undefined
        }
        onMainClick={handlePersonaPanelToggle}
        mainClickLabel="Select Persona"
        position="bottom-right"
        spacing={16}
        mode={mode}
        sx={{
          zIndex: 1000,
          transition: 'all 0.3s ease-in-out',
          bottom: personaPanelOpen ||
            toolsPanelOpen ||
            chatHistoryPanelOpen ||
            recordingPanelOpen ||
            filesPanelOpen ||
            todosPanelOpen ||
            debugPanelOpen ? 48 : 52,
          right: 8,
        }}
      />
      {/* Pending tool call resume banner */}
      {pendingToolCallResume && (
        <PendingToolCallsBanner
          pendingCount={pendingToolCallResume.toolCalls.length}
          toolNames={pendingToolCallResume.toolCalls.map((tc: any) => tc.function?.name).filter(Boolean)}
          onResume={resumePendingToolCalls}
          onDismiss={dismissPendingToolCalls}
          Material={Material}
          il8n={il8n}
        />
      )}

      {toolIterationLimitInfo && (() => {
        let ApprovalComponent: any = null;
        if (toolIterationLimitInfo.componentFqn && reactory?.getComponent) {
          try {
            ApprovalComponent = reactory.getComponent(toolIterationLimitInfo.componentFqn);
          } catch (e) {
            // fallback
          }
        }
        if (!ApprovalComponent && reactory?.getComponent) {
          try {
            ApprovalComponent = reactory.getComponent('core.WorkflowTaskApproval@1.0.0');
          } catch (e) {
            // fallback
          }
        }

        const approvalProps = {
          sessionId: chatState.id,
          chatSessionId: chatState.id,
          persona:getPersona(chatState.personaId),
          personaId: chatState.personaId,
          iterationsCompleted: toolIterationLimitInfo.iterationsCompleted,
          maxIterations: toolIterationLimitInfo.maxIterations,
          onContinue: (newMax?: number) => continueToolExecution(newMax),
          onStop: () => {
            clearToolIterationLimitInfo();
            interruptExecution('User declined additional tool calls');
          },
          ...(toolIterationLimitInfo.componentProps || {}),
        };

        if (ApprovalComponent) {
          return (
            <Box sx={{ mx: 2, mb: 1 }}>
              <ApprovalComponent {...approvalProps} />
            </Box>
          );
        }

        return (
          <ToolIterationLimitBanner
            iterationsCompleted={toolIterationLimitInfo.iterationsCompleted}
            maxIterations={toolIterationLimitInfo.maxIterations}
            onContinue={(newMax) => continueToolExecution(newMax)}
            onStop={() => {
              clearToolIterationLimitInfo();
              interruptExecution('User declined additional tool calls');
            }}
            Material={Material}
            il8n={il8n}
          />
        );
      })()}
      {/* Input area + floating thinking overlay.
          The status pill is positioned absolutely above the input bar so it
          reads as a small overlay rising from the input surface, instead of
          taking vertical space and pushing chat content up. */}
      <Box sx={{ position: 'relative' }}>
        <Box
          sx={{
            position: 'absolute',
            bottom: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 0.75,
            pointerEvents: 'none',
            zIndex: 2,
            '@keyframes reactorChatThinkingRise': {
              '0%': { opacity: 0, transform: 'translateY(6px)' },
              '100%': { opacity: 1, transform: 'translateY(0)' },
            },
            animation: 'reactorChatThinkingRise 220ms ease-out',
          }}
        >
          <Box sx={{ display: 'inline-flex', pointerEvents: 'auto' }}>
            <ChatStatusIndicator
              status={chatStatusInfo.status}
              label={chatStatusInfo.label}
              icon={chatStatusInfo.icon}
              color={chatStatusInfo.color}
              Material={Material}
              mode={mode}
            />
          </Box>
          {agentBusy && (
            <Tooltip title="Stop execution">
              <IconButton
                size="small"
                onClick={() => interruptExecution()}
                sx={{
                  p: 0.25,
                  color: 'text.secondary',
                  bgcolor: (t) => t.palette.mode === 'dark' ? 'rgba(5,5,15,0.55)' : 'rgba(238,238,255,0.55)',
                  backdropFilter: 'blur(10px) saturate(120%)',
                  WebkitBackdropFilter: 'blur(10px) saturate(120%)',
                  border: (t) => `1px solid ${t.palette.mode === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)'}`,
                  pointerEvents: 'auto',
                  '&:hover': { color: 'error.main' },
                }}
              >
                <Icon sx={{ fontSize: '0.95rem' }}>stop_circle</Icon>
              </IconButton>
            </Tooltip>
          )}
        </Box>
        <ChatInput
          onSendMessage={handleSendMessage}
          initialPrompt={props?.initialPrompt}
          speechTranscript={speechTranscript}
          countdown={recordingCountdown}
          onCancelCountdown={handleStopCountdown}
          disabled={busy}
          placeholder={supportsImageGeneration
            ? "Ask me anything... or describe an image to create"
            : "Ask me anything..."}
          onRecordingToggle={handleRecordingPanelToggle}
          recordingPanelOpen={recordingPanelOpen}
          voiceModeActive={speech.state.voiceModeActive}
          onVoiceModeToggle={handleVoiceModeToggle}
          autoSpeakEnabled={autoSpeakEnabled}
          onAutoSpeakToggle={handleAutoSpeakToggle}
          isSpeaking={speech.state.playing}
          onStopSpeaking={speech.stopPlayback}
          onFileUpload={React.useCallback(async (file: File) => {
            // Let uploadFile handle session initialization if needed
            if (uploadFile) {
              await uploadFile(file, chatState?.id || '');
            }
          }, [uploadFile, chatState?.id])}
          chatState={chatState}
          supportsImages={supportsImages}
          pendingImages={pendingImages}
          onPastedImages={React.useCallback((images: string[]) => {
            setPendingImages((prev) => [...prev, ...images]);
          }, [])}
          onRemovePendingImage={React.useCallback((index: number) => {
            setPendingImages((prev) => prev.filter((_, i) => i !== index));
          }, [])}
          toolApprovalMode={chatState?.toolApprovalMode}
          onToolApprovalModeChange={setToolApprovalMode}
        />
      </Box>
      </Box>
    </Box>
  );
}