import { gql, useQuery, useMutation } from '@apollo/client';

// Fields every server version serves.
const PROVIDER_FIELDS = `
      id
      name
      endpointUrl
      apiVersion
      models {
        id
        providerId
        name
        version
        capabilities
        contextLength
        costPerToken
        inputCostPerToken
        outputCostPerToken
        inputCostPerTokenUsdCents
        outputCostPerTokenUsdCents
        rpm
        itpm
        otpm
        maxParallelRequests
        supportsStreaming
        supportedTools
        supportedMediaTypes
        sampling {
          temperature
          topP
          topK
        }
        thinking {
          mode
          effort
          display
        }
      }
      defaultModel
      status {
        available
        lastChecked
        uptime
        responseTime
        errorRate
        quotaRemaining
      }
      capabilities
      rateLimits {
        requestsPerMinute
        tokensPerMinute
        concurrentRequests
      }
      credentialRequirements
      authComponentFqn
`;

// Fields added with provider auth methods; a server without them rejects the whole query.
const PROVIDER_AUTH_METHOD_FIELDS = `
      authMethod
      oauth {
        issuer
        clientId
        scopes
        audience
      }
      credentialFields {
        name
        label
        secret
        required
        placeholder
        description
      }
`;

const AUTH_STATUS_FIELDS = `
      provider
      configured
      isDefault
      isAppDefault
      source
      endpoint
      organization
      maskedKeyHint
`;

const AUTH_STATUS_SIGN_IN_FIELDS = `
      authMethod
      storedSecretFields
      fieldValues
      signedIn
      signedInAs
      sessionExpiresAt
`;

const THINKING_PROVIDER_FIELDS = PROVIDER_FIELDS.replace('thinking {', `thinking {
  supported canDisable control levels budgetMin budgetMax budgetStep supportsAutoBudget defaultEnabled defaultBudget`);

const GET_PROVIDERS = gql`
  query ReactorProviders {
    ReactorProviders {
      ${THINKING_PROVIDER_FIELDS}
      ${PROVIDER_AUTH_METHOD_FIELDS}
    }
  }
`;

const GET_PROVIDERS_LEGACY = gql`
  query ReactorProvidersLegacy {
    ReactorProviders {
      ${PROVIDER_FIELDS}
    }
  }
`;

const GET_USER_PROVIDER_AUTH = gql`
  query ReactorUserProviderAuth {
    ReactorUserProviderAuth {
      ${AUTH_STATUS_FIELDS}
      ${AUTH_STATUS_SIGN_IN_FIELDS}
    }
  }
`;

/**
 * Which providers can start a sign-in from Reactory (OAuth device providers, and AWS
 * providers whose profile uses AWS SSO). Asked separately so a server that predates the
 * field fails only this query, not the auth status query and its sign-in fields.
 */
const GET_USER_PROVIDER_SIGN_IN_SUPPORT = gql`
  query ReactorUserProviderSignInSupport {
    ReactorUserProviderAuth {
      provider
      signInSupported
    }
  }
`;

const GET_USER_PROVIDER_AUTH_LEGACY = gql`
  query ReactorUserProviderAuthLegacy {
    ReactorUserProviderAuth {
      ${AUTH_STATUS_FIELDS}
    }
  }
`;

interface QueryErrorLike {
  message?: string;
  graphQLErrors?: ReadonlyArray<{ message?: string }>;
  networkError?: unknown;
}

/**
 * True when the server rejected the query because it does not know a selected
 * field, i.e. it predates provider auth methods. Validation errors arrive
 * either as GraphQL errors or inside an HTTP 400 network error.
 */
export const isUnknownFieldError = (error: QueryErrorLike | undefined | null): boolean => {
  if (!error) return false;
  const messages: string[] = [];
  error.graphQLErrors?.forEach((e) => messages.push(e?.message || ''));
  const network = error.networkError;
  const result = network && typeof network === 'object' ? (network as { result?: unknown }).result : undefined;
  if (result && typeof result === 'object' && Array.isArray((result as { errors?: unknown }).errors)) {
    ((result as { errors: Array<{ message?: string }> }).errors).forEach((e) => messages.push(e?.message || ''));
  }
  messages.push(error.message || '');
  return messages.some((m) => /Cannot query field/i.test(m));
};

