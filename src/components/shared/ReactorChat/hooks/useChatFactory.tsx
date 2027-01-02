import useConversationOperations from './useConversationOperations';
import { recoverAssistantMessage } from '../language';
import React, { useEffect } from "react"
import { isEventForSession } from './sessionRouting';
import { withChatDeadline } from './chatLoadDeadline';
import { IAIPersona, ChatDataInput, ChatMessage, ChatState, ChatCompletionResponseMessageStore, ToolApprovalMode, UXChatMessage, MacroComponentDefinition, MacroToolDefinition, NetworkStatus, WaitingClientToolCall } from "../types"
import useMacros from "./useMacros"
import { exec } from "child_process"
import ToolPrompt, { ToolApprovalDecision } from './ToolPrompt';
import useGraph, { ReactorInitSessionInput, ReactorSendMessageInput } from './graphql/useGraph';
import useSSE, { AwaitingClientToolStreamingEvent, CompactionStreamingEvent, CompletionStreamingEvent, InterruptedStreamingEvent, ProgrammeNotificationStreamingEvent, ReasoningStreamingEvent, RetryStreamingEvent, StreamingEventType, TokenStreamingEvent, ToolCallStreamingEvent, ToolIterationLimitStreamingEvent } from './useSSE';
import {
  ProgrammeNotificationNotice,
  appendProgrammeNotification,
  toProgrammeNotificationNotice,
} from '../programmeNotifications';
import {
  executeClientToolCalls,
  isClientRoutedMacro,
  shouldAdmitClientToolCallToBatch,
  shouldResumePausedTurn,
} from './clientToolExecution';
import useStreamRecovery, { StreamRecoveryReason, StreamRecoveryResyncResult } from './useStreamRecovery';
import { resyncConversationFromServer } from './conversationResync';
import { chatShellBus } from '../components/Shell/chatShellBus';
import { chatErrorMessage, chatErrorSignIn } from '../errorMessage';

/**
 * A `ReactorErrorResponse` as an Error that keeps its code and details. The details can name
 * a sign-in that fixes the failure (`chatErrorSignIn`), which `new Error(message)` dropped.
 */
const errorFromResponse = (response: any): Error =>
  Object.assign(new Error(response?.message || 'An error occurred'), {
    code: response?.code,
    details: response?.details,
  });
import {
  CHAT_LIST_MAX_ROWS,
  ChatListFilter,
  ChatListFilterPatch,
  ChatListStatus,
  buildConversationFilter,
  chatListFilterKey,
  createChatListFilter,
  initialChatListStatus,
  mergeChatListPage,
  patchChatListFilter,
} from '../chatListQuery';
import {
  cacheClientToolResult,
  evictClientToolResults,
  getCachedClientToolResult,
} from './macros/clientToolResultCache';

/**
 * The scope client tool results are cached under.
 *
 * `localStorage` is per-origin, not per-account, so without this a shared browser
 * profile that switches users could show one account's cached tool output to the
 * next — and the index of conversations is itself information. The user id is the
 * natural scope: it is already the boundary every other per-user decision uses.
 *
 * Falls back to the cache module's anonymous scope when no identity is resolvable,
 * which still keeps the entry out of any *named* user's namespace.
 */
const resolveCacheScope = (reactory: any): string => {
  try {
    const loggedIn = reactory?.getUser?.()?.loggedIn;
    return String(loggedIn?.user?.id ?? loggedIn?.id ?? '').trim();
  } catch {
    return '';
  }
};


interface ChatFactoryHookResult {
  // represents the chat state
  chatState: ChatState
  // indicates if the chat is busy loading or waiting
  // for a response. This is `agentBusy || opBusy || conversationOperations.pending !== null` — true for ANY in-flight
  // work, so it must not be used to decide whether the agent is running.
  busy: boolean
  /** True only while the model is generating or its tool loop is running.
   *  Use this — not `busy` — for anything that reacts to agent activity. */
  agentBusy: boolean
  // function used to send a message to the active chat.
  sendMessage: (message: string, sessionId?: string, images?: string[]) => Promise<void>
  // function used to rate a message in the chat history
  rateMessage: (messageId: string, rating: number) => Promise<void>
  // loads a chat session by id
  loadChat: (chatSessionId: string) => Promise<void>
  cancelChatLoad: () => void
  captureSession: () => () => boolean
  chatLoadError: string | null
  // fetches a lightweight summary of a session without switching the active chat
  fetchConversationMeta: (chatSessionId: string) => Promise<{ id: string; title?: string; personaId?: string } | null>
  // starts a new chat session, returns the new session ID
  newChat: (owner?: IAIPersona) => Promise<string | null>
  // function use to return all the available chats for the
  // current user.
  //
  // Read-only probe: returns the conversations matching `filter` WITHOUT
  // writing the rendered history list. The list is owned by the controller
  // below (`refreshChatList` / `commitChatSearch` / `loadMoreChats`), which
  // always applies the committed filter — see `chatListQuery.ts`.
  listChats(filter?: any): Promise<any[]>
  /**
   * The committed history-list query. Shared by EVERY refresh path (panel open,
   * persona switch, search, delete, chat-data edit) so an active search term can
   * never be silently dropped by a background refresh.
   */
  chatListFilter: ChatListFilter
  /** Observable paging/loading/error state for the history list. */
  chatListStatus: ChatListStatus
  /**
   * Refresh the history list with the committed filter, optionally patching it
   * first (e.g. `{ personaId }`). `preserveWindow` (default true) re-requests
   * the rows already loaded so a background refresh does not shrink the list.
   */
  refreshChatList: (
    patch?: ChatListFilterPatch,
    options?: { preserveWindow?: boolean },
  ) => Promise<any[]>
  /** Commit a search term as list state and reload from the first page. */
  commitChatSearch: (term: string) => Promise<any[]>
  /** Append the next page. No-op once the list is exhausted or capped. */
  loadMoreChats: () => Promise<any[]>
  /** Retry the last failed request (first page or the page that failed). */
  retryChatList: () => Promise<any[]>
  /**
   * Most-recently-updated conversations for the user, across every persona.
   *
   * Unlike `listChats` this does NOT write to the `chats` state — `chats` is the
   * persona-scoped list the history panel renders, and clobbering it here would
   * change what the panel shows. Used by the multi-session hub, which tracks
   * whatever the user last touched regardless of which agent owns it.
   */
  listRecentChats(limit?: number): Promise<any[]>
  /**
   * The conversation this persona should be resumed into, or `null` if it has
   * none.
   *
   * This is the ONLY list input to the auto-resume / auto-init decision. It is
   * an UNFILTERED probe: it never carries the history panel's committed search
   * term, because a term that happens to match (or match nothing) must not
   * decide whether the user resumes their latest conversation or gets a brand
   * new one. Read-only — it does not write `chats`.
   */
  getMostRecentChatForPersona(personaId: string): Promise<any | null>
  // expose chats state
  chats: any[]
  // expose setChats function
  setChats: React.Dispatch<React.SetStateAction<any[]>>
  // function to delete a chat by id
  deleteChat: (chatSessionId: string) => Promise<void>
  /**
   * Update a conversation's descriptive metadata (title, summary, tags,
   * status icon, colour). Only supplied fields are written. On success the
   * matching entry in `chats` and the active `chatState` are patched in place
   * so the history panel and header reflect the change immediately.
   */
  updateChatData: (chatSessionId: string, data: ChatDataInput) => Promise<Partial<ChatState> | null>
  /**
   * Explicitly transfer a conversation to another agent.
   *
   * Creates a NEW conversation owned by `targetPersona`, seeded with a context
   * summary of `fromSessionId`, and returns the new session id. This is a
   * deliberate handover rather than a re-label: the source agent's transcript
   * is preserved and the new session links back to it via `parentSessionId`.
   */
  transferToPersona: (targetPersona: IAIPersona, fromSessionId?: string) => Promise<string | null>
  /** Deletes a tool call and its result from the active chat history */
  deleteToolCall: (toolCallId: string, messageId?: string) => Promise<void>
  // sends an audio file to the chat session
  sendAudio: (audio: File | Blob, chatSessionId: string) => Promise<void>
  // uploads a file to the chat session
  uploadFile: (file: File, chatSessionId: string) => Promise<void>
  /** Pin an existing user file to the session (no upload). */
  pinUserFileForChat: (
    fileId: string,
    path: string,
    options?: { referenceOnly?: boolean }
  ) => Promise<void>
  /** Unpin a file from the session. */
  unpinUserFileForChat: (fileId: string, path: string) => Promise<void>
  /** Pin a folder path for the agent. */
  pinFolderForChat: (path: string, name: string) => Promise<void>
  /** Unpin a folder from the session. */
  unpinFolderForChat: (path: string, name: string) => Promise<void>
  /** Pin a system graph perspective (and optional focus node) for the agent. */
  pinGraphPerspectiveForChat: (perspective: {
    label: string;
    kind?: string;
    rootId?: number;
    nodeId?: number;
    nodeName?: string;
    nodeType?: string;
  }) => Promise<void>
  // sets the tool approval mode for the chat session
  setToolApprovalMode: (mode: ToolApprovalMode) => Promise<void>
  // indicates if the chat session has been initialized
  isInitialized: boolean
  // streaming state (when protocol is 'sse')
  isStreaming?: boolean
  currentStreamingMessage?: string
  // sets the chat state
  setChatState: React.Dispatch<React.SetStateAction<ChatState>>
  // model override: allows changing the model/provider mid-conversation
  ensureThinkingSession: () => Promise<string | null>;
  beginThinkingOperation: () => (() => void) | null;
  modelOverride: { modelId?: string; providerId?: string } | null
  setModelOverride: React.Dispatch<React.SetStateAction<{ modelId?: string; providerId?: string } | null>>
  // sets the maximum number of auto tool iterations for the chat session
  setMaxToolIterations: (maxIterations: number) => Promise<void>
  // continues tool execution after a tool iteration limit was reached
  continueToolExecution: (newMaxIterations?: number) => Promise<void>
  // interrupts an in-progress AUTO tool execution loop
  interruptExecution: (reason?: string) => Promise<void>
  // info about a tool iteration limit event, null when not paused
  toolIterationLimitInfo: {
    iterationsCompleted: number;
    maxIterations: number;
    partialContent?: string;
    componentFqn?: string;
    componentProps?: any;
  } | null
  // clears the tool iteration limit info ("stop" action)
  clearToolIterationLimitInfo: () => void
  // info about an ongoing/completed conversation compaction, null when idle
  compactionInfo: {
    phase: 'start' | 'progress' | 'complete' | 'error';
    reason?: string;
    tokensBefore?: number;
    maxTokens?: number;
    percentageUsed?: number;
    messagesArchived?: number;
    tokensAfter?: number;
    percentageAfter?: number;
    errorMessage?: string;
    usedFallback?: boolean;
  } | null;
  // dismiss the compaction notification
  clearCompactionInfo: () => void
  // manually trigger conversation compaction
  compactConversation: () => Promise<void>
  /** Replace the system prompt for the active session (debug inspector). */
  updateSystemPrompt: (systemPrompt: string) => Promise<void>
  // network connection status
  networkStatus: NetworkStatus
  networkError: string | null
  reconnectAttempt: number
  // client tool calls waiting for window focus
  waitingClientToolCalls: WaitingClientToolCall[]
  hasWaitingClientToolCalls: boolean
  /**
   * Work package completions the workflow programme reconciler pushed onto
   * this session. Rendered as system notices, never as conversation rows —
   * reading one does not call the model and adds nothing to the transcript.
   * In memory only: the durable record is the server-side Task.
   */
  programmeNotifications: ProgrammeNotificationNotice[]
  /** Execute/report anything still owed and reconcile with the server. Never focus-gated. */
  drainWaitingClientToolCalls: () => Promise<void>
  retryConnection: () => void
  dismissNetworkError: () => void
  /** True only while a chat session is being loaded — distinct from `busy`
   *  which is also set during AI responses. Use this to show a loading
   *  skeleton that replaces the chat message list during navigation. */
  chatLoading: boolean
  /** Report client-side tool execution results to the server and optionally
   *  continue the AI processing loop. */
  completeClientToolCalls: (
    results: Array<{ toolCallId: string; toolName: string; result?: any; isError?: boolean; error?: string }>,
    continueProcessing: boolean,
  ) => Promise<UXChatMessage | null>
}

interface ChatFactorHookOptions {
  reactory: Reactory.Client.ReactorySDK
  persona: IAIPersona
  protocol: 'graphql' | 'sse' | 'websocket' | 'stdio' | 'rest'
  /** Parent coordinator owns selection; persona/catalog changes only enrich. */
  manageSelection?: boolean
  existingSession?: {
    chatState?: ChatState;
    isInitialized?: boolean;
  };
  /** Optional session ID to share context from when initializing a new session */
  contextFromSessionId?: string;
  onStreamToken?: (token: string) => void;
  onStreamMessage?: (message: UXChatMessage) => void;
  onStreamError?: (error: any) => void;
  /** Optional session logger for client-side debug logging to the server */
  sessionLogger?: import('../types').SessionLogger;
  /**
   *  Returns a per-session provider credential override (read from localStorage)
   *  to attach to each sendMessage request. Used by the ToolsPanel "Apply only
   *  to this chat session" flow. When null/empty, no override is sent.
   */
  getProviderAuthOverride?: (chatSessionId: string) => import('./useProviders').ProviderAuthOverride | null;
  /**
   * What the conversation is for: "standalone", "workflow", "content", "form",
   * or any application defined string. Persisted on the session and used to
   * scope resuming and listing. Defaults to "standalone".
   */
  useCase?: import('../types').ReactorChatUseCase;
  /**
   * Links from this conversation to the thing that opened it — a workflow id,
   * a content slug, a related conversation.
   */
  edges?: import('../types').ReactorConversationEdge[];
  /**
   * Operator/host override for the SSE dead-stream window, in milliseconds.
   *
   * Left undefined in normal operation: the window is derived from the server's
   * observed heartbeat cadence (see `useSSE`'s `deriveLivenessTimeoutMs`). Set it
   * to pin the window for a deployment whose heartbeat cadence is unusual, or to
   * shorten/lengthen detection while diagnosing. Values that are not finite and
   * positive are ignored by `useSSE`.
   */
  sseLivenessTimeoutMs?: number;
}

type ChatFactoryHook = (props: ChatFactorHookOptions) => ChatFactoryHookResult

// Graph operations are centralized in useGraph

// define a type for each of the possible responses
type ReactorChatMessage = {
  __typename: "ReactorChatMessage"
  sessionId: string
  id: string
  role: string
  content: string
  rating: number
  timestamp: Date
  tool_calls: import('../types').ReactorToolCall[]
  tool_results: import('../types').ReactorToolResult[]
  tool_errors: import('../types').ReactorToolError[]
}

type ReactorInitiateSSE = {
  __typename: "ReactorInitiateSSE"
  sessionId: string
  endpoint: string
  token: string
  status: string
  expiry: Date
  headers: any
}

type ReactorErrorResponse = {
  __typename: "ReactorErrorResponse"
  code: string
  message: string
  details: string
  timestamp: Date
  recoverable: boolean
  suggestion: string
}

type ReactorSendMessageResponse = ReactorChatMessage | ReactorInitiateSSE | ReactorErrorResponse;



const EXEC_MACRO_MUTATION = `
  mutation ReactorExecuteMacro($macro: String!, $botId: String!, $chatSessionId: String!) {
    ReactorExecuteMacro(macro: $macro, botId: $botId, chatSessionId: $chatSessionId) {
      id
      role
      content
      timestamp
      tool_calls { id type function { name arguments } status }
      tool_results { id name content timestamp }
      tool_errors { id name error timestamp }
    }
  }
`;

const EXEC_TOOL_CALL_MUTATION = `
  mutation ReactorExecuteToolCall($toolCall: String!, $botId: String!, $chatSessionId: String!) {
    ReactorExecuteToolCall(toolCall: $toolCall, botId: $botId, chatSessionId: $chatSessionId) {
      id
      role
      content
      timestamp
      tool_calls { id type function { name arguments } status }
      tool_results { id name content timestamp }
      tool_errors { id name error timestamp }
    }
  }
`;

const SYNC_CLIENT_CAPABILITIES_MUTATION = `
  mutation ReactorSyncClientCapabilities(
    $chatSessionId: String!
    $macros: Any
    $tools: Any
  ) {
    ReactorSyncClientCapabilities(
      chatSessionId: $chatSessionId
      macros: $macros
      tools: $tools
    ) {
      synced
      clientMacros
      clientTools
      macrosTotal
      toolsTotal
    }
  }
`;

const PENDING_CLIENT_TOOL_CALLS_QUERY = `
  query ReactorPendingClientToolCalls($chatSessionId: String!) {
    ReactorPendingClientToolCalls(chatSessionId: $chatSessionId) {
      toolCallId
      toolName
      args
      status
      createdAt
    }
  }
`;

/**
 * Re-advertise this client's macros and tools onto a session.
 *
 * Module-level rather than a hook callback because it needs no React state and
 * must be callable from two independent places: session *creation* and session
 * *resume*. Capabilities were originally advertised only at creation, so a
 * reload or a reconnect left a stale set on the server. When the recorded set no
 * longer matches what the browser can run, a client-side tool goes unrecognised,
 * the server cannot classify it as client-only, and the turn dies on a macro
 * error — the failure is a broken conversation, not a missing feature.
 *
 * Fire-and-forget by contract: a failed sync must never stop a chat opening, and
 * the next establish retries it.
 */
const syncClientCapabilitiesToSession = async (
  reactory: any,
  chatSessionId: string,
  clientMacros: MacroComponentDefinition<unknown>[] | undefined,
  clientTools: any[],
  label: string,
): Promise<void> => {
  if (!chatSessionId) return;
  try {
    await reactory.graphqlMutation(SYNC_CLIENT_CAPABILITIES_MUTATION, {
      chatSessionId,
      macros: (clientMacros ?? []).map((macro: any) => ({
        nameSpace: macro.nameSpace,
        name: macro.name,
        version: macro.version,
        description: macro.description,
        alias: macro.alias,
        roles: macro.roles,
        // The macro's own tool declarations are part of its capability. Omitting
        // them left a macro that advertises itself only through `tools` with no
        // server-side definition at all, so its calls could not be classified.
        tools: macro.tools ?? [],
      })),
      tools: [...(clientTools ?? [])],
    });
  } catch (error: any) {
    reactory.log(
      `ChatFactory: client capability sync failed (${label}): ${error?.message}`,
      {},
      'warning',
    );
  }
};

const COMPLETE_CLIENT_TOOL_CALLS_MUTATION = `
  mutation ReactorCompleteClientToolCalls(
    $chatSessionId: String!
    $personaId: String!
    $results: [ReactorClientToolResultInput!]!
    $continueProcessing: Boolean
    $streamingMode: StreamingMode
  ) {
    ReactorCompleteClientToolCalls(
      chatSessionId: $chatSessionId
      personaId: $personaId
      results: $results
      continueProcessing: $continueProcessing
      streamingMode: $streamingMode
    ) {
      ... on ReactorChatMessage {
        id
        role
        content
        timestamp
        tool_calls { id type function { name arguments } status }
        tool_results { id name content timestamp }
        tool_errors { id name error timestamp }
      }
      ... on ReactorInitiateSSE {
        sessionId
        endpoint
        token
        status
        expiry
        headers
      }
      ... on ReactorErrorResponse {
        code
        message
        details
        timestamp
        recoverable
        suggestion
      }
    }
  }
`;
// Queries are handled by useGraph

interface SendMesageInput {
  message: string
  personaId: string
  chatSessionId: string
}

interface ReactorChatHistory {
  id: string
  role: string
  content: string
  timestamp: Date
  tool_calls: import('../types').ReactorToolCall[]
  tool_results: import('../types').ReactorToolResult[]
  tool_errors: import('../types').ReactorToolError[]
  rating: number
}

interface ReactorInitSession {
  personaId: string
  message: string
  macros: Partial<MacroComponentDefinition<unknown>>
  tools: Partial<MacroToolDefinition>[]
}

const safeJsonParse = (str: any) => {
  if (typeof str !== "string") return str;
  if (!str || str.trim() === "") return {};
  try {
    return JSON.parse(str);
  } catch (e) {
    return {};
  }
}

/**
 * The client-side macros and their tool definitions, as this browser declares them.
 *
 * Extracted so the creation path and the resume path advertise an identical set.
 * Two hand-maintained copies of this walk would drift, and the drift would be
 * silent: the session would simply stop recognising a tool the browser can run.
 *
 * `Object.values` is used rather than `.filter` on the array so the module's
 * default export works whether it is an array or a keyed map — the imported
 * registry has been both.
 */
export const collectClientCapabilities = (
  macroRegistry: MacroComponentDefinition<unknown>[] | Record<string, MacroComponentDefinition<unknown>>,
): { clientMacros: MacroComponentDefinition<unknown>[]; clientTools: any[] } => {
  const all = Array.isArray(macroRegistry)
    ? macroRegistry
    : Object.values(macroRegistry ?? {});

  const clientMacros = all.filter((macro) => (macro as any)?.runat === 'client');

  const clientTools: any[] = [];
  const seen = new Set<string>();

  for (const macro of clientMacros) {
    for (const tool of ((macro as any)?.tools ?? []) as any[]) {
      if (tool?.type !== 'function') continue;
      const toolName = tool?.function?.name;
      // Deduplicate by name: two macros may legitimately declare the same tool,
      // and the server keys its tool set by name.
      if (!toolName || seen.has(toolName)) continue;
      seen.add(toolName);
      clientTools.push({
        type: tool.type,
        propsMap: tool.propsMap,
        roles: tool.roles,
        runat: 'client',
        function: {
          icon: tool.function.icon,
          name: tool.function.name,
          roles: tool.roles,
          description: tool.function.description,
          parameters: tool.function.parameters,
        },
      });
    }
  }

  return { clientMacros, clientTools };
};

