import React from "react";
import OpenAI from "openai";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse";
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio'
import { WebSocketClientTransport } from '@modelcontextprotocol/sdk/client/websocket';


export interface AIModel {
  id: string;
  name: string;
  description?: string;
} 

// Define interfaces for AI Persona
export interface IAIAppearanceArtefact {
  /** Artefact type determines how the renderer interprets the data. */
  type: 'wiremesh' | 'mesh' | 'material' | 'texture' | 'shader' | 'geometry' | 'scene';
  /** Optional name for debugging / selection UI. */
  name?: string;
  /** MIME type or format hint (e.g. "application/json", "model/gltf+json", "text/plain"). */
  format?: string;
  /** Inline payload: JSON object, base64 data URI, or shader source. */
  data?: string | Record<string, unknown>;
  /** URL to an external asset (preferred for large meshes / textures). */
  url?: string;
}

export interface IAIAppearance {
  voice?: string[];
  face?: string[];
  hair?: string[];
  body?: string[];
  clothes?: string[];
  accessories?: string[];
  metrics?: {
    height?: number;
    weight?: number;
    age?: number;
  };
  skin?: {
    color: string;
    tone: string;
  };
  /** Optional 3D representation artefacts supplied by the persona. */
  artefacts?: IAIAppearanceArtefact[];
  background?: [
    {
      src: string;
      type: "image" | "video" | "audio";
      order: number;
      options?: {
        image?: {
          alpha?: number;
          brightness?: number;
          contrast?: number;
          blur?: number;
          grayscale?: number;
          hueRotate?: number;
          invert?: number;
          opacity?: number;
          saturate?: number;
          sepia?: number;
          chromaKey?: string;
        };
        time: {
          loop?: boolean;
          loopStart?: number;
          loopEnd?: number;
        };
        audio?: {
          volume?: number;
          mute?: boolean;
          autoplay?: boolean;
        };
        controls?: boolean;
      };
    }
  ];
}

export interface IAIPersonaPromptTemplate {
  content?: string;
  variables?: string[];
  role: "user" | "assistant" | "system";
}

export interface IToolProfile {
  name: string;
  description: string;
  tools: string[];
}

export interface IAIPersona {
  id: string;
  modelId?: string;
  maxTokens?: number;
  name: string;
  description?: string;
  defaultGreeting?: string;
  persona: string;
  features: string;
  appearance?: IAIAppearance;
  prompts?: IAIPersonaPromptTemplate[]
  tools?: MacroToolDefinition[]
  avatar?: string;
  providerId?: string;
  macros?: MacroComponentDefinition<unknown>[];
  toolProfiles?: IToolProfile[];
  tags?: string[];
}

export interface IProps {
  formData: any,
  uiSchema: Reactory.Schema.IUISchema,
  formContext: Reactory.Forms.ReactoryFormContext<any, any>,
}

export interface ChatCompletionResponseMessageStore extends OpenAI.Chat.ChatCompletionMessage {
  id: string
  rating?: number
  created: Date
  tool_results: ReactorToolResult[]
}

export type ReactorConversationHistory = UXChatMessage[]

/**
 * Represents the current network connection status for the ReactorChat session.
 *
 * `error` is a transient failure the user may dismiss; `lost` is the terminal
 * state after the reconnect budget is exhausted — the transport has given up and
 * the transcript may be stale, so the banner must stay and keep offering a
 * reconnect rather than letting a frozen stream look like a hung agent.
 */
export type NetworkStatus = 'idle' | 'connected' | 'reconnecting' | 'error' | 'lost';

/**
 * High-level activity status of the chat session, derived from
 * busy, isStreaming, toolIterationLimitInfo, and pending tool call state.
 */