const SAVE_PROVIDER_AUTH = gql`
  mutation ReactorSaveProviderAuth($input: ReactorSaveProviderAuthInput!) {
    ReactorSaveProviderAuth(input: $input) {
      provider
      configured
      isDefault
      isAppDefault
      source
      endpoint
      organization
      maskedKeyHint
      authMethod
      storedSecretFields
      fieldValues
      signedIn
      signedInAs
      sessionExpiresAt
    }
  }
`;

const REMOVE_PROVIDER_AUTH = gql`
  mutation ReactorRemoveProviderAuth($input: ReactorRemoveProviderAuthInput!) {
    ReactorRemoveProviderAuth(input: $input)
  }
`;

const START_PROVIDER_SIGN_IN = gql`
  mutation ReactorStartProviderSignIn($providerId: String!) {
    ReactorStartProviderSignIn(providerId: $providerId) {
      providerId
      userCode
      verificationUri
      verificationUriComplete
      expiresAt
      intervalSeconds
    }
  }
`;

const POLL_PROVIDER_SIGN_IN = gql`
  mutation ReactorPollProviderSignIn($providerId: String!) {
    ReactorPollProviderSignIn(providerId: $providerId) {
      state
      message
      auth {
        provider
        configured
        isDefault
        isAppDefault
        source
        endpoint
        organization
        maskedKeyHint
        authMethod
        storedSecretFields
        fieldValues
        signedIn
        signedInAs
        sessionExpiresAt
      }
    }
  }
`;

const PROVIDER_SIGN_OUT = gql`
  mutation ReactorProviderSignOut($providerId: String!) {
    ReactorProviderSignOut(providerId: $providerId)
  }
`;

const TEST_AI_PROVIDER = gql`
  mutation ReactorTestAiProvider($id: String!, $testModelId: String) {
    ReactorTestAiProvider(id: $id, testModelId: $testModelId) {
      success
      latencyMs
      message
    }
  }
`;

export interface ModelSamplingSupport {
  temperature?: boolean;
  topP?: boolean;
  topK?: boolean;
}

export interface ModelThinkingSupport {
  supported?: boolean;
  canDisable?: boolean;
  control?: 'levels' | 'budget' | 'toggle' | 'none';
  levels?: string[];
  budgetMin?: number;
  budgetMax?: number;
  budgetStep?: number;
  supportsAutoBudget?: boolean;
  defaultEnabled?: boolean;
  defaultBudget?: number;
  mode?: string;
  effort?: string;
  display?: string;
}

export interface ProviderModel {
  id: string;
  providerId: string;
  name: string;
  version?: string;
  capabilities: string[];
  contextLength?: number;
  costPerToken?: number;
  inputCostPerToken?: number;
  outputCostPerToken?: number;
  inputCostPerTokenUsdCents?: number;
  outputCostPerTokenUsdCents?: number;
  rpm?: number;
  itpm?: number;
  otpm?: number;
  maxParallelRequests?: number;
  supportsStreaming?: boolean;
  supportedTools?: string[];
  supportedMediaTypes?: string[];
  sampling?: ModelSamplingSupport;
  thinking?: ModelThinkingSupport;
}

export interface ProviderStatus {
  available: boolean;
  lastChecked?: Date;
  uptime?: number;
  responseTime?: number;
  errorRate?: number;
  quotaRemaining?: number;
}

export interface ProviderRateLimits {
  requestsPerMinute?: number;
  tokensPerMinute?: number;
  concurrentRequests?: number;
}

export type ProviderAuthMethod = 'API_KEY' | 'OAUTH_DEVICE' | 'NONE' | 'AWS_SIGV4';

export interface ProviderOAuthConfig {
  issuer: string;
  clientId: string;
  scopes: string[];
  audience?: string | null;
}

export interface ProviderCredentialField {
  name: string;
  label: string;
  secret: boolean;
  required: boolean;
  placeholder?: string | null;
  description?: string | null;
}

export interface Provider {
  id: string;
  name: string;
  endpointUrl?: string;
  apiVersion?: string;
  models: ProviderModel[];
  defaultModel?: string;
  status: ProviderStatus;
  capabilities: string[];
  rateLimits?: ProviderRateLimits;
  credentialRequirements?: string[];
  authComponentFqn?: string;
  authMethod?: ProviderAuthMethod;
  oauth?: ProviderOAuthConfig | null;
  credentialFields?: ProviderCredentialField[];
}

