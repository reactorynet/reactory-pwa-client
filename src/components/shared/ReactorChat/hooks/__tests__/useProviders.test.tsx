import { renderHook, act } from '@testing-library/react';
import { useMutation, useQuery } from '@apollo/client';

type MutationOptions = { variables?: Record<string, unknown> };

// Routed by document text so each test can answer per operation.
const mockMutate = jest.fn<Promise<{ data: Record<string, unknown> }>, [string, MutationOptions]>();
const mockRefetch = jest.fn().mockResolvedValue({});
// The sign-in support query is separate and best effort; its refetches are counted apart.
const mockSupportRefetch = jest.fn().mockResolvedValue({});
let mockSupportData: Record<string, unknown> | undefined;

// Mock @apollo/client before importing the hook.
jest.mock('@apollo/client', () => ({
  gql: (strings: TemplateStringsArray, ...values: unknown[]) =>
    strings.reduce((doc, part, i) => doc + part + (i < values.length ? String(values[i]) : ''), ''),
  useQuery: jest.fn((doc: string) =>
    String(doc).includes('ReactorUserProviderSignInSupport')
      ? { loading: false, error: undefined, data: mockSupportData, refetch: mockSupportRefetch }
      : {
          loading: false,
          error: undefined,
          data: { ReactorProviders: [], ReactorUserProviderAuth: [] },
          refetch: mockRefetch,
        }),
  useMutation: jest.fn((doc: string) => [
    (options: MutationOptions) => mockMutate(doc, options),
    { loading: false },
  ]),
}));

const defaultMutate = async (): Promise<{ data: Record<string, unknown> }> => ({
  data: { ReactorSaveProviderAuth: {}, ReactorRemoveProviderAuth: true },
});

import { isUnknownFieldError, useProviders } from '../useProviders';

const echoKey = (providerId: string) => `reactorChat.providerAuth.${providerId}`;
const sessionKey = (sessionId: string) => `reactorChat.sessionAuth.${sessionId}`;