export type ChatActivityStatus =
  | 'idle'            // Awaiting user input
  | 'thinking'        // AI is processing (busy but not streaming yet)
  | 'streaming'       // AI response is being streamed
  | 'executing_tools' // Tools are being executed
  | 'waiting_focus'   // Waiting for chat window focus before executing client tool(s)
  | 'awaiting_tools'  // Turn paused: the server is blocked on a client tool result
  | 'paused'          // Paused at iteration limit, awaiting user decision
  | 'pending_resume'; // Loaded conversation with unfinished tool calls

// Tool approval modes
export enum ToolApprovalMode {
  AUTO = "auto",           // Execute all tools without asking
  SAFE_AUTO = "safe_auto", // Auto-approve safe tools, prompt for potentially dangerous ones
  PROMPT = "prompt",       // Ask for confirmation before executing any tool
  PLAN = "plan"            // Plan mode - agent plans before acting, tools require approval
}

export type Macro<TResult> = (params: any[], state: ChatState, reactory: Reactory.Client.ReactorySDK) => Promise<TResult>

export type MacroFunctions = {
  [macro: string]: Macro<unknown>
};

export type MacroToolDefinition = {
  type: "function",
  propsMap?: Record<string, string>,
  runat?: "server" | "client",
  roles?: string[],
  enabled?: boolean;
  category?: string;
  icon?: string;
  /**
   * Which tool-approval modes this tool is available in.
   * Omit to make the tool available in every mode.
   */
  modes?: ToolApprovalMode[];
  /**
   * When true the tool is read-only / side-effect free and can be
   * auto-executed in safe_auto and plan modes without user approval.
   */
  safeForAutoExecution?: boolean;
  function: {
    name: string;
    description?: string;
    icon?: string;
    parameters: {
      type: "object";
      properties: Record<string, {
        type: string;
        description?: string;
        enum?: string[];
        items?: {
          type: string;
          properties?: Record<string, unknown>;
          required?: string[];
        };
      }>;
      required?: string[];
    };
  }
};

export type MacroComponentDefinition<TMacro> = Reactory.IReactoryComponentDefinition<TMacro> & {
  mcp?: any
  runat?: "server" | "client"
  tools?: MacroToolDefinition[]
  /**
   * An alias for a macro. The name of the macro and the alias won't always match.
   * We use this to provide a more human readable name for the macro.
   */
  alias?: string
  icon?: string
  enabled?: boolean
};

export type MacroComponentDefinitionRegistry = {
  [key: string]: MacroComponentDefinition<unknown>
}

export type KnownCannedMessages =
  "welcome" |
  "help" |
  "goodbye" |
  "error" |
  "givemeaccess"

export type CanedMessages = {
  [key in KnownCannedMessages]: string;
};

export type RatedChatCompletionResponseMessage = OpenAI.ChatCompletionMessage & { rating?: number };

export type ChatMessage = OpenAI.ChatCompletionMessage | 
  OpenAI.ChatCompletionDeveloperMessageParam |
  OpenAI.ChatCompletionMessageParam |
  OpenAI.ChatCompletionMessageToolCall;
  //RatedChatCompletionResponseMessage;

/**
 * Represents the execution status of a tool call.
 */
export type ReactorToolCallStatus = 'pending' | 'running' | 'success' | 'error' | 'waiting_focus';

/**
 * Client-side tool call queued while the chat window is not in focus.
 */
export interface WaitingClientToolCall {
  id: string;
  name: string;
  args: any;
  sessionId: string;
  calledBy: 'auto' | 'user';
  macro: MacroComponentDefinition<unknown>;
  receivedAt: Date;
}

/**
 * Represents the function details within a tool call.
 */
export interface ReactorToolCallFunction {
  name: string;
  arguments: string;
}

/**
 * Represents a single tool call requested by the AI assistant,
 * including its execution status.
 */
export interface ReactorToolCall {
  id: string;
  type: 'function';
  function: ReactorToolCallFunction;
  status: ReactorToolCallStatus;
  /** Legacy field - some tool calls may have name at top level */
  name?: string;
}

/**
 * Represents the result of a successfully executed tool call.
 */
export interface ReactorToolResult {
  id: string;
  name?: string;
  content?: any;
  timestamp?: Date;
}

