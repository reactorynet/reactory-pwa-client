import { activeChatLanguage, withUserLanguage, ChatLanguagePreference } from '../../language';
import { gql } from "@apollo/client";
import Reactory from "@reactorynet/reactory-core";
import {
  ChatDataInput,
  ChatState,
  ToolApprovalMode,
  UXChatMessage,
} from "@reactory/client-core/components/shared/ReactorChat/types";

// Prefer colocated .graphql documents; keep fallbacks here in case loaders aren't configured
// Mutations
import REACTOR_START_CHAT_SESSION from "./mutations/ReactorStartChatSession.graphql";

// Queries
import REACTOR_CONVERSATION_QUERY from "./queries/ReactorConversation.graphql";
import REACTOR_CONVERSATIONS_QUERY from "./queries/ReactorConversations.graphql";
import REACTOR_SEND_MESSAGE from "./mutations/ReactorSendMessage.graphql";
import REACTOR_SET_TOOL_APPROVAL_MODE from "./mutations/ReactorSetChatToolApprovalMode.graphql";
import REACTOR_ATTACH_FILE from "./mutations/ReactorAttachFile.graphql";
import REACTOR_ASK_AUDIO from "./mutations/ReactorAskQuestionAudio.graphql";
import REACTOR_DELETE_CHAT from "./mutations/ReactorDeleteChatSession.graphql";
import REACTOR_DELETE_TOOL_CALL from "./mutations/ReactorDeleteToolCall.graphql";
import REACTOR_COMPACT_CONVERSATION from "./mutations/ReactorCompactConversation.graphql";
import REACTOR_EXECUTE_MACRO from "./mutations/ReactorExecuteMacro.graphql";
import REACTOR_EXECUTE_TOOL from "./mutations/ReactorExecuteTool.graphql";
import REACTOR_SET_MODEL_PROVIDER from "./mutations/ReactorSetChatModelProvider.graphql";
import REACTOR_START_VOICE_SESSION from "./mutations/ReactorStartVoiceSession.graphql";
import REACTOR_SET_SIDE_PANEL_STATE from "./mutations/ReactorSetSidePanelState.graphql";
import REACTOR_END_VOICE_SESSION from "./mutations/ReactorEndVoiceSession.graphql";
import REACTOR_SEND_VOICE_MESSAGE from "./mutations/ReactorSendVoiceMessage.graphql";
import REACTOR_SET_MAX_TOOL_ITERATIONS from "./mutations/ReactorSetChatMaxToolIterations.graphql";
import REACTOR_CONTINUE_TOOL_EXECUTION from "./mutations/ReactorContinueToolExecution.graphql";
import REACTOR_INTERRUPT_TOOL_EXECUTION from "./mutations/ReactorInterruptToolExecution.graphql";
import REACTOR_ATTACH_USER_FILE from "./mutations/ReactorAttachUserFileToSession.graphql";
import REACTOR_DETACH_USER_FILE from "./mutations/ReactorDetachUserFileFromSession.graphql";
import REACTOR_PIN_FOLDER from "./mutations/ReactorPinFolderToSession.graphql";
import REACTOR_PIN_GRAPH_PERSPECTIVE from "./mutations/ReactorPinGraphPerspectiveToSession.graphql";
import REACTOR_UNPIN_FOLDER from "./mutations/ReactorUnpinFolderFromSession.graphql";
import REACTOR_SESSION_LOG from "./mutations/ReactorSessionLog.graphql";
import REACTOR_PATCH_SYSTEM_PROMPT from "./mutations/ReactorSystemPromptPatch.graphql";
import REACTOR_SPEECH_SYNTHESIZE from "./mutations/ReactorSpeechSynthesize.graphql";
import REACTOR_UPDATE_CHAT_DATA from "./mutations/ReactorUpdateChatData.graphql";

export type StreamingMode = "NONE" | "SSE" | "WEBSOCKET";

/**
 * The `ReactorConversationFilter` input accepted by `ReactorConversations`.
 *
 * It used to be declared with `personaId`/`userId`/`modelId` only, even though
 * the schema also accepts `search`, `limit`, `offset`, `use_case` and `edges`.
 * Because the type did not carry the paging window, no caller could send one and
 * the server silently applied its default (`limit = 50, offset = 0`), which is
 * what made conversation #51 and older unreachable in the history panel.
 */
