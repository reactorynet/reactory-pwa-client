import useGraph, { ReactorInitSessionInput, ReactorSendMessageInput } from '../useGraph';

// Minimal mock for Reactory SDK
const mockReactory = () => {
  const calls: any[] = [];
  const mkResp = (data: any) => Promise.resolve({ data });
  return {
    graphqlMutation: jest.fn((doc: any, vars: any) => {
      calls.push({ type: 'mutation', doc, vars });
      if (String(doc).includes('ReactorStartChatSession')) {
        return mkResp({ ReactorStartChatSession: { __typename: 'ReactorChatState', id: 'sess-1', macros: [], tools: [] } });
      }
      if (String(doc).includes('ReactorSendMessage')) {
        return mkResp({ ReactorSendMessage: { __typename: 'ReactorChatMessage', sessionId: 'sess-1', id: 'm1', role: 'assistant', content: 'ok', timestamp: new Date().toISOString() } });
      }
      if (String(doc).includes('ReactorSetChatToolApprovalMode')) {
        return mkResp({ ReactorSetChatToolApprovalMode: { id: 'sess-1', toolApprovalMode: 'auto' } });
      }
      if (String(doc).includes('ReactorAttachUserFileToSession')) {
        return mkResp({
          ReactorAttachUserFileToSession: {
            __typename: 'ReactorAttachFileResponse',
            success: true,
            sessionId: 'sess-1',
            fileId: 'file-1',
            path: '/a/b.txt',
          },
        });
      }
      if (String(doc).includes('ReactorDetachUserFileFromSession')) {
        return mkResp({
          ReactorDetachUserFileFromSession: {
            __typename: 'ReactorDetachFileResponse',
            success: true,
            sessionId: 'sess-1',
            fileId: 'file-1',
            path: '/a/b.txt',
          },
        });
      }
      if (String(doc).includes('ReactorPinFolderToSession')) {
        return mkResp({
          ReactorPinFolderToSession: {
            __typename: 'ReactorPinFolderResponse',
            success: true,
            sessionId: 'sess-1',
            path: '/docs',
          },
        });
      }
      if (String(doc).includes('ReactorUnpinFolderFromSession')) {
        return mkResp({
          ReactorUnpinFolderFromSession: {
            __typename: 'ReactorPinFolderResponse',
            success: true,
            sessionId: 'sess-1',
            path: '/docs',
          },
        });
      }
      if (String(doc).includes('ReactorAttachFile')) {
        return mkResp({ ReactorAttachFile: { __typename: 'ReactorChatMessage', sessionId: 'sess-1', id: 'm2', role: 'assistant', content: 'file', timestamp: new Date().toISOString() } });
      }
      if (String(doc).includes('ReactorAskQuestionAudio')) {
        return mkResp({ ReactorAskQuestionAudio: { __typename: 'ReactorChatMessage', sessionId: 'sess-1', id: 'm3', role: 'assistant', content: 'audio', timestamp: new Date().toISOString() } });
      }
      if (String(doc).includes('ReactorDeleteChatSession')) {
        return mkResp({ ReactorDeleteChatSession: true });
      }
      if (String(doc).includes('ReactorExecuteMacro')) {
        return mkResp({ ReactorExecuteMacro: { __typename: 'ReactorChatMessage', sessionId: 'sess-1', id: 'mx', role: 'assistant', content: 'macro', timestamp: new Date().toISOString() } });
      }
      if (String(doc).includes('ReactorExecuteTool')) {
        return mkResp({ ReactorExecuteTool: { __typename: 'ReactorChatMessage', sessionId: 'sess-1', id: 'tx', role: 'assistant', content: 'tool', timestamp: new Date().toISOString() } });
      }
      if (String(doc).includes('ReactorStartVoiceSession')) {
        return mkResp({ ReactorStartVoiceSession: { __typename: 'ReactorVoiceSession', chatSessionId: 'sess-1', personaId: 'p1', ttsEnabled: true, sttEnabled: true, voice: 'af_heart', sttLanguage: 'en', ttsStreamUrl: null, sttStreamUrl: null, created: new Date().toISOString() } });
      }
      if (String(doc).includes('ReactorEndVoiceSession')) {
        return mkResp({ ReactorEndVoiceSession: true });
      }
      if (String(doc).includes('ReactorSendVoiceMessage')) {
        return mkResp({ ReactorSendVoiceMessage: { __typename: 'ReactorVoiceChatMessage', sessionId: 'sess-1', content: 'Hello!', role: 'assistant', audioBase64: 'AAAA', audioFormat: 'wav', audioDuration: 1.5, timestamp: new Date().toISOString() } });
      }
      return mkResp({});
    }),
    graphqlQuery: jest.fn((doc: any, vars: any) => {
      calls.push({ type: 'query', doc, vars });
      if (String(doc).includes('ReactorConversation')) {
        return Promise.resolve({ data: { ReactorConversation: { __typename: 'ReactorChatState', id: 'sess-1', history: [], tools: [], macros: [], vars: {} } } });
      }
      if (String(doc).includes('ReactorConversations')) {
        return Promise.resolve({ data: { ReactorConversations: [{ id: 'sess-1', personaId: 'p1', created: new Date().toISOString(), history: [], vars: {} }] } });
      }
      return Promise.resolve({ data: {} });
    }),
    log: jest.fn(),
    debug: jest.fn(),
    error: jest.fn(),
  } as any;
};