/**
 * Represents an error from a failed tool call execution.
 */
export interface ReactorToolError {
  id: string;
  name?: string;
  error?: string;
  timestamp?: Date;
}

export type UXChatMessage = ChatMessage & {
  id: string;
  role: "user" | "assistant" | "system" | "tool" | "error";
  content?: string;
  sessionId: string;
  timestamp: Date;
  component?: string | React.FC | React.ComponentType<any> | React.ReactNode;
  tool_calls?: ReactorToolCall[];
  tool_results?: ReactorToolResult[];
  tool_errors?: ReactorToolError[];
  props?: any
  rating?: number | null;
  /** Reasoning/thinking content from models with extended thinking (OpenAI o1/o3, Anthropic, Gemini) */
  thinking?: string;
  /** Generated images returned by image-generation capable models */
  images?: Array<{ b64_json?: string; url?: string; mimeType?: string }>;
  /** When true, this message represents a user-initiated activity (e.g. changing tool approval mode)
   *  rather than a real chat message. It renders with a distinct activity-notification style. */
  isActivity?: boolean;
  /** Tracks how many times the same error has occurred (for deduplication in the UI). */
  errorCount?: number;
  /** Optional voice key for text-to-speech synthesis */
  voice?: string;
  responseLanguage?: string;
  speechProviderId?: string;
  speechEngine?: string;
  /**
   * True when the server reported this message as displaced from the active
   * transcript by truncation or compaction. Archived items are only loaded on
   * request, via the "earlier, compacted" expander.
   */
  archived?: boolean | null;
  /** Why it was archived: `truncated`, `compacted` or `cleared`. */
  archivedReason?: string | null;
}

export interface MCPClient {
  id: string
  client: Client
  transports: {
    sse?: {
      url: URL
      requestInit?: RequestInit
      eventSourceInit?: {
        fetch: (url: string, init?: RequestInit) => Promise<Response>
      }
    }
    stdio?: StdioClientTransport
    websocket?: WebSocketClientTransport
  }
  name?: string
  description?: string
}

/**
 * The descriptive metadata of a conversation that can be edited manually or by
 * the agent (`updateChatData`). Every field is optional; only supplied fields
 * are written. This mirrors the server's `ReactorUpdateChatDataInput`.
 */
export type ChatDataInput = {
  title?: string;
  summary?: string;
  tags?: string[];
  icon?: string;
  color?: string;
};

/**
 * Represents the state of a chat session.
 */