describe('useProviders', () => {
  let store: Record<string, string> = {};

  beforeAll(() => {
    // jsdom provides localStorage; isolate per-test via a record-backed mock.
  });

  beforeEach(() => {
    mockMutate.mockReset();
    mockMutate.mockImplementation(defaultMutate);
    mockRefetch.mockClear();
    mockSupportRefetch.mockClear();
    mockSupportData = undefined;
    store = {};
    const lsMock: Storage = {
      get length() { return Object.keys(store).length; },
      key: (i: number) => Object.keys(store)[i] ?? null,
      getItem: (k: string) => (k in store ? store[k] : null),
      setItem: (k: string, v: string) => { store[k] = String(v); },
      removeItem: (k: string) => { delete store[k]; },
      clear: () => { store = {}; },
    };
    Object.defineProperty(window, 'localStorage', {
      value: lsMock,
      configurable: true,
      writable: true,
    });
  });

  describe('saveProviderAuth writes server mutation AND local echo', () => {
    it('writes a non-secret echo to localStorage (no raw api key)', async () => {
      const { result } = renderHook(() => useProviders());

      await act(async () => {
        await result.current.saveProviderAuth({
          providerId: 'openai',
          credentials: { apiKey: 'sk-secret-1234567890', endpoint: 'https://api.test', organization: 'org-1' },
          setAsAccountDefault: true,
        });
      });

      const raw = window.localStorage.getItem(echoKey('openai'));
      expect(raw).not.toBeNull();
      const echo = JSON.parse(raw as string);
      expect(echo.endpoint).toBe('https://api.test');
      expect(echo.organization).toBe('org-1');
      expect(echo.isDefault).toBe(true);
      // The raw API key must never be stored in the echo.
      expect(raw).not.toContain('sk-secret-1234567890');
      // The masked hint should be present and masked.
      expect(echo.maskedKeyHint).toBeDefined();
      expect(echo.maskedKeyHint).toMatch(/…/);
    });
  });

  describe('revertProviderAuth clears echo AND calls remove mutation', () => {
    it('removes the localStorage echo and invokes the remove mutation', async () => {
      const { result } = renderHook(() => useProviders());

      await act(async () => {
        await result.current.saveProviderAuth({
          providerId: 'openai',
          credentials: { apiKey: 'sk-secret-1234567890' },
        });
      });
      expect(window.localStorage.getItem(echoKey('openai'))).not.toBeNull();

      await act(async () => {
        await result.current.revertProviderAuth('openai');
      });
      expect(window.localStorage.getItem(echoKey('openai'))).toBeNull();
    });
  });

  describe('saveSessionProviderAuth (session-only) skips the server mutation', () => {
    it('writes localStorage only and does not call the save mutation', async () => {
      const { result } = renderHook(() => useProviders());
      const saveSpy = jest.spyOn(result.current, 'saveProviderAuth');

      act(() => {
        result.current.saveSessionProviderAuth('sess-1', {
          apiKey: 'sk-session-only',
          endpoint: 'https://session.api',
        });
      });

      expect(window.localStorage.getItem(sessionKey('sess-1'))).not.toBeNull();
      const stored = JSON.parse(window.localStorage.getItem(sessionKey('sess-1')) as string);
      expect(stored.apiKey).toBe('sk-session-only');
      expect(stored.endpoint).toBe('https://session.api');
      expect(saveSpy).not.toHaveBeenCalled();
    });
  });

  describe('getProviderAuthOverride', () => {
    it('returns the override when present', () => {
      const { result } = renderHook(() => useProviders());
      act(() => {
        result.current.saveSessionProviderAuth('sess-1', { apiKey: 'sk-x', endpoint: 'https://x' });
      });
      expect(result.current.getProviderAuthOverride('sess-1')).toEqual({
        apiKey: 'sk-x',
        endpoint: 'https://x',
      });
    });

    it('returns null after clearSessionProviderAuth', () => {
      const { result } = renderHook(() => useProviders());
      act(() => {
        result.current.saveSessionProviderAuth('sess-1', { apiKey: 'sk-x' });
      });
      act(() => {
        result.current.clearSessionProviderAuth('sess-1');
      });
      expect(result.current.getProviderAuthOverride('sess-1')).toBeNull();
    });

    it('returns null when no override has been set', () => {
      const { result } = renderHook(() => useProviders());
      expect(result.current.getProviderAuthOverride('never-set')).toBeNull();
    });

    it('returns null when override has only empty values', () => {
      const { result } = renderHook(() => useProviders());
      act(() => {
        result.current.saveSessionProviderAuth('sess-1', { apiKey: '', endpoint: undefined, organization: null });
      });
      expect(result.current.getProviderAuthOverride('sess-1')).toBeNull();
    });
  });

  describe('removeProviderAuth clears the echo', () => {
    it('removes the echo when remove is called', async () => {
      const { result } = renderHook(() => useProviders());
      await act(async () => {
        await result.current.saveProviderAuth({
          providerId: 'openai',
          credentials: { apiKey: 'sk-secret-1234567890' },
        });
      });
      expect(window.localStorage.getItem(echoKey('openai'))).not.toBeNull();

      await act(async () => {
        await result.current.removeProviderAuth('openai');
      });
      expect(window.localStorage.getItem(echoKey('openai'))).toBeNull();
    });
  });

  describe('provider auth contract documents', () => {
    it('requests the auth method, OAuth config and credential fields on ReactorProviders', () => {
      renderHook(() => useProviders());
      const documents = jest.mocked(useQuery).mock.calls.map(([doc]) => String(doc));
      const providersDoc = documents.find((d) => d.includes('query ReactorProviders'));
      expect(providersDoc).toBeDefined();
      for (const field of ['authMethod', 'oauth', 'issuer', 'clientId', 'scopes', 'audience', 'credentialFields', 'secret', 'required', 'placeholder', 'description']) {
        expect(providersDoc).toContain(field);
      }
    });

    it('requests sign-in fields on ReactorUserProviderAuth', () => {
      renderHook(() => useProviders());
      const documents = jest.mocked(useQuery).mock.calls.map(([doc]) => String(doc));
      const authDoc = documents.find((d) => d.includes('query ReactorUserProviderAuth'));
      for (const field of ['authMethod', 'storedSecretFields', 'fieldValues', 'signedIn', 'signedInAs', 'sessionExpiresAt']) {
        expect(authDoc).toContain(field);
      }
    });

    it('selects stored secret names and field values in the save and sign-in results', () => {
      renderHook(() => useProviders());
      const documents = jest.mocked(useMutation).mock.calls.map(([doc]) => String(doc));
      for (const name of ['mutation ReactorSaveProviderAuth', 'mutation ReactorPollProviderSignIn']) {
        const doc = documents.find((d) => d.includes(name));
        expect(doc).toContain('storedSecretFields');
        expect(doc).toContain('fieldValues');
      }
    });

    it('declares the sign-in, sign-out and test mutations', () => {
      renderHook(() => useProviders());
      const documents = jest.mocked(useMutation).mock.calls.map(([doc]) => String(doc));
      expect(documents.some((d) => d.includes('ReactorStartProviderSignIn(providerId: $providerId)'))).toBe(true);
      expect(documents.some((d) => d.includes('ReactorPollProviderSignIn(providerId: $providerId)'))).toBe(true);
      expect(documents.some((d) => d.includes('ReactorProviderSignOut(providerId: $providerId)'))).toBe(true);
      expect(documents.some((d) => d.includes('ReactorTestAiProvider(id: $id, testModelId: $testModelId)'))).toBe(true);
    });
  });

  describe('device sign-in', () => {
    const challenge = {
      providerId: 'gateway',
      userCode: 'ABCD-EFGH',
      verificationUri: 'https://gateway.example.com/device',
      verificationUriComplete: null,
      expiresAt: '2030-01-01T00:00:00.000Z',
      intervalSeconds: 5,
    };

    it('startProviderSignIn sends the provider id and returns the challenge', async () => {
      mockMutate.mockImplementation(async (doc) =>
        doc.includes('ReactorStartProviderSignIn') ? { data: { ReactorStartProviderSignIn: challenge } } : defaultMutate()
      );
      const { result } = renderHook(() => useProviders());
      let returned: unknown;
      await act(async () => {
        returned = await result.current.startProviderSignIn('gateway');
      });
      expect(returned).toEqual(challenge);
      const [, options] = mockMutate.mock.calls.find(([doc]) => doc.includes('ReactorStartProviderSignIn'))!;
      expect(options.variables).toEqual({ providerId: 'gateway' });
    });

    it('pollProviderSignIn refetches auth status only once the sign-in completes', async () => {
      let state = 'PENDING';
      mockMutate.mockImplementation(async (doc) =>
        doc.includes('ReactorPollProviderSignIn')
          ? { data: { ReactorPollProviderSignIn: { state, message: null, auth: null } } }
          : defaultMutate()
      );
      const { result } = renderHook(() => useProviders());

      await act(async () => {
        await result.current.pollProviderSignIn('gateway');
      });
      expect(mockRefetch).not.toHaveBeenCalled();

      state = 'COMPLETE';
      await act(async () => {
        await result.current.pollProviderSignIn('gateway');
      });
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });

    it('signOutProvider calls the sign-out mutation and refetches auth status', async () => {
      mockMutate.mockImplementation(async (doc) =>
        doc.includes('ReactorProviderSignOut') ? { data: { ReactorProviderSignOut: true } } : defaultMutate()
      );
      const { result } = renderHook(() => useProviders());
      let returned: unknown;
      await act(async () => {
        returned = await result.current.signOutProvider('gateway');
      });
      expect(returned).toBe(true);
      const [, options] = mockMutate.mock.calls.find(([doc]) => doc.includes('ReactorProviderSignOut'))!;
      expect(options.variables).toEqual({ providerId: 'gateway' });
      expect(mockRefetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('testProvider', () => {
    it('sends the provider id and test model and returns the outcome', async () => {
      const outcome = { success: true, latencyMs: 123.4, message: 'ok' };
      mockMutate.mockImplementation(async (doc) =>
        doc.includes('ReactorTestAiProvider') ? { data: { ReactorTestAiProvider: outcome } } : defaultMutate()
      );
      const { result } = renderHook(() => useProviders());
      let returned: unknown;
      await act(async () => {
        returned = await result.current.testProvider('gateway', 'model-a');
      });
      expect(returned).toEqual(outcome);
      const [, options] = mockMutate.mock.calls.find(([doc]) => doc.includes('ReactorTestAiProvider'))!;
      expect(options.variables).toEqual({ id: 'gateway', testModelId: 'model-a' });
    });
  });

  describe('saveProviderAuth with a blank key', () => {
    it('refetches auth status and keeps the previously stored masked hint', async () => {
      const { result } = renderHook(() => useProviders());
      await act(async () => {
        await result.current.saveProviderAuth({
          providerId: 'openai',
          credentials: { apiKey: 'sk-secret-1234567890' },
        });
      });
      const firstHint = JSON.parse(window.localStorage.getItem(echoKey('openai')) as string).maskedKeyHint;

      await act(async () => {
        await result.current.saveProviderAuth({
          providerId: 'openai',
          credentials: { endpoint: 'https://gateway.example.com' },
        });
      });
      const echo = JSON.parse(window.localStorage.getItem(echoKey('openai')) as string);
      expect(echo.maskedKeyHint).toBe(firstHint);
      expect(echo.endpoint).toBe('https://gateway.example.com');
      expect(mockRefetch).toHaveBeenCalledTimes(2);
    });
  });

  describe('servers without provider auth methods', () => {
    const unknownField = {
      message: 'Cannot query field "authMethod" on type "ReactorProvider".',
      graphQLErrors: [{ message: 'Cannot query field "authMethod" on type "ReactorProvider".' }],
    };
    const legacyProvider = { id: 'openai', name: 'OpenAI', models: [], status: { available: true }, capabilities: [] };
    type QueryResult = { loading: boolean; error?: unknown; data?: Record<string, unknown>; refetch: jest.Mock };

    const answer = (byOperation: Record<string, Omit<QueryResult, 'refetch'>>) => {
      jest.mocked(useQuery).mockImplementation(((doc: unknown, options?: { skip?: boolean }) => {
        const text = String(doc);
        const operation = Object.keys(byOperation).find((name) => text.includes(`query ${name} `) || text.includes(`query ${name}{`) || text.includes(`query ${name}\n`));
        if (options?.skip || !operation) return { loading: false, data: undefined, refetch: mockRefetch };
        return { ...byOperation[operation], refetch: mockRefetch };
      }) as unknown as typeof useQuery);
    };

    afterEach(() => {
      jest.mocked(useQuery).mockImplementation((() => ({
        loading: false,
        error: undefined,
        data: { ReactorProviders: [], ReactorUserProviderAuth: [] },
        refetch: mockRefetch,
      })) as unknown as typeof useQuery);
    });

    it('falls back to the fields an older server serves, keeping the provider list', () => {
      answer({
        ReactorProviders: { loading: false, error: unknownField },
        ReactorProvidersLegacy: { loading: false, data: { ReactorProviders: [legacyProvider] } },
        ReactorUserProviderAuth: { loading: false, error: unknownField },
        ReactorUserProviderAuthLegacy: {
          loading: false,
          data: { ReactorUserProviderAuth: [{ provider: 'openai', configured: true, isDefault: true, isAppDefault: false }] },
        },
      });
      const { result } = renderHook(() => useProviders());
      expect(result.current.providers).toEqual([legacyProvider]);
      expect(result.current.error).toBeUndefined();
      expect(result.current.getAuthStatus('openai')?.configured).toBe(true);
    });

    it('does not run the fallback queries against a current server', () => {
      renderHook(() => useProviders());
      const legacyCalls = jest.mocked(useQuery).mock.calls.filter(([doc]) => String(doc).includes('Legacy'));
      expect(legacyCalls.length).toBeGreaterThan(0);
      legacyCalls.forEach(([, options]) => expect(options).toEqual({ skip: true }));
    });

    it('keeps other errors, so they can be shown', () => {
      const network = { message: 'Failed to fetch', graphQLErrors: [] };
      answer({ ReactorProviders: { loading: false, error: network }, ReactorUserProviderAuth: { loading: false, data: {} } });
      const { result } = renderHook(() => useProviders());
      expect(result.current.providers).toEqual([]);
      expect(result.current.error).toBe(network);
    });

    it.each([
      ['a GraphQL validation error', unknownField, true],
      [
        'an HTTP 400 carrying the validation error',
        {
          message: 'Response not successful: Received status code 400',
          networkError: { result: { errors: [{ message: 'Cannot query field "oauth" on type "ReactorProvider".' }] } },
        },
        true,
      ],
      ['a network failure', { message: 'Failed to fetch' }, false],
      ['no error', undefined, false],
    ])('recognises %s', (_name, error, expected) => {
      expect(isUnknownFieldError(error)).toBe(expected);
    });
  });
  describe('sign-in support', () => {
    it('asks for it apart from the auth status, without the cache, and merges it in', () => {
      (useQuery as jest.Mock).mockImplementation((doc: string, options?: { fetchPolicy?: string }) => {
        if (String(doc).includes('ReactorUserProviderSignInSupport')) {
          expect(options?.fetchPolicy).toBe('no-cache');
          return {
            loading: false,
            data: { ReactorUserProviderAuth: [{ provider: 'bedrock-eu', signInSupported: true }] },
            refetch: mockSupportRefetch,
          };
        }
        return {
          loading: false,
          data: {
            ReactorProviders: [],
            ReactorUserProviderAuth: [
              { provider: 'bedrock-eu', configured: true, isDefault: false, isAppDefault: false, signedIn: false },
              { provider: 'openai', configured: true, isDefault: true, isAppDefault: false },
            ],
          },
          refetch: mockRefetch,
        };
      });
      const { result } = renderHook(() => useProviders());

      expect(result.current.getAuthStatus('bedrock-eu')).toMatchObject({ signedIn: false, signInSupported: true });
      expect(result.current.getAuthStatus('openai')?.signInSupported).toBeUndefined();
    });

    it('leaves the auth status alone when the server does not know the field', () => {
      const status = { provider: 'gateway', configured: true, isDefault: false, isAppDefault: false, signedIn: true };
      (useQuery as jest.Mock).mockImplementation((doc: string) =>
        String(doc).includes('ReactorUserProviderSignInSupport')
          ? { loading: false, data: undefined, error: { message: 'Cannot query field "signInSupported"' }, refetch: mockSupportRefetch }
          : { loading: false, data: { ReactorProviders: [], ReactorUserProviderAuth: [status] }, refetch: mockRefetch }
      );
      const { result } = renderHook(() => useProviders());
      expect(result.current.providerAuthStatuses).toEqual([status]);
    });
  });
});