export interface ReactorConversationFilterInput {
  personaId?: string;
  userId?: string;
  modelId?: string;
  /** Term matched against the conversation title and message bodies. */
  search?: string;
  /** Page size. Always send it — the server default is 50. */
  limit?: number;
  /** Rows to skip. `0` is the first page. */
  offset?: number;
  /** Restrict to conversations of this use case (host scoping). */
  use_case?: string;
  /** Restrict to conversations carrying all of these edges (host scoping). */
  edges?: { name: string; value: string; edge_type: string }[];
}

export interface ReactorInitSessionInput {
  language?: string;
  languagePreference?: ChatLanguagePreference;
  personaId: string;
  message?: string;
  systemPrompt?: string;
  streamingMode?: StreamingMode;
  promptMergeStrategy?: "append" | "prepend" | "replace";
  macros?: any[];
  tools?: any[];
  toolApprovalMode?: ToolApprovalMode;
  /** Optional session ID to load context from for cross-agent context sharing */
  contextFromSessionId?: string;
  modelId?: string;
  providerId?: string;
  /**
   * What the conversation is for: "standalone", "workflow", "content", "form",
   * or any application defined string. Scopes the session so it is only
   * resumed or listed alongside conversations of the same kind.
   */
  use_case?: string;
  /**
   * Links from this conversation to the thing that opened it — a workflow id,
   * a content slug, a related conversation.
   */
  edges?: { name: string; value: string; edge_type: string }[];
}

export type ReactorChatResponse =
  | ({ __typename: "ReactorChatMessage" } & UXChatMessage)
  | ({ __typename: "ReactorInitiateSSE" } & {
      sessionId: string;
      endpoint: string;
      token?: string;
      status?: string;
      expiry?: Date;
      headers?: any;
    })
  | ({ __typename: "ReactorErrorResponse" } & {
      code: string;
      message: string;
      details?: any;
      timestamp?: Date;
      recoverable?: boolean;
      suggestion?: string;
    });

export type ReactorUpdateChatDataResult =
  | ({ __typename: "ReactorChatState" } & Pick<
      ChatState,
      "id" | "title" | "summary" | "tags" | "icon" | "color"
    >)
  | ({ __typename: "ReactorErrorResponse" } & {
      code: string;
      message: string;
      details?: any;
      timestamp?: Date;
      recoverable?: boolean;
      suggestion?: string;
    });

export type ReactorInitChatResponse =
  | ({ __typename: "ReactorChatState" } & Partial<ChatState>)
  | ({ __typename: "ReactorInitiateSSE" } & {
      sessionId: string;
      endpoint: string;
      token?: string;
      status?: string;
      expiry?: Date;
      headers?: any;
    })
  | ({ __typename: "ReactorErrorResponse" } & {
      code: string;
      message: string;
      details?: any;
      timestamp?: Date;
      recoverable?: boolean;
      suggestion?: string;
    });

export interface ReactorProviderAuthOverrideInput {
  apiKey?: string;
  endpoint?: string;
  organization?: string;
  deploymentName?: string;
  apiVersion?: string;
}

export interface ReactorSendMessageInput {
  language?: string;
  languagePreference?: ChatLanguagePreference;
  personaId: string;
  chatSessionId?: string;
  message: string;
  streamingMode?: StreamingMode;
  role?: string;
  tool_call_id?: string;
  modelId?: string;
  providerId?: string;
  /** When true, skip persisting the message — tool results are already in history from executeMacro */
  continueAfterTools?: boolean;
  /** Optional base64 image data URLs for vision-capable models */
  images?: string[];
  /**
   * Per-request provider credential override (client-supplied, never persisted
   * server-side). Used by the ToolsPanel "Apply only to this chat session" flow.
   */
  providerAuthOverride?: ReactorProviderAuthOverrideInput;
}

// --- Voice session types ---

export interface StartVoiceSessionInput {
  language?: string;
  providerId?: string;
  engine?: string;
  personaId: string;
  message?: string;
  ttsEnabled?: boolean;
  sttEnabled?: boolean;
  voice?: string;
  sttLanguage?: string;
  chatSessionId?: string;
}

export interface VoiceMessageInput {
  language?: string;
  providerId?: string;
  engine?: string;
  chatSessionId: string;
  personaId: string;
  synthesizeResponse?: boolean;
  voice?: string;
}