export type ChatState = {
  /**
   * The unique identifier for the chat session. This will be null
   * until the chat session is persisted to the database.
   */
  id?: string
  /**
   * The host that the chat session is running on. Default is server.
   * 
   * It is important that we know where the chat sessions is running so that we can 
   * determine what response format to use and what features we can include in the
   * chat responses.
   */
  host?: "server" | "cli" | "web" | "mobile"
  /**
   * The unique identifier for the bot that is being used for the chat session.
   * 
   * The id of the bot defines what configuration is used for the bot.
   * */
  botId: string
  /**
   * A short title for the conversation, auto-generated from the user's first message.
   */
  title?: string
  /** A 1-2 sentence summary of what the conversation is about. Set by the agent via updateChatData. */
  summary?: string
  /** Free-form tags for grouping and discovery in the chat history. */
  tags?: string[]
  /** Material icon name describing the conversation status (e.g. "check_circle"). */
  icon?: string
  /** Hex colour code used to tint the status icon (e.g. "#2e7d32"). */
  color?: string
  /**
   * The persona that is associated with the chat session.
   */
  persona: IAIPersona,
  /**
   * The date and time the chat session was started.
   */
  started: Date
  /**
   * The OpenAI API key used for the chat session.
   */
  apiKey?: string
  /**
   * The OpenAI API organization used for the chat session.
   */
  apiOrg?: string
  /**
   * The OpenAI API model used for the chat session.
   */
  modelId?: string
  /**
   * The provider ID used for the chat session. When set, overrides the persona default.
   */
  providerId?: string
  /**
   * The effective system prompt for the session as resolved by the server —
   * the content of the first system message in the history, falling back to the
   * persona prompt. Populated by loadChat / the debug refresh so the prompt can
   * be inspected without pulling the entire history.
   */
  systemPrompt?: string
  /**
   * The history of the chat session.
   */
  history: ReactorConversationHistory
  /**
   * The OpenAI API instance used for the chat session.
   */
  ai?: OpenAI
  /**
   * The authentication token for the chat session, this is for authentication 
   * against the reactory server.
   */
  authToken?: string
  /**
   * The user that is associated with the chat session, this will be in the 
   * form of an API status object.
   */
  user?: Reactory.Models.IApiStatus
  /**
   * The context for the chat session.
   */
  context?: Reactory.Server.IReactoryContext
  /**
   * The date the chat session was persisted to the database.
   */
  created?: Date
  /**
   * The date the chat session was last updated.
   */
  updated?: Date
  /**
   * 
   * The macros that are available for the chat session.
   * */
  macros?: MacroComponentDefinition<unknown>[]

  /**
   * The tools that are available for the chat session.
   * */
  tools?: MacroToolDefinition[]
  
  /**
   * Variables that are available for the chat session.
   * */
  vars: {
    [key: string]: unknown
  }
  /**
   * The tool approval mode for the chat session.
   */
  toolApprovalMode?: ToolApprovalMode; // Added field for tool approval mode

  /**
   * The maximum number of auto tool call iterations before pausing for user confirmation.
   * When null/undefined, the server default (100) is used.
   */
  maxToolIterations?: number;

  /**
   * Indicates whether this chat session currently has an active SSE connection/transport.
   */
  active?: boolean;

  /**
   * Indicates whether the server is currently processing a message or executing tool calls.
   */
  processing?: boolean;

  /**
   * A list of MCP Clients
   */
  mcpClients?: MCPClient[],
  
  /**
   * Send message is attached to the chat state and can be used to send messages 
   * as part of an async operation.
   * @param message 
   * @param sessionId 
   * @returns 
   */
  sendMessage: (message: string, sessionId?: string) => Promise<void>
  /**
   * The number of tokens used in the chat session.
   */
  tokenCount?: number
  /**
   * The maximum number of tokens allowed for the chat session.
   */
  maxTokens?: number
  /**
   * The pressure on the token count.
   */
  tokenPressure?: number
  /**
   * A truncated version of the history of the chat session.
   */
  truncatedHistory?: ReactorConversationHistory

  /**
   * Window metadata for a bounded history read: how many items the conversation
   * holds in total, how many were returned, and whether older items remain.
   * Drives the "show earlier messages" control.
   */
  historyWindow?: {
    total: number;
    returned: number;
    hasMoreBefore: boolean;
    oldestId?: string | null;
    newestId?: string | null;
    /**
     * How many messages this conversation has displaced by truncation or
     * compaction. Drives the "earlier, compacted" expander, which is only
     * offered when there is something to show.
     */
    archivedCount?: number | null;
  } | null
  /**
   * Files attached to the chat session
   */
  files?: Reactory.Models.IReactoryFile[]
  /**
   * Folders pinned to the chat session (server field: folders)
   */
  folders?: { name: string; path: string }[]
  /**
   * File Explorer props and state
   */
  fileExplorer?: IFileExplorerState
  /**
   * Side panel actions for client macros to mount components/forms
   * in the persistent side panel.
   */
  sidePanel?: SidePanelActions
  /**
   * Host application bindings, letting client macros read the fields the
   * embedding component has opened for editing and write changes back to it.
   * Absent when the chat is not embedded in an editing surface.
   *
   * Distinct from `host` above, which names the runtime environment.
   */
  hostBindings?: HostActions
  /**
   * What this conversation is being used for: "standalone", "workflow",
   * "content", "form", or any application defined string.
   *
   * Conversations are scoped by this, so a chat opened beside a content editor
   * never resumes or lists a chat from elsewhere in the product. Defaults to
   * "standalone", which is the plain chat experience.
   */
  use_case?: ReactorChatUseCase
  /**
   * Links from this conversation to workflows, content items or other
   * conversations.
   */
  edges?: ReactorConversationEdge[]
  /**
   * The persona id persisted on the server session. Set when a session
   * is loaded via loadChat so the UI can reconcile selectedPersona with
   * the actual agent that owns the session (e.g. a sub-agent child).
   */
  personaId?: string
  /**
   * Optional id of the parent session that spawned this one. Set on
   * sub-agent sessions. When present, the UI shows a breadcrumb back
   * to the parent.
   */
  parentSessionId?: string
  /**
   * Child sub-agent sessions spawned from this session. Only populated
   * on parent sessions; the UI lists these in the Sub-agents panel.
   */
  chats?: SubAgentSummary[]
  /**
   * The client-side tool calls the turn is currently paused on.
   *
   * This is the single authoritative view of the pause: it is written when
   * `awaiting_client_tool` arrives (or when a call is admitted to the implicit
   * batch) and cleared when the results have been reported or the turn ends. It
   * is NOT a deferral queue — nothing waits for the window to gain focus.
   */
  waitingClientToolCalls?: WaitingClientToolCall[]
}