const useChatFactory: ChatFactoryHook = (props: ChatFactorHookOptions) => {

  const {
    reactory,
    persona: rawPersona,
    protocol = 'graphql',
    existingSession,
    sessionLogger,
    getProviderAuthOverride,
    sseLivenessTimeoutMs,
  } = props;

  const activeSessionIdRef = React.useRef<string | null>(existingSession?.chatState?.id || null);
  const navigationGenerationRef = React.useRef(0);
  const conversationOperations = useConversationOperations();
  const mountedRef = React.useRef(true);
  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      navigationGenerationRef.current += 1;
      // StrictMode may immediately replay setup using these same refs. An
      // invalidated request must not prevent the replay from loading its target.
      loadInFlightRef.current = null;
    };
  }, []);
  const captureSession = () => {
    const generation = navigationGenerationRef.current;
    const owner = activeSessionIdRef.current;
    return () => mountedRef.current && generation === navigationGenerationRef.current
      && owner === activeSessionIdRef.current;
  };

  // Resolved once per render: the signed-in user does not change without a reload,
  // and every cache call needs the same value.
  const cacheScope = resolveCacheScope(props.reactory);

  /**
   * Does a streaming event belong to the chat window currently on screen?
   * See `sessionRouting.ts` — the rule fails closed on an unlabelled event.
   */
  const isForActiveSession = (eventSessionId?: string): boolean =>
    !!activeSessionIdRef.current && isEventForSession(eventSessionId, activeSessionIdRef.current);

  /**
   * Replay surface for client-side tool completions, exposed via a ref.
   *
   * When a client runs a client-side tool and the completion call then fails —
   * a dropped connection, a closed tab, a browser that slept mid-request — the
   * assistant message keeps a `tool_call` that nothing ever answers. The
   * transcript is then permanently malformed: the next provider request carries a
   * tool call with no tool result, which providers reject or mis-handle.
   *
   * Assigned after the callback is defined, so callers earlier in the render
   * (`loadChatImpl`, the SSE `onReconnected` handler) can reach the newest
   * version. Same pattern as `completeClientToolCallsRef`.
   */
  const replayPendingClientToolCallsRef = React.useRef<(
    (chatSessionId: string, options?: { skipToolCallIds?: Set<string> }) => Promise<number>
  ) | null>(null);
  /**
   * Coalesces overlapping replays for the same conversation.
   *
   * Replay is triggered from four places — mount, reconnect, focus while paused,
   * and `awaiting_client_tool` — and two of them frequently coincide. Without
   * this guard both would read the same pending list and both would execute a
   * `RERUN_SAFE` macro, which is exactly the duplicate-result case the server
   * now rejects. A duplicate is not silently repaired server-side: it is an
   * error response, so it must not be produced in the first place.
   */
  const replayInFlightRef = React.useRef<{
    chatSessionId: string;
    promise: Promise<number>;
  } | null>(null);
  /** Coalesce only requests owned by the current navigation/lifecycle. */
  const loadInFlightRef = React.useRef<{
    sessionId: string;
    generation: number;
    promise: Promise<void>;
  } | null>(null);

  const resolveAuthOverride = (chatSessionId?: string) => {
    if (!chatSessionId || !getProviderAuthOverride) return undefined;
    const override = getProviderAuthOverride(chatSessionId);
    if (!override) return undefined;
    const hasAny = Object.values(override).some(
      (v) => v !== undefined && v !== null && v !== ''
    );
    return hasAny ? override : undefined;
  };

  const persona = React.useMemo(() => rawPersona, [rawPersona?.id]);

  // Debug persona changes
  useEffect(() => {
    console.log('🔧 [useChatFactory] Persona changed:', {
      personaId: persona?.id,
      personaName: persona?.name,
      personaToolsCount: persona?.tools?.length || 0,
      personaMacrosCount: persona?.macros?.length || 0,
      timestamp: new Date().toISOString()
    });
  }, [persona]);  

  // Accumulate tool_calls as they stream in; they will be processed
  // as a batch once the completion event arrives.
  const pendingToolCallsRef = React.useRef<any[]>([]);

  /**
   * Client tool calls the current turn is paused on.
   *
   * This used to be a queue of calls *deferred until the window was focused*,
   * kept only in React state, drained on a `focus` event and lost on reload.
   * That made an OS-focus heuristic authoritative over a call the server was
   * already blocked on: if focus never returned in the same page lifetime, the
   * call was never answered at all.
   *
   * It is now a *view* of the pause announced by `awaiting_client_tool`, used to
   * surface the paused state and to drive the recovery path. Execution is driven
   * by the event, not by this list, and durability comes from the server's
   * authoritative pending-call list (`ReactorPendingClientToolCalls`), which is
   * replayed on mount, on reconnect, on focus and whenever a pause is announced.
   */
  const [waitingClientToolCalls, setWaitingClientToolCalls] = React.useState<WaitingClientToolCall[]>([]);
  const waitingClientToolCallsRef = React.useRef<WaitingClientToolCall[]>([]);
  waitingClientToolCallsRef.current = waitingClientToolCalls;

  /**
   * Write the pause in ONE place, to both views.
   *
   * `chatState.waitingClientToolCalls` is the inspectable, persisted view of the
   * pause (it is what a debug panel or a resumed session reads); the hook state is
   * the render-facing mirror the chrome renders from. They are written together so
   * they cannot disagree — the previous version left `chatState` writes dead after
   * the deferral queue was removed, which made it impossible to tell whether the
   * pause was wired at all.
   */
  const applyPausedClientToolCalls = React.useCallback((calls: WaitingClientToolCall[]) => {
    waitingClientToolCallsRef.current = calls;
    setWaitingClientToolCalls(calls);
    setChatState((prevState) => {
      const current = prevState.waitingClientToolCalls || [];
      const same = current.length === calls.length
        && current.every((existing, index) => existing.id === calls[index]?.id);
      if (same) return prevState;
      return { ...prevState, waitingClientToolCalls: calls, updated: new Date() };
    });
  }, []);
  const isDrainingClientToolsRef = React.useRef<boolean>(false);

  /**
   * Work package completions the reconciler pushed onto THIS session
   * (`notification` streaming event), rendered by the chat as system notices.
   *
   * In memory on purpose. The durable record of a completed package is the Task
   * the server raises in the owner's task list, so a notice that does not
   * survive a reload is not data loss — persisting it would put rows in the
   * transcript that are not part of the conversation.
   */
  const [programmeNotifications, setProgrammeNotifications] = React.useState<ProgrammeNotificationNotice[]>([]);
  const programmeNotificationsRef = React.useRef<ProgrammeNotificationNotice[]>([]);
  programmeNotificationsRef.current = programmeNotifications;

  /**
   * The dedupe gate, keyed PER SESSION (`session|eventId`).
   *
   * `StreamingTransportManager` buffers events per session and replays them on
   * reconnect, so the same completion can arrive twice; a session may run
   * several programmes, and the same programme completing again after a re-arm
   * is a genuinely new notice with its own `at`, so the key is not the programme
   * id alone.
   */
  const seenProgrammeNotificationKeysRef = React.useRef<Set<string>>(new Set());

  /**
   * A work package the programme reconciler advanced to `succeeded`.
   *
   * A notice, NOT a turn: it adds no message row, no tokens and no model call —
   * it is stored beside the transcript and rendered by ReactorChat. A replayed
   * event (a reconnect) is dropped by the per-session dedupe key.
   */
  const onProgrammeNotificationReceived = (event: ProgrammeNotificationStreamingEvent) => {
    const eventSessionId = event?.conversationId || event?.sessionId;
    if (eventSessionId && !isForActiveSession(eventSessionId)) return;

    const sessionId = eventSessionId || chatStateRef.current?.id || '';
    const notice = toProgrammeNotificationNotice(event, sessionId);
    if (!notice) return;

    const previous = programmeNotificationsRef.current;
    const next = appendProgrammeNotification(previous, seenProgrammeNotificationKeysRef.current, notice);
    if (next === previous) {
      sessionLogger?.info('Duplicate programme notification ignored', {
        programmeId: notice.programmeId,
        packageId: notice.packageId,
        chatSessionId: sessionId,
      }, 'useChatFactory');
      return;
    }

    programmeNotificationsRef.current = next;
    setProgrammeNotifications(next);
    sessionLogger?.info('Programme package completed', {
      programmeId: notice.programmeId,
      packageId: notice.packageId,
      state: notice.state,
      chatSessionId: sessionId,
    }, 'useChatFactory');
  };

  /**
   * Calls received from `tool_call` events that the server is waiting on and
   * that have not been executed yet.
   *
   * Keyed by tool call id so a repeated event for the same call is idempotent.
   * The batch is flushed by `awaiting_client_tool` (the server's authoritative
   * "here is what I am waiting for" announcement), with a short timer as a
   * fallback so a transport that drops the announcement still answers inside the
   * server's deadline.
   */
  const pendingClientToolBatchRef = React.useRef<Map<string, WaitingClientToolCall>>(new Map());
  const clientToolFlushTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Tool call ids the server has explicitly announced as paused
   * (`awaiting_client_tool`).
   *
   * This is the authoritative "the server is blocked on this" signal, and it is
   * the only thing that may authorise a continuation in a non-AUTO session. An
   * id is added when the announcement arrives and cleared once its batch has
   * been reported.
   */
  const serverAnnouncedToolCallIdsRef = React.useRef<Set<string>>(new Set());
  /** Tool call ids already handed to an executor — never executed twice. */
  const handledClientToolCallIdsRef = React.useRef<Set<string>>(new Set());
  /** Set by the flush callback, which is defined after the SSE callbacks. */
  const flushClientToolBatchRef = React.useRef<((reason: string) => Promise<string[]>) | null>(null);

  /**
   * How long to wait for `awaiting_client_tool` before answering anyway.
   *
   * The announcement follows the `tool_call` events on the same stream, so this
   * is a safety net for a dropped frame or an older server — not the normal
   * trigger. It must stay far below the server deadline (45 s) so the batch is
   * answered even when the announcement never arrives.
   */
  const CLIENT_TOOL_FLUSH_FALLBACK_MS = 1_500;

  /** OS window/visibility focus. Reported to the execution path, never obeyed by it. */
  const isChatFocused = React.useCallback((): boolean => {
    if (typeof document === 'undefined' || typeof window === 'undefined') return true;
    return document.visibilityState === 'visible' && document.hasFocus();
  }, []);

  // Ref to always access the latest completeClientToolCalls — assigned after
  // it's defined. This avoids stale closures in useMacros' executeMacro,
  // which is bound before completeClientToolCalls is created.
  const completeClientToolCallsRef = React.useRef<((
    results: Array<{ toolCallId: string; toolName: string; result?: any; isError?: boolean; error?: string }>,
    continueProcessing: boolean,
  ) => Promise<any>) | null>(null);

  const onSSEMessageReceived = async (message: CompletionStreamingEvent) => {
    const eventSessionId = message.conversationId || message.sessionId;
    if (!isForActiveSession(eventSessionId)) return;
    const isCurrent = captureSession();
    if (message.type === StreamingEventType.COMPLETE) {
      sessionLogger?.info('SSE stream complete', { contentLength: message.data?.content?.length || 0, finishReason: message.data?.finishReason }, 'useSSE');
      console.log('📩 [useChatFactory] onSSEMessageReceived COMPLETE', {
        contentLength: message.data?.content?.length || 0,
        contentPreview: message.data?.content?.substring(0, 100) || '(empty)',
        finishReason: message.data?.finishReason,
      });

      // ── Drain the reasoning buffer & token buffer synchronously ──────────────────────
      // The reasoning and token callbacks use a 50ms debounce timer. If the COMPLETE
      // event arrives before the timer fires, the buffers still hold
      // un-flushed text. Drain them now and merge into the
      // final text. Also set the completion guard so any stale
      // timer callbacks become no-ops.
      streamingCompleteRef.current = true;
      if (reasoningFlushTimerRef.current) {
        clearTimeout(reasoningFlushTimerRef.current);
        reasoningFlushTimerRef.current = null;
      }
      const trailingReasoning = reasoningBufferRef.current;
      reasoningBufferRef.current = "";

      if (tokenFlushTimerRef.current) {
        clearTimeout(tokenFlushTimerRef.current);
        tokenFlushTimerRef.current = null;
      }
      const trailingTokens = tokenBufferRef.current;
      tokenBufferRef.current = "";

      // Check if message completed with tool_calls that modified session tools
      const messageToolCalls = (message.data as any)?.tool_calls || [];
      if (messageToolCalls.some((tc: any) => ['toolkit', 'addToolsToSession', 'removeToolsFromSession'].includes(tc.function?.name || tc.name))) {
        if (reactory?.amq?.$pub?.def) {
          reactory.amq.$pub.def('reactor.tools.changed', {
            chatSessionId: eventSessionId || chatState.id,
          }, 'reactor');
        }
      }

      // Update the last assistant message with the final content from the complete event.
      setChatState((prevState) => {
        if (!isForActiveSession(eventSessionId) || prevState.id !== eventSessionId) return prevState;
        const history = [...prevState.history];
        const lastIndex = history.length - 1;
        const lastMsg = lastIndex >= 0 ? history[lastIndex] : null;

        const incomingContent = message.data.content;

        console.log('📩 [useChatFactory] COMPLETE setChatState', {
          lastIndex,
          lastMsgRole: lastMsg?.role,
          lastMsgContentLength: (typeof lastMsg?.content === 'string' ? lastMsg.content.length : 0),
          lastMsgHasToolCalls: !!(lastMsg?.tool_calls && (lastMsg.tool_calls as any[]).length > 0),
          incomingContentLength: incomingContent?.length || 0,
        });

        // Build the authoritative thinking text:
        // 1. The completion event's `thinking` field is the full server-
        //    accumulated reasoning — prefer it when available.
        // 2. Fall back to whatever was streamed incrementally into the
        //    message's `thinking` field + any trailing buffer content.
        const streamedThinking = (lastMsg?.thinking || '') + trailingReasoning;
        const finalThinking = message.data.thinking || streamedThinking || undefined;

        if (lastIndex >= 0 && lastMsg?.role === "assistant") {
          // If the last message has tool_calls (e.g. from AUTO mode tool loop)
          // AND the completion carries new text content, append a NEW assistant
          // message. The ChatList component renders tool-call messages and text
          // messages differently — combining both on the same message hides
          // the text behind the tool chip UI.
          const hasToolCalls = Array.isArray(lastMsg.tool_calls) && (lastMsg.tool_calls as any[]).length > 0;

          if (hasToolCalls && incomingContent) {
            console.log('📩 [useChatFactory] COMPLETE: appending new message (existing has tool_calls)');
            const thinkingAlreadyPresent = history.some(m => m.thinking && (m.thinking === finalThinking || (finalThinking && finalThinking.startsWith(m.thinking))));
            history.push({
              id: reactory.utils.uuid(),
              role: 'assistant',
              content: incomingContent,
              responseLanguage: (message.data as any).responseLanguage,
              thinking: thinkingAlreadyPresent ? undefined : finalThinking,
              images: message.data.images || undefined,
              timestamp: new Date(),
              sessionId: prevState.id,
            } as any);
          } else {
            // No tool_calls on the message — update in place as before
            const existingContent = history[lastIndex].content;
            const shouldUpdateContent = incomingContent
              || existingContent === 'Processing...'
              || !existingContent;

            console.log('📩 [useChatFactory] COMPLETE update decision', {
              shouldUpdateContent,
              incomingContent: incomingContent?.substring?.(0, 80) || '(empty)',
              existingContent: typeof existingContent === 'string' ? existingContent.substring(0, 80) : '(non-string)',
            });

            history[lastIndex] = {
              ...history[lastIndex],
              ...(shouldUpdateContent ? { content: incomingContent } : {}),
              responseLanguage: (message.data as any).responseLanguage || history[lastIndex].responseLanguage,
              thinking: finalThinking,
              images: message.data.images || history[lastIndex].images || undefined,
              timestamp: new Date(),
            };
          }
        }

        return { ...prevState, history };
      });
      setIsStreaming(false);
      setWaitingForResponse(false);

      // The server has signalled completion: this is the one case where the
      // client knows for certain that the turn is over, so clear the indicators
      // directly (`useStreamRecovery` receives agentBusy, never UI-operation busy).
      setAgentBusy(false);

      // The turn is over: any pause view is stale.
      applyPausedClientToolCalls([]);

      // Now process any tool_calls that were accumulated during streaming.
      const accumulated = pendingToolCallsRef.current;
      pendingToolCallsRef.current = [];

      if (accumulated.some((tc: any) => ['toolkit', 'addToolsToSession', 'removeToolsFromSession'].includes(tc.function?.name || tc.name))) {
        if (reactory?.amq?.$pub?.def) {
          reactory.amq.$pub.def('reactor.tools.changed', {
            chatSessionId: eventSessionId || chatState.id,
          }, 'reactor');
        }
      }

      // In AUTO mode with SSE, the server executes server-side tools in its
      // internal loop and sends tool_call start/complete events for UI progress.
      // However, client-side tools (runat: 'client') are NOT executed by the
      // server — they are forwarded to the client via SSE with isComplete=false.
      // We must execute those locally and report results back to the server.
      const isAutoSSE = chatState.toolApprovalMode === ToolApprovalMode.AUTO && protocol === 'sse';

      if (accumulated.length > 0 && isAutoSSE) {
        // In AUTO+SSE a client-routed call is forwarded with isComplete=false:
        // the server does not run it, it pauses the turn and waits for the
        // browser's result. The `tool_call` handler already enqueued those calls,
        // so this branch only catches entries it could not classify or a server
        // that still terminates a client-tool turn with `complete`.
        //
        // Nothing here may be conditioned on window focus. A call the server is
        // blocked on has exactly two acceptable outcomes: it is executed, or it
        // is answered with an explicit error. The old focus branch here did
        // neither — it parked the call in an in-memory queue that was lost on
        // reload and only drained if the window regained focus.
        // Only calls this client can positively classify as client-routed are
        // picked up here. An unknown name is NOT assumed client-side: a
        // server-executed tool whose macro is not advertised to the browser
        // would otherwise be "answered" with a spurious macro-not-found error
        // for a call the server already ran. Unknown-but-pending calls are
        // covered authoritatively by `awaiting_client_tool` / the pending list.
        const clientOnlyTools = accumulated.filter((tc: any) =>
          isClientRoutedMacro(resolveClientMacro(tc.function?.name || tc.name)),
        );
        const unhandled = clientOnlyTools.filter(
          (tc: any) => tc.id && !handledClientToolCallIdsRef.current.has(tc.id),
        );

        if (unhandled.length > 0) {
          sessionLogger?.info(
            `AUTO+SSE: ${unhandled.length} client-side tool call(s) unanswered at completion — executing and reporting`,
            {
              toolCalls: unhandled.map((tc: any) => ({
                toolCallId: tc.id,
                toolName: tc.function?.name || tc.name,
              })),
            },
            'useChatFactory',
          );
          for (const tc of unhandled) {
            enqueueClientToolCall({
              id: tc.id,
              name: tc.function?.name || tc.name,
              args: tc.function?.arguments,
              sessionId: eventSessionId || chatState.id,
            });
          }
          await flushClientToolBatchRef.current?.('complete');
        }
      } else if (accumulated.length > 0 && processToolCallsRef.current && !isAutoSSE) {
        // Yield so React flushes the setChatState calls above (content update,
        // streaming flags). Without this, onToolCallPrompt cannot find the
        // assistant message with tool_calls that onToolCallReceived added.
        await new Promise(resolve => setTimeout(resolve, 50));
        if (!isCurrent()) return;

        // Read the latest history from state via the updater function so we
        // get the flushed state (the closure `chatState` may be stale).
        let existingToolMessage: UXChatMessage | null = null;
        setChatState((currentState) => {
          const history = currentState.history || [];
          for (let i = history.length - 1; i >= 0; i--) {
            const msg = history[i];
            if (msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0) {
              existingToolMessage = msg as UXChatMessage;
              break;
            }
          }
          return currentState; // no-op update, just reading
        });

        // Another yield so the no-op setChatState callback runs and
        // populates existingToolMessage before we use it.
        await new Promise(resolve => setTimeout(resolve, 0));
        if (!isCurrent()) return;

        const toolMessage = existingToolMessage || {
          id: reactory.utils.uuid(),
          role: "assistant",
          content: "",
          timestamp: new Date(),
          sessionId: chatState.id,
          tool_calls: accumulated,
        } as UXChatMessage;

        try {
          await processToolCallsRef.current(accumulated, toolMessage);
        } catch (error) {
          console.error('[useChatFactory] Error processing accumulated tool calls:', error);
          onError(error as Error);
        }
      }
    }
  }

  /**
   * The server paused the turn on an outstanding client-tool result.
   *
   * This is the event the client never handled: `useSSE` fell through to its
   * "unknown event" debug line, so a paused turn delivered no terminal event at
   * all. `COMPLETE` used to do three things — drain the token/reasoning buffers,
   * clear the streaming flag, finalise the assistant message — and none of them
   * ran, leaving the UI "streaming" indefinitely while the server waited.
   *
   * The work below is exactly that terminal *UI* work. What is deliberately NOT
   * done is anything that claims the turn is over: `agentBusy` stays true, no
   * completion is dispatched, and the paused state is surfaced to the user.
   * Execution is then driven from this event, not from window focus.
   */
  const onAwaitingClientToolReceived = async (event: AwaitingClientToolStreamingEvent) => {
    const eventSessionId = event.conversationId || event.sessionId;
    if (!isForActiveSession(eventSessionId)) return;

    const sessionId = chatStateRef.current?.id || eventSessionId || '';
    const pendingToolCalls = Array.isArray(event.data?.pendingToolCalls)
      ? event.data.pendingToolCalls
      : [];

    sessionLogger?.warn(
      `Turn paused: ${pendingToolCalls.length} client tool result(s) outstanding`,
      { pendingToolCalls, chatSessionId: sessionId },
      'useChatFactory',
    );
    reactory.log(
      `[useChatFactory] Turn paused awaiting client tool result(s): ` +
        `${pendingToolCalls.map((c) => `${c.toolName} (${c.toolCallId})`).join(', ') || '(none listed)'}` +
        ` — session ${sessionId}`,
      { pendingToolCalls, chatSessionId: sessionId },
      'warning',
    );

    // 1. Drain the debounced buffers synchronously, exactly as COMPLETE did, so
    //    nothing the model produced before the pause is lost to a timer that
    //    will never fire.
    streamingCompleteRef.current = true;
    if (reasoningFlushTimerRef.current) {
      clearTimeout(reasoningFlushTimerRef.current);
      reasoningFlushTimerRef.current = null;
    }
    const trailingReasoning = reasoningBufferRef.current;
    reasoningBufferRef.current = '';

    if (tokenFlushTimerRef.current) {
      clearTimeout(tokenFlushTimerRef.current);
      tokenFlushTimerRef.current = null;
    }
    const trailingTokens = tokenBufferRef.current;
    tokenBufferRef.current = '';

    // 2. Finalise the assistant message in place. It keeps whatever was
    //    produced; the placeholder is cleared so the UI does not sit on
    //    "Processing..." for the rest of the pull request.
    setChatState((prevState) => {
      if (!isForActiveSession(eventSessionId) || prevState.id !== eventSessionId) return prevState;
      const history = [...prevState.history];
      const lastIndex = history.length - 1;
      if (lastIndex < 0) return prevState;

      const lastMessage = history[lastIndex];
      if (lastMessage?.role !== 'assistant') return prevState;

      const existingContent = typeof lastMessage.content === 'string' ? lastMessage.content : '';
      const isPlaceholder = existingContent === 'Processing...' || !existingContent;
      const content = isPlaceholder
        ? (trailingTokens || '')
        : `${existingContent}${trailingTokens || ''}`;
      const thinking = trailingReasoning
        ? `${lastMessage.thinking || ''}${trailingReasoning}`
        : lastMessage.thinking;

      history[lastIndex] = {
        ...lastMessage,
        content,
        thinking,
        timestamp: new Date(),
      } as UXChatMessage;

      return { ...prevState, history, updated: new Date() };
    });

    // 3. Stop the "streaming" UI. The turn is paused, so `agentBusy` stays true:
    //    saying the agent is idle would be the same lie the premature `complete`
    //    told.
    setIsStreaming(false);
    setWaitingForResponse(false);

    // 4. Surface the pause. `waitingClientToolCalls` is now a view of the calls
    //    the turn is blocked on (it used to be a focus-deferred queue), and it
    //    drives the "waiting for tool result" status in the chat chrome.
    const pausedCalls: WaitingClientToolCall[] = pendingToolCalls.map((call) => {
      const known = waitingClientToolCallsRef.current.find((w) => w.id === call.toolCallId)
        || Array.from(pendingClientToolBatchRef.current.values()).find((w) => w.id === call.toolCallId);
      if (known) return known;
      return {
        id: call.toolCallId,
        name: call.toolName,
        args: undefined,
        sessionId,
        calledBy: 'auto',
        macro: resolveClientMacro(call.toolName) as any,
        receivedAt: new Date(),
      };
    });
    applyPausedClientToolCalls(pausedCalls);

    // 5. Make sure every announced call is in the execution batch, even if its
    //    `tool_call` frame never arrived (a dropped frame, or a page that was
    //    reloaded between receipt and report). `awaiting_client_tool` is the
    //    server's authoritative list, so it is the better source of truth.
    //
    //    `announcedByServer: true` is what admits these calls regardless of
    //    approval mode: the server is blocked on exactly these ids, so leaving
    //    them to an approval prompt would stall the turn until the deadline.
    for (const call of pendingToolCalls) {
      enqueueClientToolCall({
        id: call.toolCallId,
        name: call.toolName,
        sessionId,
        announcedByServer: true,
      });
    }

    // 6. Execute and report — unconditionally, whatever the window is doing.
    const answeredIds = (await flushClientToolBatchRef.current?.('awaiting_client_tool')) ?? [];

    // The guard set in step 1 exists only to swallow stale buffer flushes from
    // THIS turn; those buffers were drained above. Release it so the resumed
    // turn's tokens are accepted even when there was nothing left to execute.
    streamingCompleteRef.current = false;

    // 7. Then reconcile against the server. This covers the cases this page
    //    cannot know about: a result stored by a previous page lifetime, a call
    //    whose completion never reached the server, a batch already answered by
    //    another tab.
    //
    //    The ids this page just answered are passed as exclusions. The pending
    //    list is read immediately after the flush, before the server has
    //    necessarily cleared those rows, so without the exclusion the replay
    //    would re-submit them from the local result cache — a duplicate the
    //    server rejects, followed by a second continuation for the same pause.
    if (sessionId && replayPendingClientToolCallsRef.current) {
      try {
        await replayPendingClientToolCallsRef.current(sessionId, {
          skipToolCallIds: new Set(answeredIds),
        });
      } catch (error: any) {
        sessionLogger?.warn(
          `Pending client tool reconcile after pause failed: ${error?.message || String(error)}`,
          { chatSessionId: sessionId },
          'useChatFactory',
        );
      }
    }
  };


  const sendMessage = async (message: string, chatSessionId: string, images?: string[]) => {
    if (loadInFlightRef.current || conversationOperations.isPending('model') || conversationOperations.isPending('thinking')) return;
    const generation = navigationGenerationRef.current;
    const isCurrent = () => mountedRef.current && generation === navigationGenerationRef.current;
    let streamingHandedOff = false;
    setAgentBusy(true);
    // Sending is itself a retry: the terminal transport state is over and the
    // send path re-establishes the stream, so an error from this attempt must be
    // reportable again.
    terminalTransportRef.current = false;
    turnFailureRef.current = null;
    sessionLogger?.info(`Sending message (${message.length} chars)`, { hasImages: !!images?.length }, 'useChatFactory');
    // Clear any lingering network error when the user tries sending again.
    // `lost` counts too: sending a message is itself a retry, and the send path
    // re-establishes the transport.
    if (networkStatus === 'error' || networkStatus === 'lost') {
      setNetworkStatus('idle');
      setNetworkError(null);
    }
    try {
      // check if the message is empty
      if (!message || message.trim() === "") {
        const error = new Error("Message cannot be empty");
        onError(error);
        setAgentBusy(false);
        return;
      }

      // Initialize chat session on first message if not already initialized
      let sessionId = chatState.id || chatSessionId;

      if (!isInitialized && persona?.id) {
        reactory.info(`ChatFactory: Initializing chat session on first message with persona ${persona.id}`);
        try {
          const newSessionId = await initializeChat(persona, props.contextFromSessionId);
          if (!isCurrent()) return;
          if (!newSessionId) return;
          sessionId = newSessionId; // Use the session ID from initialization
        } catch (error) {
          onError(error);
          setAgentBusy(false);
          return;
        }
      }

      // check if the message is a macro execution by the user:
      if (message.startsWith("/@")) {
        // strip the contol switch from the message
        const macro = parseMacro(message.substring(1));
        if (!macro) {
          const error = new Error(`Macro not found: ${message}`);
          onError(error);
          setAgentBusy(false);
          return;
        }

        try {
          await executeMacro(macro.macro, macro.args);
          setAgentBusy(false);
          return;
        } catch (error) {
          onError(error);
          setAgentBusy(false);
          return;
        }

      } else {
        onMessage({
          id: reactory.utils.uuid(),
          timestamp: new Date(),
          role: "user",
          content: images && images.length > 0
            ? [{ type: 'text', text: message }, ...images.map((url) => ({ type: 'image_url', image_url: { url } }))] as any
            : message,
          sessionId: chatState.id,
        });
      }


      try {
        reactory.info(`ChatFactory: Sending message with sessionId: ${sessionId}, personaId: ${persona.id}`);

        // if the streaming is sse, we add a blank message to the history
        // so that the user sees as a message is being sent.
        if (protocol === 'sse') {        
          // if the protocol is sse, we add a blank message to the history
          // Use a more descriptive placeholder that won't interfere with tool call processing
          setChatState((prevState) => ({
            ...prevState,
            history: [...prevState.history, {
              id: reactory.utils.uuid(),
              timestamp: new Date(),
              role: "assistant",
              content: "Processing...", // Changed from "Thinking..." to avoid conflicts
              sessionId: chatState.id,
            } as UXChatMessage],
          }));

          // Reset the completion guard so reasoning events are accepted
          // for this new streaming response.
          streamingCompleteRef.current = false;
          setIsStreaming(true);
          setWaitingForResponse(true);
        }

        const resp = await graph.sendMessage({
          personaId: persona.id,
          chatSessionId: sessionId,
          message,
          streamingMode: protocol === 'sse' ? 'SSE' : 'NONE',
          ...(modelOverride?.modelId ? { modelId: modelOverride.modelId } : {}),
          ...(modelOverride?.providerId ? { providerId: modelOverride.providerId } : {}),
          ...(images && images.length > 0 ? { images } : {}),
          ...(resolveAuthOverride(sessionId) ? { providerAuthOverride: resolveAuthOverride(sessionId) } : {}),
        } as ReactorSendMessageInput);

        if (!isCurrent()) return;
        if (!resp) throw new Error('No response from server');

        if (resp.__typename === 'ReactorErrorResponse') {
          // Remove the "Processing..." placeholder and add a system-style error
          setChatState((prevState) => {
            const history = [...prevState.history];
            const lastIndex = history.length - 1;
            if (lastIndex >= 0 && history[lastIndex].role === 'assistant' && history[lastIndex].content === 'Processing...') {
              history.splice(lastIndex, 1);
            }
            return { ...prevState, history };
          });
          setIsStreaming(false);
          setWaitingForResponse(false);
          reportTurnFailure(errorFromResponse(resp));
          setAgentBusy(false);
          return;
        }

        if (resp.__typename === 'ReactorInitiateSSE') {
          streamingHandedOff = true;
          // Server told us to (re)establish SSE — disconnect any stale session first
          sessionLogger?.info('SSE connect requested by server', { endpoint: resp.endpoint, sessionId: resp.sessionId }, 'useSSE');
          sse.disconnect();
          sse.connect({ 
            endpoint: resp.endpoint, 
            sessionId: resp.sessionId,
            onConnectionOpened: async () => {
              if (!isCurrent()) return;
              const sseResp = await graph.sendMessage({
                personaId: persona.id,
                chatSessionId: sessionId,
                message,
                streamingMode: 'SSE',
                ...(modelOverride?.modelId ? { modelId: modelOverride.modelId } : {}),
                ...(modelOverride?.providerId ? { providerId: modelOverride.providerId } : {}),
                ...(resolveAuthOverride(sessionId) ? { providerAuthOverride: resolveAuthOverride(sessionId) } : {}),
              });

              if (!isCurrent()) return;
              // Handle error responses from the re-sent message
              if (sseResp?.__typename === 'ReactorErrorResponse') {
                setChatState((prevState) => {
                  const history = [...prevState.history];
                  const lastIndex = history.length - 1;
                  if (lastIndex >= 0 && history[lastIndex].role === 'assistant' && history[lastIndex].content === 'Processing...') {
                    history[lastIndex] = {
                      ...history[lastIndex],
                      content: `Error: ${(sseResp as any).message || 'An error occurred'}`,
                      timestamp: new Date(),
                    };
                  }
                  return { ...prevState, history };
                });
                setIsStreaming(false);
                setWaitingForResponse(false);
                reportTurnFailure(errorFromResponse(sseResp));
                setAgentBusy(false);
                return;
              }

              // The mutation response carries the same final content as the
              // SSE COMPLETE event. Apply it as a fallback so the UI always
              // shows the AI response even if the SSE event was lost.
              // IMPORTANT: only touch state if the SSE completion hasn't
              // already delivered the content — unnecessary setChatState calls
              // trigger memo recomputes that can interfere with streaming.
              if (sseResp?.__typename === 'ReactorChatMessage') {
                const msg = sseResp as unknown as UXChatMessage;
                if ((msg as any).content) {
                  setChatState((prevState) => {
                    const history = prevState.history || [];
                    const lastIndex = history.length - 1;
                    if (lastIndex >= 0 && history[lastIndex].role === 'assistant') {
                      const existingContent = history[lastIndex].content || '';
                      const needsFallback = !existingContent
                        || existingContent === 'Processing...'
                        || existingContent.startsWith('Calling tool:');
                      if (needsFallback) {
                        console.log('📩 [useChatFactory] SSE onConnectionOpened fallback: applying mutation response content', {
                          existingContent: typeof existingContent === 'string' ? existingContent.substring(0, 60) : '(non-string)',
                          incomingContentLength: (msg as any).content?.length,
                        });
                        const updatedHistory = [...history];
                        updatedHistory[lastIndex] = {
                          ...recoverAssistantMessage(updatedHistory[lastIndex], msg as any),
                          timestamp: new Date(),
                        };
                        return { ...prevState, history: updatedHistory };
                      }
                    }
                    // No change needed — return prevState as-is to avoid
                    // triggering a re-render that could disrupt streaming.
                    return prevState;
                  });
                }
              }
            }
          });
          
          return;
        }

        if (resp.__typename === 'ReactorChatMessage') {
          const msg = resp as unknown as UXChatMessage;
          if (msg.sessionId && protocol === 'graphql') {
            setChatState((prevState) => ({
              ...prevState,
              id: msg.sessionId || chatState.id,
              history: [...prevState.history, msg as any],
              updated: new Date(),
            }));
          }

          if (protocol === 'graphql' && msg.tool_calls && (msg.tool_calls as any[]).length > 0) {
            await processToolCallsMemoized(msg.tool_calls as any[], msg);
          }

          // SSE fallback: the GraphQL mutation response carries the same content
          // as the SSE COMPLETE event. If the COMPLETE event was lost (transport
          // disconnected, race condition, etc.), this ensures the UI still shows
          // the final AI response without requiring a manual reload.
          if (protocol === 'sse' && (msg as any).content) {
            setChatState((prevState) => {
              const history = [...prevState.history];
              const lastIndex = history.length - 1;
              if (lastIndex >= 0 && history[lastIndex].role === 'assistant') {
                const existingContent = history[lastIndex].content || '';
                // Only apply fallback if the SSE COMPLETE hasn't already delivered content
                const needsFallback = !existingContent
                  || existingContent === 'Processing...'
                  || existingContent.startsWith('Calling tool:');
                if (needsFallback) {
                  console.log('📩 [useChatFactory] SSE fallback: applying mutation response content', {
                    existingContent: existingContent?.substring?.(0, 60),
                    incomingContentLength: (msg as any).content?.length,
                  });
                  history[lastIndex] = {
                    ...recoverAssistantMessage(history[lastIndex], msg as any),
                    timestamp: new Date(),
                  };
                  return { ...prevState, history };
                }
              }
              return prevState;
            });
            setIsStreaming(false);
            setWaitingForResponse(false);
          }
        }
      } catch (error) {
        if (!isCurrent()) return;
        // Clean up streaming state and replace placeholder on error
        reactory.error('[useChatFactory] Error sending message:', error);
        setChatState((prevState) => {
          const history = [...prevState.history];
          const lastIndex = history.length - 1;
          if (lastIndex >= 0 && history[lastIndex].role === 'assistant' && history[lastIndex].content === 'Processing...') {
            history[lastIndex] = {
              ...history[lastIndex],
              content: `Error: ${chatErrorMessage(error)}`,
              timestamp: new Date(),
            };
          }
          return { ...prevState, history };
        });
        setIsStreaming(false);
        setWaitingForResponse(false);
        reportTurnFailure(error);
      }
    } finally {
      if (isCurrent() && !streamingHandedOff) setAgentBusy(false);
    }
  }


  const getInitialChatState = (): ChatState => {
    // Start with empty history — the greeting is injected by loadChat
    // when restoring a session, avoiding the flash of greeting → skeleton → greeting.
    let history: UXChatMessage[] = [];

    // Deduplicate persona tools by name
    const uniquePersonaTools = persona?.tools ? persona.tools.filter((tool, index, self) =>
      index === self.findIndex(t => t.function?.name === tool.function?.name)
    ) : [];

    // Include persona macros
    const personaMacros = persona?.macros || [];

    return {
      id: null,
      botId: persona?.id || 'reactor',
      host: 'web',
      persona,
      history,
      vars: {},
      started: new Date(),
      updated: new Date(),
      modelId: persona?.modelId || 'gpt-4o-mini',      
      user: reactory.getUser(),
      mcpClients: [],
      toolApprovalMode: ToolApprovalMode.PROMPT,
      macros: personaMacros,  // Include persona macros
      tools: uniquePersonaTools,  // Include persona tools
      tokenCount: 0,
      // maxTokens is deliberately NOT set here. The context window is owned by the
      // provider registry on the server and arrives with the init/session response;
      // a client-side constant would be a second, unauthorised source of a limit.
      tokenPressure: 0,
      sendMessage
    }
  };

  /**
   * Helper function to protect critical chat state properties only when needed
   * This prevents accidental loss of tools and macros without blocking legitimate updates
   */
  const protectCriticalState = (updates: Partial<ChatState>) => {
    return (prevState: ChatState): ChatState => {
      const newState = {
        ...prevState,
        ...updates,
      };

      // Only protect tools and macros if they're being explicitly set to empty/undefined
      // and we have existing ones to protect
      if (updates.tools !== undefined && (!updates.tools || updates.tools.length === 0) && 
          prevState.tools && prevState.tools.length > 0) {
        console.warn('⚠️ [useChatFactory] Attempted to clear tools, preserving existing ones');
        newState.tools = prevState.tools;
      }

      if (updates.macros !== undefined && (!updates.macros || updates.macros.length === 0) && 
          prevState.macros && prevState.macros.length > 0) {
        console.warn('⚠️ [useChatFactory] Attempted to clear macros, preserving existing ones');
        newState.macros = prevState.macros;
      }

      // Only protect ID if it's being explicitly cleared and we have an existing one
      if (updates.id !== undefined && !updates.id && prevState.id) {
        console.warn('⚠️ [useChatFactory] Attempted to clear chat ID, preserving existing one');
        newState.id = prevState.id;
      }

      return newState;
    };
  };

  /**
   * State validation helper to ensure critical properties are never lost
   */
  const validateChatState = (state: ChatState): ChatState => {
    const validated = { ...state };
  
    // Ensure critical properties are never undefined
    if (!validated.tools || validated.tools.length === 0) {
      console.warn('⚠️ [useChatFactory] Tools were lost, restoring from persona');
      validated.tools = persona?.tools || [];
    }
  
    if (!validated.macros || validated.macros.length === 0) {
      console.warn('⚠️ [useChatFactory] Macros were lost, restoring from persona');
      validated.macros = persona?.macros || [];
    }
  
    return validated;
  };

  /**
   * Enhanced setChatState that automatically validates and preserves state
   */
  const setChatStateWithValidation = (updater: React.SetStateAction<ChatState>) => {
    setChatState((prevState) => {
      const newState = typeof updater === 'function' ? updater(prevState) : updater;
      return validateChatState(newState);
    });
  };

  const [chatState, setChatState] = React.useState<ChatState>(
    existingSession?.chatState || getInitialChatState()
  );

  /**
   * Agent activity: the model is generating, or its tool loop is running.
   * Owned exclusively by the streaming path (sendMessage / sendAudio /
   * continueToolExecution / SSE events / the inactivity watchdog).
   */
  const [agentBusy, setAgentBusy] = React.useState<boolean>(false);
  /**
   * A transient CRUD round-trip is in flight — loading a session, pinning a
   * file, changing the approval mode. Deliberately separate from `agentBusy`:
   * these operations used to share one flag, so pinning a file mid-response
   * cleared the streaming state on its way out, and a background refresh made
   * the UI look like the agent was still working.
   */
  const [opBusy, setOpBusy] = React.useState<boolean>(false);
  /** Anything is in flight. Use for input affordances, never as an agent signal. */
  const busy = agentBusy || opBusy || conversationOperations.pending !== null;
  const [chatLoading, setChatLoading] = React.useState<boolean>(false);
  const [chatLoadError, setChatLoadError] = React.useState<string | null>(null);
  const [isInitialized, setIsInitialized] = React.useState<boolean>(
    existingSession?.isInitialized || false
  );

  const [isStreaming, setIsStreaming] = React.useState<boolean>(false);
  const [waitingForResponse, setWaitingForResponse] = React.useState<boolean>(false);
  const [modelOverride, setModelOverride] = React.useState<{ modelId?: string; providerId?: string } | null>(null);
  const [toolIterationLimitInfo, setToolIterationLimitInfo] = React.useState<{
    iterationsCompleted: number;
    maxIterations: number;
    partialContent?: string;
    componentFqn?: string;
    componentProps?: any;
  } | null>(null);
  const [compactionInfo, setCompactionInfo] = React.useState<ChatFactoryHookResult['compactionInfo']>(null);

  // Pending tool calls detected on conversation load (for resume after navigation)
  const [pendingToolCallResume, setPendingToolCallResume] = React.useState<{
    toolCalls: any[];
    assistantMessageId: string;
  } | null>(null);

  // Network connectivity state
  const [networkStatus, setNetworkStatus] = React.useState<NetworkStatus>('idle');
  const [networkError, setNetworkError] = React.useState<string | null>(null);
  const [networkReconnectAttempt, setNetworkReconnectAttempt] = React.useState(0);
  /**
   * True once the transport has given up (`lost` is showing) until a stream is
   * live again.
   *
   * A REF, not the committed state, because the two callbacks that produce this
   * sequence fire on the same tick: `useSSE` calls `onReconnectFailed` and then —
   * in the same event handler — `onError`. React batches both, so a state read
   * inside `onError` still sees the pre-batch value and the guard is useless.
   * The flag is written synchronously by the give-up callbacks, which is what
   * makes "an error may not downgrade a give-up" true under batching.
   */
  const terminalTransportRef = React.useRef(false);

  /**
   * The message of the failure already shown for the current turn.
   *
   * In SSE mode the server reports one failed turn twice, with the same text:
   * an SSE `error` event and the mutation's `ReactorErrorResponse`. Either can
   * arrive first. Cleared whenever a new turn starts, so the same failure on the
   * next turn is still reported.
   */
  const turnFailureRef = React.useRef<string | null>(null);

  // Latest committed conversation history and id, for recovery code that must
  // merge the authoritative server record into what is on screen.
  const chatStateRef = React.useRef(chatState);
  const committedSessionIdRef = React.useRef(chatState?.id);
  if (committedSessionIdRef.current !== chatState?.id) {
    committedSessionIdRef.current = chatState?.id;
    // A pending navigation already owns the target; an outgoing render cannot reclaim it.
    if (!loadInFlightRef.current) activeSessionIdRef.current = chatState?.id || null;
  }
  chatStateRef.current = chatState;

  /**
   * Agent-busy mirror for callbacks that are bound once (SSE listeners, timers).
   *
   * NOTE: the 15-second "inactivity watchdog" that used to live here has been
   * replaced by `useStreamRecovery`. Its rule was that 15 s of stream silence
   * meant the turn was over — false for tool-driven turns, where one tool step
   * can be silent for 13+ minutes, and it cleared the busy indicator mid-run.
   * Silence is now only a reason to ask the server (`processing === false`);
   * it is never itself treated as completion.
   */
  const agentBusyRef = React.useRef(agentBusy);
  agentBusyRef.current = agentBusy;

  // New: chats state for historical chats
  const [chats, setChats] = React.useState<any[]>([]);

  const { getMacroById, executeMacro, parseMacro, macros, findMacroByAlias, findMacroByName } = useMacros({
    reactory,
    chatState,
    sessionLogger,
    onMacroCallResult: (result: any, state: ChatState) => {
      // use onMessage to update the chat state with the result
      const message = {
        id: result?.id ?? reactory.utils.uuid(),
        role: result?.role ?? "assistant",
        content: result?.content,
        component: result?.component,
        props: result?.props,
        timestamp: result?.timestamp ?? new Date(),
        sessionId: state.id,
      } as UXChatMessage;
      onMessage(message);
    },
    onMacroCallError: (error, macro, state: ChatState) => {
      reactory.error(`ChatFactory: Error executing macro ${error}`);
      onError(error);
    },
    onClientToolComplete: async (results, continueProcessing) => {
      if (completeClientToolCallsRef.current) {
        return completeClientToolCallsRef.current(results, continueProcessing);
      }
      return null;
    },
  });

  // Ref to always access the latest processToolCallsMemoized — assigned after it's defined.
  // This avoids stale closures in onToolCallReceived, which is bound via SSE event listeners.
  const processToolCallsRef = React.useRef<(toolCalls: any[], message: UXChatMessage, depth?: number) => Promise<{ toolResults: any[], toolErrors: any[] }>>(null);

  /**
   * Resolve a tool name to a macro from the live registry.
   *
   * The model names a tool by its macro alias (`side_panel_state`); the server's
   * lightweight descriptors may only carry `name`. Both lookups are tried so a
   * client-routed call is recognised instead of being mistaken for a server tool
   * that has already run.
   *
   * The implementation is reached through a ref because `onToolCallReceived` is
   * a `useCallback` whose deps cannot include the macro registry without being
   * rebuilt on every macro change. A memoized SSE callback holding an old
   * resolver would misclassify a freshly registered client macro as a server
   * tool — the same class of failure this ticket is about.
   */
  const resolveClientMacroImplRef = React.useRef<
    (name?: string) => MacroComponentDefinition<unknown> | null
  >(() => null);
  const resolveClientMacro = (name?: string): MacroComponentDefinition<unknown> | null =>
    resolveClientMacroImplRef.current(name);

  resolveClientMacroImplRef.current = (name?: string) => {
    if (!name) return null;
    const byAlias = findMacroByAlias(name);
    if (byAlias) return byAlias;
    const byName = (chatState?.macros || []).find(
      (m: any) => m && (m.name === name || m.alias === name),
    );
    return (byName as MacroComponentDefinition<unknown>) ?? null;
  };
  /**
   * Accept a `tool_call` the server is waiting on into the execution batch.
   *
   * Enqueueing is not deferral: the batch is flushed by `awaiting_client_tool`
   * (milliseconds later, for the whole batch) and by a short fallback timer, and
   * every path flushes regardless of window focus. Batching keeps one paused turn
   * to one continuation instead of one per tool call.
   */
  const enqueueClientToolCall = (call: {
    id: string;
    name: string;
    args?: any;
    sessionId?: string;
    /** True only when the caller is handling an `awaiting_client_tool` announcement. */
    announcedByServer?: boolean;
  }): void => {
    if (!call?.id || handledClientToolCallIdsRef.current.has(call.id)) return;

    // The announcement is recorded even for an id already in the batch: it can
    // arrive after the `tool_call` frame that admitted the call, and it is what
    // authorises a continuation.
    if (call.announcedByServer) serverAnnouncedToolCallIdsRef.current.add(call.id);

    if (pendingClientToolBatchRef.current.has(call.id)) return;

    const entry: WaitingClientToolCall = {
      id: call.id,
      name: call.name,
      args: call.args,
      sessionId: call.sessionId || chatStateRef.current?.id || '',
      calledBy: 'auto',
      macro: resolveClientMacro(call.name) as any,
      receivedAt: new Date(),
    };

    pendingClientToolBatchRef.current.set(call.id, entry);
    setWaitingClientToolCalls((prev) => (prev.some((w) => w.id === call.id) ? prev : [...prev, entry]));

    if (clientToolFlushTimerRef.current === null) {
      clientToolFlushTimerRef.current = setTimeout(() => {
        clientToolFlushTimerRef.current = null;
        void flushClientToolBatchRef.current?.('fallback-timeout');
      }, CLIENT_TOOL_FLUSH_FALLBACK_MS);
    }
  };

  const onToolCallReceived = React.useCallback(async (toolCall: ToolCallStreamingEvent) => {
    const eventSessionId = toolCall.conversationId || toolCall.sessionId;
    if (!isForActiveSession(eventSessionId)) return;
    const validSessionId = chatState.id || eventSessionId;
    if (!validSessionId) {
      console.error('❌ [useChatFactory] Tool call missing sessionId:', toolCall);
      return;
    }
    
    // Validate tool call data
    if (!toolCall.data) {
      console.error('❌ [useChatFactory] Tool call missing data field:', toolCall);
      return;
    }
    
    // The server sends 'name', not 'toolName'
    if (!toolCall.data.name) {
      console.error('❌ [useChatFactory] Tool call missing name:', toolCall.data);
      return;
    }
    
    // The server sends 'id' in the data, not 'callId'
    if (!toolCall.data.id) {
      console.error('❌ [useChatFactory] Tool call missing id:', toolCall.data);
      return;
    }
    
    const isComplete = !!toolCall.data.isComplete;
    const toolCallId = toolCall.data.id;

    // When isComplete is true, this is a completion event for an already-tracked
    // tool call (e.g. from the AUTO server-side loop). Update the existing entry
    // instead of appending a duplicate.
    if (isComplete) {
      setChatState((prevState) => {
        if (!isForActiveSession(eventSessionId) || prevState.id !== eventSessionId) return prevState;
        const history = [...prevState.history];

        // Search backwards through ALL assistant messages to find the one
        // containing this tool call — tool calls may now span multiple
        // messages (one per AI turn) instead of being on a single message.
        let targetIndex = -1;
        for (let i = history.length - 1; i >= 0; i--) {
          if (history[i].role === 'assistant' && Array.isArray(history[i].tool_calls)) {
            if ((history[i].tool_calls as any[]).some((tc: any) => tc.id === toolCallId)) {
              targetIndex = i;
              break;
            }
          }
        }

        // Extract tool result from the SSE event (sent by server when isComplete=true)
        const toolResult = toolCall.data.result;

        if (targetIndex >= 0) {
          const existingToolCalls = (history[targetIndex].tool_calls || []) as any[];
          const updatedToolCalls = existingToolCalls.map((tc: any) =>
            tc.id === toolCallId ? { ...tc, status: 'success' as const } : tc
          );

          // Append to the message's tool_results array to match DB format
          const existingResults = (history[targetIndex] as any).tool_results || [];
          const updatedResults = toolResult != null
            ? [...existingResults, { id: toolCallId, name: toolCall.data.name, content: toolResult, timestamp: new Date() }]
            : existingResults;

          history[targetIndex] = {
            ...history[targetIndex],
            tool_calls: updatedToolCalls,
            tool_results: updatedResults,
            timestamp: new Date(),
          };
        } else {
          // Tool wasn't tracked — append to the last assistant message
          const lastIndex = history.length - 1;
          if (lastIndex >= 0 && history[lastIndex].role === 'assistant') {
            const existingToolCalls = [...(history[lastIndex].tool_calls || [])] as any[];
            existingToolCalls.push({
              id: toolCallId,
              type: "function",
              function: {
                name: toolCall.data.name,
                arguments: typeof toolCall.data.arguments === 'string'
                  ? safeJsonParse(toolCall.data.arguments) : toolCall.data.arguments,
              },
              status: 'success' as const,
            });

            const existingResults = (history[lastIndex] as any).tool_results || [];
            const updatedResults = toolResult != null
              ? [...existingResults, { id: toolCallId, name: toolCall.data.name, content: toolResult, timestamp: new Date() }]
              : existingResults;

            history[lastIndex] = {
              ...history[lastIndex],
              tool_calls: existingToolCalls,
              tool_results: updatedResults,
              timestamp: new Date(),
            };
          }
        }

        return { ...prevState, id: prevState.id || validSessionId, history, updated: new Date() };
      });
      return;
    }

    // --- Start event (isComplete === false): add a new tool call entry ---

    const toolCallEntry = {
      id: toolCallId,
      type: "function",
      function: {
        name: toolCall.data.name,
        arguments: typeof toolCall.data.arguments === 'string'
          ? safeJsonParse(toolCall.data.arguments) : toolCall.data.arguments,
      },
      status: 'running' as const,
    };

    const toolCallMessage = {
      id: reactory.utils.uuid(),
      role: "assistant",
      content: "",
      timestamp: new Date(),
      sessionId: validSessionId,
      tool_calls: [toolCallEntry],
    } as UXChatMessage;

    setChatState((prevState) => {
      if (!isForActiveSession(eventSessionId) || prevState.id !== eventSessionId) return prevState;
      const history = [...prevState.history];
      const lastIndex = history.length - 1;

      if (lastIndex >= 0 && history[lastIndex].role === 'assistant') {
        const existingToolCalls: any[] = history[lastIndex].tool_calls || [];

        // If the existing message already has tool_calls and ALL of them
        // are completed (status==='success'), this is a NEW AI turn (e.g.
        // next iteration in AUTO mode). Start a new assistant message to
        // match the DB structure where each turn is a separate entry.
        const allCompleted = existingToolCalls.length > 0
          && existingToolCalls.every((tc: any) => tc.status === 'success');

        if (allCompleted) {
          history.push(toolCallMessage);
        } else if (existingToolCalls.length > 0) {
          history[lastIndex] = {
            ...history[lastIndex],
            tool_calls: [...existingToolCalls, toolCallEntry],
            timestamp: new Date(),
          };
        } else {
          // This is the first tool call of this turn.
          // Check if lastIndex has thought content (either in thinking or streamed content).
          const lastMsg = history[lastIndex];
          const hasStreamedContent = Boolean(
            lastMsg.content &&
            lastMsg.content !== "Processing..." &&
            !lastMsg.content.startsWith("Calling tool:")
          );
          const hasThinking = Boolean(lastMsg.thinking && lastMsg.thinking.trim().length > 0);

          if (hasStreamedContent || hasThinking) {
            // Preserve the thought on lastMsg, and push toolCallMessage separately
            if (hasStreamedContent && !hasThinking) {
              history[lastIndex] = {
                ...lastMsg,
                thinking: lastMsg.content,
                content: "",
              };
            } else if (lastMsg.content === "Processing...") {
              history[lastIndex] = {
                ...lastMsg,
                content: "",
              };
            }
            history.push(toolCallMessage);
          } else {
            // No prior thought on placeholder — turn it into toolCallMessage
            history[lastIndex] = {
              ...history[lastIndex],
              content: "",
              // @ts-ignore
              tool_calls: [toolCallEntry],
              timestamp: new Date(),
            };
          }
        }
      } else {
        history.push(toolCallMessage);
      }

      return {
        ...prevState,
        id: prevState.id || validSessionId,
        history,
        updated: new Date(),
      };
    });

    // Accumulate the tool_call; actual processing is deferred until the
    // completion event arrives so that ALL tool_calls are processed as a batch.
    pendingToolCallsRef.current = [...pendingToolCallsRef.current, toolCallEntry];

    // ── Client-routed calls: admit only when this session is allowed to run one
    //    implicitly. ───────────────────────────────────────────────────────────
    //
    // A `tool_call` frame is streamed for every tool the model emits, before the
    // server executes anything and irrespective of approval mode. So the frame
    // alone does NOT mean the server is waiting on the client, and it does not
    // mean the user consented to the call.
    //
    // `shouldAdmitClientToolCallToBatch` encodes both conditions:
    //   - the server announced the call as paused (`awaiting_client_tool`), or
    //   - the session is in AUTO mode, the only mode whose send path forwards
    //     client tools instead of asking the user.
    //
    // In PROMPT / SAFE_AUTO / PLAN the same call must stay on the approval path
    // (`processToolCallsRef` → `ToolPrompt`). Executing it here would run the
    // tool without consent and then again when the user approved it — twice for
    // a side-effecting macro such as `amq`, `login` or `host_field_update`.
    //
    // Focus is reported, never obeyed: when the call IS admitted, an unfocused
    // window still answers it.
    const macroForCall = resolveClientMacro(toolCall.data.name);
    const admitted = shouldAdmitClientToolCallToBatch({
      macro: macroForCall,
      toolApprovalMode: chatStateRef.current?.toolApprovalMode,
      // `tool_call` is not an announcement; only `awaiting_client_tool` sets this.
      announcedByServer: false,
    });

    if (admitted) {
      if (!isChatFocused()) {
        const warning =
          `Client tool call "${toolCall.data.name}" (callId: ${toolCallId}) arrived while the window was unfocused — ` +
          `it will be executed and reported regardless (session: ${validSessionId})`;
        reactory.log(warning, { toolName: toolCall.data.name, toolCallId, chatSessionId: validSessionId }, 'warning');
        sessionLogger?.warn(warning, { toolName: toolCall.data.name, toolCallId, chatSessionId: validSessionId }, 'useChatFactory');
      }
      enqueueClientToolCall({
        id: toolCallId,
        name: toolCall.data.name,
        args: toolCallEntry.function.arguments,
        sessionId: validSessionId,
        announcedByServer: false,
      });
    } else if (isClientRoutedMacro(macroForCall)) {
      // Deliberately no execution and no result: this call belongs to the
      // approval flow, which runs it (once) after the user decides.
      sessionLogger?.info(
        `Client tool call "${toolCall.data.name}" (callId: ${toolCallId}) left to the ${chatStateRef.current?.toolApprovalMode || 'unknown'} approval flow`,
        { toolName: toolCall.data.name, toolCallId, chatSessionId: validSessionId },
        'useChatFactory',
      );
    }
  }, [chatState?.id]);



  const tokenBufferRef = React.useRef<string>("");
  const tokenFlushTimerRef = React.useRef<NodeJS.Timeout | null>(null);

  const onTokenReceived = React.useCallback((token: TokenStreamingEvent) => {
    const eventSessionId = token.conversationId || token.sessionId;
    if (!isForActiveSession(eventSessionId)) return;
    if (streamingCompleteRef.current) return;

    // Content is flowing again, so the pause is over. Without this the chat
    // chrome would keep advertising "waiting for tool result" for the rest of
    // the resumed turn.
    if (waitingClientToolCallsRef.current.length > 0) {
      applyPausedClientToolCalls([]);
    }

    tokenBufferRef.current += (token.data.delta || token.data.content || "");

    if (!tokenFlushTimerRef.current) {
      const isCurrent = captureSession();
      tokenFlushTimerRef.current = setTimeout(() => {
        if (!isCurrent() || streamingCompleteRef.current) return;

        const flushChunk = tokenBufferRef.current;
        tokenBufferRef.current = "";
        tokenFlushTimerRef.current = null;

        if (!flushChunk) return;

        setChatState((prevState) => {
          if (!isCurrent() || prevState.id !== eventSessionId) return prevState;
          const validSessionId = prevState.id;
          if (!validSessionId) {
            console.error('❌ [useChatFactory] Token received with no sessionId:', token);
            return prevState;
          }

          const history = [...prevState.history];
          const lastIndex = history.length - 1;

          if (lastIndex >= 0 && history[lastIndex].role === "assistant") {
            const lastMessage = history[lastIndex];

            if (lastMessage.content === "Processing...") {
              history[lastIndex] = {
                ...lastMessage,
                content: flushChunk,
                timestamp: new Date(),
              };
            } else if (lastMessage.content.startsWith("Calling tool:") || (Array.isArray(lastMessage.tool_calls) && lastMessage.tool_calls.length > 0)) {
              // The tool call turn has completed and the assistant is now streaming
              // the text response. Append a new assistant message for the streaming text.
              history.push({
                id: reactory.utils.uuid(),
                role: "assistant",
                content: flushChunk,
                timestamp: new Date(),
                sessionId: validSessionId,
              } as UXChatMessage);
            } else {
              history[lastIndex] = {
                ...lastMessage,
                content: lastMessage.content + flushChunk,
                timestamp: new Date(),
              };
            }
          } else {
            // No assistant message in history yet — append one
            history.push({
              id: reactory.utils.uuid(),
              role: "assistant",
              content: flushChunk,
              timestamp: new Date(),
              sessionId: validSessionId,
            } as UXChatMessage);
          }

          return {
            ...prevState,
            id: validSessionId,
            history,
          };
        });
      }, 50); // Flush tokens every 50ms (20fps) to prevent React state lockup
    }

    setIsStreaming(true);
    setWaitingForResponse(false);
  }, []);

  const reasoningBufferRef = React.useRef<string>("");
  const reasoningFlushTimerRef = React.useRef<NodeJS.Timeout | null>(null);
  // Guard: once the COMPLETE event has been processed, ignore any stale
  // reasoning buffer flushes that fire after the authoritative thinking
  // text has been set.
  const streamingCompleteRef = React.useRef<boolean>(false);

  const resetStreamBuffers = () => {
    if (tokenFlushTimerRef.current) clearTimeout(tokenFlushTimerRef.current);
    if (reasoningFlushTimerRef.current) clearTimeout(reasoningFlushTimerRef.current);
    tokenFlushTimerRef.current = null;
    reasoningFlushTimerRef.current = null;
    tokenBufferRef.current = '';
    reasoningBufferRef.current = '';
    pendingToolCallsRef.current = [];
    streamingCompleteRef.current = false;
  };

  React.useEffect(() => () => resetStreamBuffers(), []);

  const beginNavigation = (sessionId: string | null) => {
    navigationGenerationRef.current += 1;
    conversationOperations.invalidate();
    activeSessionIdRef.current = sessionId;
    loadInFlightRef.current = null;
    setChatLoading(false);
    setChatLoadError(null);
    resetStreamBuffers();
    const generation = navigationGenerationRef.current;
    return () => mountedRef.current && generation === navigationGenerationRef.current;
  };


  const onReasoningReceived = React.useCallback((reasoning: ReasoningStreamingEvent) => {
    const eventSessionId = reasoning.conversationId || reasoning.sessionId;
    if (!isForActiveSession(eventSessionId)) return;
    // Skip if streaming already completed (stale event from reconnect, etc.)
    if (streamingCompleteRef.current) return;

    reactory.debug('[useChatFactory] Received reasoning delta:', reasoning);
    reasoningBufferRef.current += reasoning.data.delta;

    if (!reasoningFlushTimerRef.current) {
      const isCurrent = captureSession();
      reasoningFlushTimerRef.current = setTimeout(() => {
        if (!isCurrent()) return;
        // Re-check guard inside the timer callback — the COMPLETE event
        // may have arrived and drained the buffer while we were waiting.
        if (streamingCompleteRef.current) return;

        const flushContent = reasoningBufferRef.current;
        reasoningBufferRef.current = "";
        reasoningFlushTimerRef.current = null;

        setChatState((prevState) => {
          if (!isCurrent() || prevState.id !== eventSessionId) return prevState;
          const history = [...prevState.history];
          const lastIndex = history.length - 1;

          if (lastIndex >= 0 && history[lastIndex].role === "assistant") {
            const lastMessage = history[lastIndex];
            history[lastIndex] = {
              ...lastMessage,
              thinking: (lastMessage.thinking || '') + flushContent,
              timestamp: new Date(),
            };
          }

          return { ...prevState, history };
        });
      }, 50); // Flush every 50ms to prevent React state lockup
    } else {
      sessionLogger.debug('[useChatFactory] Reasoning buffer updated, waiting for flush timer', { bufferLength: reasoningBufferRef.current.length });
    }
    
    setIsStreaming(true);
  }, []);



    /**
   * 
   * @param message 
   * @param chatSessionId 
   * @returns 
   */
    const onToolIterationLimitReceived = React.useCallback((event: ToolIterationLimitStreamingEvent) => {
      const eventSessionId = event.conversationId || event.sessionId;
      if (!isForActiveSession(eventSessionId)) return;
      reactory.log('[useChatFactory] Tool iteration limit reached', event.data, 'warning');

      // Update the last assistant message with partial content if available
      if (event.data.partialContent) {
        setChatState((prevState) => {
          if (!isForActiveSession(eventSessionId) || prevState.id !== eventSessionId) return prevState;
          const history = [...prevState.history];
          const lastIndex = history.length - 1;
          if (lastIndex >= 0 && history[lastIndex].role === 'assistant') {
            history[lastIndex] = {
              ...history[lastIndex],
              content: event.data.partialContent,
              timestamp: new Date(),
            };
          }
          return { ...prevState, history };
        });
      }

      setToolIterationLimitInfo({
        iterationsCompleted: event.data.iterationsCompleted,
        maxIterations: event.data.maxIterations,
        partialContent: event.data.partialContent,
        componentFqn: event.data.componentFqn,
        componentProps: event.data.componentProps,
      });
      setWaitingForResponse(false);
      // The turn is paused for user confirmation; clearing `busy` disarms the
      // recovery timer.
      setAgentBusy(false);
    }, [reactory]);

    const onInterruptedReceived = React.useCallback((event: InterruptedStreamingEvent) => {
      const eventSessionId = event.conversationId || event.sessionId;
      if (!isForActiveSession(eventSessionId)) return;
      reactory.log('[useChatFactory] Execution interrupted by user', event.data, 'info');
      setWaitingForResponse(false);
      // Interrupted by the user: the turn is over, so the recovery timer stops
      // with `busy`.
      setAgentBusy(false);
    }, [reactory]);

    /**
     * Handle retry events from the server when a provider hits rate limiting
     * or other transient errors and is retrying with exponential backoff.
     */
    const onRetryReceived = React.useCallback((event: RetryStreamingEvent) => {
      const eventSessionId = event.conversationId || event.sessionId;
      if (!isForActiveSession(eventSessionId)) return;
      const { attempt, maxAttempts, retryAfterMs, reason } = event.data;
      const delaySec = Math.round(retryAfterMs / 1000);
      reactory.log(
        `[useChatFactory] Provider retry: ${reason} — attempt ${attempt}/${maxAttempts}, retrying in ${delaySec}s`,
        event.data,
        'warning'
      );

      // Update the streaming placeholder message to show retry status
      setChatState((prevState) => {
        if (!isForActiveSession(eventSessionId) || prevState.id !== eventSessionId) return prevState;
        const history = [...prevState.history];
        const lastIndex = history.length - 1;
        if (lastIndex >= 0 && history[lastIndex].role === 'assistant') {
          history[lastIndex] = {
            ...history[lastIndex],
            content: `${reason}. Retrying in ${delaySec}s (attempt ${attempt}/${maxAttempts})…`,
            timestamp: new Date(),
          };
        }
        return { ...prevState, history };
      });
    }, [reactory]);

    const onCompactionReceived = React.useCallback((event: CompactionStreamingEvent) => {
      const eventSessionId = event.conversationId || event.sessionId;
      if (!isForActiveSession(eventSessionId)) return;
      reactory.log(
        `[useChatFactory] Compaction event: ${event.data.phase}`,
        event.data,
        'info'
      );

      setCompactionInfo({
        phase: event.data.phase,
        reason: event.data.reason,
        tokensBefore: event.data.tokensBefore,
        maxTokens: event.data.maxTokens,
        percentageUsed: event.data.percentageUsed,
        messagesArchived: event.data.messagesArchived,
        tokensAfter: event.data.tokensAfter,
        percentageAfter: event.data.percentageAfter,
        errorMessage: event.data.errorMessage,
        usedFallback: event.data.usedFallback,
      });

      // Auto-clear after completion (give user 10s to read the notification)
      if (event.data.phase === 'complete') {
        setTimeout(() => setCompactionInfo(null), 10_000);
      }
    }, [reactory]);

    const graph = useGraph({ reactory });

    /**
     * Holder for the recovery surface. `useSSE` is created with callback
     * options, but `useStreamRecovery` needs `sse.rearm` and is therefore built
     * afterwards; the SSE callbacks reach it through this ref.
     */
    const recoveryRef = React.useRef<ReturnType<typeof useStreamRecovery> | null>(null);

    /**
     * Ask the server for a *fresh* streaming session and connect to it.
     *
     * Assigned after `sse` exists (see the re-establish effect below). The URL a
     * reconnect targets embeds a streaming-session uuid that the server keeps for
     * one hour, so once that has passed, retrying is futile however long the
     * budget is: the only useful recovery is a new session.
     */
    const reinitSseRef = React.useRef<(() => void) | null>(null);

    /**
     * Reconcile the transcript with the persisted conversation.
     *
     * Source: `graph.getConversation(sessionId)` → `ReactorConversation`, whose
     * `history` is the server's persisted transcript and whose `processing`
     * flag says whether the turn is still running. That record is authoritative.
     * The SSE stream is a live *view* of it, not a second source of truth: the
     * events that happened while the stream was down were never lost, only
     * unobserved.
     *
     * The work itself lives in `resyncConversationFromServer` so the session
     * scoping and the paging-cursor rule can be tested without mounting this
     * hook. That scoping matters: the fetch is asynchronous, and a chat switch
     * can land while it is in flight.
     */
    const resyncConversation = React.useCallback(async (
      reason: StreamRecoveryReason,
    ): Promise<StreamRecoveryResyncResult> => {
      const isCurrent = captureSession();
      const owner = activeSessionIdRef.current;
      const outcome = await resyncConversationFromServer(reason, {
        // Navigation ownership changes before the incoming fetch commits, so
        // an outgoing reconcile must not adopt the next conversation's state.
        getActiveSessionId: () => isCurrent() ? owner : null,
        fetchConversation: (sessionId) => graph.getConversation(sessionId),
        getChatState: () => chatStateRef.current,
        updateChatState: (updater) => setChatState((prev) => isCurrent() ? updater(prev) : prev),
        isAgentBusy: () => agentBusyRef.current,
        setAgentBusy: (busy) => { if (isCurrent()) setAgentBusy(busy); },
        onWarning: (message, meta) => reactory.log(`[useChatFactory] ${message}`, meta ?? {}, 'warning'),
        onInfo: (message, meta) => sessionLogger?.info(message, meta, 'useChatFactory'),
      });
      // A turn the server still considers in flight may be paused on a
      // client-tool result this page never reported (the tab was closed, the
      // completion was lost). Asking what is outstanding is the only durable
      // answer: the local queue is gone, the server's list is not. Coalesced
      // and server-authoritative, so this is safe to call on every reconcile.
      if (!isCurrent()) return {};
      if (outcome.processing) {
        const activeId = chatStateRef.current?.id ?? activeSessionIdRef.current;
        if (activeId && replayPendingClientToolCallsRef.current) {
          void replayPendingClientToolCallsRef.current(activeId);
        }
      }

      return {
        processing: outcome.processing,
        settled: outcome.settled,
        added: outcome.added,
        updated: outcome.updated,
      };
    }, [graph, reactory, sessionLogger]);

    const sse = useSSE({
      reactory,
      conversationId: activeSessionIdRef.current,
      // The dead-stream backstop is scoped to a turn: an idle open chat must not
      // reconnect (and re-query) just for being quiet. See `turnActive` in useSSE.
      turnActive: agentBusy,
      // Optional, host-supplied. Undefined means "derive it from the heartbeat
      // cadence the server actually beats at", which is the desired default.
      livenessTimeoutMs: sseLivenessTimeoutMs,
      sessionLogger,
      onToken: onTokenReceived,
      onReasoning: onReasoningReceived,
      onToolCall: onToolCallReceived,
      onAwaitingClientTool: onAwaitingClientToolReceived,
      onNotification: onProgrammeNotificationReceived,
      onMessage: onSSEMessageReceived,
      onError: (e) => {
        if (e?.type === StreamingEventType.ERROR) reportTurnFailure(e);
        else onError(e);
        props.onStreamError?.(e);
      },
      onToolIterationLimit: onToolIterationLimitReceived,
      onInterrupted: onInterruptedReceived,
      onRetry: onRetryReceived,
      onCompaction: onCompactionReceived,
      // Forward one-shot `shell` macro output (streamed on the chat channel)
      // to the shell bus; ReactorChat mounts a read-only terminal for it.
      onShell: (event) => {
        // The active window is the gatekeeper: shell output belongs to the
        // agent that ran the command, not to whichever chat is on screen.
        // ShellStreamPublisher labels these with the conversation, and the
        // transport manager stamps any that arrive unlabelled.
        const eventSessionId = event.conversationId || event.sessionId;
        if (!isForActiveSession(eventSessionId)) return;
        const owner = eventSessionId || activeSessionIdRef.current;
        if (!owner) return;
        chatShellBus.push(owner, event.data);
      },
      onReconnecting: (attempt, maxAttempts) => {
        // A retry cycle is in progress, so the transport is no longer terminal.
        terminalTransportRef.current = false;
        setNetworkStatus('reconnecting');
        setNetworkReconnectAttempt(attempt);
        setNetworkError(null);
      },
      onReconnected: () => {
        terminalTransportRef.current = false;
        setNetworkStatus('connected');
        setNetworkError(null);
        setNetworkReconnectAttempt(0);

        // A transport reconnect is precisely when a client-tool completion is
        // most likely to have gone missing: the tool ran locally, the report to
        // the server did not. Ask what is still unanswered and replay it, so a
        // dropped connection cannot leave a tool call nothing will ever answer.
        const sessionId = activeSessionIdRef.current;
        if (sessionId && replayPendingClientToolCallsRef.current) {
          void replayPendingClientToolCallsRef.current(sessionId);
        }

        // Reconcile the gap. Messages produced while the stream was down exist
        // on the server and nowhere else; the persisted record is the truth.
        recoveryRef.current?.handleReconnected();
      },
      onReconnectFailed: () => {
        // Terminal, not transient: the transport has given up. `lost` renders a
        // persistent banner with an explicit reconnect, because a frozen stream
        // with no indicator is indistinguishable from a hung agent — and the
        // user must be able to tell the difference and act.
        // Set the flag FIRST: `useSSE` may fire an error on the same tick and
        // `onError` consults it synchronously.
        terminalTransportRef.current = true;
        setNetworkStatus('lost');
        setNetworkError('Connection lost. The conversation will be refreshed from the server.');
        // A give-up must not leave the transcript silently wrong.
        //
        // The run may well have finished while we were not listening, so
        // reconcile from the persisted conversation instead of trusting the
        // dead stream. `settled` — not the server's `processing` flag — decides
        // whether the turn is over.
        recoveryRef.current?.handleReconnectFailed();
      },
      onSessionExpired: () => {
        // The streaming session behind the URL outlived the server's TTL, so no
        // retry can succeed. Stop, reconcile what actually happened, and ask for
        // a fresh session instead of retrying a dead URL for hours.
        // Terminal until the fresh session actually connects (or the user
        // reconnects); set the flag before any await, as above.
        terminalTransportRef.current = true;
        setNetworkStatus('lost');
        setNetworkError('The live connection expired. Reconnecting to the conversation…');
        recoveryRef.current?.handleReconnectFailed();
        reinitSseRef.current?.();
      },
      onStreamActivity: () => {
        // A content-bearing event arrived (start, token, tool_call, reasoning),
        // so the agent is working. This also re-activates the busy indicator
        // after a reconnect, where the user may have navigated away and back
        // while the server kept processing.
        if (!agentBusyRef.current) {
          setAgentBusy(true);
        }
        recoveryRef.current?.notifyActivity();

        // No timer is armed here on purpose. Silence is not evidence that the
        // turn ended: `useStreamRecovery` treats a long gap as a reason to ask
        // the server, and clears the busy state only when the server answers
        // that it is no longer processing.
      },
      onHeartbeat: () => {
        // Transport-level liveness only: proves the socket is alive and says
        // nothing about whether the model produced content. This is what lets a
        // long silent tool step be told apart from a dead stream.
        recoveryRef.current?.notifyHeartbeat();
      },
      onResync: () => {
        // The server could not replay from the requested `Last-Event-ID` (it
        // was evicted from its bounded buffer), so resuming from an unknown
        // point would silently skip whatever the client never saw. Re-fetch the
        // conversation through the existing reconcile path — a resync is a
        // recovery reason, not a second recovery mechanism.
        recoveryRef.current?.handleResyncRequest();
      },
    });

    /**
     * The recovery loop. See `useStreamRecovery` for the policy: silence is a
     * reason to reconcile, never a conclusion, and the busy indicators are
     * cleared only when the server reports the turn is over.
     */
    const recovery = useStreamRecovery({
      sessionId: activeSessionIdRef.current,
      // Agent liveness only: model/thinking persistence must not arm recovery.
      busy: agentBusy,
      enabled: protocol === 'sse',
      resync: resyncConversation,
      onTurnSettled: () => {
        sse.markTurnSettled?.();
        setAgentBusy(false);
        setIsStreaming(false);
        setWaitingForResponse(false);
      },
      rearm: () => sse.rearm(),
    });
    recoveryRef.current = recovery;

    /**
     * Recover on returning to the tab.
     *
     * A tab can be asleep for hours: the transport gives up, and the run may
     * have completed meanwhile. Re-arming here means the user never has to
     * reload. The existing focus handler only drained client-tool calls and only
     * ran when focus *changed*, which never happens while a user watches a long
     * run — the exact case that produced this bug.
     */
    React.useEffect(() => {
      if (typeof window === 'undefined') return;
      const onResume = () => {
        if (document.visibilityState !== 'visible') return;
        recoveryRef.current?.handleFocus();
      };
      window.addEventListener('focus', onResume);
      document.addEventListener('visibilitychange', onResume);
      return () => {
        window.removeEventListener('focus', onResume);
        document.removeEventListener('visibilitychange', onResume);
      };
    }, []);

  React.useEffect(() => {
    // Scope the shell console to this conversation. Without it the console kept
    // showing every agent's terminals for the lifetime of the page.
    chatShellBus.setActiveConversation(chatState?.id || null);
    setArchivedHistoryLoading(false);
    // Preserve server-observed work when loading a conversation mid-turn.
    setAgentBusy(!!chatState?.processing);
    setIsStreaming(false);
    setWaitingForResponse(false);
    setToolIterationLimitInfo(null);
    setPendingToolCallResume(null);
    setCompactionInfo(null);
    // NOTE: this effect deliberately does NOT touch the SSE transport.
    // It runs *after* the session-changing function has already decided what
    // the transport should be, so disconnecting here tore down connections
    // that had just been opened — `initializeChat` connects synchronously
    // right after setting the new id, and `loadChat`'s reconnect probe could
    // land first on a warm response. Teardown belongs to whoever changes the
    // session: `loadChat` and `newChat` disconnect up front, and `sendMessage`
    // / `continueToolExecution` disconnect immediately before reconnecting.
  }, [chatState?.id]);

  // Re-establish SSE connection on page reload when an existing session is loaded.
  // The SSE transport is lost on navigation/refresh, so we need to reconnect.
  const sseReestablishedSessionIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    const sessionId = existingSession?.chatState?.id;
    if (
      sessionId &&
      existingSession?.isInitialized &&
      sessionId === activeSessionIdRef.current &&
      protocol === 'sse' &&
      sseReestablishedSessionIdRef.current !== sessionId
    ) {
      sseReestablishedSessionIdRef.current = sessionId;
      reactory.log(`ChatFactory: Re-establishing SSE for existing session ${sessionId}`);

      const isCurrent = captureSession();
      // Send a lightweight SSE-mode message to trigger the server to return
      // ReactorInitiateSSE (since the SSE transport no longer exists server-side).
      // NOTE: do NOT set continueAfterTools — this is only a transport probe.
      graph.sendMessage({
        message: '',
        personaId: persona.id,
        chatSessionId: sessionId,
        streamingMode: 'SSE',
      }).then((resp: any) => {
        if (!isCurrent()) return;
        if (resp?.__typename === 'ReactorInitiateSSE') {
          sse.disconnect(); // clean up any stale state
          sse.connect({
            endpoint: resp.endpoint,
            sessionId: resp.sessionId,
            headers: resp.headers,
          });
          reactory.log(`ChatFactory: SSE re-established for session ${sessionId}`);
        } else {
          reactory.log(`ChatFactory: SSE re-init returned ${resp?.__typename}, not ReactorInitiateSSE`, {}, 'warning');
          sseReestablishedSessionIdRef.current = null; // allow retry
        }
      }).catch((err: any) => {
        if (!isCurrent()) return;
        reactory.log(`ChatFactory: Failed to re-establish SSE: ${err?.message}`, {}, 'warning');
        sseReestablishedSessionIdRef.current = null; // allow retry
      });
    }
  }, [existingSession?.chatState?.id, existingSession?.isInitialized, protocol, persona?.id]);

  /**
   * Ask the server for a fresh streaming session and connect to it.
   *
   * Same handshake the re-establish effect uses (a lightweight SSE-mode message
   * that returns `ReactorInitiateSSE`), but callable on demand — when the previous
   * streaming session has aged out and retrying its URL is pointless.
   */
  React.useEffect(() => {
    reinitSseRef.current = () => {
      const sessionId = chatStateRef.current?.id;
      if (!sessionId || sessionId !== activeSessionIdRef.current || protocol !== 'sse') return;
      const isCurrent = captureSession();

      graph.sendMessage({
        message: '',
        personaId: persona.id,
        chatSessionId: sessionId,
        streamingMode: 'SSE',
      }).then((resp: any) => {
        if (!isCurrent()) return;
        if (resp?.__typename !== 'ReactorInitiateSSE') {
          reactory.log(`ChatFactory: SSE re-init after session expiry returned ${resp?.__typename}`, {}, 'warning');
          return;
        }
        sse.disconnect();
        sse.connect({
          endpoint: resp.endpoint,
          sessionId: resp.sessionId,
          headers: resp.headers,
        });
        setNetworkStatus('connected');
        setNetworkError(null);
        setNetworkReconnectAttempt(0);
        // The stream is live again; reconcile whatever was missed while it was
        // gone (the run may have advanced or finished in the meantime).
        recoveryRef.current?.handleReconnected();
      }).catch((err: any) => {
        reactory.log(`ChatFactory: SSE re-init after session expiry failed: ${err?.message}`, {}, 'warning');
      });
    };
  }, [graph, persona?.id, protocol, reactory, sessionLogger, sse]);

  /**
   * Wraps setModelOverride to also persist the selection to the server
   * when an active conversation exists.
   */
  const modelWrites = React.useRef(new Map<string, Promise<any>>());
  const handleModelChange = React.useCallback(async (override: { modelId?: string; providerId?: string } | null) => {
    if (agentBusyRef.current || opBusy || loadInFlightRef.current) return;
    const release = conversationOperations.begin('model');
    if (!release) return;
    const isCurrent = captureSession();
    const sessionId = activeSessionIdRef.current;
    const target = override ?? { modelId: persona?.modelId, providerId: persona?.providerId };
    try {
      // A navigation A → B → A cannot let two writes to A finish in reverse order.
      const previous = sessionId ? modelWrites.current.get(sessionId) : undefined;
      const write = async () => {
        if (!isCurrent()) return null;
        return sessionId ? graph.setChatModelProvider(sessionId, target.modelId, target.providerId) : target;
      };
      const request = previous ? previous.catch(() => {}).then(write) : write();
      if (sessionId) modelWrites.current.set(sessionId, request);
      let result: any;
      try { result = await request; }
      finally {
        if (sessionId && modelWrites.current.get(sessionId) === request) modelWrites.current.delete(sessionId);
      }
      if (!isCurrent()) return;
      if (!result || result.__typename === 'ReactorErrorResponse') {
        throw new Error(result?.message || 'Model selection was not saved.');
      }
      if (sessionId && (result.__typename !== 'ReactorChatState' || result.id !== sessionId)) {
        throw new Error('The server did not confirm the model selection.');
      }
      // Keep the previous confirmed pair on failure, including failed Reset.
      setModelOverride(override ? { modelId: result.modelId, providerId: result.providerId } : null);
      setChatState(prev => ({ ...prev, modelId: result.modelId, providerId: result.providerId,
        maxTokens: result.maxTokens ?? prev.maxTokens,
        tokenCount: result.tokenCount ?? prev.tokenCount,
        tokenPressure: result.tokenPressure ?? prev.tokenPressure,
      }));
    } catch (error) {
      if (isCurrent()) onError(error);
    } finally { release(); }
  }, [graph, opBusy, persona?.modelId, persona?.providerId, conversationOperations.begin]);

  const beginThinkingOperation = () => {
    if (agentBusyRef.current || opBusy || loadInFlightRef.current) return null;
    return conversationOperations.begin('thinking');
  };

  /**
   * Initializes the chat session with a given persona.
   * This is important to call when the chat session is first created so that the 
   * backend is aware of the persona and which tools the client has available to 
   * call on the front end.
   * @param persona 
   */
  const initializeChat = (persona, contextFromSessionId?: string, resetModel = false) => {
    const generation = navigationGenerationRef.current;
    return conversationOperations.create({ personaId: persona.id, resetModel, contextFromSessionId }, async () => {
      if (!mountedRef.current || generation !== navigationGenerationRef.current) return null;
      const id = await initializeChatRequest(persona, contextFromSessionId, resetModel);
      if (!id || !mountedRef.current || generation !== navigationGenerationRef.current) return null;
      setIsInitialized(true);
      return id;
    });
  };

  const initializeChatRequest = async (persona, contextFromSessionId?: string, resetModel = false) => {
    const generation = navigationGenerationRef.current;
    const isCurrent = () => mountedRef.current && generation === navigationGenerationRef.current;
    sessionLogger?.info(`Initializing chat session`, { personaId: persona?.id, contextFromSessionId }, 'useChatFactory');

    // get the client macros from the macro registry
    const clientMacros = Object.values(macros).filter((macro) => macro.runat === "client");
    // get the client tools from the macro registry
    let clientTools = [];
    const toolNames = new Set(); // Track tool names to prevent duplicates

    macros.forEach((macro) => {
      if (macro.runat === "client" && macro.tools) {
        macro.tools.forEach((tool) => {
          if (tool.type === "function") {
            const toolDef = tool as MacroToolDefinition;
            const toolName = toolDef.function?.name;

            // Only add the tool if we haven't seen this name before
            if (toolName && !toolNames.has(toolName)) {
              toolNames.add(toolName);
              clientTools.push({
                type: toolDef.type,
                propsMap: toolDef.propsMap,
                roles: toolDef.roles,
                runat: 'client',
                function: {
                  icon: toolDef.function.icon,
                  name: toolDef.function.name,
                  roles: toolDef.roles,
                  description: toolDef.function.description,
                  parameters: toolDef.function.parameters,
                }
              } as MacroToolDefinition);
            }
          }
        });
      }
    });

    const initSession: ReactorInitSessionInput = {
      personaId: persona.id,
      message: '',
      // Scope the session to whatever opened it, so it is only ever resumed or
      // listed alongside conversations of the same kind.
      use_case: props?.useCase || 'standalone',
      edges: props?.edges || [],
      macros: clientMacros?.map((macro) => ({
        nameSpace: macro.nameSpace,
        name: macro.name,
        version: macro.version,
        description: macro.description,
        alias: macro.alias,
        roles: macro.roles,
        runat: 'client',
      })) ?? [],
      tools: [...clientTools],
      streamingMode: protocol === 'sse' ? 'SSE' : 'NONE',
      contextFromSessionId,
      ...(!resetModel && modelOverride?.modelId ? { modelId: modelOverride.modelId } : {}),
      ...(!resetModel && modelOverride?.providerId ? { providerId: modelOverride.providerId } : {}),
    };

    try {
      const result = await withChatDeadline(graph.startChatSession(initSession));
      if (!isCurrent()) return null;
      if (result?.__typename === 'ReactorChatState') {
        const chat = result as unknown as Partial<ChatState>;
        if (chat.id) {
          activeSessionIdRef.current = chat.id;
          reactory.info(`ChatFactory: Initialized chat session with ID: ${chat.id}`);
          console.log('🔧 [useChatFactory] ReactorChatState response details:', {
            chatId: chat.id,
            chatMacrosCount: (chat as any).macros?.length || 0,
            chatToolsCount: (chat as any).tools?.length || 0,
            prevStateMacrosCount: chatState.macros?.length || 0,
            prevStateToolsCount: chatState.tools?.length || 0
          });
          
          setChatState((prevState) => ({
            ...prevState,
            id: chat.id as string || chatState.id,
            personaId: persona.id,
            persona,
            botId: persona.id,
            updated: new Date(),
            // Only update macros and tools if the server actually returned non-empty arrays,
            // otherwise preserve existing ones. Note: [] is truthy in JS, so we must check .length.
            macros: ((chat as any).macros?.length > 0) ? (chat as any).macros : (prevState.macros || []),
            tools: ((chat as any).tools?.length > 0) ? (chat as any).tools : (prevState.tools || []),
          }));
          // Re-advertise this client's macros and tools onto the session.
          //
          // ReactorStartChatSession records them only at creation, so a resumed
          // session can carry a stale set and a tool the browser can run then goes
          // unrecognised server-side — the model calls it and the turn fails on a
          // macro error. Syncing on every establish keeps the recorded set
          // converging on what this client actually supports.
          // Re-advertise onto the new session via the shared helper, so the
          // creation and resume paths cannot drift apart.
          void syncClientCapabilitiesToSession(
            reactory,
            chat.id as string,
            clientMacros,
            clientTools,
            'create',
          );

          return isCurrent() ? chat.id as string : null;
        }
        throw new Error('No session ID in initialization response');
      }

      if (result?.__typename === 'ReactorInitiateSSE') {
        const sseResult = result as any;
        const sseSessionId = sseResult.sessionId as string;
        if (!sseSessionId) throw new Error('No session ID in initialization response');
        activeSessionIdRef.current = sseSessionId;

        console.log('🔧 [useChatFactory] ReactorInitiateSSE response details:', {
          sessionId: sseSessionId,
          chatStateMacrosCount: sseResult.chatState?.macros?.length || 0,
          chatStateToolsCount: sseResult.chatState?.tools?.length || 0,
          prevStateMacrosCount: chatState.macros?.length || 0,
          prevStateToolsCount: chatState.tools?.length || 0
        });

        // Update chatState.id so subsequent sendMessage calls have the session ID
        setChatState((prevState) => ({
          ...prevState,
          id: sseSessionId,
          personaId: persona.id,
          persona,
          botId: persona.id,
          // Note: [] is truthy in JS, so we must check .length to avoid overwriting with empty arrays
          macros: (sseResult.chatState?.macros?.length > 0) ? sseResult.chatState.macros : (prevState.macros || []),
          tools: (sseResult.chatState?.tools?.length > 0) ? sseResult.chatState.tools : (prevState.tools || []),
        }));

        sse.connect({
          endpoint: sseResult.endpoint,
          sessionId: sseSessionId,
          headers: sseResult.headers,
          token: sseResult.token,
          expiry: sseResult.expiry,
        });
        // Same re-advertisement as the non-SSE branch, through the shared helper.
        void syncClientCapabilitiesToSession(reactory, sseSessionId, clientMacros, clientTools, 'create-sse');

        return isCurrent() ? sseSessionId : null;
      }

      throw new Error('No response from server');
    } catch (error) {
      if (!isCurrent()) return null;
      onError(error as Error);
      throw error;
    }
  }

  useEffect(() => {
    if (!persona?.id) return;
    if (props.manageSelection) {
      setChatState(prev => prev.personaId === persona.id || (!prev.id && !loadInFlightRef.current)
        ? { ...prev, persona, botId: persona.id }
        : prev);
      return;
    }

    // Check if the persona in chatState actually matches the new persona.
    // When switching FROM persona A (which has an active session) TO persona B,
    // chatState still holds persona A's data — we must detect this mismatch.
    // The server's owner is authoritative. A URL load can finish before the
    // persona catalog arrives; enrich that session rather than erasing it.
    const currentPersonaId = chatState.personaId || chatState.persona?.id || chatState.botId;
    if (currentPersonaId === persona.id) {
      if (chatState.persona?.id !== persona.id || chatState.botId !== persona.id) {
        setChatState(prev => ({ ...prev, persona, botId: persona.id }));
      }
      return;
    }

    // Invalidate creation and model completions owned by the outgoing persona.
    // A persona catalog update during a conversation load does not own navigation.
    if (!loadInFlightRef.current) {
      beginNavigation(existingSession?.chatState?.persona?.id === persona.id ? existingSession.chatState.id : null);
      setModelOverride(null);
    }
    // Persona changed — check for a cached session injected from the parent
    if (existingSession?.chatState?.persona?.id === persona.id) {
      // Restore the cached session for this persona, validating critical state is preserved
      setChatState(validateChatState(existingSession.chatState));
      setIsInitialized(existingSession.isInitialized || false);
      reactory.info(`ChatFactory: Restored cached session for persona ${persona.id}`);
    } else {
      // No cached session — fresh start with new persona's greeting, tools, macros
      const initialState = getInitialChatState();
      setChatState(initialState);
      setIsInitialized(false);
      reactory.info(`ChatFactory: Fresh start for persona ${persona.id}`);
    }

    return () => {};
  }, [persona?.id, props.manageSelection ? chatState.personaId : null, props.manageSelection ? chatState.id : null]);

  // Update session state when existingSession changes (when switching between factories)
  useEffect(() => {
    if (!props.manageSelection && existingSession?.chatState) {
      if (activeSessionIdRef.current !== existingSession.chatState.id) {
        beginNavigation(existingSession.chatState.id || null);
        setModelOverride(null);
      }
      // Validate to ensure tools/macros are preserved when restoring session state
      setChatState(validateChatState(existingSession.chatState));
      setIsInitialized(existingSession.isInitialized || false);
      reactory.info(`ChatFactory: Inherited existing session ${existingSession.chatState.id}`);
    }
  }, [existingSession, reactory]);

  // Monitor changes to tools and macros to help debug state issues
  useEffect(() => {
    // Only log if we have tools or macros, or if we're going from having them to not having them
    const currentToolsCount = chatState.tools?.length || 0;
    const currentMacrosCount = chatState.macros?.length || 0;
    
    console.log('🔧 [useChatFactory] Tools and macros state changed:', {
      toolsCount: currentToolsCount,
      macrosCount: currentMacrosCount,
      tools: currentToolsCount > 0 ? chatState.tools?.map(t => ({ name: t.function?.name, type: t.type })) : [],
      macros: currentMacrosCount > 0 ? chatState.macros?.map(m => ({ name: m.name, alias: m.alias })) : [],
      chatStateId: chatState.id,
      isInitialized,
      timestamp: new Date().toISOString()
    });
    
    // Enhanced state validation
    if (currentToolsCount === 0 || currentMacrosCount === 0) {
      console.warn('⚠️ [useChatFactory] Tools or macros were cleared!', {
        toolsCount: currentToolsCount,
        macrosCount: currentMacrosCount,
        chatStateId: chatState.id,
        isInitialized,
        timestamp: new Date().toISOString()
      });
      
      // Log the current state structure for debugging
      console.log('🔧 [useChatFactory] Current state structure:', {
        stateKeys: Object.keys(chatState),
        hasPersona: !!chatState.persona,
        personaToolsCount: chatState.persona?.tools?.length || 0,
        personaMacrosCount: chatState.persona?.macros?.length || 0,
        historyLength: chatState.history?.length || 0
      });
    }
    
    // Validate state integrity
    if (!chatState.id && isInitialized) {
      console.warn('⚠️ [useChatFactory] Chat is initialized but has no ID!');
    }
    
    if (chatState.id && (!chatState.tools || chatState.tools.length === 0)) {
      console.warn('⚠️ [useChatFactory] Chat has ID but no tools!');
    }
    
    if (chatState.id && (!chatState.macros || chatState.macros.length === 0)) {
      console.warn('⚠️ [useChatFactory] Chat has ID but no macros!');
    }
  }, [chatState.tools, chatState.macros, chatState.id, isInitialized]);

  const onMessage = (message: UXChatMessage) => {
    sessionLogger?.debug(`Message received (role=${message.role})`, { messageId: message.id, role: message.role, toolCalls: message.tool_calls?.length || 0 }, 'useChatFactory');
    console.log('🔧 [useChatFactory] onMessage called:', {
      messageId: message.id,
      messageRole: message.role,
      messageContent: typeof message.content === 'string'
        ? message.content?.substring(0, 100)
        : Array.isArray(message.content)
          ? `[content-parts: ${(message.content as any[]).length}]`
          : String(message.content ?? '').substring(0, 100),
      currentHistoryLength: chatState.history?.length || 0,
      currentChatStateId: chatState.id
    });

    setChatState((prevState) => {
      const newState = {
        ...prevState,
        history: [...prevState.history, message as any],
        updated: new Date(),
      };

      console.log('🔧 [useChatFactory] onMessage state update:', {
        oldHistoryLength: prevState.history?.length || 0,
        newHistoryLength: newState.history?.length || 0,
        newMessageAdded: message,
        toolsCount: newState.tools?.length || 0,
        macrosCount: newState.macros?.length || 0
      });

      return newState;
    });
  }

  const onError = (error: any) => {
    reactory.error('useChatFactory onError:', error);
    const errorMessage = chatErrorMessage(error);
    const type = (error as any)?.type;
    sessionLogger?.error(`Error: ${errorMessage}`, { type }, 'useChatFactory');

    // Only a streaming-class failure means the agent stopped. `onError` is also
    // the error sink for every CRUD operation (pin a file, change the approval
    // mode, load a session); those clear their own `opBusy` in a `finally` and
    // must not tear down the agent-busy state of a run that is still going.
    const isStreamFailure = type === 'SSE_ERROR' || type === 'PARSE_ERROR'
      || type === 'SESSION_EXPIRED' || type === 'STREAM_ERROR';
    if (isStreamFailure) {
      // No tokens are arriving any more, whatever the cause.
      setIsStreaming(false);
    }

    // Only a failure that ends the turn for certain clears the agent-busy state.
    // A transport failure (SSE_ERROR, PARSE_ERROR) is *not* evidence the run
    // stopped: the server may still be working, and `useStreamRecovery`
    // reconciles to find out — clearing it here is what made a finished run look
    // idle while it was still running, and a running run look finished.
    if (type === 'SESSION_EXPIRED' || type === 'STREAM_ERROR') {
      setAgentBusy(false);
      setWaitingForResponse(false);
    }

    // SSE/streaming errors replace the chat message with a non-obtrusive network indicator
    // visible to all users, rather than polluting the chat history with error messages.
    if (type === 'SSE_ERROR' || type === 'PARSE_ERROR' || type === 'SESSION_EXPIRED') {
      // A give-up is TERMINAL. `lost` is the persistent, non-dismissible
      // "connection lost / reconnect" state; downgrading it to the dismissible
      // `error` pill here is what made that state unreachable in production,
      // because a late PARSE_ERROR (or any other error raised by the dead
      // stream) would land after `onReconnectFailed` and win as the last write.
      // Keep the truthful state and its message.
      if (terminalTransportRef.current) return;
      setNetworkStatus('error');
      setNetworkError(errorMessage);
      return;
    }

    // Application/logic errors: show as a dismissible system-style error message.
    // Deduplicate: if the last message is an error with the same content, increment its counter.
    // `signIn` lets the card offer the sign-in that fixes the failure (an expired AWS session).
    const signIn = chatErrorSignIn(error);
    setChatState((prevState) => {
      const history = [...prevState.history];
      const lastMsg = history.length > 0 ? history[history.length - 1] : null;

      if (lastMsg && (lastMsg as any).role === 'error' && lastMsg.content === errorMessage) {
        // Same error repeated — increment the counter instead of adding a new message
        history[history.length - 1] = {
          ...lastMsg,
          errorCount: ((lastMsg as any).errorCount || 1) + 1,
          timestamp: new Date(),
          ...(signIn ? { signIn } : {}),
        };
      } else {
        // New error — add as a system-style error message
        history.push({
          id: reactory.utils.uuid(),
          timestamp: new Date(),
          role: "error",
          content: errorMessage,
          tool_calls: [],
          rating: 0,
          refusal: null,
          annotations: [],
          audio: null,
          sessionId: chatState.id,
          errorCount: 1,
          ...(signIn ? { signIn } : {}),
        } as any);
      }

      return { ...prevState, history };
    });
  }

  const reportTurnFailure = (error: unknown) => {
    const message = chatErrorMessage(error);
    if (turnFailureRef.current === message) return;
    turnFailureRef.current = message;
    // The turn is over, so nothing will fill its placeholder. Remove it before the error
    // card goes in after it: the send path only clears a placeholder that is still last,
    // and left behind it reads as "is thinking..." for ever.
    setChatState((prevState) => {
      const history = prevState.history || [];
      const pending = history.filter((entry) => entry.role === 'assistant' && entry.content === 'Processing...');
      if (pending.length === 0) return prevState;
      return { ...prevState, history: history.filter((entry) => !pending.includes(entry)) };
    });
    onError(error);
  };

  /** Clear the network error indicator and allow the user to continue */
  const dismissNetworkError = React.useCallback(() => {
    // An explicit user action ends the terminal state; only then may a later
    // error move the pill back to the dismissible form.
    terminalTransportRef.current = false;
    setNetworkStatus('idle');
    setNetworkError(null);
    setNetworkReconnectAttempt(0);
  }, []);

  /**
   * Reset network status so the user can retry sending a message after a network error.
   * The next sendMessage call will attempt to reconnect automatically.
   */
  const retryConnection = React.useCallback(() => {
    setNetworkError(null);
    // The banner's only affordance has to actually do something. `rearm()`
    // restarts a stream that gave up (or skips the remaining backoff), which is
    // what the user is asking for when they press Retry after an outage.
    // `sse` is a fresh object every render; depending on it would churn this
    // callback's identity, so depend on the one stable function it uses.
    const revived = sse.rearm();
    if (revived) {
      // `rearm()` already reported attempt 1 through `onReconnecting`; make sure
      // the banner reflects it even if that callback was not wired. Clearing the
      // terminal flag here is correct: a new transport is connecting.
      terminalTransportRef.current = false;
      setNetworkStatus('reconnecting');
      setNetworkReconnectAttempt(1);
      return;
    }
    // Nothing was revived. For the terminal `lost` state the banner must stay —
    // and stay ARMED — because clearing this would return the UI to the silent
    // frozen look the whole path exists to remove.
    if (networkStatus === 'lost') {
      terminalTransportRef.current = true;
      return;
    }
    terminalTransportRef.current = false;
    setNetworkStatus('idle');
    setNetworkReconnectAttempt(0);
  }, [networkStatus, sse.rearm]);

  /**
   * Attach a ToolPrompt component to the message that owns the tool_calls.
   * When `targetMessageId` is provided the search is deterministic; otherwise
   * falls back to the last assistant message with tool_calls.
   */
  const onToolCallPrompt = React.useCallback((toolCall: string, args: any, state: ChatState, callBack: (decision: ToolApprovalDecision, instruction?: string) => void, targetMessageId?: string) => {
    setChatState((prevState) => {
      const history = [...prevState.history];

      let lastMessageIndex = -1;
      if (targetMessageId) {
        lastMessageIndex = history.findIndex((msg) => (msg as any).id === targetMessageId);
      }
      if (lastMessageIndex < 0) {
        for (let i = history.length - 1; i >= 0; i--) {
          const msg = history[i];
          if (msg.role === 'assistant' && msg.tool_calls && msg.tool_calls.length > 0) {
            lastMessageIndex = i;
            break;
          }
        }
      }

      if (lastMessageIndex >= 0) {
        history[lastMessageIndex] = {
          ...history[lastMessageIndex],
          component: () => <ToolPrompt toolName={toolCall} args={args} onDecision={callBack} />,
        };
      } else {
        console.warn('⚠️ [useChatFactory] No message with tool_calls found for prompt');
      }

      return {
        ...prevState,
        history,
        updated: new Date(),
      };
    });
  }, [chatState.history, chatState.tools, chatState.macros]);

  // ---------------------------------------------------------------------------
  // Chat history list — ONE filter, ONE request sequence, ONE writer
  // ---------------------------------------------------------------------------
  //
  // `chats` is the list the history panel renders. Every path that refreshes it
  // (panel open, persona switch, search, delete, chat-data edit) goes through
  // `runChatListQueryImpl` with the COMMITTED filter below. That is the fix for
  // the defect where a background refresh called `listChats({})` and silently
  // dropped the active search term while the field kept displaying it.

  const [chatListFilter, setChatListFilterState] = React.useState<ChatListFilter>(() =>
    createChatListFilter({
      personaId: props?.persona?.id,
      use_case: props?.useCase,
      edges: props?.edges,
    }),
  );
  const [chatListStatus, setChatListStatus] = React.useState<ChatListStatus>(initialChatListStatus);

  // Mirrors of the newest values. The public controllers below are intentionally
  // identity-stable (they are handed to `ChatHistoryPanel`, whose memo comparator
  // uses `Object.is`), so they must read current state through refs instead of
  // closing over it.
  const chatListFilterRef = React.useRef<ChatListFilter>(chatListFilter);
  chatListFilterRef.current = chatListFilter;

  /**
   * The status the CONTROLLERS read.
   *
   * Written together with the state in `applyChatListStatus` — never synced on
   * render. A guard that only sees `error`/`loading` after React has re-rendered
   * lets a "Load more" click that lands in the same tick page off the PREVIOUS
   * window; that is exactly the B1 hazard (append onto the previous query's
   * rows) re-entering through the back door.
   */
  const chatListStatusRef = React.useRef<ChatListStatus>(chatListStatus);

  /** The ONLY writer of the list status: updates the ref and the state together. */
  const applyChatListStatus = (next: ChatListStatus): ChatListStatus => {
    chatListStatusRef.current = next;
    setChatListStatus(next);
    return next;
  };

  const chatsRef = React.useRef<any[]>(chats);
  chatsRef.current = chats;

  /**
   * Monotonic request sequence. Only the response whose sequence is still the
   * newest is applied, so a slower earlier query (a prefix of the term the user
   * has settled on) can never overwrite a newer result. "Last response wins"
   * was the second half of the search defect.
   */
  const chatListRequestSeqRef = React.useRef(0);

  /** Commit a filter patch (no fetch). Returns the filter now in force. */
  const applyChatListFilterImpl = (patch: ChatListFilterPatch = {}): ChatListFilter => {
    const next = patchChatListFilter(chatListFilterRef.current, patch);
    if (chatListFilterKey(next) !== chatListFilterKey(chatListFilterRef.current)) {
      chatListFilterRef.current = next;
      setChatListFilterState(next);
    }
    return chatListFilterRef.current;
  };

  /**
   * Run one list request against the committed filter.
   *
   * `offset === 0` replaces the list; `offset > 0` appends and de-duplicates by
   * conversation id (see `mergeChatListPage`). A failure becomes an error state
   * with a retry — the rows already on screen are kept, never collapsed to
   * "No chats found".
   */
  const runChatListQueryImpl = async (
    filter: ChatListFilter,
    offset: number = 0,
    pageSizeOverride?: number,
    mergeOptions: { keep?: number } = {},
  ): Promise<any[]> => {
    const requestedOffset = Math.max(0, Math.floor(offset) || 0);
    const append = requestedOffset > 0;
    const pageSize = pageSizeOverride && pageSizeOverride > 0 ? pageSizeOverride : filter.pageSize;
    const requestFilter: ChatListFilter = pageSize === filter.pageSize ? filter : { ...filter, pageSize };

    const seq = chatListRequestSeqRef.current + 1;
    chatListRequestSeqRef.current = seq;

    applyChatListStatus({
      ...chatListStatusRef.current,
      loading: !append,
      loadingMore: append,
      error: null,
      retry: null,
    });

    try {
      const page = (await graph.listConversations(buildConversationFilter(requestFilter, requestedOffset))) || [];

      // Superseded: a newer request has been issued since this one started.
      // Dropping the response is the whole point of the sequence number.
      if (seq !== chatListRequestSeqRef.current) return [];

      const merged = mergeChatListPage(chatsRef.current || [], page as any[], {
        offset: requestedOffset,
        pageSize,
        maxRows: CHAT_LIST_MAX_ROWS,
        // Present on a preserve-window re-validation: `pageSize` is `keep + 1`
        // and the extra row is the sentinel that proves more rows exist.
        ...(mergeOptions.keep !== undefined ? { keep: mergeOptions.keep } : {}),
      });

      chatsRef.current = merged.chats;
      setChats(merged.chats);
      applyChatListStatus(merged.status);
      return merged.chats;
    } catch (error: any) {
      if (seq !== chatListRequestSeqRef.current) return [];

      reactory.log(
        '[useChatFactory] chat history list load failed',
        { error, filter: requestFilter, offset: requestedOffset },
        'warning',
      );
      // Deliberately NOT `onError`: that pushes a system message into the
      // conversation transcript, and a history-list failure is not a chat
      // message. The panel renders this as an inline error with a retry.
      applyChatListStatus({
        ...chatListStatusRef.current,
        loading: false,
        loadingMore: false,
        error: error?.message || 'Unable to load conversations',
        // Remember exactly which window failed. Retry replays it verbatim — a
        // failed first page must not be retried as an append.
        retry: {
          offset: requestedOffset,
          pageSize,
          ...(mergeOptions.keep !== undefined ? { keep: mergeOptions.keep } : {}),
        },
      });
      return [];
    }
  };

  /**
   * Refresh the list with the committed filter (optionally patching it first).
   *
   * `preserveWindow` re-requests the rows already loaded as one page, so a
   * background refresh (panel re-open, delete, chat-data edit) leaves the user
   * looking at the same rows they had. Callers that change the query itself
   * (search, persona switch) start from page 0 instead.
   */
  const refreshChatListImpl = (
    patch: ChatListFilterPatch = {},
    options: { preserveWindow?: boolean } = {},
  ): Promise<any[]> => {
    const filter = applyChatListFilterImpl(patch);
    const preserveWindow = options.preserveWindow !== false;
    const loaded = (chatsRef.current || []).length;

    // Nothing on screen: this is an ordinary first page.
    if (!preserveWindow || loaded === 0) {
      return runChatListQueryImpl(filter, 0, filter.pageSize);
    }

    // Re-validate the visible window WITHOUT changing it.
    //
    // Ask for ONE row more than we hold and let the merge treat it as a
    // sentinel: if it arrives, at least one more conversation exists; if it
    // does not, the page is short and the list is terminal. Requesting exactly
    // the rows already loaded instead always comes back FULL, which made
    // `exhausted`/`capped` false again on every panel re-open (B2) and put a
    // "Load more" button on a list that could not grow.
    const keep = Math.min(loaded, CHAT_LIST_MAX_ROWS);
    // Bounded by the cap: at 500 rows we cannot ask for the 501st, so the merge
    // reports the cap instead of guessing (see `mergeChatListPage`).
    const pageSize = Math.min(keep + 1, CHAT_LIST_MAX_ROWS);
    return runChatListQueryImpl(filter, 0, pageSize, { keep });
  };

  /**
   * Commit a search term as list state and reload from the first page.
   *
   * Committing the term that is already in force is a no-op: the panel commits
   * on Enter and again from the typing debounce, so without this guard a settled
   * term would be fetched twice (and the second response would only ever be a
   * duplicate of the first). A failed list is retried even for the same term.
   */
  const commitChatSearchImpl = (term: string): Promise<any[]> => {
    const current = chatListFilterRef.current;
    const nextSearch = typeof term === 'string' ? term.trim() : '';
    if (nextSearch === (current.search || '') && !chatListStatusRef.current.error) {
      return Promise.resolve(chatsRef.current || []);
    }
    return refreshChatListImpl({ search: nextSearch }, { preserveWindow: false });
  };

  const loadMoreChatsImpl = (): Promise<any[]> => {
    const status = chatListStatusRef.current;
    // `error` blocks paging on purpose. After a FAILED replace the rows on screen
    // still belong to the PREVIOUS query while `offset` describes the new one, so
    // appending here would splice two different result sets together — and the
    // page-one rows of the new query were never fetched. Retry is the only
    // correct continuation from that state.
    if (status.loading || status.loadingMore || status.exhausted || status.capped || status.error) {
      return Promise.resolve(chatsRef.current || []);
    }
    return runChatListQueryImpl(chatListFilterRef.current, status.offset);
  };

  const retryChatListImpl = (): Promise<any[]> => {
    const status = chatListStatusRef.current;
    const window = status.retry;
    return window
      ? runChatListQueryImpl(chatListFilterRef.current, window.offset, window.pageSize, {
          keep: window.keep,
        })
      : runChatListQueryImpl(chatListFilterRef.current, status.offset);
  };

  /**
   * Read-only probe: returns conversations matching `filter` WITHOUT writing the
   * rendered history list. The list state is owned by the controller above
   * (`refreshChatList` / `commitChatSearch` / `loadMoreChats`), which always
   * applies the committed filter — an ad-hoc `listChats(...)` writing `chats` is
   * exactly the bug this replaced.
   */
  const fetchConversationsImpl = async (filter: any) => {
    try {
      const list = await graph.listConversations(filter);
      return list || [];
    } catch (error) {
      onError(error);
      return [];
    }
  };

  /**
   * Read-only recency probe: the server sorts by `updated` descending and
   * omitting `personaId` spans every agent. Deliberately does not touch the
   * `chats` state — see the interface docs.
   */
  const fetchRecentConversationsImpl = async (limit: number = 10) => {
    try {
      const list = await graph.listConversations({
        limit,
        ...(props?.useCase ? { use_case: props.useCase } : {}),
        ...(Array.isArray(props?.edges) && props.edges.length > 0 ? { edges: props.edges } : {}),
      } as any);
      return list || [];
    } catch (error) {
      reactory.log('[useChatFactory] failed to list recent conversations', { error }, 'warning');
      return [];
    }
  }

  /**
   * The conversation a persona should be resumed into, or `null` when it has
   * none.
   *
   * This is the ONLY list input to the auto-resume decision, and it is
   * deliberately a separate request from the history panel's list:
   *
   *   * it never carries `search`, so a committed search term cannot decide which
   *     conversation is resumed (or whether a new one is created);
   *   * it is scoped to the persona and the host use case / edges, matching what
   *     "resume this persona's conversation" actually means;
   *   * it asks for exactly one row — the server sorts by `updated` descending,
   *     so only the newest can be a resume target;
   *   * it is read-only: it does NOT write `chats`, so it cannot disturb the
   *     (possibly filtered) list the history panel is showing.
   *
   * A probe failure rejects: it is not evidence that no conversation exists.
   * The navigation coordinator presents a retry instead of creating a session.
   */
  const fetchMostRecentChatImpl = async (personaId: string): Promise<any | null> => {
    if (!personaId) return null;
    try {
      const list = await graph.listConversations({
        personaId,
        ...(props?.useCase ? { use_case: props.useCase } : {}),
        ...(Array.isArray(props?.edges) && props.edges.length > 0 ? { edges: props.edges } : {}),
        limit: 1,
        offset: 0,
      } as any);
      return (list && list[0]) || null;
    } catch (error) {
      reactory.log(
        '[useChatFactory] failed to probe the most recent conversation for a persona',
        { error, personaId },
        'warning',
      );
      throw error;
    }
  };

  const deleteChatImpl = async (id: string | string[]) => {
    const deleteId = Array.isArray(id) ? id[0] : id;
    sessionLogger?.info(`Deleting chat session`, { chatSessionId: deleteId }, 'useChatFactory');
    try {
      // Only single id supported by schema
      await graph.deleteChatSession(deleteId);
      // Refresh with the committed filter, preserving the loaded window: a
      // delete must not silently un-filter the list or throw away pages.
      await refreshChatListImpl();
    } catch (error) {
      onError(error);
    }
  };

  // Stable wrappers over the latest implementation, for the same reason as
  // `loadChat`: the list controllers are handed to ChatHistoryPanel as props
  // (whose memo comparator is `Object.is`), so a fresh identity each render
  // defeated every memo downstream of them.
  const fetchConversationsImplRef = React.useRef(fetchConversationsImpl);
  fetchConversationsImplRef.current = fetchConversationsImpl;
  const fetchConversations = React.useCallback(
    (filter: any) => fetchConversationsImplRef.current(filter),
    [],
  );

  const refreshChatListImplRef = React.useRef(refreshChatListImpl);
  refreshChatListImplRef.current = refreshChatListImpl;
  const refreshChatList = React.useCallback(
    (patch?: ChatListFilterPatch, options?: { preserveWindow?: boolean }) =>
      refreshChatListImplRef.current(patch, options),
    [],
  );

  const commitChatSearchImplRef = React.useRef(commitChatSearchImpl);
  commitChatSearchImplRef.current = commitChatSearchImpl;
  const commitChatSearch = React.useCallback(
    (term: string) => commitChatSearchImplRef.current(term),
    [],
  );

  const loadMoreChatsImplRef = React.useRef(loadMoreChatsImpl);
  loadMoreChatsImplRef.current = loadMoreChatsImpl;
  const loadMoreChats = React.useCallback(() => loadMoreChatsImplRef.current(), []);

  const retryChatListImplRef = React.useRef(retryChatListImpl);
  retryChatListImplRef.current = retryChatListImpl;
  const retryChatList = React.useCallback(() => retryChatListImplRef.current(), []);

  const fetchRecentConversationsImplRef = React.useRef(fetchRecentConversationsImpl);
  fetchRecentConversationsImplRef.current = fetchRecentConversationsImpl;
  const fetchRecentConversations = React.useCallback(
    (limit?: number) => fetchRecentConversationsImplRef.current(limit),
    [],
  );

  const fetchMostRecentChatImplRef = React.useRef(fetchMostRecentChatImpl);
  fetchMostRecentChatImplRef.current = fetchMostRecentChatImpl;
  const getMostRecentChatForPersona = React.useCallback(
    (personaId: string) => fetchMostRecentChatImplRef.current(personaId),
    [],
  );

  const updateChatDataImpl = async (
    chatSessionId: string,
    data: ChatDataInput,
  ): Promise<Partial<ChatState> | null> => {
    sessionLogger?.info(
      `Updating chat data`,
      { chatSessionId, fields: Object.keys(data || {}) },
      'useChatFactory',
    );
    try {
      const result = await graph.updateChatData(chatSessionId, data);

      if (result && (result as any).__typename === 'ReactorErrorResponse') {
        throw new Error((result as any).message || 'Failed to update chat data');
      }

      if (!result) {
        throw new Error('No response from server');
      }

      const updated = result as any;
      const patch: Partial<ChatState> = {
        title: updated.title ?? undefined,
        summary: updated.summary ?? undefined,
        tags: updated.tags ?? undefined,
        icon: updated.icon ?? undefined,
        color: updated.color ?? undefined,
      };

      // Patch the history list so an edited row updates without a full refetch.
      setChats((prev) =>
        (prev || []).map((c) => (c?.id === chatSessionId ? { ...c, ...patch } : c)),
      );

      // Patch the active session when the edited conversation is the one open.
      setChatState((prev) =>
        prev?.id === chatSessionId ? { ...prev, ...patch } : prev,
      );

      // Reconcile the history list with the server. The optimistic patch above
      // gives instant feedback; this makes the list authoritative and picks up
      // anything else the update may have touched. It re-uses the COMMITTED
      // list filter (search term included) and keeps the loaded window, so an
      // edit never un-filters the panel. A refresh failure must not fail the
      // edit — the local patch already reflects it.
      try {
        await refreshChatListImpl();
      } catch (refreshError: any) {
        reactory.log(
          `ChatFactory: chat data saved but history refresh failed: ${refreshError?.message}`,
          {},
          'warning',
        );
      }

      return patch;
    } catch (error) {
      onError(error);
      throw error;
    }
  };

  const updateChatDataImplRef = React.useRef(updateChatDataImpl);
  updateChatDataImplRef.current = updateChatDataImpl;
  const updateChatData = React.useCallback(
    (chatSessionId: string, data: ChatDataInput) =>
      updateChatDataImplRef.current(chatSessionId, data),
    [],
  );

  const deleteChatImplRef = React.useRef(deleteChatImpl);
  deleteChatImplRef.current = deleteChatImpl;
  const deleteChat = React.useCallback(
    (id: string | string[]) => deleteChatImplRef.current(id),
    [],
  );

  const deleteToolCall = async (toolCallId: string, messageId?: string) => {
    sessionLogger?.info('Deleting tool call', { toolCallId, messageId, sessionId: chatState?.id }, 'useChatFactory');

    // Optimistically update local chatState so UI updates immediately
    setChatState((prevState) => {
      if (!prevState?.history) return prevState;
      const updatedHistory = prevState.history
        .map((msg: any) => {
          const isTarget = messageId ? (msg.id?.toString() === messageId || msg.id === messageId) : true;
          if (isTarget && Array.isArray(msg.tool_calls) && msg.tool_calls.some((tc: any) => tc.id === toolCallId)) {
            const remainingCalls = msg.tool_calls.filter((tc: any) => tc.id !== toolCallId);
            const remainingResults = (msg.tool_results || []).filter((r: any) => r.id !== toolCallId && r.toolCallId !== toolCallId);
            const remainingErrors = (msg.tool_errors || []).filter((e: any) => e.id !== toolCallId);

            return {
              ...msg,
              tool_calls: remainingCalls,
              tool_results: remainingResults,
              tool_errors: remainingErrors,
            };
          }
          return msg;
        })
        .filter((msg: any) => {
          // Remove standalone tool message if it corresponds to this tool call
          if (msg.role === 'tool' && (msg.tool_call_id === toolCallId || msg.id === toolCallId)) {
            return false;
          }
          // Remove assistant messages that only had this tool call and have no other content
          if (msg.role === 'assistant' &&
            (!msg.content || (typeof msg.content === 'string' && (msg.content.trim().length === 0 || msg.content.startsWith('Calling tool:') || msg.content === 'Processing...'))) &&
            (!msg.tool_calls || msg.tool_calls.length === 0) &&
            (!msg.thinking || msg.thinking.trim().length === 0) &&
            (!msg.images || msg.images.length === 0)) {
            return false;
          }
          return true;
        });

      return {
        ...prevState,
        history: updatedHistory,
      };
    });

    try {
      if (chatState?.id) {
        await graph.deleteToolCall(chatState.id, toolCallId, messageId);
      }
    } catch (error) {
      onError(error);
    }
  };

  /**
   * Explicitly transfer the current conversation to another agent.
   *
   * Unlike `newChat`, which starts a blank session, this seeds the new session
   * with a context summary of the source conversation (the server's
   * `contextFromSessionId`) so the receiving agent can continue the work. The
   * source session is untouched.
   */
  const transferToPersonaImpl = async (
    targetPersona: IAIPersona,
    fromSessionId?: string,
  ): Promise<string | null> => {
    const sourceSessionId = fromSessionId || chatState?.id;
    if (!targetPersona?.id) {
      throw new Error('A target persona is required to transfer a conversation');
    }
    if (!sourceSessionId) {
      throw new Error('There is no active conversation to transfer');
    }

    sessionLogger?.info(
      'Transferring conversation to another agent',
      { targetPersonaId: targetPersona.id, fromSessionId: sourceSessionId },
      'useChatFactory',
    );

    const isCurrent = beginNavigation(null);
    setOpBusy(true);
    try {
      // Reset transient per-turn state so the receiving session doesn't inherit
      // the outgoing agent's streaming indicators.
      setToolIterationLimitInfo(null);
      setCompactionInfo(null);
      setIsStreaming(false);
      setWaitingForResponse(false);
      setPendingToolCallResume(null);

      if (reasoningFlushTimerRef.current) {
        clearTimeout(reasoningFlushTimerRef.current);
        reasoningFlushTimerRef.current = null;
      }
      reasoningBufferRef.current = '';
      streamingCompleteRef.current = false;
      sseReestablishedSessionIdRef.current = '';
      pendingToolCallsRef.current = [];

      sse.disconnect();

      const newSessionId = await initializeChat(targetPersona, sourceSessionId);
      if (!isCurrent()) return null;
      if (!newSessionId) {
        throw new Error('Failed to create the transferred session');
      }

      setIsInitialized(true);
      reactory.info(
        `ChatFactory: Transferred conversation ${sourceSessionId} to persona ${targetPersona.id} as ${newSessionId}`,
      );
      return newSessionId;
    } catch (error) {
      if (!isCurrent()) return null;
      onError(error as Error);
      throw error;
    } finally {
      if (isCurrent()) setOpBusy(false);
    }
  };

  const transferToPersonaImplRef = React.useRef(transferToPersonaImpl);
  transferToPersonaImplRef.current = transferToPersonaImpl;
  const transferToPersona = React.useCallback(
    (targetPersona: IAIPersona, fromSessionId?: string) =>
      transferToPersonaImplRef.current(targetPersona, fromSessionId),
    [],
  );

  const newChat = async (owner: IAIPersona = persona): Promise<string | null> => {
    const isCurrent = beginNavigation(null);
    sessionLogger?.info('Starting new chat', { personaId: persona?.id }, 'useChatFactory');
    setOpBusy(true);
    try {
      // Full reset for a true "New Chat" - addresses the bug where history was not cleared
      const initialState = getInitialChatState();
      setChatState(initialState);
      setIsInitialized(false);
      setToolIterationLimitInfo(null);
      setCompactionInfo(null);
      setIsStreaming(false);
      setWaitingForResponse(false);
      setModelOverride(null);
      setPendingToolCallResume(null);

      // Cancel any in-flight reasoning buffer flush so stale reasoning text from
      // the previous conversation cannot be injected into the new session.
      if (reasoningFlushTimerRef.current) {
        clearTimeout(reasoningFlushTimerRef.current);
        reasoningFlushTimerRef.current = null;
      }
      reasoningBufferRef.current = "";
      streamingCompleteRef.current = false;
      sseReestablishedSessionIdRef.current = "";
      pendingToolCallsRef.current = [];

      // Disconnect any existing SSE connection to ensure clean state
      sse.disconnect();
      
      // Initialize a brand new session
      const newSessionId = await initializeChat(owner, undefined, true);
      if (!isCurrent()) return null;
      if (newSessionId) {
        setIsInitialized(true);
        reactory.info(`ChatFactory: Started completely new chat session ${newSessionId}`);
        return newSessionId;
      } else {
        throw new Error('Failed to initialize new chat');
      }
    } catch (error) {
      if (!isCurrent()) return null;
      onError(error as Error);
      throw error;
    } finally {
      if (isCurrent()) setOpBusy(false);
    }
  }


  // Upload file to chat session
  const uploadFile = async (file: File, chatSessionId: string) => {
    const generation = navigationGenerationRef.current;
    const isCurrent = () => mountedRef.current && generation === navigationGenerationRef.current;
    setOpBusy(true);
    try {
      // Initialize chat session on first file upload if not already initialized
      let sessionId = chatState.id || chatSessionId;

      if (!isInitialized && persona?.id) {
        reactory.info(`ChatFactory: Initializing chat session on first file upload with persona ${persona.id}`);
        try {
          const newSessionId = await initializeChat(persona);
          if (!isCurrent()) return;
          if (!newSessionId) return;
          sessionId = newSessionId; // Use the session ID from initialization
          
          // Wait a moment for the chat session to be fully established
          await new Promise(resolve => setTimeout(resolve, 1000));
          
          if (!isCurrent()) return;
          // Update the chat state with the new session ID
          setChatState(prev => ({
            ...prev,
            id: newSessionId || prev.id
          }));
        } catch (error) {
          onError(error);
          setOpBusy(false);
          return;
        }
      }

      // Ensure we have a valid session ID
      if (!sessionId) {
        throw new Error('No valid chat session ID available for file upload');
      }

      reactory.info(`ChatFactory: Attaching file ${file.name} to session ${sessionId}`);
      
      const result = await graph.attachFile(file, sessionId);
      if (!isCurrent()) return;
      if (result) {
        if ((result as any).__typename === 'ReactorErrorResponse') {
          onError(new Error((result as any).message));
        } else {
          onMessage(result as unknown as UXChatMessage);
          
          // Wait a moment for the file to be properly attached
          await new Promise(resolve => setTimeout(resolve, 500));
          
          if (!isCurrent()) return;
          // Refresh the chat state to include the new file
          if (chatState?.id) {
            try {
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
                setChatState(prev => isCurrent() ? ({
                  ...prev,
                  files: conversation.files || []
                }) : prev);
                reactory.info(`ChatFactory: File ${file.name} successfully attached and chat state updated`);
              }
            } catch (error) {
              reactory.error('Failed to refresh chat state after file upload', error);
            }
          }
        }
      }
    } catch (error) {
      if (!isCurrent()) return;
      onError(error);
    } finally {
      if (isCurrent()) setOpBusy(false);
    }
  };

  const refreshSessionAttachments = React.useCallback(async () => {
    const id = chatState.id;
    if (!id) return;
    const isCurrent = captureSession();
    try {
      const conv = await graph.getConversation(id);
      if (conv && (conv as any).__typename !== "ReactorErrorResponse") {
        setChatState((prev) => isCurrent() ? ({
          ...prev,
          files: (conv as any).files ?? prev.files,
          folders: (conv as any).folders ?? prev.folders,
        }) : prev);
      }
    } catch (e) {
      reactory.error("ChatFactory: refreshSessionAttachments failed", e);
    }
  }, [chatState.id, graph, reactory, setChatState]);

  const ensureSessionForAttachments = async (): Promise<string | null> => {
    if (activeSessionIdRef.current) return activeSessionIdRef.current;
    if (!persona?.id || loadInFlightRef.current) return null;
    try { return await initializeChat(persona, props.contextFromSessionId); }
    catch { return null; } // initializeChatRequest reports errors only to its current owner.
  };

  const pinUserFileForChat = async (
    fileId: string,
    path: string,
    options?: { referenceOnly?: boolean }
  ) => {
    sessionLogger?.info(`Pinning user file to chat`, { fileId, path, referenceOnly: options?.referenceOnly }, 'useChatFactory');
    setOpBusy(true);
    try {
      const sessionId = await ensureSessionForAttachments();
      if (!sessionId) throw new Error("No chat session");
      const result = await graph.attachUserFileToSession({
        sessionId,
        fileId,
        path,
        referenceOnly: options?.referenceOnly,
      });
      if (result?.__typename === "ReactorErrorResponse") {
        onError(new Error((result as any).message));
        return;
      }
      await refreshSessionAttachments();
    } catch (error) {
      onError(error);
    } finally {
      setOpBusy(false);
    }
  };

  const unpinUserFileForChat = async (fileId: string, path: string) => {
    sessionLogger?.info(`Unpinning user file from chat`, { fileId, path }, 'useChatFactory');
    setOpBusy(true);
    try {
      const sessionId = chatState.id;
      if (!sessionId) throw new Error("No chat session");
      const result = await graph.detachUserFileFromSession({
        sessionId,
        fileId,
        path,
        delete: false,
      });
      if (result?.__typename === "ReactorErrorResponse") {
        onError(new Error((result as any).message));
        return;
      }
      await refreshSessionAttachments();
    } catch (error) {
      onError(error);
    } finally {
      setOpBusy(false);
    }
  };

  const pinFolderForChat = async (folderPath: string, folderName: string) => {
    sessionLogger?.info(`Pinning folder to chat`, { folderPath, folderName }, 'useChatFactory');
    setOpBusy(true);
    try {
      const sessionId = await ensureSessionForAttachments();
      if (!sessionId) throw new Error("No chat session");
      const result = await graph.pinFolderToSession({
        sessionId,
        path: folderPath,
        name: folderName,
      });
      if (result?.__typename === "ReactorErrorResponse") {
        onError(new Error((result as any).message));
        return;
      }
      await refreshSessionAttachments();
    } catch (error) {
      onError(error);
    } finally {
      setOpBusy(false);
    }
  };

  const pinGraphPerspectiveForChat = async (perspective: {
    label: string;
    kind?: string;
    rootId?: number;
    nodeId?: number;
    nodeName?: string;
    nodeType?: string;
  }) => {
    sessionLogger?.info(`Pinning graph perspective to chat`, { perspective }, 'useChatFactory');
    setOpBusy(true);
    try {
      const sessionId = await ensureSessionForAttachments();
      if (!sessionId) throw new Error("No chat session");
      const result = await graph.pinGraphPerspectiveToSession({
        sessionId,
        ...perspective,
      });
      if (result?.__typename === "ReactorErrorResponse") {
        onError(new Error((result as any).message));
        return;
      }
      // Surface a subtle activity chip so the pin is visible in the chat.
      onMessage({
        id: reactory.utils.uuid(),
        timestamp: new Date(),
        role: "user",
        content: `Pinned graph perspective "${perspective.label}"${perspective.nodeName ? ` · focus node "${perspective.nodeName}"` : ''}`,
        sessionId,
        isActivity: true,
      } as any);
    } catch (error) {
      onError(error);
      throw error;
    } finally {
      setOpBusy(false);
    }
  };

  const unpinFolderForChat = async (folderPath: string, folderName: string) => {
    sessionLogger?.info(`Unpinning folder from chat`, { folderPath, folderName }, 'useChatFactory');
    setOpBusy(true);
    try {
      const sessionId = chatState.id;
      if (!sessionId) throw new Error("No chat session");
      const result = await graph.unpinFolderFromSession({
        sessionId,
        path: folderPath,
        name: folderName,
      });
      if (result?.__typename === "ReactorErrorResponse") {
        onError(new Error((result as any).message));
        return;
      }
      await refreshSessionAttachments();
    } catch (error) {
      onError(error);
    } finally {
      setOpBusy(false);
    }
  };

  // Send audio to chat session
  const sendAudio = async (audio: File | Blob, chatSessionId: string) => {
    if (loadInFlightRef.current || conversationOperations.isPending('model') || conversationOperations.isPending('thinking')) return;
    setAgentBusy(true);
    try {
      // Initialize chat session on first audio message if not already initialized
      let sessionId = chatState.id || chatSessionId;

      if (!isInitialized && persona?.id) {
        reactory.info(`ChatFactory: Initializing chat session on first audio message with persona ${persona.id}`);
        try {
          const newSessionId = await initializeChat(persona);
          if (!newSessionId) return;
          sessionId = newSessionId; // Use the session ID from initialization
        } catch (error) {
          onError(error);
          setAgentBusy(false);
          return;
        }
      }

      const activePersonaId = persona?.id || chatState?.personaId || chatState?.botId;
      const result = await graph.askQuestionAudio(audio as Blob, sessionId, activePersonaId);
      if (result) {
        if ((result as any).__typename === 'ReactorErrorResponse') {
          onError(new Error((result as any).message));
        } else {
          // Re-fetch conversation history from server so the user's transcribed question
          // and the AI's assistant response immediately populate state.history
          try {
            const updatedConv = await graph.getConversation(sessionId);
            if (updatedConv && (updatedConv as any).history) {
              setChatState((prevState) => ({
                ...prevState,
                history: (updatedConv as any).history,
                updated: new Date(),
              }));
            } else {
              // Fallback: convert choices[0].message into a valid UXChatMessage
              const choiceMsg = (result as any).choices?.[0]?.message;
              if (choiceMsg) {
                onMessage({
                  id: (result as any).id || reactory.utils.uuid(),
                  role: choiceMsg.role || 'assistant',
                  content: choiceMsg.content || '',
                  tool_calls: choiceMsg.tool_calls,
                  timestamp: new Date(),
                  sessionId,
                } as UXChatMessage);
              }
            }
          } catch (fetchErr) {
            // Fallback if refetch fails
            const choiceMsg = (result as any).choices?.[0]?.message;
            if (choiceMsg) {
              onMessage({
                id: (result as any).id || reactory.utils.uuid(),
                role: choiceMsg.role || 'assistant',
                content: choiceMsg.content || '',
                tool_calls: choiceMsg.tool_calls,
                timestamp: new Date(),
                sessionId,
              } as UXChatMessage);
            }
          }
        }
      }
    } catch (error) {
      onError(error);
    } finally {
      setAgentBusy(false);
    }
  };

  const setToolApprovalMode = async (mode: ToolApprovalMode) => {
    sessionLogger?.info(`Tool approval mode changing to ${mode}`, { mode, chatSessionId: chatState.id }, 'useChatFactory');
    setOpBusy(true);
    try {
      // Initialize chat session on first tool approval mode change if not already initialized
      let sessionId = chatState.id;

      if (!isInitialized && persona?.id) {
        reactory.info(`ChatFactory: Initializing chat session on tool approval mode change with persona ${persona.id}`);
        try {
          const newSessionId = await initializeChat(persona);
          if (!newSessionId) return;
          sessionId = newSessionId; // Use the session ID from initialization
        } catch (error) {
          onError(error);
          setOpBusy(false);
          return;
        }
      }

      if (!sessionId) {
        throw new Error('No active chat session available');
      }

      const response = await graph.setChatToolApprovalMode(sessionId, mode);
      if (response) {
        setChatState((prevState) => ({
          ...prevState,
          toolApprovalMode: response.toolApprovalMode,
        }));

        onMessage({
          id: reactory.utils.uuid(),
          timestamp: new Date(),
          role: "user",
          content: `Tool approval mode set to ${mode}`,
          sessionId: chatState.id,
          isActivity: true,
        } as any);
      } else {
        throw new Error("No response from server");
      }
    } catch (error) {
      onError(error);
    } finally {
      setOpBusy(false);
    }
  }

  const setMaxToolIterations = async (maxIterations: number) => {
    sessionLogger?.info(`Max tool iterations changing to ${maxIterations}`, { maxIterations, chatSessionId: chatState.id }, 'useChatFactory');
    setOpBusy(true);
    try {
      let sessionId = chatState.id;

      if (!isInitialized && persona?.id) {
        reactory.info(`ChatFactory: Initializing chat session on max tool iterations change with persona ${persona.id}`);
        try {
          const newSessionId = await initializeChat(persona);
          if (!newSessionId) return;
          sessionId = newSessionId;
        } catch (error) {
          onError(error);
          setOpBusy(false);
          return;
        }
      }

      if (!sessionId) {
        throw new Error('No active chat session available');
      }

      const response = await graph.setChatMaxToolIterations(sessionId, maxIterations);
      if (response) {
        setChatState((prevState) => ({
          ...prevState,
          maxToolIterations: response.maxToolIterations,
        }));
      } else {
        throw new Error('No response from server');
      }
    } catch (error) {
      onError(error);
    } finally {
      setOpBusy(false);
    }
  };

  const continueToolExecution = async (newMaxIterations?: number) => {
    const isCurrent = captureSession();
    let streamingHandedOff = false;
    setAgentBusy(true);
    setToolIterationLimitInfo(null);
    turnFailureRef.current = null;
    try {
      const sessionId = chatState.id;
      if (!sessionId) {
        throw new Error('No active chat session available');
      }

      if (protocol === 'sse') {
        setIsStreaming(true);
        setWaitingForResponse(true);
      }

      const resp = await graph.continueToolExecution(
        sessionId,
        chatState.botId || persona?.id,
        newMaxIterations,
        protocol === 'sse' ? 'SSE' : 'NONE',
      );

      if (!isCurrent()) return;
      if (!resp) throw new Error('No response from server');

      if ((resp as any).__typename === 'ReactorErrorResponse') {
        setIsStreaming(false);
        setWaitingForResponse(false);
        reportTurnFailure(errorFromResponse(resp));
        return;
      }

      if ((resp as any).__typename === 'ReactorInitiateSSE') {
        streamingHandedOff = true;
        const sseResp = resp as any;
        sse.disconnect();
        sse.connect({
          endpoint: sseResp.endpoint,
          sessionId: sseResp.sessionId,
          onConnectionOpened: async () => {
            await graph.continueToolExecution(
              sessionId,
              chatState.botId || persona?.id,
              newMaxIterations,
              'SSE',
            );
          },
        });
        return;
      }

      if ((resp as any).__typename === 'ReactorChatMessage') {
        const msg = resp as unknown as UXChatMessage;
        setChatState((prevState) => ({
          ...prevState,
          history: [...prevState.history, msg as any],
          updated: new Date(),
        }));

        if (protocol === 'graphql' && msg.tool_calls && (msg.tool_calls as any[]).length > 0) {
          await processToolCallsMemoized(msg.tool_calls as any[], msg);
        }
      }
    } catch (error) {
      if (!isCurrent()) return;
      setIsStreaming(false);
      setWaitingForResponse(false);
      reportTurnFailure(error);
    } finally {
      if (isCurrent() && !streamingHandedOff) setAgentBusy(false);
    }
  };

  const interruptExecution = async (reason?: string) => {
    try {
      const sessionId = chatState?.id;
      const personaId =
        persona?.id ||
        chatState?.personaId ||
        (chatState?.persona as any)?.id ||
        chatState?.botId ||
        'reactor';
      if (!sessionId) {
        reactory.warning('[useChatFactory] Cannot interrupt: missing sessionId');
        return;
      }
      setAgentBusy(false);
      setIsStreaming(false);
      setWaitingForResponse(false);
      await graph.interruptToolExecution(
        sessionId,
        personaId,
        reason || 'User requested stop',
      );
    } catch (error) {
      onError(error as Error);
    }
  };

  /**
   * The load implementation. Not exposed directly — `loadChat` below is a
   * stable wrapper around the latest version of this closure. See the note
   * there for why that matters.
   */
  const loadChatImpl = async (chatSessionId: string, isCurrent: () => boolean) => {
    if (!isCurrent()) return;
    setOpBusy(true);
    setChatLoading(true);
    const pendingModelWrite = modelWrites.current.get(chatSessionId);
    if (pendingModelWrite) {
      try { await pendingModelWrite; } catch { /* reload the last confirmed server state */ }
      if (!isCurrent()) return;
    }

    sessionLogger?.info(`Loading chat session`, { chatSessionId }, 'useChatFactory');
    setOpBusy(true);
    setChatLoading(true);
    setChatLoadError(null);

    // Tear down the outgoing session's transport before we adopt the new one.
    // This function owns the teardown: the effect keyed on `chatState.id` used
    // to do it, but that runs after we have already re-established SSE for the
    // incoming session and could close the fresh connection instead.
    try {
      sse.disconnect();
      const result = await withChatDeadline(graph.getConversation(chatSessionId));
      if (!isCurrent()) return;
      if (!result) throw new Error('Conversation not found or unavailable. Please retry.');
      if (result) {
        if ((result as any).__typename === 'ReactorErrorResponse') {
          throw errorFromResponse(result);
        } else {
          if ((result as any).id !== chatSessionId) throw new Error('The server returned a different conversation. Please retry.');
          // Deduplicate tools by name to prevent duplicates
          const uniqueTools = (result as any).tools ? (result as any).tools.filter((tool, index, self) =>
            index === self.findIndex((t: any) => t.function?.name === tool.function?.name)
          ) : [];

          // Update chatState with the loaded chat session.
          // When the session has no user/assistant messages yet (new session),
          // preserve the persona's default greeting so the UI shows it on load.
          const serverHistory: UXChatMessage[] = (result as any).history ?? [];
          const hasVisibleMessages = serverHistory.some(
            (m: any) => m.role === 'user' || m.role === 'assistant'
          );
          const greetingEntry: UXChatMessage | null =
            !hasVisibleMessages && persona?.defaultGreeting
              ? {
                  id: `${(result as any).id}-greeting`,
                  role: 'assistant',
                  content: persona.defaultGreeting,
                  timestamp: new Date(),
                  sessionId: null,
                }
              : null;

          setChatState((prevState) => isCurrent() ? ({
            ...prevState,
            // Only update specific properties, don't spread the entire result
            id: (result as any).id,
            personaId: (result as any).personaId,
            // Keep the local owner consistent with the server even when the
            // persona catalog is still loading or a persona switch is pending.
            persona: prevState.persona?.id === (result as any).personaId
              ? prevState.persona
              : persona?.id === (result as any).personaId ? persona : undefined,
            botId: (result as any).personaId || prevState.botId,
            parentSessionId: (result as any).parentSessionId ?? null,
            chats: Array.isArray((result as any).chats) ? (result as any).chats : [],
            started: (result as any).started,
            history: greetingEntry ? [greetingEntry, ...serverHistory] : serverHistory,
            systemPrompt: (result as any).systemPrompt ?? null,
            tools: uniqueTools,
            macros: (result as any).macros ?? [],
            vars: (result as any).vars ?? {},
            tokenCount: (result as any).tokenCount,
            maxTokens: (result as any).maxTokens,
            toolApprovalMode: (result as any).toolApprovalMode,
            maxToolIterations: (result as any).maxToolIterations,
            processing: !!(result as any).processing,
            files: (result as any).files ?? [],
            folders: (result as any).folders ?? [],
            title: (result as any).title,
            summary: (result as any).summary,
            tags: (result as any).tags,
            modelId: (result as any).modelId,
            providerId: (result as any).providerId,
            fileExplorer: (result as any).fileExplorer,
            sidePanelState: (result as any).sidePanelState ?? null,
            // Window metadata for the bounded history read, so the list can
            // offer "show earlier" without a separate round trip.
            historyWindow: (result as any).historyWindow ?? null,
            updated: new Date(),
          }) : prevState);

          // Synthesize shell output history from past tool calls
          if (Array.isArray(serverHistory)) {
            serverHistory.forEach((message: any) => {
              if (Array.isArray(message.tool_results)) {
                message.tool_results.forEach((res: any) => {
                  const isShellTool = res.name === 'shell' || (typeof res.name === 'string' && res.name.endsWith(':shell'));
                  if (isShellTool && res.content) {
                    try {
                      const parsed = JSON.parse(res.content);
                      if (parsed.success && parsed.data && parsed.data.shellSessionId) {
                        const { shellSessionId, command, workingDir, stdout, stderr, exitCode, timedOut } = parsed.data;
                        
                        const existingBuffer = chatShellBus.getConversationBuffer(chatSessionId, shellSessionId);
                        if (existingBuffer.length === 0) {
                          chatShellBus.push(chatSessionId, {
                            shellSessionId,
                            phase: 'start',
                            source: 'macro',
                            command: command,
                            cwd: workingDir,
                          });

                          if (stdout) {
                            chatShellBus.push(chatSessionId, {
                              shellSessionId,
                              phase: 'stdout',
                              source: 'macro',
                              chunk: stdout,
                            });
                          }

                          if (stderr) {
                            chatShellBus.push(chatSessionId, {
                              shellSessionId,
                              phase: 'stderr',
                              source: 'macro',
                              chunk: stderr,
                            });
                          }

                          chatShellBus.push(chatSessionId, {
                            shellSessionId,
                            phase: 'exit',
                            source: 'macro',
                            exitCode: exitCode ?? 0,
                            timedOut: !!timedOut,
                          });
                        }
                      }
                    } catch (e) {
                      reactory.log('[useChatFactory] failed to parse historical shell result', { error: e }, 'warning');
                    }
                  }
                });
              }
            });
          }

          // Detect pending tool calls that were not completed (e.g. user navigated away)
          const isServerProcessing = !!(result as any).processing;

          if (isServerProcessing) {
            reactory.log('🔧 [useChatFactory] Server is actively processing tool calls — maintaining busy state.');
            setAgentBusy(true);
            setPendingToolCallResume(null);
          } else if (serverHistory.length > 0) {
            const lastAssistantWithTools = [...serverHistory].reverse().find(
              (msg: any) => msg.role === 'assistant' && Array.isArray(msg.tool_calls) && msg.tool_calls.length > 0
            );
            if (lastAssistantWithTools) {
              const existingResultIds = new Set<string>();
              if (Array.isArray(lastAssistantWithTools.tool_results)) {
                lastAssistantWithTools.tool_results.forEach((r: any) => {
                  if (r?.id) existingResultIds.add(r.id);
                });
              }
              serverHistory.forEach((msg: any) => {
                if (msg.role === 'tool' && msg.tool_call_id) {
                  existingResultIds.add(msg.tool_call_id);
                }
              });

              const pending = lastAssistantWithTools.tool_calls.filter(
                (tc: any) => tc &&
                  tc.status !== 'success' &&
                  tc.status !== 'error' &&
                  !existingResultIds.has(tc.id)
              );
              if (pending.length > 0) {
                const toolApprovalMode = (result as any).toolApprovalMode;
                if (toolApprovalMode === 'automatic') {
                  reactory.log('🔧 [useChatFactory] Auto-resuming pending tool calls since toolApprovalMode is automatic.');
                  setTimeout(() => {
                    if (!isCurrent()) return;
                    continueToolExecution().catch((err) => {
                      reactory.error('🔧 [useChatFactory] Auto-resume of pending tool calls failed:', err);
                    });
                  }, 100);
                  setPendingToolCallResume(null);
                } else {
                  setPendingToolCallResume({
                    toolCalls: pending,
                    assistantMessageId: lastAssistantWithTools.id,
                  });
                }
              } else {
                setPendingToolCallResume(null);
              }
            } else {
              setPendingToolCallResume(null);
            }
          }

          // Restore model/provider override from the conversation if it differs from persona defaults
          const loadedModelId = (result as any).modelId;
          const loadedProviderId = (result as any).providerId;
          if (loadedModelId || loadedProviderId) {
            const personaModelId = persona?.modelId;
            const personaProviderId = persona?.providerId;
            const isDifferent = (loadedModelId && loadedModelId !== personaModelId) ||
              (loadedProviderId && loadedProviderId !== personaProviderId);
            setModelOverride(isDifferent ? { modelId: loadedModelId, providerId: loadedProviderId } : null);
          } else {
            setModelOverride(null);
          }

          // Mark as initialized since we're loading an existing session
          setIsInitialized(true);

          // Re-advertise this client's capabilities onto the *resumed* session.
          //
          // This is the case the whole sync exists for. ReactorStartChatSession
          // records a client's macros once, at creation; a page reload, a new tab
          // or a navigation back into the conversation loads the transcript and
          // never re-advertises. The session then holds whatever set it was born
          // with, which may no longer match what this browser can run — and a
          // client-side tool the server cannot classify fails the turn outright.
          {
            const { clientMacros: resumedMacros, clientTools: resumedTools } =
              collectClientCapabilities(macros);
            // Best effort: transcript visibility and transport establishment
            // must not wait for capability synchronization.
            void syncClientCapabilitiesToSession(
              reactory,
              chatSessionId,
              resumedMacros,
              resumedTools,
              'resume',
            );
          }

          if (!isCurrent()) return;

          // Recover any client-tool completion that never reached the server.
          //
          // A reload is the other moment a completion is likely to have been
          // lost, alongside a transport reconnect. Without this the transcript
          // keeps a `tool_call` nothing ever answers, and every later provider
          // request carries it. Fire-and-forget: recovery must never block the
          // chat from opening.
          if (replayPendingClientToolCallsRef.current) {
            void replayPendingClientToolCallsRef.current(chatSessionId);
          }

          // Re-establish the SSE transport for streaming sessions.
          // The EventSource from the previous page visit is gone, so
          // the server has no active transport for this conversation.
          // Sending an empty SSE-mode message triggers the server to return
          // ReactorInitiateSSE without processing or calling the AI provider.
          // Always re-establish. This used to be gated on `!sse.connected`,
          // but `connected` is a render-time value: when the user switched
          // sessions mid-response it still read `true` for the *outgoing*
          // stream, so the probe was skipped and the session the user had just
          // opened was left with no transport at all.
          if (protocol === 'sse') {
            withChatDeadline(graph.sendMessage({
              message: '',
              personaId: (result as any)?.personaId || persona?.id,
              chatSessionId,
              streamingMode: 'SSE',
              // NOTE: do NOT set continueAfterTools here — this is only a
              // transport reconnect probe that must not invoke the AI.
            })).then((resp: any) => {
              if (!isCurrent()) return;
              if (resp?.__typename === 'ReactorInitiateSSE') {
                sse.disconnect();
                sse.connect({
                  endpoint: resp.endpoint,
                  sessionId: resp.sessionId,
                  headers: resp.headers,
                });
              } else {
                throw new Error(resp?.message || 'Unable to reconnect conversation. Please retry.');
              }
            }).catch((err: any) => {
              if (!isCurrent()) return;
              setChatLoadError(chatErrorMessage(err));
              reactory.log(`ChatFactory: Failed to re-establish SSE for loaded session: ${err?.message}`, {}, 'warning');
            });
          }
        }
      }
    } catch (error) {
      if (!isCurrent()) return;
      reactory.error(`ChatFactory: Error loading chat session ${chatSessionId}`, error);
      setChatLoadError(chatErrorMessage(error));
      setIsInitialized(false);
      setChatState(prev => ({ ...getInitialChatState(), sidePanel: prev.sidePanel, hostBindings: prev.hostBindings }));
      onError(error);
    } finally {
      if (isCurrent()) {
        loadInFlightRef.current = null;
        setOpBusy(false);
        setChatLoading(false);
      }
    }
  };

  /**
   * Stable `loadChat` that always runs the newest implementation.
   *
   * `loadChatImpl` is re-created every render and closes over `chatState`,
   * `persona`, `protocol` and `sse`. Handing that straight to consumers caused
   * two separate bugs: callers that memoised it without listing it as a
   * dependency invoked a closure frozen several renders back, and callers that
   * *did* list it re-ran their effect on every single render — twenty times a
   * second while tokens stream.
   */
  const loadChatImplRef = React.useRef(loadChatImpl);
  loadChatImplRef.current = loadChatImpl;
  const loadChat = React.useCallback((chatSessionId: string): Promise<void> => {
    if (!chatSessionId || !mountedRef.current) return Promise.resolve();
    const pending = loadInFlightRef.current;
    if (pending?.sessionId === chatSessionId &&
        pending.generation === navigationGenerationRef.current) {
      return pending.promise;
    }
    // Claim navigation and register the shared promise before any work runs,
    // including synchronous failures. Keep transport teardown synchronous so
    // outgoing events cannot arrive between selection and the new load.
    const isCurrent = beginNavigation(chatSessionId);
    let resolve!: () => void;
    let reject!: (error: unknown) => void;
    const promise = new Promise<void>((done, fail) => { resolve = done; reject = fail; });
    loadInFlightRef.current = {
      sessionId: chatSessionId,
      generation: navigationGenerationRef.current,
      promise,
    };
    void loadChatImplRef.current(chatSessionId, isCurrent).then(resolve, reject);
    return promise;
  }, []);

  const cancelChatLoadImplRef = React.useRef<() => void>(() => {});
  cancelChatLoadImplRef.current = () => {
    beginNavigation(chatStateRef.current?.id || null);
    setOpBusy(false);
    setAgentBusy(false);
    sse.disconnect();
  };
  const cancelChatLoad = React.useCallback(() => cancelChatLoadImplRef.current(), []);

  /**
   * Fetch a lightweight summary of another session (e.g. the parent of the
   * current sub-agent session) without switching the active chat. Used by
   * the breadcrumb bar to label the "back to parent" action.
   */
  const fetchConversationMeta = React.useCallback(async (
    chatSessionId: string
  ): Promise<{ id: string; title?: string; personaId?: string } | null> => {
    if (!chatSessionId) return null;
    try {
      const result = await graph.getConversation(chatSessionId);
      if (!result || (result as any).__typename === 'ReactorErrorResponse') return null;
      return {
        id: (result as any).id,
        title: (result as any).title,
        personaId: (result as any).personaId,
      };
    } catch {
      return null;
    }
  }, [graph]);

  /**
   * Consolidate tool results into a single message for the AI provider
   */
  const consolidateToolResults = React.useCallback((toolResults: any[], toolErrors: any[]): string => {
    const results = toolResults.map((result, index) => {
      const content = result.content || JSON.stringify(result);
      if (result.decision === 'declined') {
        return `Tool ${index + 1} (${result.name}) [USER DECLINED]: ${content}`;
      }
      if (result.decision === 'instructed') {
        return `Tool ${index + 1} (${result.name}) [USER INSTRUCTION]: ${content}`;
      }
      return `Tool ${index + 1} (${result.name}): ${content}`;
    }).join('\n\n');

    const errors = toolErrors.map((error, index) => {
      return `Error ${index + 1}: ${error.error || error.name}`;
    }).join('\n');

    let consolidated = '';
    if (results) {
      consolidated += `Tool execution results:\n\n${results}`;
    }
    if (errors) {
      consolidated += `\n\nTool execution errors:\n${errors}`;
    }

    return consolidated || 'No tool results available';
  }, []);

  /**
   * Send tool results back to the AI provider and get the response
   */
  const sendToolResultsToAI = React.useCallback(async (consolidatedResults: string, toolResults: any[], toolErrors: any[], thinkingPlaceholderId?: string): Promise<UXChatMessage | null> => {
    try {
      // Tool results are already persisted in MongoDB by executeMacro.
      // Use continueAfterTools to avoid adding a duplicate tool message.
      // Always use NONE for tool result follow-ups so we get the full response
      // (including any follow-up tool_calls) in the GraphQL response. Using SSE
      // would require the client to re-negotiate the SSE transport.
      const resp = await graph.sendMessage({
        message: consolidatedResults || 'Continue after tool execution',
        personaId: persona.id,
        chatSessionId: chatState.id,
        streamingMode: 'NONE',
        role: 'tool',
        continueAfterTools: true,
        ...(modelOverride?.modelId ? { modelId: modelOverride.modelId } : {}),
        ...(modelOverride?.providerId ? { providerId: modelOverride.providerId } : {}),
      });

      if (resp) {
        if (resp.__typename === "ReactorErrorResponse") {
          throw new Error((resp as any).message);
        }

        const aiMessage = resp as unknown as UXChatMessage;

        // Replace the Processing... placeholder if one was injected, otherwise append
        if (aiMessage.sessionId) {
          setChatState((prevState) => {
            const history = [...prevState.history];
            if (thinkingPlaceholderId) {
              let phIdx = -1;
              for (let i = history.length - 1; i >= 0; i--) {
                if ((history[i] as any).id === thinkingPlaceholderId) { phIdx = i; break; }
              }
              if (phIdx >= 0) {
                history[phIdx] = aiMessage as any;
                return { ...prevState, history, updated: new Date() };
              }
            }
            // Fallback — just append
            return {
              ...prevState,
              history: [...history, aiMessage as any],
              updated: new Date(),
            };
          });
        }

        return aiMessage;
      }

      return null;
    } catch (error) {
      reactory.error('Error sending tool results to AI', error);
      throw error;
    }
  }, [graph, persona?.id, chatState?.id, modelOverride]);

  /**
   * Report client-side tool execution results to the server and optionally
   * continue the AI processing loop. Called after client-only tools are
   * executed locally (e.g. ComponentMacro, FormMacro).
   */
  const completeClientToolCalls = React.useCallback(async (
    results: Array<{
      toolCallId: string;
      toolName: string;
      result?: any;
      isError?: boolean;
      error?: string;
    }>,
    continueProcessing: boolean = true,
  ): Promise<UXChatMessage | null> => {
    const isCurrent = captureSession();
    if (!chatState?.id || !persona?.id) {
      reactory.error('completeClientToolCalls: missing chatSessionId or personaId');
      return null;
    }

    if (results.length > 0) {
      for (const result of results) {
        cacheClientToolResult(cacheScope, chatState.id, {
          toolCallId: result.toolCallId,
          toolName: result.toolName,
          result: result.result,
          isError: result.isError,
          error: result.error,
          decision: (result as any).decision,
          userInstruction: (result as any).userInstruction,
        });
      }
    }

    if (continueProcessing) turnFailureRef.current = null;

    try {
      const resp = await reactory.graphqlMutation<{
        ReactorCompleteClientToolCalls: ReactorSendMessageResponse;
      }, {
        chatSessionId: string;
        personaId: string;
        results: typeof results;
        continueProcessing: boolean;
        streamingMode: string;
      }>(COMPLETE_CLIENT_TOOL_CALLS_MUTATION, {
        chatSessionId: chatState.id,
        personaId: persona.id,
        results,
        continueProcessing,
        streamingMode: protocol === 'sse' ? 'SSE' : 'NONE',
      });

      const data = resp?.data?.ReactorCompleteClientToolCalls;
      if (!data) return null;

      if (data.__typename === "ReactorErrorResponse") {
        throw new Error((data as any).message);
      }

      // The server holds these results now, so the local copies are dead weight
      // consuming quota. Deliberately *after* the error check above: a rejection or
      // a thrown mutation must leave the cache intact, which is the entire reason
      // the entry is cached before the call in the first place.
      if (results.length > 0) {
        evictClientToolResults(
          cacheScope,
          chatState.id,
          results.map((result) => result.toolCallId),
        );
      }

      if (!isCurrent()) return null;

      if (data.__typename === "ReactorInitiateSSE") {
        // SSE mode — the server created a new streaming session for the AI continuation.
        // Connect to the new SSE stream to receive the streamed AI response.
        const sseData = data as any;
        sse.disconnect();
        setIsStreaming(true);
        setWaitingForResponse(true);
        setAgentBusy(true);
        sse.connect({
          endpoint: sseData.endpoint,
          sessionId: sseData.sessionId,
          token: sseData.token,
          headers: sseData.headers,
          expiry: sseData.expiry,
        });
        return null;
      }

      // Non-streaming: the AI response is returned directly
      const aiMessage = data as unknown as UXChatMessage;
      if (aiMessage && continueProcessing) {
        setChatState((prevState) => ({
          ...prevState,
          history: [...prevState.history, aiMessage as any],
          updated: new Date(),
        }));
      }
      return aiMessage;
    } catch (error: any) {
      // Rethrow on purpose. A rejection here means the server did NOT accept the
      // results: a duplicate (another tab or an earlier page lifetime already
      // answered these calls) or a call expired at the turn boundary. Callers
      // must be able to tell that apart from success — swallowing it left the
      // replay path convinced the results had landed and dispatching a second
      // continuation for the same pause.
      reactory.error('Error completing client tool calls', error);
      throw error instanceof Error ? error : new Error(String(error));
    }
  }, [chatState?.id, persona?.id, protocol, reactory, sse, setIsStreaming, setWaitingForResponse, setAgentBusy]);

  // Keep the ref in sync so useMacros' executeMacro always calls the latest version.
  //
  // This assignment was missing, so the ref stayed `null` for the lifetime of the
  // session. `executeMacro` (useMacros.tsx) reports every client-macro result
  // through `onClientToolComplete` -> this ref, and that hand-off is guarded by
  // `if (completeClientToolCallsRef.current)`. With the ref null, each report was
  // silently discarded, the server logged `Receiving 0 client tool result(s)` for
  // every client-tool turn, and the model never saw any client-tool output — which
  // left the tool call unanswered and the turn unable to continue.
  completeClientToolCallsRef.current = completeClientToolCalls;

  /**
   * Recover client-side tool calls the server never got an answer for.
   *
   * The recovery half of the client-tool contract, and the reason it is needed:
   * a completion call can fail after the tool itself has already run — a dropped
   * connection, a closed tab, a browser suspended mid-request. The assistant
   * message keeps a `tool_call` with no result, so the transcript is permanently
   * malformed and every subsequent provider request carries an unanswered tool
   * call. Nothing recovered from that before; a client now asks the server what is
   * outstanding and reports it.
   *
   * HOW A CALL IS RECOVERED, in order of preference:
   *
   *  1. **Replay.** The result was written to a durable local cache before it was
   *     reported, so it is re-reported verbatim and the macro is never invoked.
   *     This is a true replay and works for every client macro — including `amq`,
   *     `login` and `logout`, whose re-execution would be a second side effect.
   *  2. **Re-run**, only when no result was cached. The tool genuinely has to run
   *     again for output to exist, so this is restricted to macros whose repetition
   *     is a re-render rather than an effect (`RERUN_SAFE_MACROS`).
   *  3. **Report unrecoverable.** A cache miss on a side-effecting macro. Logged
   *     with the tool names rather than dropped, so an operator can see it.
   *
   * Preference 1 is what removed the old blanket "never replay side-effecting
   * macros" restriction: the risk was never in *recovering* the call, it was in
   * *re-running* it, and a stored result removes the need to run anything.
   */
  const replayPendingClientToolCallsImpl = React.useCallback(async (
    chatSessionId: string,
    options?: { skipToolCallIds?: Set<string> },
  ): Promise<number> => {
    if (!chatSessionId || !persona?.id) return 0;

    // Ids the caller has *already* answered in this page lifetime (typically the
    // batch a pause event just flushed). Re-submitting them would be a duplicate
    // the server rejects, and while that race is unavoidable at the transport
    // level it is avoidable here: the pending list is read before the server has
    // had a chance to clear those rows.
    const skipToolCallIds = options?.skipToolCallIds;

    // Macros safe to *re-execute*, used only when no result was cached.
    //
    // This is no longer the replay policy — replay now re-reports a stored result
    // and never runs the macro, which works for every client macro. What remains
    // here is the degraded mode: if the tab lost the result before it could be
    // stored, the only way to produce output is to run the tool again, and that is
    // acceptable only for macros whose repetition is a re-render rather than a
    // second side effect. `amq` publishes an event; `login`/`logout` mutate session
    // state, so those are reported as unrecoverable rather than fired twice.
    //
    // Deliberately an allow-list: a new client macro is not re-run until someone
    // confirms that repeating it is safe.
    const RERUN_SAFE_MACROS = new Set([
      'chart', 'd3', 'image', 'form', 'component',
      'side_panel_state', 'sidePanelState', 'graph_perspective', 'graphPerspective',
      'host_fields', 'host_field_update',
    ]);

    let pending: Array<{ toolCallId: string; toolName: string; args?: any }> = [];
    try {
      const resp = await reactory.graphqlQuery<{
        ReactorPendingClientToolCalls: Array<{ toolCallId: string; toolName: string; args?: any }>;
      }, { chatSessionId: string }>(PENDING_CLIENT_TOOL_CALLS_QUERY, { chatSessionId });
      pending = resp?.data?.ReactorPendingClientToolCalls ?? [];
    } catch (error: any) {
      reactory.log(
        `ChatFactory: pending client tool lookup failed: ${error?.message}`,
        {},
        'warning',
      );
      return 0;
    }

    if (skipToolCallIds && skipToolCallIds.size > 0) {
      const before = pending.length;
      pending = pending.filter((call) => !skipToolCallIds.has(call.toolCallId));
      if (pending.length !== before) {
        sessionLogger?.info(
          `Skipping ${before - pending.length} client tool call(s) this page already answered`,
          { chatSessionId, skipped: Array.from(skipToolCallIds) },
          'useChatFactory',
        );
      }
      if (pending.length === 0) return 0;
    }

    if (pending.length === 0) return 0;

    // Classify each outstanding call by how — or whether — its result can be
    // recovered.
    //
    // A cached result is re-reported verbatim and the macro is never executed. That
    // works for EVERY client macro, including the side-effecting ones that must
    // never run twice, which is what turns this from a re-run into a real replay.
    // Re-execution is now only the fallback when no result was captured, so the set
    // consulted below answers a narrower question than it used to and is named
    // accordingly.
    const fromCache: typeof pending = [];
    const needRerun: typeof pending = [];
    const unrecoverable: typeof pending = [];

    for (const call of pending) {
      if (getCachedClientToolResult(cacheScope, chatSessionId, call.toolCallId)) {
        fromCache.push(call);
      } else if (RERUN_SAFE_MACROS.has(call.toolName)) {
        needRerun.push(call);
      } else {
        unrecoverable.push(call);
      }
    }

    // Heal the transcript for whatever cannot be recovered.
    //
    // Previously this only logged a warning and moved on, which left the assistant's
    // `tool_call` permanently unanswered — exactly the malformed state this whole
    // recovery path exists to fix. Silence is the worst of the three options: the
    // turn never completes, the model never learns the tool ran, and nothing surfaces
    // to the user.
    //
    // Reporting an error result is honest. The tool *did* execute; what was lost was
    // its output, and no amount of cleverness can reconstruct a value that was only
    // ever held in a tab whose storage was unavailable or full. So the model is told
    // that plainly and asked to re-issue the call, which is a real user-visible
    // remedy rather than a shrug.
    //
    // Reached only when a cache miss coincides with a macro whose re-execution is
    // unsafe — a narrow residual, because for every replay-safe macro the fallback
    // simply runs it again.
    if (unrecoverable.length > 0) {
      reactory.log(
        `ChatFactory: ${unrecoverable.length} client tool call(s) could not be recovered — ` +
          `no cached result and re-running is not known to be safe ` +
          `(${unrecoverable.map((c) => c.toolName).join(', ')}). Reporting them as errors so the ` +
          `conversation is not left waiting on an unanswered tool call.`,
        { toolCallIds: unrecoverable.map((c) => c.toolCallId) },
        'warning',
      );
    }

    if (fromCache.length === 0 && needRerun.length === 0 && unrecoverable.length === 0) return 0;

    sessionLogger?.info(
      `Recovering ${fromCache.length} client tool call(s) from cache` +
        (needRerun.length > 0 ? `, re-running ${needRerun.length}` : ''),
      {
        cached: fromCache.map((c) => c.toolName),
        rerun: needRerun.map((c) => c.toolName),
        chatSessionId,
      },
      'useChatFactory',
    );

    const results: Array<{
      toolCallId: string;
      toolName: string;
      result?: any;
      isError?: boolean;
      error?: string;
      decision?: string;
      userInstruction?: string;
    }> = [];

    // Replay: re-report what the tool produced. The macro is deliberately NOT
    // invoked — re-executing a renderer to reproduce output we already hold would
    // be wasteful at best, and wrong for anything with an external effect.
    for (const call of fromCache) {
      const cached = getCachedClientToolResult(cacheScope, chatSessionId, call.toolCallId);
      if (!cached) continue; // Evicted between classification and here.

      results.push({
        toolCallId: call.toolCallId,
        toolName: call.toolName,
        result: cached.result,
        isError: cached.isError,
        error: cached.error,
        decision: cached.decision,
        userInstruction: cached.userInstruction,
      });
    }

    // Fallback: no stored result, so the tool has to run again for its output to
    // exist at all. Restricted to macros whose repetition is harmless.
    //
    // `executeMacro` reports its own result through `onClientToolComplete` (and
    // caches it before submitting), so nothing is pushed to `results` here. The
    // old code did both, which submitted the same toolCallId twice — the very
    // duplicate the server now rejects.
    let rerunCount = 0;
    for (const call of needRerun) {
      const macro = findMacroByAlias(call.toolName) ?? findMacroByName(call.toolName);
      if (!macro) {
        results.push({
          toolCallId: call.toolCallId,
          toolName: call.toolName,
          isError: true,
          error: `Client macro not found: ${call.toolName}`,
        });
        continue;
      }

      try {
        await executeMacro(macro, call.args, 'auto', call.toolCallId);
        rerunCount += 1;
      } catch (error: any) {
        // `executeMacro` reports its own failures; this only catches a throw
        // from the executor itself, which must still be answered.
        results.push({
          toolCallId: call.toolCallId,
          toolName: call.toolName,
          isError: true,
          error: error?.message || String(error),
        });
      }
    }

    // Unrecoverable: the tool ran but its output is gone and re-running it is
    // unsafe. Reported as an error so the call is answered and the turn can finish.
    for (const call of unrecoverable) {
      results.push({
        toolCallId: call.toolCallId,
        toolName: call.toolName,
        isError: true,
        error:
          `The client-side tool "${call.toolName}" was executed in the browser, but its result could not be ` +
          `recovered after a connection interruption and re-running it is not considered safe for this tool. ` +
          `Ask the user to re-issue the request so it can run again.`,
      });
    }

    // `continueProcessing: false` — the results are reported first, then a single
    // continuation is requested below. Letting each report continue the loop would
    // drive one provider turn per replayed call.
    //
    // The continuation is conditional on purpose. `completeClientToolCalls` now
    // rethrows a rejection, and a rejection here means the results did not land —
    // a duplicate (another tab, or an earlier page lifetime) or a call the server
    // already reconciled at the turn boundary. Continuing in that case resumes a
    // turn whose result is still outstanding and can duplicate a provider turn,
    // which is precisely the failure this ticket fixes.
    let submitted = 0;
    let submissionRejected = false;
    if (results.length > 0) {
      try {
        await completeClientToolCalls(results, false);
        submitted = results.length;
      } catch (error: any) {
        submissionRejected = true;
        reactory.log(
          `ChatFactory: replay of ${results.length} client tool result(s) was rejected — treating as already answered: ${error?.message || String(error)}`,
          { chatSessionId, toolCallIds: results.map((r) => r.toolCallId) },
          'warning',
        );
      }
    }

    // One continuation for the whole batch, so the agent sees the real outputs
    // and can finish the turn it was interrupted mid-way through. Never for a
    // rejected submission.
    if (!submissionRejected && (submitted > 0 || rerunCount > 0)) {
      try {
        await completeClientToolCalls([], true);
      } catch (error: any) {
        reactory.log(
          `ChatFactory: failed to continue after client tool replay: ${error?.message || String(error)}`,
          { chatSessionId },
          'warning',
        );
      }
    }

    // Nothing is owed by this page any more: clear the paused view so the UI
    // does not advertise a pause the server has already left.
    if (results.length > 0 || rerunCount > 0) {
      applyPausedClientToolCalls([]);
    }

    return results.length + rerunCount;
  }, [persona?.id, reactory, sessionLogger, findMacroByAlias, findMacroByName, executeMacro, completeClientToolCalls, cacheScope]);

  /**
   * Coalescing wrapper — one replay per conversation at a time.
   *
   * Replay is now triggered from mount, reconnect, focus-while-paused and
   * `awaiting_client_tool`, and those frequently coincide. Two overlapping runs
   * would read the same pending list and both re-run a `RERUN_SAFE` macro, which
   * is the duplicate-result case the server rejects.
   */
  const replayPendingClientToolCalls = React.useCallback(async (
    chatSessionId: string,
    options?: { skipToolCallIds?: Set<string> },
  ): Promise<number> => {
    if (!chatSessionId) return 0;
    const inFlight = replayInFlightRef.current;
    if (inFlight && inFlight.chatSessionId === chatSessionId) return inFlight.promise;

    const promise = replayPendingClientToolCallsImpl(chatSessionId, options);
    replayInFlightRef.current = { chatSessionId, promise };
    try {
      return await promise;
    } finally {
      if (replayInFlightRef.current?.promise === promise) replayInFlightRef.current = null;
    }
  }, [replayPendingClientToolCallsImpl]);

  // Keep the ref in sync so callers defined earlier in the render can reach it.
  replayPendingClientToolCallsRef.current = replayPendingClientToolCalls;

  /**
   * Remove the approval component from a message.
   * When `targetMessageId` is provided the removal is deterministic;
   * otherwise falls back to the last assistant message with tool_calls.
   */
  const cleanupApprovalComponent = React.useCallback((targetMessageId?: string) => {
    setChatState((prevState) => {
      const history = [...prevState.history];

      let lastMessageIndex = -1;
      if (targetMessageId) {
        lastMessageIndex = history.findIndex((msg) => (msg as any).id === targetMessageId);
      }
      if (lastMessageIndex < 0) {
        for (let i = history.length - 1; i >= 0; i--) {
          const msg = history[i];
          if (msg.role === 'assistant' && 
              msg.tool_calls && 
              msg.tool_calls.length > 0 && 
              msg.content !== "Processing..." && 
              !msg.content.startsWith("Calling tool:")) {
            lastMessageIndex = i;
            break;
          }
        }
      }

      if (lastMessageIndex >= 0) {
        const { component, ...messageWithoutComponent } = history[lastMessageIndex];
        history[lastMessageIndex] = messageWithoutComponent;
      }

      return {
        ...prevState,
        history,
        updated: new Date(),
      };
    });
  }, [chatState?.history, chatState?.tools, chatState?.macros]);

  /**
   * Process tools that require user approval.
   * @param targetMessageId - The ID of the chat message that holds the tool_calls.
   *   Passed through to onToolCallPrompt / cleanupApprovalComponent for
   *   deterministic message targeting.
   */
  const processToolsWithApproval = React.useCallback(async (toolCalls: any[], toolResults: any[], toolErrors: any[], targetMessageId?: string) => {
    for (const toolCall of toolCalls) {
      if (toolCall.type === 'function' && toolCall.function) {
        const { id, function: func } = toolCall;
        const { name, arguments: args } = func;

        let macro = findMacroByAlias(name);
        if (!macro) {
          macro = findMacroByName(name);
        }
        // Fallback: search chatState.macros directly by name or alias
        // (covers cases where the AI uses the tool function name which
        // may differ from the registered macro FQN)
        if (!macro && chatState.macros) {
          const found = chatState.macros.find(
            (m: any) => m.name === name || m.alias === name
              || m.name?.endsWith(`.${name}`) || m.alias?.endsWith(`.${name}`)
          );
          if (found) macro = found as any;
        }

        // Final fallback: if no macro found but a matching server-side tool exists
        // on the conversation, create a synthetic macro entry for server-side execution.
        // This handles YAML-defined agents whose tools are registered on the conversation
        // but whose macros may not be in the client-side registry.
        if (!macro && chatState.tools) {
          const serverTool = chatState.tools.find(
            (t: any) => t.function?.name === name && t.runat === 'server'
          );
          if (serverTool) {
            macro = {
              name: name,
              nameSpace: 'reactor-macros',
              version: '1.0.0',
              description: serverTool.function?.description || name,
              runat: 'server',
              roles: serverTool.roles || [],
              alias: name,
              enabled: true,
            } as any;
          }
        }

        if (!macro) {
          console.warn(`⚠️ [useChatFactory] Macro not found for tool: ${name}`, {
            availableMacros: chatState.macros?.map((m: any) => ({ name: m.name, alias: m.alias })),
            availableTools: chatState.tools?.map((t: any) => ({ name: t.function?.name, runat: t.runat })),
          });
          toolErrors.push({
            id,
            name,
            error: `Macro not found: ${name}`,
            timestamp: new Date()
          });
          continue;
        }

        try {
          await new Promise<void>((resolve, reject) => {
            onToolCallPrompt(macro.name, args, chatState, async (decision: ToolApprovalDecision, instruction?: string) => {
              cleanupApprovalComponent(targetMessageId);

              if (decision === 'approved') {
                try {
                  const result = await executeMacro(macro, args, 'user', id);
                  toolResults.push({
                    id,
                    name,
                    role: "tool",
                    content: result?.content || result,
                    timestamp: new Date(),
                    sessionId: chatState.id,
                  });
                  resolve();
                } catch (error) {
                  toolErrors.push({
                    id,
                    name,
                    error: error.message,
                    timestamp: new Date()
                  });
                  reject(error);
                }
              } else if (decision === 'instructed') {
                // User provided alternative guidance — report as a tool result, not an error
                toolResults.push({
                  id,
                  name,
                  role: "tool",
                  content: `Instead of running this tool, the user provided this guidance: ${instruction}. Follow the user's instruction.`,
                  timestamp: new Date(),
                  sessionId: chatState.id,
                  decision: 'instructed',
                });
                resolve();
              } else {
                // Declined — report as a tool result with clear user-choice framing, not as an error
                toolResults.push({
                  id,
                  name,
                  role: "tool",
                  content: `The user chose not to run tool "${name}". This is a deliberate choice, not an error. Continue without it and ask the user what they'd like to do instead.`,
                  timestamp: new Date(),
                  sessionId: chatState.id,
                  decision: 'declined',
                });
                resolve();
              }
            }, targetMessageId);
          });

          // Yield so React can flush state between sequential approval prompts.
          // Without this, the cleanup of tool N and the prompt for tool N+1 are
          // batched, and the ToolPrompt for tool N+1 may not render.
          await new Promise(r => setTimeout(r, 0));
        } catch (error) {
          reactory.error(`Error processing approved tool: ${name}`, error);
        }
      }
    }
  }, [
    chatState.macros?.length,
    chatState.id,
    findMacroByAlias,
    findMacroByName,
    onToolCallPrompt,
    cleanupApprovalComponent,
    executeMacro
  ]);

  /**
   * Process tools automatically without user approval
   */
  const processToolsAutomatically = React.useCallback(async (toolCalls: any[], toolResults: any[], toolErrors: any[]) => {
    console.log('🔧 [useChatFactory] processToolsAutomatically called with:', {
      toolCallsCount: toolCalls.length,
      toolCalls: toolCalls.map(tc => ({
        id: tc.id,
        type: tc.type,
        hasFunction: !!tc.function,
        functionName: tc.function?.name,
        functionArgs: tc.function?.arguments
      }))
    });
    
    // Execute tools in parallel for better performance
    const toolPromises = toolCalls.map(async (toolCall) => {
      console.log('🔧 [useChatFactory] Processing tool call:', toolCall);
      
      if (toolCall.type === 'function' && toolCall.function) {
        const { id, function: func } = toolCall;
        const { name, arguments: args } = func;
        
        console.log('🔧 [useChatFactory] Tool call details:', { id, name, args });

        // Try to find the macro by alias first, then by name, then by partial match
        let macro = findMacroByAlias(name);
        if (!macro) {
          macro = chatState.macros?.find(
            (m: any) => m.name === name || m.alias === name
              || m.name?.endsWith(`.${name}`) || m.alias?.endsWith(`.${name}`)
          ) ?? null;
        }
        
        console.log('🔧 [useChatFactory] Macro found:', {
          hasMacro: !!macro,
          macroName: macro?.name,
          macroAlias: macro?.alias,
          availableMacros: chatState.macros?.map(m => ({ name: m.name, alias: m.alias }))
        });

        // Final fallback: if no macro found but a matching server-side tool exists
        // on the conversation, create a synthetic macro entry for server-side execution.
        if (!macro && chatState.tools) {
          const serverTool = chatState.tools.find(
            (t: any) => t.function?.name === name && t.runat === 'server'
          );
          if (serverTool) {
            macro = {
              name: name,
              nameSpace: 'reactor-macros',
              version: '1.0.0',
              description: serverTool.function?.description || name,
              runat: 'server',
              roles: serverTool.roles || [],
              alias: name,
              enabled: true,
            } as any;
          }
        }

        if (!macro) {
          console.error('❌ [useChatFactory] Macro not found for tool call:', { name, availableMacros: chatState.macros?.map(m => m.name) });
          return {
            id,
            name,
            error: `Macro not found: ${name}`,
            timestamp: new Date()
          };
        }

        try {
          console.log('🔧 [useChatFactory] Executing macro:', macro.name);
          console.log('🔧 [useChatFactory] Macro execution details:', {
            macroName: macro.name,
            macroAlias: macro.alias,
            macroRunat: macro.runat,
            args: args,
            argsType: typeof args
          });
          
          const result = await executeMacro(macro, args, 'auto', id);
          console.log('✅ [useChatFactory] Macro executed successfully:', { name: macro.name, result });
          if (['toolkit', 'addToolsToSession', 'removeToolsFromSession'].includes(name)) {
            if (reactory?.amq?.$pub?.def) {
              reactory.amq.$pub.def('reactor.tools.changed', {
                chatSessionId: chatState.id,
              }, 'reactor');
            }
          }
          // Extract meaningful string content from the macro result.
          // Macros return { __typename, content, ... } — prefer .content.
          // If the macro returned null (side effect only), provide a fallback.
          const resultContent = result?.content
            || (result != null ? (typeof result === 'string' ? result : JSON.stringify(result)) : null)
            || `Client tool "${name}" executed successfully (no content returned).`;
          return {
            id,
            name,
            role: "tool",
            content: resultContent,
            timestamp: new Date(),
            sessionId: chatState.id,
          };
        } catch (error) {
          console.error('❌ [useChatFactory] Error executing macro:', { name: macro.name, error });
          console.error('❌ [useChatFactory] Error details:', {
            errorMessage: error.message,
            errorStack: error.stack,
            errorName: error.name
          });
          reactory.error(`Error executing tool: ${name}`, error);
          return {
            id,
            name,
            error: error.message,
            timestamp: new Date()
          };
        }
      }
      return null;
    });

    const results = await Promise.allSettled(toolPromises);

    results.forEach((result) => {
      if (result.status === 'fulfilled' && result.value) {
        if (result.value.error) {
          toolErrors.push(result.value);
        } else {
          toolResults.push(result.value);
        }
      } else if (result.status === 'rejected') {
        toolErrors.push({
          error: result.reason?.message || 'Unknown error',
          timestamp: new Date()
        });
      }
    });
    
    console.log('🔧 [useChatFactory] processToolsAutomatically completed:', {
      toolResultsCount: toolResults.length,
      toolErrorsCount: toolErrors.length
    });
  }, [
    // Use specific primitive dependencies instead of entire chatState object
    chatState.macros?.length,
    chatState.id,
    findMacroByAlias,
    executeMacro
  ]);

  /**
   * Update chat state with tool execution results
   */
  const updateChatStateWithToolResults = React.useCallback((message: UXChatMessage, toolResults: any[], toolErrors: any[]) => {
    setChatState((prevState) => {
      const history = [...prevState.history];
      
      // Find the last message with tool_calls (role: 'assistant', tool_calls present)
      // Skip "thinking" messages and look for actual tool call messages
      let lastMessageIndex = -1;
      for (let i = history.length - 1; i >= 0; i--) {
        const msg = history[i];
        if (msg.role === 'assistant' && 
            msg.tool_calls && 
            msg.tool_calls.length > 0 && 
            msg.content !== "Processing..." && 
            !msg.content.startsWith("Calling tool:")) { // Skip processing and calling messages
          lastMessageIndex = i;
          break;
        }
      }

      console.log('🔧 [useChatFactory] updateChatStateWithToolResults - message search:', {
        historyLength: history.length,
        lastMessageIndex,
        foundMessage: lastMessageIndex >= 0 ? history[lastMessageIndex] : null,
        toolResultsCount: toolResults.length,
        toolErrorsCount: toolErrors.length,
        // Debug the history to see what messages we have
        historyMessages: history.map((msg, idx) => ({
          index: idx,
          role: msg.role,
          content: msg.content,
          hasToolCalls: !!(msg.tool_calls && msg.tool_calls.length > 0),
          toolCallsCount: msg.tool_calls?.length || 0
        }))
      });

      if (lastMessageIndex >= 0) {
        // Update the message with tool_calls with tool results and update each tool call's status
        const updatedToolCalls = (history[lastMessageIndex].tool_calls || []).map((tc: any) => {
          const hasResult = toolResults.some((r: any) => r.id === tc.id);
          const hasError = toolErrors.some((e: any) => e.id === tc.id);
          return {
            ...tc,
            status: hasError ? 'error' : hasResult ? 'success' : tc.status || 'pending',
          };
        });
        history[lastMessageIndex] = {
          ...history[lastMessageIndex],
          tool_calls: updatedToolCalls,
          tool_results: toolResults,
          tool_errors: toolErrors,
        };
      } else if (history.length > 0) {
        // Fallback: update the last message
        console.warn('⚠️ [useChatFactory] No message with tool_calls found, updating last message');
        history[history.length - 1] = {
          ...history[history.length - 1],
          tool_results: toolResults,
          tool_errors: toolErrors,
        };
      }

      return {
        ...prevState,
        history,
        updated: new Date(),
      };
    });

    // Show error messages if any tools failed
    if (toolErrors.length > 0) {
      const errorMessage = `Some tools failed to execute: ${toolErrors.map(e => e.name || e.error).join(', ')}`;
      onMessage({
        id: reactory.utils.uuid(),
        role: "system",
        content: errorMessage,
        timestamp: new Date(),
        sessionId: chatState.id,
      } as UXChatMessage);
    }
  }, [
    // Use specific primitive dependencies instead of entire chatState object
    chatState.history?.length,
    chatState.id,
    consolidateToolResults
  ]);

  /**
   * Enhanced tool call processing with recursive handling for multiple tool calls
   * Memoized version to prevent stale closures and improve performance
   */
  const processToolCallsMemoized = React.useCallback(async (toolCalls: any[], message: UXChatMessage, depth: number = 0): Promise<{ toolResults: any[], toolErrors: any[] }> => {
    // Access toolApprovalMode from the current state to avoid stale closures
    const toolApprovalMode = chatState.toolApprovalMode;
    const toolResults = [];
    const toolErrors = [];

    // Filter out null/undefined entries that can occur when the GraphQL
    // schema nullifies tool_calls with missing required fields (e.g. status).
    const validToolCalls = toolCalls.filter((tc): tc is NonNullable<typeof tc> => tc != null);

    console.log('🔧 [useChatFactory] processToolCallsMemoized called:', {
      toolCallsCount: validToolCalls.length,
      toolCallsFiltered: toolCalls.length - validToolCalls.length,
      toolApprovalMode,
      depth,
      messageId: message.id,
      messageRole: message.role,
      currentChatStateId: chatState.id
    });

    if (validToolCalls.length === 0) {
      return { toolResults, toolErrors };
    }

    // Prevent infinite recursion (max 10 levels deep)
    const MAX_RECURSION_DEPTH = 10;
    if (depth >= MAX_RECURSION_DEPTH) {
      toolErrors.push({
        error: `Maximum tool call recursion depth (${MAX_RECURSION_DEPTH}) exceeded`,
        timestamp: new Date()
      });
      return { toolResults, toolErrors };
    }

    // Build a lookup from tool name -> MacroToolDefinition for per-tool metadata.
    const toolMetaByName = new Map<string, MacroToolDefinition>();
    for (const t of (chatState.tools || [])) {
      if (t?.function?.name) toolMetaByName.set(t.function.name, t);
    }

    /**
     * Determine if a tool is safe for auto-execution based on its
     * `safeForAutoExecution` metadata. Falls back to a hardcoded
     * allowlist for tools that haven't been annotated yet.
     */
    const isToolSafe = (name: string): boolean => {
      const meta = toolMetaByName.get(name);
      if (meta?.safeForAutoExecution != null) return meta.safeForAutoExecution;
      // Legacy fallback for unannotated tools
      const legacySafe = new Set([
        'readChatFile', 'readFile', 'listFiles', 'listDirectory', 'searchFiles', 'getFileContents',
        'readDirectory', 'stat', 'state', 'getState', 'getChatState',
      ]);
      return legacySafe.has(name);
    };

    let toolsRequiringApproval: any[] = [];
    let toolsForAutoExecution: any[] = [];

    if (toolApprovalMode === ToolApprovalMode.AUTO) {
      toolsForAutoExecution = validToolCalls;
    } else if (toolApprovalMode === ToolApprovalMode.PROMPT) {
      toolsRequiringApproval = validToolCalls;
    } else if (toolApprovalMode === ToolApprovalMode.SAFE_AUTO || toolApprovalMode === ToolApprovalMode.PLAN) {
      for (const tc of validToolCalls) {
        const name = tc.function?.name || tc.name || '';
        if (isToolSafe(name)) {
          toolsForAutoExecution.push(tc);
        } else {
          toolsRequiringApproval.push(tc);
        }
      }
    } else {
      toolsRequiringApproval = validToolCalls;
    }

    console.log('🔧 [useChatFactory] Tool grouping:', {
      toolsRequiringApproval: toolsRequiringApproval.length,
      toolsForAutoExecution: toolsForAutoExecution.length,
      toolApprovalMode,
    });

    // Handle tools requiring approval, passing the owning message ID
    // so the ToolPrompt is attached to the correct message deterministically.
    if (toolsRequiringApproval.length > 0) {
      await processToolsWithApproval(toolsRequiringApproval, toolResults, toolErrors, message.id);
    }

    // Handle auto-execution tools
    if (toolsForAutoExecution.length > 0) {
      console.log('🔧 [useChatFactory] Processing tools for auto-execution');
      await processToolsAutomatically(toolsForAutoExecution, toolResults, toolErrors);
    }

    // Update chat state with tool results
    if (toolResults.length > 0 || toolErrors.length > 0) {
      updateChatStateWithToolResults(message, toolResults, toolErrors);
    }

    // Send tool results (and/or errors) back to the AI provider so it can
    // continue the conversation. This must fire even when ALL tools failed
    // (toolResults empty, toolErrors non-empty) — otherwise the AI never
    // learns about the failure and the conversation hangs silently.
    if (toolResults.length > 0 || toolErrors.length > 0) {
      try {
        // Insert a Processing... placeholder so the UI shows the "thinking" indicator
        // while we wait for the AI's follow-up response.
        const thinkingPlaceholderId = reactory.utils.uuid();
        setChatState((prevState) => ({
          ...prevState,
          history: [
            ...prevState.history,
            {
              id: thinkingPlaceholderId,
              role: 'assistant',
              content: 'Processing...',
              timestamp: new Date(),
              sessionId: prevState.id,
            } as any,
          ],
          updated: new Date(),
        }));

        // Client-side tool results are now persisted by executeMacro in
        // useMacros.tsx via the onClientToolComplete callback, so we no longer
        // need a separate completeClientToolCalls call here.

        // Continue the AI processing loop with consolidated results
        const consolidatedResults = consolidateToolResults(toolResults, toolErrors);
        const aiResponse = await sendToolResultsToAI(consolidatedResults, toolResults, toolErrors, thinkingPlaceholderId);

        // Check if the AI response contains new tool calls and recursively process them.
        // Since sendToolResultsToAI uses streamingMode: NONE, tool_calls come back
        // in the GraphQL response (not via SSE).
        const responseToolCalls = (aiResponse as any)?.tool_calls || [];
        if (responseToolCalls.length > 0) {
          // sendToolResultsToAI already added the aiResponse (with tool_calls) to the
          // chat history by replacing the Processing... placeholder. But React batches
          // state updates, so onToolCallPrompt may not see it yet. Yield to let React
          // flush before the recursive call searches history for the approval target.
          await new Promise(resolve => setTimeout(resolve, 50));

          const followUpMessage = {
            id: (aiResponse as any)?.id || reactory.utils.uuid(),
            role: 'assistant' as const,
            content: (aiResponse as any)?.content || '',
            thinking: (aiResponse as any)?.thinking,
            responseLanguage: (aiResponse as any)?.responseLanguage,
            timestamp: new Date(),
            sessionId: chatState.id,
            tool_calls: responseToolCalls,
          } as UXChatMessage;

          const recursiveResults = await processToolCallsMemoized(responseToolCalls, followUpMessage, depth + 1);
          toolResults.push(...recursiveResults.toolResults);
          toolErrors.push(...recursiveResults.toolErrors);
        }
      } catch (error) {
        toolErrors.push({
          error: `Error sending tool results to AI: ${error.message}`,
          timestamp: new Date()
        });
      }
    }

    return { toolResults, toolErrors };
  }, [
    // Use specific primitive dependencies instead of entire chatState object
    chatState.toolApprovalMode,
    chatState.id,
    chatState.macros,
    processToolsWithApproval,
    processToolsAutomatically,
    updateChatStateWithToolResults,
    consolidateToolResults,
    sendToolResultsToAI,
    findMacroByAlias,
  ]);

  // Keep the ref in sync so onToolCallReceived always calls the latest version
  processToolCallsRef.current = processToolCallsMemoized;

  /**
   * Execute and report every client tool call the current turn is paused on.
   *
   * This replaces the focus-gated drain. Three properties matter and each one
   * is load-bearing:
   *
   *  1. **Focus is not consulted.** The server is blocked on these results;
   *     `document.hasFocus()` is an OS-window heuristic and says nothing about
   *     whether the turn should progress. An unfocused flush is logged at
   *     warning with the tool names, call ids and session (requirement: a
   *     deferred/blocked call is auditable).
   *  2. **Idempotent.** Calls are removed from the batch before execution and
   *     their ids recorded, so an overlapping `awaiting_client_tool`, a
   *     replayed `tool_call`, or a late `complete` cannot execute them twice.
   *  3. **One continuation per batch.** Each result is persisted with
   *     `continueProcessing: false`; the batch then asks for a single
   *     continuation. One per call would start a provider turn carrying the
   *     still-unanswered siblings.
   */
  const flushClientToolBatch = React.useCallback(async (reason: string): Promise<string[]> => {
    if (isDrainingClientToolsRef.current) return [];

    const batch = Array.from(pendingClientToolBatchRef.current.values());
    if (batch.length === 0) return [];

    isDrainingClientToolsRef.current = true;
    pendingClientToolBatchRef.current.clear();
    if (clientToolFlushTimerRef.current !== null) {
      clearTimeout(clientToolFlushTimerRef.current);
      clientToolFlushTimerRef.current = null;
    }

    const sessionId =
      chatStateRef.current?.id || activeSessionIdRef.current || batch[0]?.sessionId || '';

    // Is the server actually paused on this batch?
    //
    // `requestContinuation` depends on it: a continuation resumes a paused turn,
    // and sending one for a turn that was never paused resumes nothing while
    // potentially driving a duplicate provider turn. The announcement
    // (`awaiting_client_tool`) is authoritative; AUTO mode is the only mode whose
    // send path pauses on a client tool by construction, which also covers the
    // case where the announcement frame was dropped by the transport.
    const toolApprovalMode = chatStateRef.current?.toolApprovalMode;
    const announcedByServer = batch.some((call) =>
      serverAnnouncedToolCallIdsRef.current.has(call.id),
    );
    const requestContinuation = shouldResumePausedTurn({ announcedByServer, toolApprovalMode });

    if (!requestContinuation) {
      // Unreachable given the admission gate (a non-AUTO call is only admitted
      // by an announcement, which sets the flag). Logged rather than asserted so
      // an unexpected path reports itself instead of stalling silently.
      reactory.log(
        `[useChatFactory] Flushing ${batch.length} client tool call(s) (${reason}) without a continuation — ` +
          `the server has not paused this turn (mode: ${toolApprovalMode || 'unknown'})`,
        { chatSessionId: sessionId, toolCallIds: batch.map((c) => c.id) },
        'warning',
      );
    }

    const focused = isChatFocused();

    if (!focused) {
      const warning =
        `Executing ${batch.length} client tool call(s) while the window is unfocused (${reason}) — ` +
        `they are not deferred because the server is waiting on them: ` +
        `${batch.map((c) => `${c.name} (${c.id})`).join(', ')}` +
        (sessionId ? ` — session ${sessionId}` : '');
      reactory.log(`[useChatFactory] ${warning}`, {
        toolCalls: batch.map((c) => ({ toolName: c.name, toolCallId: c.id })),
        chatSessionId: sessionId,
        reason,
      }, 'warning');
      sessionLogger?.warn(warning, {
        toolCalls: batch.map((c) => ({ toolName: c.name, toolCallId: c.id })),
        chatSessionId: sessionId,
        reason,
      }, 'useChatFactory');
    } else {
      sessionLogger?.info(
        `Executing ${batch.length} client tool call(s) (${reason})`,
        { toolCalls: batch.map((c) => ({ toolName: c.name, toolCallId: c.id })), chatSessionId: sessionId },
        'useChatFactory',
      );
    }

    try {
      const summary = await executeClientToolCalls(
        batch.map((call) => ({
          toolCallId: call.id,
          toolName: call.name,
          args: call.args,
        })),
        {
          // The batch's own macro resolution already happened at receipt; redo
          // it here because macros can be registered between the two moments.
          findMacro: (toolName) => resolveClientMacro(toolName) as any,
          // The batch submits its own results (`reportResult: false`), so the
          // submission is awaited before the continuation is despatched.
          executeMacro: (macro, args, calledBy, callId, options) =>
            executeMacro(macro, args, calledBy, callId, options),
          reportResults: async (results, continueProcessing) => {
            const complete = completeClientToolCallsRef.current;
            if (!complete) {
              throw new Error(
                'completeClientToolCalls is not available yet — results not reported',
              );
            }
            return complete(results, continueProcessing);
          },
          requestContinuation,
          isFocused: () => focused,
          chatSessionId: sessionId,
          log: {
            warn: (message, meta) => {
              reactory.log(`[useChatFactory] ${message}`, meta ?? {}, 'warning');
              sessionLogger?.warn(message, meta, 'useChatFactory');
            },
            info: (message, meta) => sessionLogger?.info(message, meta, 'useChatFactory'),
            error: (message, meta) => {
              reactory.log(`[useChatFactory] ${message}`, meta ?? {}, 'error');
              sessionLogger?.error(message, meta, 'useChatFactory');
            },
          },
        },
      );

      // Remember what has been answered, and drop it from the streaming
      // accumulator so a later `complete` cannot execute it again.
      for (const outcome of summary.outcomes) {
        handledClientToolCallIdsRef.current.add(outcome.toolCallId);
      }
      if (handledClientToolCallIdsRef.current.size > 512) {
        // Bounded: ids are unique per call, this only guards a very long page.
        handledClientToolCallIdsRef.current.clear();
        for (const outcome of summary.outcomes) {
          handledClientToolCallIdsRef.current.add(outcome.toolCallId);
        }
      }
      pendingToolCallsRef.current = pendingToolCallsRef.current.filter(
        (tc: any) => !handledClientToolCallIdsRef.current.has(tc?.id),
      );

      // Reflect the outcome on the transcript: a call answered with an error
      // must not keep spinning as 'running'.
      if (summary.outcomes.length > 0) {
        setChatState((prevState) => {
          const history = [...prevState.history];
          for (const outcome of summary.outcomes) {
            for (let i = history.length - 1; i >= 0; i--) {
              const message = history[i];
              if (
                message.role === 'assistant'
                && Array.isArray(message.tool_calls)
                && (message.tool_calls as any[]).some((tc: any) => tc.id === outcome.toolCallId)
              ) {
                history[i] = {
                  ...message,
                  tool_calls: (message.tool_calls as any[]).map((tc: any) =>
                    tc.id === outcome.toolCallId ? { ...tc, status: outcome.status } : tc,
                  ),
                  timestamp: new Date(),
                } as UXChatMessage;
                break;
              }
            }
          }
          return { ...prevState, history, updated: new Date() };
        });
      }

      // The pause is resolved: results (or explicit errors) are with the
      // server. Clear the paused view; the continuation streams a new turn.
      applyPausedClientToolCalls([]);

      // The announcement has been acted on. Dropping the ids keeps this set
      // bounded and stops a stale announcement from authorising a continuation
      // for a later batch.
      for (const call of batch) serverAnnouncedToolCallIdsRef.current.delete(call.id);

      if (summary.continued) {
        // A resumed turn is a NEW stream: let its tokens/reasoning through. The
        // guard was set to drop stale buffers from the paused turn.
        streamingCompleteRef.current = false;
        setWaitingForResponse(true);
      }

      sessionLogger?.info(
        `Client tool batch flushed (${reason})`,
        { ...summary, chatSessionId: sessionId },
        'useChatFactory',
      );

      // Returned so a caller that reconciles immediately afterwards can tell the
      // replay which ids this page has already answered. The pending list it
      // reads is not guaranteed to have caught up yet, and re-submitting these
      // would be a duplicate the server rejects.
      return batch.map((call) => call.id);

    } catch (error: any) {
      // `executeClientToolCalls` does not throw, but leave the batch resumable
      // if something unexpected does.
      reactory.error('ChatFactory: client tool batch flush failed', error);
      sessionLogger?.error(
        `Client tool batch flush failed: ${error?.message || String(error)}`,
        { chatSessionId: sessionId, reason },
        'useChatFactory',
      );
      for (const call of batch) {
        if (!pendingClientToolBatchRef.current.has(call.id)) {
          pendingClientToolBatchRef.current.set(call.id, call);
        }
      }
      return [];
    } finally {
      isDrainingClientToolsRef.current = false;
    }
  }, [executeMacro, isChatFocused, reactory, sessionLogger]);

  // Assigned to the ref so callbacks defined earlier in the render (the SSE
  // handlers) can reach the newest version, same pattern as the other refs.
  flushClientToolBatchRef.current = flushClientToolBatch;

  /**
   * Public drain entry point, kept for the hook's consumers.
   *
   * It no longer waits for focus: if a result is owed, it is answered. The
   * server-side pending list is then reconciled, which also covers calls this
   * page never saw (a reload between receipt and report).
   */
  const drainWaitingClientToolCalls = React.useCallback(async () => {
    const answeredIds = await flushClientToolBatch('manual-drain');
    const sessionId = chatStateRef.current?.id || activeSessionIdRef.current;
    if (sessionId && replayPendingClientToolCallsRef.current) {
      // Same exclusion as the pause path: do not re-submit what this page just
      // answered, even though the server's pending list may not have cleared yet.
      await replayPendingClientToolCallsRef.current(sessionId, {
        skipToolCallIds: new Set(answeredIds),
      });
    }
  }, [flushClientToolBatch]);

  /**
   * Focus/visibility is a *recovery* trigger, not an execution trigger.
   *
   * Returning to the tab is when a result reported from another page lifetime,
   * or one whose completion never reached the server, is most likely to need
   * reconciling — so reconcile. Execution is never conditioned on this event.
   */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleFocusOrVisible = () => {
      if (document.visibilityState !== 'visible') return;
      const sessionId = chatStateRef.current?.id || activeSessionIdRef.current;

      if (waitingClientToolCallsRef.current.length > 0 && sessionId && replayPendingClientToolCallsRef.current) {
        sessionLogger?.info(
          'Chat regained focus with a paused turn — reconciling client tool results',
          { count: waitingClientToolCallsRef.current.length, chatSessionId: sessionId },
          'useChatFactory',
        );
        void replayPendingClientToolCallsRef.current(sessionId);
      }

      // Fallback only: a batch still queued means focus was lost between
      // receipt and the normal flush. Answer it now.
      if (pendingClientToolBatchRef.current.size > 0) {
        void flushClientToolBatch('focus-resume');
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);

    return () => {
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [flushClientToolBatch, sessionLogger]);

  // Never let the fallback timer fire into an unmounted tree.
  useEffect(() => () => {
    if (clientToolFlushTimerRef.current !== null) {
      clearTimeout(clientToolFlushTimerRef.current);
      clientToolFlushTimerRef.current = null;
    }
  }, []);

  // Stream-recovery timers are owned by `useStreamRecovery`, which clears them
  // on unmount and whenever the turn is no longer busy — no separate effect
  // here, and deliberately no timer that concludes anything from silence.

  const loadingEarlierHistoryRef = React.useRef<number | null>(null);

  /**
   * Fetch the page of history immediately older than the loaded window and
   * prepend it. Pages are system-free and user-anchored on the server, and any
   * item already held locally is dropped, so a page can never duplicate the
   * transcript. Driven by the ChatList "show earlier" control.
   */
  const loadEarlierHistory = React.useCallback(async () => {
    const sessionId = chatState.id;
    const before = chatState.historyWindow?.oldestId;
    if (!sessionId || !before) return;
    const generation = navigationGenerationRef.current;
    const isCurrent = captureSession();
    if (loadingEarlierHistoryRef.current === generation) return;
    loadingEarlierHistoryRef.current = generation;

    try {
      const response = await reactory.graphqlQuery<
        {
          ReactorConversationHistory: {
            id: string;
            items: UXChatMessage[];
            window: any;
          } | null;
        },
        { id: string; before: string; limit: number }
      >(
        `
        query ReactorConversationHistory($id: String!, $before: String, $limit: Int) {
          ReactorConversationHistory(id: $id, before: $before, limit: $limit) {
            id
            items {
              id
              role
              content
              responseLanguage
              thinking
              timestamp
              images
              tool_call_id
              tool_calls { id type function { name arguments } status }
              tool_results { id name content timestamp }
              tool_errors { id name error timestamp }
            }
            window { total returned hasMoreBefore oldestId newestId }
          }
        }
        `,
        { id: sessionId, before, limit: 100 }
      );

      const page = response?.data?.ReactorConversationHistory;
      if (!page || !Array.isArray(page.items)) return;

      if (!isCurrent()) return;
      setChatState((prevState) => {
        if (!isCurrent() || prevState.id !== sessionId) return prevState;
        const existingIds = new Set(
          (prevState.history || []).map((m: any) => String(m._id ?? m.id))
        );
        const older = page.items.filter(
          (m: any) => !existingIds.has(String(m._id ?? m.id))
        );
        if (older.length === 0) {
          return {
            ...prevState,
            historyWindow: page.window ?? prevState.historyWindow,
          };
        }
        return {
          ...prevState,
          history: [...older, ...(prevState.history || [])],
          historyWindow: page.window ?? prevState.historyWindow,
        };
      });
    } catch (error) {
      if (!isCurrent()) return;
      reactory.error('ChatFactory: loadEarlierHistory failed', error);
      onError(error as Error);
    } finally {
      if (loadingEarlierHistoryRef.current === generation) loadingEarlierHistoryRef.current = null;
    }
  }, [chatState.id, chatState.historyWindow?.oldestId, reactory, setChatState, onError]);

  const loadingArchivedHistoryRef = React.useRef<number | null>(null);
  const [archivedHistoryLoading, setArchivedHistoryLoading] =
    React.useState<boolean>(false);

  /**
   * Fetch the messages displaced from this conversation by truncation or
   * compaction, and prepend them.
   *
   * The archived block is strictly older than the active transcript, so
   * prepending is correct. Unlike `loadEarlierHistory` it is neither paged nor
   * user-anchored: the server returns the discrete archived set. Items already
   * held locally are dropped, so it can never duplicate the transcript. Driven
   * by the ChatList "earlier, compacted" control.
   */
  const loadArchivedHistory = React.useCallback(async () => {
    const sessionId = chatState.id;
    if (!sessionId) return;
    const generation = navigationGenerationRef.current;
    const isCurrent = captureSession();
    if (loadingArchivedHistoryRef.current === generation) return;
    loadingArchivedHistoryRef.current = generation;
    setArchivedHistoryLoading(true);

    try {
      const response = await reactory.graphqlQuery<
        {
          ReactorConversationArchivedHistory: {
            id: string;
            items: UXChatMessage[];
            window: any;
          } | null;
        },
        { id: string }
      >(
        `
        query ReactorConversationArchivedHistory($id: String!) {
          ReactorConversationArchivedHistory(id: $id) {
            id
            items {
              id
              role
              content
              responseLanguage
              thinking
              timestamp
              images
              tool_call_id
              tool_calls { id type function { name arguments } status }
              tool_results { id name content timestamp }
              tool_errors { id name error timestamp }
              archived
              archivedReason
            }
            window { total returned hasMoreBefore oldestId newestId }
          }
        }
        `,
        { id: sessionId }
      );

      const page = response?.data?.ReactorConversationArchivedHistory;
      if (!page || !Array.isArray(page.items) || page.items.length === 0) return;

      if (!isCurrent()) return;
      setChatState((prevState) => {
        if (!isCurrent() || prevState.id !== sessionId) return prevState;
        const existingIds = new Set(
          (prevState.history || []).map((m: any) => String(m._id ?? m.id))
        );
        const older = page.items.filter(
          (m: any) => !existingIds.has(String(m._id ?? m.id))
        );
        if (older.length === 0) return prevState;
        return {
          ...prevState,
          history: [...older, ...(prevState.history || [])],
        };
      });
    } catch (error) {
      if (!isCurrent()) return;
      reactory.error('ChatFactory: loadArchivedHistory failed', error);
      onError(error as Error);
    } finally {
      if (loadingArchivedHistoryRef.current === generation) loadingArchivedHistoryRef.current = null;
      if (isCurrent()) setArchivedHistoryLoading(false);
    }
  }, [chatState.id, reactory, setChatState, onError]);

  return {
    busy,
    agentBusy,
    chatState,
    newChat,
    sendMessage,
    loadChat,
    cancelChatLoad,
    captureSession,
    chatLoadError,
    loadEarlierHistory,
    loadArchivedHistory,
    archivedHistoryLoading,
    fetchConversationMeta,
    listChats: fetchConversations,
    listRecentChats: fetchRecentConversations,
    getMostRecentChatForPersona,
    chatListFilter,
    chatListStatus,
    refreshChatList,
    commitChatSearch,
    loadMoreChats,
    retryChatList,
    setToolApprovalMode,
    chats,
    setChats,
    deleteChat,
    updateChatData,
    transferToPersona,
    deleteToolCall,
    uploadFile,
    pinUserFileForChat,
    unpinUserFileForChat,
    pinFolderForChat,
    unpinFolderForChat,
    pinGraphPerspectiveForChat,
    sendAudio,
    isInitialized,
    isStreaming: (sse as any).isStreaming || isStreaming,
    currentStreamingMessage: (sse as any).currentStreamingMessage,
    setChatState,
    ensureThinkingSession: ensureSessionForAttachments,
    beginThinkingOperation,
    modelOverride,
    setModelOverride: handleModelChange,
    setMaxToolIterations,
    continueToolExecution,
    interruptExecution,
    toolIterationLimitInfo,
    clearToolIterationLimitInfo: () => setToolIterationLimitInfo(null),
    // Compaction status
    compactionInfo,
    clearCompactionInfo: () => setCompactionInfo(null),
    compactConversation: async () => {
      const sessionId = chatState.id;
      if (!sessionId) return;
      setOpBusy(true);
      try {
        const result = await graph.compactConversation(sessionId);
        if (!result.success && result.error) {
          onError(new Error(result.error));
        }
      } catch (err: any) {
        onError(err);
      } finally {
        setOpBusy(false);
      }
    },
    /**
     * Replace the session system prompt (debug inspector). The server rewrites
     * the system message in the persisted history; the local history is patched
     * to match so the inspector reflects the change without a full reload.
     */
    updateSystemPrompt: async (systemPrompt: string) => {
      const sessionId = chatState.id;
      if (!sessionId) return;
      try {
        const result = await graph.patchSystemPrompt(sessionId, systemPrompt);
        setChatState((prevState) => {
          const history = [...(prevState.history || [])];
          const systemIndex = history.findIndex((msg: any) => msg.role === 'system');
          if (systemIndex >= 0) {
            history[systemIndex] = { ...history[systemIndex], content: systemPrompt } as UXChatMessage;
          }
          return {
            ...prevState,
            history,
            systemPrompt: result?.systemPrompt ?? systemPrompt,
            tokenCount: result?.tokenCount ?? prevState.tokenCount,
            maxTokens: result?.maxTokens ?? prevState.maxTokens,
            tokenPressure: result?.tokenPressure ?? prevState.tokenPressure,
            updated: new Date(),
          };
        });
        sessionLogger?.info('System prompt updated', { chatSessionId: sessionId }, 'useChatFactory');
      } catch (err: any) {
        onError(err);
      }
    },
    // Network status
    networkStatus,
    networkError,
    reconnectAttempt: networkReconnectAttempt,
    retryConnection,
    dismissNetworkError,
    chatLoading,
    // Debug helpers
    protectCriticalState,
    validateChatState,
    setChatStateWithValidation,
    // SSE session controls (for DebugPanel)
    sseConnected: sse.connected,
    sseIsReconnecting: sse.isReconnecting,
    sseDisconnect: sse.disconnect,
    sseReconnect: () => {
      if (!chatState?.id || chatState.id !== activeSessionIdRef.current) return;
      const isCurrent = captureSession();
      sse.disconnect();
      graph.sendMessage({
        message: '',
        personaId: persona.id,
        chatSessionId: chatState.id,
        streamingMode: 'SSE',
        // NOTE: do NOT set continueAfterTools — this is only a transport probe.
      }).then((resp: any) => {
        if (!isCurrent()) return;
        if (resp?.__typename === 'ReactorInitiateSSE') {
          sse.connect({
            endpoint: resp.endpoint,
            sessionId: resp.sessionId,
            headers: resp.headers,
          });
          reactory.log(`DebugPanel: SSE re-established for session ${chatState.id}`);
        }
      }).catch((err: any) => {
        reactory.log(`DebugPanel: Failed to re-establish SSE: ${err?.message}`, {}, 'warning');
      });
    },
    rateMessage: async (messageId: string, rating: number) => {
      // graph.rateMessage(messageId, rating).catch((err) => {
      //   reactory.error(`Error rating message ${messageId} with rating ${rating}`, err);
      // });
    },
    // Pending tool call resumption
    pendingToolCallResume,
    resumePendingToolCalls: async () => {
      if (!pendingToolCallResume || !chatState?.id) return;
      setPendingToolCallResume(null);
      await continueToolExecution();
    },
    dismissPendingToolCalls: () => setPendingToolCallResume(null),
    completeClientToolCalls,
    waitingClientToolCalls,
    hasWaitingClientToolCalls: waitingClientToolCalls.length > 0,
    drainWaitingClientToolCalls,
    // Work package completions pushed onto this session by the programme
    // reconciler. A UI notice only — no message row, no model call.
    programmeNotifications,
  }
};

export default useChatFactory;