export interface ProviderAuthStatus {
  provider: string;
  configured: boolean;
  isDefault: boolean;
  isAppDefault: boolean;
  source?: string;
  endpoint?: string;
  organization?: string;
  maskedKeyHint?: string;
  authMethod?: ProviderAuthMethod;
  /** Names of secret credential fields that have a stored value. */
  storedSecretFields?: string[];
  /** Stored non-secret credential values by field name; never secrets. */
  fieldValues?: Record<string, unknown> | null;
  signedIn?: boolean;
  signedInAs?: string | null;
  sessionExpiresAt?: string | null;
  /**
   * A sign-in can be started from Reactory: OAuth device providers, and AWS providers whose
   * profile uses AWS SSO (then `signedIn` says whether the server holds a usable sign-in).
   * Undefined against a server that predates the field.
   */
  signInSupported?: boolean;
}

export interface ProviderSignInChallenge {
  providerId: string;
  userCode: string;
  verificationUri: string;
  verificationUriComplete?: string | null;
  expiresAt: string;
  intervalSeconds: number;
}

export type ProviderSignInState =
  | 'PENDING'
  | 'SLOW_DOWN'
  | 'COMPLETE'
  | 'EXPIRED'
  | 'DENIED'
  | 'ERROR';

export interface ProviderSignInResult {
  state: ProviderSignInState;
  message?: string | null;
  auth?: ProviderAuthStatus | null;
}

export interface ProviderTestResult {
  success: boolean;
  latencyMs: number;
  message: string;
}

export interface SaveProviderAuthInput {
  providerId: string;
  credentials: Record<string, string>;
  setAsAccountDefault?: boolean;
  setAsAppDefault?: boolean;
}

/**
 * Per-session credential override stored in localStorage. Never sent to the
 * server except as a per-request providerAuthOverride on sendMessage.
 */
export interface ProviderAuthOverride {
  apiKey?: string;
  endpoint?: string;
  organization?: string;
  deploymentName?: string;
  apiVersion?: string;
}

/**
 * Non-secret echo persisted client-side so the config dialog can pre-fill
 * endpoint / organization / masked key hint without a server round-trip.
 * The raw API key is NEVER stored here.
 */
interface ProviderAuthEcho {
  providerId: string;
  endpoint?: string;
  organization?: string;
  maskedKeyHint?: string;
  isDefault?: boolean;
  setAsAppDefault?: boolean;
  savedAt?: string;
}

const ECHO_KEY = (providerId: string) => `reactorChat.providerAuth.${providerId}`;
const SESSION_KEY = (chatSessionId: string) => `reactorChat.sessionAuth.${chatSessionId}`;

const safeLocalStorage = (): Storage | null => {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // localStorage unavailable (private mode, sandbox, etc.)
  }
  return null;
};

const readEcho = (providerId: string): ProviderAuthEcho | null => {
  const ls = safeLocalStorage();
  if (!ls) return null;
  try {
    const raw = ls.getItem(ECHO_KEY(providerId));
    if (!raw) return null;
    return JSON.parse(raw) as ProviderAuthEcho;
  } catch {
    return null;
  }
};

const writeEcho = (echo: ProviderAuthEcho): void => {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.setItem(ECHO_KEY(echo.providerId), JSON.stringify(echo));
  } catch {
    // ignore write failures
  }
};

const clearEcho = (providerId: string): void => {
  const ls = safeLocalStorage();
  if (!ls) return;
  try {
    ls.removeItem(ECHO_KEY(providerId));
  } catch {
    // ignore
  }
};