export interface QuestionHandlerResponse {
  next: IQuestion | null,
  state: ChatState
}

export interface IQuestion {
  id?: number,
  when?: Date,
  askIf?: (state: ChatState) => boolean,
  question: string,
  response?: string,
  output?: unknown,
  valid?: boolean,
  next?: IQuestion,
  handler: (response: string, state: ChatState) => Promise<QuestionHandlerResponse>
}

export interface IQuestionGroup {
  [key: string | symbol]: IQuestion,
}

export interface IQuestionCollection {
  [key: string | symbol]: IQuestionGroup
}

export interface IToolCallRequest {
  id: string
  function: {
    name: string
    arguments: string
  }
  type: "function"
}

export interface IToolCallResponse {
  role: "tool"
  content: string
  tool_call_id: string
}

/**
 * The ToolsHook is used to manage the tools that are available for the chat session.
 */
export interface ToolsHookResults {
  tools: MacroToolDefinition[]
  addTool: (tool: MacroToolDefinition) => void
  removeTool: (tool: MacroToolDefinition) => void
  updateTool: (tool: MacroToolDefinition) => void
  getToolById: (id: string) => MacroToolDefinition | undefined
  getToolsByType: (type: string) => MacroToolDefinition[]
  executeTool: (tool: MacroToolDefinition, args: any) => Promise<any>
}

export interface ToolsHookProps {
  reactory: Reactory.Client.ReactorySDK
  chatState: ChatState
  setChatState: (state: ChatState) => void
  onToolCallResult: (tool: IToolCallResponse, state: ChatState) => void
  onToolCallError: (tool: IToolCallRequest, state: ChatState) => void
}

export type ToolsHook = (props: ToolsHookProps) => ToolsHookResults
export type ToolCallHandler = (tool: IToolCallRequest, state: ChatState) => Promise<IToolCallResponse>

export interface MacrosHookResults {
  /**
   * The macros that are available for the chat session.
   */ 
  macros: MacroComponentDefinition<unknown>[]
  addMacro: (macro: MacroComponentDefinition<unknown>) => void
  removeMacro: (macro: MacroComponentDefinition<unknown>) => void
  updateMacro: (macro: MacroComponentDefinition<unknown>) => void
  getMacroById: (id: string) => MacroComponentDefinition<unknown> | undefined
  findMacroByAlias: (alias: string) => MacroComponentDefinition<unknown> | undefined
  findMacroByName: (name: string) => MacroComponentDefinition<unknown> | undefined
  parseMacro: (text: string) => {
    macro: MacroComponentDefinition<unknown> | null
    args: any
  } | null
  /**
   * Responsible for processing and executing the macro.
   * @param macroText 
   * @returns 
   */
  /**
   * Execute a macro.
   *
   * `options.reportResult` (default `true`) controls whether a client-side tool
   * result is submitted through `onClientToolComplete`. Set it to `false` when
   * the caller submits a whole batch itself: one submission for the batch is
   * both faster and the only way to guarantee the results are persisted before
   * the continuation that depends on them is dispatched.
   */
  executeMacro: (
    macro: MacroComponentDefinition<unknown>,
    args?: any,
    calledBy?: string,
    callId?: string,
    options?: { reportResult?: boolean },
  ) => Promise<UXChatMessage | null>
}