export interface SpeechSynthesizeInput {
  personaId?: string;
  language?: string;
  providerId?: string;
  engine?: string;
  text: string;
  voice?: string;
  speed?: number;
}

export interface SpeechSynthesisResult {
  voice?: string;
  language?: string;
  providerId?: string;
  engine?: string;
  audioBase64: string;
  duration?: number;
  format: string;
  sampleRate?: number;
}

export type VoiceSessionResult =
  | ({ __typename: "ReactorVoiceSession" } & {
      chatSessionId: string;
      personaId: string;
      language?: string;
      providerId?: string;
      engine?: string;
      speechAvailable?: boolean;
      ttsEnabled: boolean;
      sttEnabled: boolean;
      voice?: string;
      sttLanguage?: string;
      ttsStreamUrl?: string;
      sttStreamUrl?: string;
      created?: Date;
    })
  | ({ __typename: "ReactorErrorResponse" } & {
      code: string;
      message: string;
      details?: any;
      timestamp?: Date;
      recoverable?: boolean;
      suggestion?: string;
    });

export type VoiceChatResult =
  | ({ __typename: "ReactorVoiceChatMessage" } & {
      sessionId: string;
      content?: string;
      role?: string;
      audioBase64?: string;
      audioFormat?: string;
      audioDuration?: number;
      voice?: string;
      language?: string;
      providerId?: string;
      engine?: string;
      speechError?: string;
      timestamp?: Date;
    })
  | ({ __typename: "ReactorErrorResponse" } & {
      code: string;
      message: string;
      details?: any;
      timestamp?: Date;
      recoverable?: boolean;
      suggestion?: string;
    });

export interface UseGraphOptions {
  reactory: Reactory.Client.ReactorySDK;
}

import { useMemo } from 'react';