describe('useGraph', () => {
  it('starts a chat session', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const result = await graph.startChatSession({ personaId: 'p1' } as ReactorInitSessionInput);
    expect(result.__typename).toBe('ReactorChatState');
    // @ts-ignore
    expect(result.id).toBe('sess-1');
  });

  it('sends a message', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const resp = await graph.sendMessage({ personaId: 'p1', chatSessionId: 'sess-1', message: 'hi' } as ReactorSendMessageInput);
    expect(resp.__typename).toBe('ReactorChatMessage');
  });

  it('sets tool approval mode', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const resp = await graph.setChatToolApprovalMode('sess-1', 'auto' as any);
    expect(resp.toolApprovalMode).toBe('auto');
  });

  it('attaches file and sends audio', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const fileResp = await graph.attachFile(new File([], 'x.txt'), 'sess-1');
    expect(fileResp.__typename).toBe('ReactorChatMessage');
    const audioResp = await graph.askQuestionAudio(new Blob([]), 'sess-1');
    expect(audioResp.__typename).toBe('ReactorChatMessage');
  });

  it('lists and gets conversations', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const list = await graph.listConversations({});
    expect(Array.isArray(list)).toBe(true);
    const conv = await graph.getConversation('sess-1');
    // @ts-ignore
    expect(conv.__typename).toBe('ReactorChatState');
  });

  it('deletes a session', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const ok = await graph.deleteChatSession('sess-1');
    expect(ok).toBe(true);
  });

  it('starts a voice session', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const result = await graph.startVoiceSession({ personaId: 'p1' });
    expect(result.__typename).toBe('ReactorVoiceSession');
    if (result.__typename === 'ReactorVoiceSession') {
      expect(result.chatSessionId).toBe('sess-1');
      expect(result.ttsEnabled).toBe(true);
      expect(result.sttEnabled).toBe(true);
      expect(result.voice).toBe('af_heart');
    }
  });

  it('ends a voice session', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const ok = await graph.endVoiceSession('sess-1');
    expect(ok).toBe(true);
  });

  it('sends a voice message', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const result = await graph.sendVoiceMessage(new Blob([]), {
      chatSessionId: 'sess-1',
      personaId: 'p1',
      synthesizeResponse: true,
    });
    expect(result.__typename).toBe('ReactorVoiceChatMessage');
    if (result.__typename === 'ReactorVoiceChatMessage') {
      expect(result.content).toBe('Hello!');
      expect(result.audioBase64).toBe('AAAA');
      expect(result.audioFormat).toBe('wav');
    }
  });

  it('pins and unpins user file and folders on session', async () => {
    const reactory = mockReactory();
    const graph = useGraph({ reactory });
    const attach = await graph.attachUserFileToSession({
      sessionId: 'sess-1',
      fileId: 'fid',
      path: '/p/x',
      referenceOnly: true,
    });
    expect(attach.__typename).toBe('ReactorAttachFileResponse');
    const detach = await graph.detachUserFileFromSession({
      sessionId: 'sess-1',
      fileId: 'fid',
      path: '/p/x',
      delete: false,
    });
    expect(detach.__typename).toBe('ReactorDetachFileResponse');
    const pinFolder = await graph.pinFolderToSession({
      sessionId: 'sess-1',
      path: '/d',
      name: 'd',
    });
    expect(pinFolder.__typename).toBe('ReactorPinFolderResponse');
    const unpinFolder = await graph.unpinFolderFromSession({
      sessionId: 'sess-1',
      path: '/d',
      name: 'd',
    });
    expect(unpinFolder.__typename).toBe('ReactorPinFolderResponse');
  });
});