export interface MacrosHookProps {
  reactory: Reactory.Client.ReactorySDK
  chatState: ChatState
  onMacroCallResult: (result: any, state: ChatState) => void
  onMacroCallError: (error: Error, macro: MacroComponentDefinition<unknown>, state: ChatState) => void
  /**
   * Called after a client-side macro executes when it was invoked as part of a
   * tool call (i.e. has a callId). This allows the orchestration layer to
   * persist the tool result on the server and close the tool call loop.
   */
  onClientToolComplete?: (results: Array<{
    toolCallId: string;
    toolName: string;
    result?: any;
    isError?: boolean;
    error?: string;
  }>, continueProcessing: boolean) => Promise<any>
  sessionLogger?: SessionLogger
}

export type MacrosHook = (props: MacrosHookProps) => MacrosHookResults

// ── Todo types (mirror server-side todoMacro types) ────────────────────

export type TodoStatus = 'pending' | 'in_progress' | 'completed' | 'failed' | 'cancelled';

export type TodoExecutionMode = 'series' | 'parallel';

export interface TodoItem {
  id: string;
  title: string;
  description?: string;
  status: TodoStatus;
  assignee?: string;
  result?: unknown;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TodoList {
  id: string;
  name: string;
  executionMode: TodoExecutionMode;
  items: TodoItem[];
  createdAt: string;
  updatedAt: string;
}

export const TODOS_VAR_KEY = 'reactor.todos';

// ── Sub-agent (child session) types ────────────────────────────────────

/**
 * Summary of a child session spawned from a parent (sub-agent delegation).
 * Mirrors the `chats` selection on the ReactorConversation GraphQL query.
 */
export interface SubAgentSummary {
  id: string;
  personaId: string;
  title?: string;
  created?: string | Date;
  updated?: string | Date;
  user?: { id?: string; firstName?: string; lastName?: string };
  /** Descriptive metadata maintained via `updateChatData` (shown in hover cards). */
  summary?: string;
  tags?: string[];
  icon?: string;
  color?: string;
}

// ── File Explorer state ────────────────────────────────────────────────

export interface IFileExplorerState {
  open?: boolean;
  dock?: 'left' | 'right';
  activeWorkspace?: string | null;
  activeWorkspaceName?: string | null;
}

// ── Side Panel types (agent-mounted components / forms) ────────────────

export type SidePanelAction = 'add' | 'update' | 'remove' | 'list' | 'search' | 'register';

export interface SidePanelItem {
  /** Unique reference ID the agent uses to update/remove this item. */
  id: string;
  /** Component FQN (e.g. 'core.ReactoryForm' for forms). */
  componentFqn: string;
  /** Props passed to the mounted component. */
  props: Record<string, any>;
  /** Display title shown in the tab / header. */
  title: string;
  /** When the item was added. */
  addedAt: Date;
  /** Tool-call ID that caused this item to be added. */
  addedBy?: string;
  /** Distinguishes whether this item originated from the component or form macro. */
  type: 'component' | 'form';
}

export interface SidePanelState {
  /** All items currently mounted in the side panel. */
  items: SidePanelItem[];
  /** The ID of the currently visible / focused item. */
  activeItemId?: string;
  /** Whether the side panel drawer is open. */
  isOpen: boolean;
}

/**
 * A field on the host application that the agent is allowed to write to.
 *
 * Declared by whichever component embeds the chat. The agent discovers these
 * at runtime rather than having them baked into a tool schema, so a host can
 * change what is editable — or edit a different record — without the tool
 * definition going stale.
 */
export interface HostEditableField {
  /**
   * Stable identifier the agent passes back when updating. The host uses this
   * to decide which of its fields to write.
   */
  key: string;
  /**
   * What this field is, written for the agent. This is the only thing it has
   * to go on, so it should say what the field means and what good content for
   * it looks like.
   */
  description: string;
  /**
   * Hint for the shape of the value. Defaults to 'string'.
   */
  type?: 'string' | 'number' | 'boolean' | 'object' | 'array';
  /**
   * Current value, surfaced to the agent so it can revise rather than replace
   * blindly. Omit for write-only or very large fields.
   */
  value?: unknown;
  /**
   * Set when the host will reject writes to this field, so the agent can see
   * it without having to attempt the write.
   */
  readOnly?: boolean;
}

/**
 * The contract a host exposes to client macros so the agent can write back
 * into the application it is embedded in.
 */
export interface HostActions {
  /**
   * The fields currently open for editing. Read at call time, so it always
   * reflects what the host is showing right now.
   */
  getFields: () => HostEditableField[];
  /**
   * Applies a change. The host decides what `key` maps to; returning a
   * rejection reason is preferred over throwing, so the agent can correct
   * itself rather than seeing a tool error.
   */
  applyChange: (key: string, data: unknown) => { accepted: boolean; message?: string };
}

/**
 * A link from a conversation to something outside it — the workflow it belongs
 * to, the content item it is editing, a related conversation.
 *
 * Generic on purpose: a new kind of association is a new `edge_type`, not a
 * schema change on either side of the wire.
 */
export interface ReactorConversationEdge {
  /** Human readable label, e.g. "slug" or "workflowId". */
  name: string;
  /** The identifier being pointed at. */
  value: string;
  /** What kind of thing is being pointed at, e.g. "content", "workflow". */
  edge_type: string;
}

/**
 * What a conversation is being used for. Any string is valid; these are the
 * ones the product uses today.
 */
export type ReactorChatUseCase = 'standalone' | 'workflow' | 'content' | 'form' | string;

export interface SidePanelActions {
  addItem: (item: SidePanelItem) => void;
  updateItem: (id: string, updates: Partial<Omit<SidePanelItem, 'id'>>) => void;
  removeItem: (id: string) => void;
  getState: () => SidePanelState;
  setActiveItem: (id: string) => void;
  togglePanel: () => void;
  clearAll: () => void;
}

// ── Session Logger types (client-to-server debug logging) ──────────────

export type SessionLogLevel = 'debug' | 'info' | 'warn' | 'error';

export interface SessionLogEntry {
  level: SessionLogLevel;
  message: string;
  meta?: Record<string, unknown>;
  timestamp: Date;
  source?: string;
}

export interface SessionLoggerOptions {
  /** Flush interval in ms (default 3000) */
  flushInterval?: number;
  /** Max entries to buffer before auto-flush (default 50) */
  bufferSize?: number;
  /** Whether logging is enabled */
  enabled: boolean;
  /** Chat session ID to log against */
  chatSessionId?: string;
}

export interface SessionLogger {
  debug(message: string, meta?: Record<string, unknown>, source?: string): void;
  info(message: string, meta?: Record<string, unknown>, source?: string): void;
  warn(message: string, meta?: Record<string, unknown>, source?: string): void;
  error(message: string, meta?: Record<string, unknown>, source?: string): void;
  /** Force flush buffered entries now */
  flush(): Promise<void>;
  /** Number of entries currently buffered */
  bufferedCount: number;
  /** Total entries sent this session */
  totalSent: number;
  /** Whether the logger is actively enabled */
  enabled: boolean;
  /** Last flush error message, null if no error */
  lastFlushError: string | null;
}