const useGraph = ({ reactory }: UseGraphOptions) => {
  const startChatSession = async (
    initSession: ReactorInitSessionInput
  ): Promise<ReactorInitChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorStartChatSession: ReactorInitChatResponse },
      { initSession: ReactorInitSessionInput }
    >(REACTOR_START_CHAT_SESSION as any, { initSession: { ...initSession, language: initSession.language || activeChatLanguage(reactory) } });

    return response?.data?.ReactorStartChatSession as ReactorInitChatResponse;
  };

  const sendMessage = async (
    message: ReactorSendMessageInput
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorSendMessage: ReactorChatResponse },
      { message: ReactorSendMessageInput }
    >(REACTOR_SEND_MESSAGE as any, { message: withUserLanguage(reactory, message) });
    return response?.data?.ReactorSendMessage as ReactorChatResponse;
  };

  const setChatToolApprovalMode = async (
    chatSessionId: string,
    mode: ToolApprovalMode
  ): Promise<Pick<ChatState, "id" | "toolApprovalMode">> => {
    const response = await reactory.graphqlMutation<
      { ReactorSetChatToolApprovalMode: Pick<ChatState, "id" | "toolApprovalMode"> },
      { chatSessionId: string; mode: ToolApprovalMode }
    >(REACTOR_SET_TOOL_APPROVAL_MODE as any, { chatSessionId, mode });
    return response.data.ReactorSetChatToolApprovalMode;
  };

  const setChatMaxToolIterations = async (
    chatSessionId: string,
    maxToolIterations: number
  ): Promise<Pick<ChatState, "id" | "maxToolIterations">> => {
    const response = await reactory.graphqlMutation<
      { ReactorSetChatMaxToolIterations: Pick<ChatState, "id" | "maxToolIterations"> },
      { chatSessionId: string; maxToolIterations: number }
    >(REACTOR_SET_MAX_TOOL_ITERATIONS as any, { chatSessionId, maxToolIterations });
    return response.data.ReactorSetChatMaxToolIterations;
  };

  const continueToolExecution = async (
    chatSessionId: string,
    personaId: string,
    maxToolIterations?: number,
    streamingMode?: StreamingMode,
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorContinueToolExecution: ReactorChatResponse },
      { chatSessionId: string; personaId: string; maxToolIterations?: number; streamingMode?: StreamingMode }
    >(REACTOR_CONTINUE_TOOL_EXECUTION as any, { chatSessionId, personaId, maxToolIterations, streamingMode });
    return response?.data?.ReactorContinueToolExecution as ReactorChatResponse;
  };

  const interruptToolExecution = async (
    chatSessionId: string,
    personaId: string,
    reason?: string,
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorInterruptToolExecution: ReactorChatResponse },
      { chatSessionId: string; personaId: string; reason?: string }
    >(REACTOR_INTERRUPT_TOOL_EXECUTION as any, { chatSessionId, personaId, reason });
    return response?.data?.ReactorInterruptToolExecution as ReactorChatResponse;
  };

  const attachFile = async (
    file: File,
    chatSessionId: string
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorAttachFile: ReactorChatResponse },
      { file: File; chatSessionId: string }
    >(REACTOR_ATTACH_FILE as any, { file, chatSessionId });
    return response?.data?.ReactorAttachFile as ReactorChatResponse;
  };

  const askQuestionAudio = async (
    audio: Blob,
    chatSessionId: string,
    personaId?: string
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorAskQuestionAudio: ReactorChatResponse },
      { audio: Blob; chatSessionId: string; personaId?: string }
    >(REACTOR_ASK_AUDIO as any, { audio, chatSessionId, personaId });
    return response?.data?.ReactorAskQuestionAudio as ReactorChatResponse;
  };

  const deleteChatSession = async (id: string | string[]): Promise<boolean> => {
    const response = await reactory.graphqlMutation<
      { ReactorDeleteChatSession: boolean },
      { id: string | string[] }
    >(REACTOR_DELETE_CHAT as any, { id });
    return response?.data?.ReactorDeleteChatSession ?? false;
  };

  const deleteToolCall = async (
    chatSessionId: string,
    toolCallId: string,
    messageId?: string
  ): Promise<boolean> => {
    const response = await reactory.graphqlMutation<
      { ReactorDeleteToolCall: boolean },
      { chatSessionId: string; toolCallId: string; messageId?: string }
    >(REACTOR_DELETE_TOOL_CALL as any, { chatSessionId, toolCallId, messageId });
    return response?.data?.ReactorDeleteToolCall ?? false;
  };

  const compactConversation = async (chatSessionId: string): Promise<{
    success: boolean;
    messagesArchived: number;
    tokensBefore: number;
    tokensAfter: number;
    usedFallback: boolean;
    error?: string;
  }> => {
    const response = await reactory.graphqlMutation<
      { ReactorCompactConversation: any },
      { chatSessionId: string }
    >(REACTOR_COMPACT_CONVERSATION as any, { chatSessionId });
    return response?.data?.ReactorCompactConversation ?? { success: false, messagesArchived: 0, tokensBefore: 0, tokensAfter: 0, usedFallback: false, error: 'No response' };
  };

  const getConversation = async (
    id: string,
    loadOptions?: { showAllFiles?: boolean }
  ): Promise<ChatState | ReactorInitChatResponse> => {
    const response = await reactory.graphqlQuery<
      { ReactorConversation: any },
      { id: string; loadOptions?: { showAllFiles?: boolean } }
    >(REACTOR_CONVERSATION_QUERY as any, { id, loadOptions });
    return response?.data?.ReactorConversation;
  };

  /**
   * Replace the system prompt for a session. The server rewrites the system
   * message in the persisted history, so the change applies to every
   * subsequent turn of the conversation.
   */
  const patchSystemPrompt = async (
    chatSessionId: string,
    systemPrompt: string
  ): Promise<{ id: string; systemPrompt?: string; tokenCount?: number; maxTokens?: number; tokenPressure?: number } | null> => {
    const response = await reactory.graphqlMutation<
      { ReactorSystemPromptPatch: any },
      { chatSessionId: string; systemPrompt: string }
    >(REACTOR_PATCH_SYSTEM_PROMPT as any, { chatSessionId, systemPrompt });
    return response?.data?.ReactorSystemPromptPatch ?? null;
  };

  const listConversations = async (
    filter: ReactorConversationFilterInput,
  ): Promise<ChatState[]> => {
    const response = await reactory.graphqlQuery<
      { ReactorConversations: ChatState[] },
      { filter: ReactorConversationFilterInput }
    >(REACTOR_CONVERSATIONS_QUERY as any, { filter });
    return response?.data?.ReactorConversations ?? [];
  };

  const executeMacro = async (
    macroInput: {
      macro: string;
      personaId: string;
      chatSessionId: string;
      calledBy?: string;
      callId?: string;
      args?: any;
    }
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorExecuteMacro: ReactorChatResponse },
      { macroInput: typeof macroInput }
    >(REACTOR_EXECUTE_MACRO as any, { macroInput });
    return response?.data?.ReactorExecuteMacro as ReactorChatResponse;
  };

  const executeTool = async (
    toolInput: { tool: string; personaId: string; chatSessionId: string; callId?: string; args?: any }
  ): Promise<ReactorChatResponse> => {
    const response = await reactory.graphqlMutation<
      { ReactorExecuteTool: ReactorChatResponse },
      { tool: string; personaId: string; chatSessionId: string; callId?: string; args?: any }
    >(REACTOR_EXECUTE_TOOL as any, toolInput);
    return response?.data?.ReactorExecuteTool as ReactorChatResponse;
  };

  // --- Voice session operations ---

  const startVoiceSession = async (
    input: StartVoiceSessionInput
  ): Promise<VoiceSessionResult> => {
    const response = await reactory.graphqlMutation<
      { ReactorStartVoiceSession: VoiceSessionResult },
      { input: StartVoiceSessionInput }
    >(REACTOR_START_VOICE_SESSION as any, { input });
    return response?.data?.ReactorStartVoiceSession as VoiceSessionResult;
  };

  const endVoiceSession = async (
    chatSessionId: string
  ): Promise<boolean> => {
    const response = await reactory.graphqlMutation<
      { ReactorEndVoiceSession: boolean },
      { chatSessionId: string }
    >(REACTOR_END_VOICE_SESSION as any, { chatSessionId });
    return response?.data?.ReactorEndVoiceSession ?? false;
  };

  const sendVoiceMessage = async (
    audio: Blob,
    input: VoiceMessageInput
  ): Promise<VoiceChatResult> => {
    const response = await reactory.graphqlMutation<
      { ReactorSendVoiceMessage: VoiceChatResult },
      { audio: Blob; input: VoiceMessageInput }
    >(REACTOR_SEND_VOICE_MESSAGE as any, { audio, input });
    return response?.data?.ReactorSendVoiceMessage as VoiceChatResult;
  };

  const transcribeAudio = async (
    audioBase64: string,
    language?: string
  ): Promise<string> => {
    try {
      const response = await reactory.graphqlMutation<
        { SpeechTranscribe: { text: string } },
        { input: { audioBase64: string; language?: string } }
      >(
        `mutation SpeechTranscribe($input: SpeechTranscribeInput!) {
          SpeechTranscribe(input: $input) {
            text
          }
        }` as any,
        { input: { audioBase64, language } }
      );
      return (response?.data?.SpeechTranscribe as any)?.text || '';
    } catch (err) {
      reactory.log(`transcribeAudio error: ${err}`, { level: 'warn' });
      return '';
    }
  };

  const synthesizeSpeech = async (
    input: SpeechSynthesizeInput
  ): Promise<SpeechSynthesisResult | null> => {
    try {
      const response = await reactory.graphqlMutation<
        { SpeechSynthesize: SpeechSynthesisResult },
        { input: SpeechSynthesizeInput }
      >(REACTOR_SPEECH_SYNTHESIZE as any, { input });
      return response?.data?.SpeechSynthesize || null;
    } catch (err) {
      reactory.log(`synthesizeSpeech error: ${err}`, { level: 'warn' });
      return null;
    }
  };

  const setChatModelProvider = async (
    chatSessionId: string,
    modelId?: string,
    providerId?: string
  ): Promise<any> => {
    const response = await reactory.graphqlMutation<
      { ReactorSetChatModelProvider: any },
      { chatSessionId: string; modelId?: string; providerId?: string }
    >(REACTOR_SET_MODEL_PROVIDER as any, { chatSessionId, modelId, providerId });
    const result = response?.data?.ReactorSetChatModelProvider;
    if (result?.__typename === 'ReactorErrorResponse') throw new Error(result.message || 'Model selection was not saved.');
    if (!result || result.__typename !== 'ReactorChatState' || result.id !== chatSessionId) {
      throw new Error('The server did not confirm the model selection.');
    }
    return result;
  };

  const attachUserFileToSession = async (params: {
    sessionId: string;
    fileId: string;
    path: string;
    description?: string;
    referenceOnly?: boolean;
  }) => {
    const response = await reactory.graphqlMutation<
      { ReactorAttachUserFileToSession: any },
      { params: typeof params }
    >(REACTOR_ATTACH_USER_FILE as any, { params });
    return response?.data?.ReactorAttachUserFileToSession;
  };

  const detachUserFileFromSession = async (params: {
    sessionId: string;
    fileId: string;
    path: string;
    delete?: boolean;
  }) => {
    const response = await reactory.graphqlMutation<
      { ReactorDetachUserFileFromSession: any },
      { params: typeof params }
    >(REACTOR_DETACH_USER_FILE as any, { params });
    return response?.data?.ReactorDetachUserFileFromSession;
  };

  const pinFolderToSession = async (params: {
    sessionId: string;
    path: string;
    name: string;
  }) => {
    const response = await reactory.graphqlMutation<
      { ReactorPinFolderToSession: any },
      { params: typeof params }
    >(REACTOR_PIN_FOLDER as any, { params });
    return response?.data?.ReactorPinFolderToSession;
  };

  const unpinFolderFromSession = async (params: {
    sessionId: string;
    path: string;
    name: string;
  }) => {
    const response = await reactory.graphqlMutation<
      { ReactorUnpinFolderFromSession: any },
      { params: typeof params }
    >(REACTOR_UNPIN_FOLDER as any, { params });
    return response?.data?.ReactorUnpinFolderFromSession;
  };

  const pinGraphPerspectiveToSession = async (params: {
    sessionId: string;
    label: string;
    kind?: string;
    rootId?: number;
    nodeId?: number;
    nodeName?: string;
    nodeType?: string;
  }) => {
    const response = await reactory.graphqlMutation<
      { ReactorPinGraphPerspectiveToSession: any },
      { params: typeof params }
    >(REACTOR_PIN_GRAPH_PERSPECTIVE as any, { params });
    return response?.data?.ReactorPinGraphPerspectiveToSession;
  };

  const sendSessionLog = async (
    chatSessionId: string,
    entries: Array<{
      level: string;
      message: string;
      meta?: Record<string, unknown>;
      timestamp: Date | string;
      source?: string;
    }>
  ): Promise<{ accepted: number; dropped: number }> => {
    const response = await reactory.graphqlMutation<
      { ReactorSessionLog: { accepted: number; dropped: number } },
      { input: { chatSessionId: string; entries: typeof entries } }
    >(REACTOR_SESSION_LOG as any, { input: { chatSessionId, entries } });
    return response?.data?.ReactorSessionLog ?? { accepted: 0, dropped: 0 };
  };

  const setSidePanelState = async (
    chatSessionId: string,
    sidePanelState: { items: any[]; activeItemId?: string; isOpen: boolean },
  ): Promise<any> => {
    const response = await reactory.graphqlMutation<
      { ReactorSetSidePanelState: any },
      { chatSessionId: string; sidePanelState: any }
    >(REACTOR_SET_SIDE_PANEL_STATE as any, { chatSessionId, sidePanelState });
    return response?.data?.ReactorSetSidePanelState;
  };

  /**
   * Update the descriptive metadata (title, summary, tags, icon, colour) of a
   * conversation. Only the supplied fields are written. Mirrors the agent's
   * `updateChatData` tool so the UI can edit the same fields manually.
   */
  const updateChatData = async (
    chatSessionId: string,
    input: ChatDataInput
  ): Promise<ReactorUpdateChatDataResult | null> => {
    const response = await reactory.graphqlMutation<
      { ReactorUpdateChatData: ReactorUpdateChatDataResult },
      { chatSessionId: string; input: ChatDataInput }
    >(REACTOR_UPDATE_CHAT_DATA as any, { chatSessionId, input });
    return response?.data?.ReactorUpdateChatData ?? null;
  };

  return {
    startChatSession,
    sendMessage,
    setChatToolApprovalMode,
    setChatMaxToolIterations,
    continueToolExecution,
    interruptToolExecution,
    setChatModelProvider,
    attachFile,
    askQuestionAudio,
    deleteChatSession,
    deleteToolCall,
    compactConversation,
    getConversation,
    patchSystemPrompt,
    listConversations,
    executeMacro,
    executeTool,
    startVoiceSession,
    endVoiceSession,
    sendVoiceMessage,
    attachUserFileToSession,
    detachUserFileFromSession,
    pinFolderToSession,
    pinGraphPerspectiveToSession,
    unpinFolderFromSession,
    sendSessionLog,
    setSidePanelState,
    updateChatData,
    transcribeAudio,
    synthesizeSpeech,
  };
};

export default useGraph;