export const useProviders = () => {
  // Against a server without provider auth methods the full queries fail
  // validation; fall back to the fields it does serve so the chat keeps its
  // provider and model list (the new dialog then behaves as API key only).
  const fullProviders = useQuery(GET_PROVIDERS, { fetchPolicy: 'cache-and-network' });
  const providersFallback = isUnknownFieldError(fullProviders.error);
  const legacyProviders = useQuery(GET_PROVIDERS_LEGACY, { skip: !providersFallback });
  const providersQuery = providersFallback ? legacyProviders : fullProviders;
  const { loading, error, data } = providersQuery;
  const refetch = () => providersQuery.refetch();

  const fullAuth = useQuery(GET_USER_PROVIDER_AUTH);
  const authFallback = isUnknownFieldError(fullAuth.error);
  const legacyAuth = useQuery(GET_USER_PROVIDER_AUTH_LEGACY, { skip: !authFallback });
  const authQuery = authFallback ? legacyAuth : fullAuth;
  const { loading: authLoading, data: authData, error: authError } = authQuery;
  // `no-cache`: the auth status entries have no id, so a second query of the same field
  // would replace the first one's entries in the cache instead of merging into them.
  const signInSupport = useQuery(GET_USER_PROVIDER_SIGN_IN_SUPPORT, { fetchPolicy: 'no-cache' });
  const refetchAuth = async () => {
    const result = await authQuery.refetch();
    // Best effort: an older server does not know the field, and nothing depends on it.
    void signInSupport.refetch?.()?.catch?.(() => undefined);
    return result;
  };

  const [saveProviderAuthMutation] = useMutation(SAVE_PROVIDER_AUTH);
  const [removeProviderAuthMutation] = useMutation(REMOVE_PROVIDER_AUTH);
  const [startProviderSignInMutation] = useMutation(START_PROVIDER_SIGN_IN);
  const [pollProviderSignInMutation] = useMutation(POLL_PROVIDER_SIGN_IN);
  const [providerSignOutMutation] = useMutation(PROVIDER_SIGN_OUT);
  const [testAiProviderMutation] = useMutation(TEST_AI_PROVIDER);

  const providers: Provider[] = data?.ReactorProviders || [];
  const signInSupported = new Map<string, boolean>(
    (signInSupport.data?.ReactorUserProviderAuth || []).map(
      (entry: { provider: string; signInSupported?: boolean | null }) => [entry.provider, entry.signInSupported === true]
    )
  );
  const providerAuthStatuses: ProviderAuthStatus[] = (authData?.ReactorUserProviderAuth || []).map(
    (status: ProviderAuthStatus) =>
      signInSupported.has(status.provider) ? { ...status, signInSupported: signInSupported.get(status.provider) } : status
  );

  const getProviderById = (id: string): Provider | undefined =>
    providers.find(provider => provider.id === id);

  const getModelById = (modelId: string): ProviderModel | undefined => {
    for (const provider of providers) {
      const model = provider.models.find(model => model.id === modelId);
      if (model) return model;
    }
    return undefined;
  };

  const getAvailableProviders = (): Provider[] =>
    providers.filter(provider => provider.status.available);

  const getModelsByCapability = (capability: string): ProviderModel[] => {
    const models: ProviderModel[] = [];
    for (const provider of providers) {
      const matchingModels = provider.models.filter(
        model => model.capabilities.includes(capability)
      );
      models.push(...matchingModels);
    }
    return models;
  };

  const getAuthStatus = (providerId: string): ProviderAuthStatus | undefined =>
    providerAuthStatuses.find((s) => s.provider === providerId);

  const saveProviderAuth = async (input: SaveProviderAuthInput) => {
    await saveProviderAuthMutation({ variables: { input } });
    await refetchAuth();
    // Persist non-secret echo so the dialog can pre-fill on reopen.
    writeEcho({
      providerId: input.providerId,
      endpoint: input.credentials.endpoint,
      organization: input.credentials.organization,
      // A blank key keeps the stored one on the server, so keep its hint too.
      maskedKeyHint: input.credentials.apiKey
        ? maskKey(input.credentials.apiKey)
        : readEcho(input.providerId)?.maskedKeyHint,
      isDefault: input.setAsAccountDefault,
      setAsAppDefault: input.setAsAppDefault,
      savedAt: new Date().toISOString(),
    });
  };

  const removeProviderAuth = async (providerId: string) => {
    await removeProviderAuthMutation({
      variables: { input: { providerId } },
    });
    await refetchAuth();
    clearEcho(providerId);
  };

  /**
   * Reverts to defaults: clears the local echo AND removes the server-stored
   * user auth so the provider falls back to app/persona/environment config.
   */
  const revertProviderAuth = async (providerId: string) => {
    clearEcho(providerId);
    await removeProviderAuthMutation({
      variables: { input: { providerId } },
    });
    await refetchAuth();
  };

  const startProviderSignIn = async (providerId: string): Promise<ProviderSignInChallenge> => {
    const result = await startProviderSignInMutation({ variables: { providerId } });
    const challenge: ProviderSignInChallenge | undefined = result?.data?.ReactorStartProviderSignIn;
    if (!challenge) throw new Error('The server did not return a sign-in challenge.');
    return challenge;
  };

  const pollProviderSignIn = async (providerId: string): Promise<ProviderSignInResult> => {
    const result = await pollProviderSignInMutation({ variables: { providerId } });
    const outcome: ProviderSignInResult | undefined = result?.data?.ReactorPollProviderSignIn;
    if (!outcome) throw new Error('The server did not return a sign-in result.');
    if (outcome.state === 'COMPLETE') await refetchAuth();
    return outcome;
  };

  const signOutProvider = async (providerId: string): Promise<boolean> => {
    const result = await providerSignOutMutation({ variables: { providerId } });
    await refetchAuth();
    clearEcho(providerId);
    return result?.data?.ReactorProviderSignOut === true;
  };

  const testProvider = async (
    providerId: string,
    testModelId?: string
  ): Promise<ProviderTestResult> => {
    const result = await testAiProviderMutation({
      variables: { id: providerId, testModelId: testModelId || null },
    });
    const outcome: ProviderTestResult | undefined = result?.data?.ReactorTestAiProvider;
    if (!outcome) throw new Error('The server did not return a test result.');
    return outcome;
  };

  /**
   * Saves credentials that apply only to a specific chat session. These are
   * stored in localStorage (per-browser) and never sent to the server except
   * as a per-request providerAuthOverride on sendMessage.
   */
  const saveSessionProviderAuth = (
    chatSessionId: string,
    credentials: ProviderAuthOverride
  ): void => {
    const ls = safeLocalStorage();
    if (!ls || !chatSessionId) return;
    try {
      ls.setItem(SESSION_KEY(chatSessionId), JSON.stringify(credentials));
    } catch {
      // ignore
    }
  };

  const clearSessionProviderAuth = (chatSessionId: string): void => {
    const ls = safeLocalStorage();
    if (!ls || !chatSessionId) return;
    try {
      ls.removeItem(SESSION_KEY(chatSessionId));
    } catch {
      // ignore
    }
  };

  const getProviderAuthOverride = (chatSessionId: string): ProviderAuthOverride | null => {
    const ls = safeLocalStorage();
    if (!ls || !chatSessionId) return null;
    try {
      const raw = ls.getItem(SESSION_KEY(chatSessionId));
      if (!raw) return null;
      const parsed = JSON.parse(raw) as ProviderAuthOverride;
      if (!parsed || typeof parsed !== 'object') return null;
      // Only return if at least one credential value is present.
      const hasAny = Object.values(parsed).some(
        (v) => v !== undefined && v !== null && v !== ''
      );
      return hasAny ? parsed : null;
    } catch {
      return null;
    }
  };

  return {
    providers,
    loading: loading || authLoading,
    error,
    authError,
    refetch,
    getProviderById,
    getModelById,
    getAvailableProviders,
    getModelsByCapability,
    providerAuthStatuses,
    getAuthStatus,
    saveProviderAuth,
    removeProviderAuth,
    revertProviderAuth,
    saveSessionProviderAuth,
    clearSessionProviderAuth,
    getProviderAuthOverride,
    startProviderSignIn,
    pollProviderSignIn,
    signOutProvider,
    testProvider,
  };
};

/**
 * Masks an API key for safe display, e.g. "sk-abcdef123456" -> "sk-…3456".
 * Returns undefined for empty input.
 */
function maskKey(key: string): string | undefined {
  if (!key || typeof key !== 'string') return undefined;
  if (key.length <= 8) return '••••••••';
  const dashIdx = key.indexOf('-');
  const prefix = dashIdx > 0 ? key.slice(0, dashIdx + 1) : key.slice(0, 3);
  const tail = key.slice(-4);
  return `${prefix}…${tail}`;
}