describe('active language request propagation', () => {
  it('reads current selection for each user send and session init, not a stale closure', async () => {
    let language = 'es';
    const reactory: any = { ...mockReactory(), getLanguage: () => language };
    const graph = useGraph({ reactory });
    await graph.startChatSession({ personaId: 'p1' });
    expect(reactory.graphqlMutation.mock.calls[0][1].initSession.language).toBe('es');
    language = 'fr';
    await graph.sendMessage({ personaId: 'p1', message: 'hello' });
    expect(reactory.graphqlMutation.mock.calls[1][1].message.language).toBe('fr');
    await graph.sendMessage({ personaId: 'p1', message: 'tool result', role: 'tool', continueAfterTools: true });
    expect(reactory.graphqlMutation.mock.calls[2][1].message).not.toHaveProperty('language');
  });
  it('retains structured explicit preference and explicit language for integrations', async () => {
    const reactory: any = { ...mockReactory(), getLanguage: () => 'es' };
    const graph = useGraph({ reactory });
    await graph.sendMessage({ personaId: 'p1', message: 'hello', language: 'de', languagePreference: { language: 'fr', scope: 'conversation' } });
    expect(reactory.graphqlMutation.mock.calls[0][1].message).toMatchObject({ language: 'de', languagePreference: { language: 'fr', scope: 'conversation' } });
  });
});

describe('confirmed model persistence contract', () => {
  it.each([null, { __typename: 'ReactorErrorResponse', message: 'Denied' }, { __typename: 'ReactorErrorResponse' }, { __typename: 'ReactorChatState', id: 'other' }])('rejects %j', async value => {
    const sdk = mockReactory();
    sdk.graphqlMutation.mockResolvedValueOnce({ data: { ReactorSetChatModelProvider: value } });
    const graph = useGraph({ reactory: sdk as any });
    await expect(graph.setChatModelProvider('s', 'm', 'p')).rejects.toThrow(/Denied|not saved|did not confirm/);
  });
  it('returns the confirmed pair and token limit', async () => {
    const sdk = mockReactory();
    const value = { __typename: 'ReactorChatState', id: 's', modelId: 'm', providerId: 'p', maxTokens: 4096 };
    sdk.graphqlMutation.mockResolvedValueOnce({ data: { ReactorSetChatModelProvider: value } });
    await expect(useGraph({ reactory: sdk as any }).setChatModelProvider('s', 'm', 'p')).resolves.toEqual(value);
    expect(sdk.graphqlMutation.mock.calls[0][1]).toEqual({ chatSessionId: 's', modelId: 'm', providerId: 'p' });
  });
});
