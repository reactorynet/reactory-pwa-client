import React, { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Provider,
  ProviderAuthMethod,
  ProviderAuthOverride,
  ProviderAuthStatus,
  ProviderCredentialField,
  ProviderSignInChallenge,
  ProviderSignInResult,
  ProviderTestResult,
  SaveProviderAuthInput,
} from '../hooks/useProviders';
import { useProviderDeviceSignIn } from '../hooks/useProviderDeviceSignIn';
import { SignInChallengeView, safeVerificationUrl, signInFailureText } from './ProviderSignIn';

export { safeVerificationUrl };

export type ProviderAuthScope = 'session' | 'account' | 'app';

/**
 * The role that lets a user keep their own provider key. Without it the dialog offers
 * only "This chat only", and the server refuses an account save (it checks the same role).
 */
export const AI_ALLOW_PROVIDER_USER_KEY_ROLE = 'AI_ALLOW_PROVIDER_USER_KEY';

interface Translator {
  t: (key: string, options?: Record<string, unknown>) => string;
}

export interface ProviderConfigDialogProps {
  open: boolean;
  provider: Provider | null;
  authStatus?: ProviderAuthStatus;
  /** Enables the "This chat only" scope. */
  chatSessionId?: string;
  /** Whether the user already has a default provider other than this one. */
  hasOtherAccountDefault?: boolean;
  onClose: () => void;
  onSave?: (input: SaveProviderAuthInput) => Promise<void>;
  onSaveSession?: (chatSessionId: string, credentials: ProviderAuthOverride) => void;
  onRevert?: (providerId: string) => Promise<void>;
  onSignInStart?: (providerId: string) => Promise<ProviderSignInChallenge>;
  onSignInPoll?: (providerId: string) => Promise<ProviderSignInResult>;
  onSignOut?: (providerId: string) => Promise<unknown>;
  onTest?: (providerId: string, testModelId?: string) => Promise<ProviderTestResult>;
  /**
   * `user` (default): the chat's dialog, for the user's own credentials.
   * `app`: the admin provider screen. Sets the app-wide key only: no chat or account
   * scope, `authStatus` is the app entry's status, saves go to `onSaveApp` and Revert
   * removes the app key through `onRemoveApp`.
   */
  mode?: 'user' | 'app';
  onSaveApp?: (providerId: string, credentials: Record<string, string>) => Promise<void>;
  onRemoveApp?: (providerId: string) => Promise<void>;
  Material: Reactory.Client.Web.IMaterialModule;
  il8n?: Translator;
  reactory?: Reactory.Client.ReactorySDK;
}

/**
 * Keys the chat request's providerAuthOverride input (ReactorProviderAuthOverrideInput)
 * accepts; anything else would fail validation. Fields outside this list cannot be
 * part of a "This chat only" override, so the dialog disables them in that scope.
 */
const SESSION_OVERRIDE_KEYS: ReadonlyArray<keyof ProviderAuthOverride> = [
  'apiKey',
  'endpoint',
  'organization',
  'deploymentName',
  'apiVersion',
];

const fallbackCredentialFields = (provider: Provider): ProviderCredentialField[] => [
  { name: 'apiKey', label: 'API Key', secret: true, required: true },
  { name: 'endpoint', label: 'Endpoint URL', secret: false, required: false, placeholder: provider.endpointUrl },
];

const storedNonSecretValue = (name: string, status?: ProviderAuthStatus): string => {
  const stored = status?.fieldValues?.[name];
  if (typeof stored === 'string') return stored;
  if (typeof stored === 'number' || typeof stored === 'boolean') return String(stored);
  if (name === 'endpoint') return status?.endpoint || '';
  if (name === 'organization') return status?.organization || '';
  return '';
};

const hasStoredSecret = (field: ProviderCredentialField, status?: ProviderAuthStatus): boolean => {
  if (status?.storedSecretFields) return status.storedSecretFields.includes(field.name);
  return field.name === 'apiKey' && Boolean(status?.maskedKeyHint);
};

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

const ProviderConfigDialog: React.FC<ProviderConfigDialogProps> = ({
  open,
  provider,
  authStatus,
  chatSessionId,
  hasOtherAccountDefault = false,
  onClose,
  onSave,
  onSaveSession,
  onRevert,
  onSignInStart,
  onSignInPoll,
  onSignOut,
  onTest,
  mode = 'user',
  onSaveApp,
  onRemoveApp,
  Material,
  il8n,
  reactory,
}) => {
  const {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Box,
    Typography,
    Button,
    TextField,
    FormControl,
    FormLabel,
    RadioGroup,
    Radio,
    FormControlLabel,
    Checkbox,
    Alert,
  } = Material.MaterialCore;

  const t = (key: string, defaultValue: string, params?: Record<string, unknown>): string =>
    il8n?.t(key, { defaultValue, ...params }) ?? defaultValue;

  const providerId = provider?.id ?? null;
  const authMethod: ProviderAuthMethod = provider?.authMethod ?? 'API_KEY';
  const isAdmin = reactory?.hasRole?.(['ADMIN']) === true;
  const appMode = mode === 'app';
  // A key of your own needs the role; the server checks it again on save.
  const canKeepOwnKey = reactory?.hasRole?.([AI_ALLOW_PROVIDER_USER_KEY_ROLE]) === true;
  const accountScopeAvailable = !appMode && canKeepOwnKey;
  const appScopeAvailable = appMode ? Boolean(onSaveApp) : isAdmin;

  const credentialFields = useMemo<ProviderCredentialField[]>(() => {
    if (!provider || authMethod !== 'API_KEY') return [];
    return provider.credentialFields && provider.credentialFields.length > 0
      ? provider.credentialFields
      : fallbackCredentialFields(provider);
  }, [provider, authMethod]);

  const [values, setValues] = useState<Record<string, string>>({});
  const [initialValues, setInitialValues] = useState<Record<string, string>>({});
  const [scope, setScope] = useState<ProviderAuthScope>('account');
  const [accountDefault, setAccountDefault] = useState(true);
  const [saving, setSaving] = useState(false);
  const [reverting, setReverting] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // An AWS provider whose profile uses AWS SSO: an administrator can renew the server's
  // sign-in here, through the same start/poll API as an OAuth device sign-in.
  const awsSignIn = authMethod === 'AWS_SIGV4' && authStatus?.signInSupported === true;

  const signIn = useProviderDeviceSignIn({
    providerId,
    active: open && (authMethod === 'OAUTH_DEVICE' || awsSignIn),
    startSignIn: onSignInStart,
    pollSignIn: onSignInPoll,
  });

  // Seed the form when the dialog opens for a provider, and once more if the auth
  // status arrives after that, unless the user has started typing. Later auth
  // refetches never reseed, so they cannot wipe what the user typed.
  const seeded = useRef<{ providerId: string | null; withStatus: boolean }>({ providerId: null, withStatus: false });
  const edited = useRef(false);
  useEffect(() => {
    if (!open) {
      seeded.current = { providerId: null, withStatus: false };
      return;
    }
    const opening = seeded.current.providerId !== providerId;
    const statusArrived = !opening && !seeded.current.withStatus && authStatus !== undefined && !edited.current;
    if (!opening && !statusArrived) return;
    const initial: Record<string, string> = {};
    credentialFields.forEach((field) => {
      initial[field.name] = field.secret ? '' : storedNonSecretValue(field.name, authStatus);
    });
    setValues(initial);
    setInitialValues(initial);
    // Keep the provider's current default flag; a first save becomes the default only when there is none.
    setAccountDefault(authStatus?.configured ? authStatus.isDefault === true : !hasOtherAccountDefault);
    if (opening) {
      edited.current = false;
      setScope(appMode ? 'app' : accountScopeAvailable ? 'account' : chatSessionId && onSaveSession ? 'session' : isAdmin ? 'app' : 'session');
      setTestResult(null);
      setActionError(null);
    }
    seeded.current = { providerId, withStatus: authStatus !== undefined };
  }, [open, providerId, credentialFields, authStatus, hasOtherAccountDefault, appMode, accountScopeAvailable]);

  if (!provider) return null;

  const fail = (context: string, error: unknown) => {
    const message = errorMessage(error);
    reactory?.error?.(`ProviderConfigDialog: ${context} failed for ${provider.id}`, { message });
    setActionError(message);
  };

  const signedIn = (authMethod === 'OAUTH_DEVICE' || awsSignIn) && (signIn.phase === 'complete' || authStatus?.signedIn === true);
  const signedInAs = signIn.auth?.signedInAs ?? authStatus?.signedInAs ?? null;
  const sessionExpiresAt = signIn.auth?.sessionExpiresAt ?? authStatus?.sessionExpiresAt ?? null;

  const hasUnsavedChanges = credentialFields.some(
    (field) => (values[field.name] ?? '') !== (initialValues[field.name] ?? '')
  );

  const isSessionField = (field: ProviderCredentialField): boolean =>
    (SESSION_OVERRIDE_KEYS as ReadonlyArray<string>).includes(field.name);
  // An override cannot carry a required field outside the input type, so it could never be complete.
  const sessionScopeSupported = credentialFields.every((field) => !field.required || isSessionField(field));

  const canSave =
    !saving &&
    (scope !== 'session' || Boolean(chatSessionId && onSaveSession && sessionScopeSupported)) &&
    (scope !== 'account' || (accountScopeAvailable && Boolean(onSave))) &&
    (scope !== 'app' || (appMode ? Boolean(onSaveApp) : isAdmin && Boolean(onSave))) &&
    credentialFields.every((field) => {
      if (!field.required) return true;
      if (scope === 'session' && !isSessionField(field)) return true;
      if ((values[field.name] || '').trim() !== '') return true;
      // A browser-only override is never merged with the stored credentials, so it must be complete on its own.
      return scope !== 'session' && field.secret && hasStoredSecret(field, authStatus);
    });

  const buildCredentials = (): Record<string, string> => {
    const credentials: Record<string, string> = {};
    credentialFields.forEach((field) => {
      // Trimmed on purpose, secrets included: pasted keys often carry a trailing
      // newline or space, and no provider we support uses edge whitespace in a credential.
      const value = (values[field.name] || '').trim();
      // Omitting a blank secret tells the server to keep the stored one.
      if (field.secret && value === '') return;
      credentials[field.name] = value;
    });
    return credentials;
  };

  const handleSave = async () => {
    if (!canSave) return;
    const credentials = buildCredentials();
    setActionError(null);
    if (scope === 'session') {
      if (!onSaveSession || !chatSessionId) return;
      const override: ProviderAuthOverride = {};
      SESSION_OVERRIDE_KEYS.forEach((key) => {
        if (credentials[key]) override[key] = credentials[key];
      });
      onSaveSession(chatSessionId, override);
      onClose();
      return;
    }
    if (appMode) {
      if (!onSaveApp) return;
      setSaving(true);
      try {
        await onSaveApp(provider.id, credentials);
        onClose();
      } catch (error) {
        fail('save', error);
      } finally {
        setSaving(false);
      }
      return;
    }
    if (!onSave) return;
    setSaving(true);
    try {
      await onSave({
        providerId: provider.id,
        credentials,
        setAsAccountDefault: accountDefault,
        setAsAppDefault: scope === 'app',
      });
      onClose();
    } catch (error) {
      fail('save', error);
    } finally {
      setSaving(false);
    }
  };

  const handleRevert = async () => {
    const revert = appMode ? onRemoveApp : onRevert;
    if (!revert) return;
    setReverting(true);
    setActionError(null);
    try {
      await revert(provider.id);
      onClose();
    } catch (error) {
      fail('revert', error);
    } finally {
      setReverting(false);
    }
  };

  const handleSignOut = async () => {
    if (!onSignOut) return;
    setSigningOut(true);
    setActionError(null);
    setTestResult(null);
    try {
      await onSignOut(provider.id);
      signIn.reset();
    } catch (error) {
      fail('sign-out', error);
    } finally {
      setSigningOut(false);
    }
  };

  const handleTest = async () => {
    if (!onTest) return;
    setTesting(true);
    setTestResult(null);
    setActionError(null);
    try {
      setTestResult(await onTest(provider.id, provider.defaultModel || undefined));
    } catch (error) {
      setTestResult({ success: false, latencyMs: 0, message: errorMessage(error) });
    } finally {
      setTesting(false);
    }
  };

  const renderTestButton = (disabled = false) => onTest ? (
    <Button variant="outlined" size="small" onClick={handleTest} disabled={testing || disabled}>
      {testing
        ? t('reactor.client.providers.auth.testing', 'Testing...')
        : t('reactor.client.providers.auth.test', 'Test connection')}
    </Button>
  ) : null;

  const renderCredentialField = (field: ProviderCredentialField) => {
    const storedSecret = field.secret && hasStoredSecret(field, authStatus);
    const unavailable = scope === 'session' && !isSessionField(field);
    let helperText: string | undefined = field.description || undefined;
    if (storedSecret) {
      helperText = field.name === 'apiKey' && authStatus?.maskedKeyHint
        ? t('reactor.client.providers.auth.storedSecretHint', 'Stored: {{hint}}. Leave blank to keep it.', {
          hint: authStatus.maskedKeyHint,
        })
        : t('reactor.client.providers.auth.storedSecret', 'A value is stored. Leave blank to keep it.');
    }
    if (unavailable) {
      helperText = t('reactor.client.providers.auth.notForSession', 'Not available for this chat only.');
    }
    return (
      <TextField
        key={field.name}
        label={field.label}
        type={field.secret ? 'password' : 'text'}
        size="small"
        fullWidth
        required={field.required && !storedSecret && !unavailable}
        disabled={unavailable}
        autoComplete={field.secret ? 'new-password' : 'off'}
        value={values[field.name] ?? ''}
        onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
          const next = e.target.value;
          edited.current = true;
          setValues((prev) => ({ ...prev, [field.name]: next }));
        }}
        placeholder={field.placeholder || undefined}
        helperText={helperText}
      />
    );
  };

  // Where the key for this provider comes from, for a user who may not keep their own.
  const renderKeySourceHint = () => {
    if (appMode) {
      return (
        <Alert severity="info">
          {t(
            'reactor.client.providers.auth.hint.app',
            'This key is used by everyone in this app who has no key of their own. It is stored encrypted and never shown again; leave the field blank to keep the stored key. A user\'s own key, if they may keep one, takes priority. If there is no app key, the server\'s environment variables are used.'
          )}
        </Alert>
      );
    }
    if (canKeepOwnKey) {
      return (
        <Typography variant="caption" color="text.secondary">
          {t(
            'reactor.client.providers.auth.hint.ownKey',
            'Your own key takes priority. Without one, the key an administrator set for this app is used, then the server\'s environment.'
          )}
        </Typography>
      );
    }
    const appKeySet = authStatus?.isAppDefault === true;
    return (
      <Alert severity={appKeySet ? 'success' : 'info'}>
        {appKeySet
          ? t(
            'reactor.client.providers.auth.hint.usingAppKey',
            'This provider uses the key an administrator set for this app. You can use a different key in this chat only. To keep a key on your account, ask an administrator for the {{role}} role.',
            { role: AI_ALLOW_PROVIDER_USER_KEY_ROLE }
          )
          : t(
            'reactor.client.providers.auth.hint.noAppKey',
            'No key is set for this app yet, so the server uses its own configuration if it has one. You can use a key in this chat only. To keep a key on your account, ask an administrator for the {{role}} role, or to set a key for everyone.',
            { role: AI_ALLOW_PROVIDER_USER_KEY_ROLE }
          )}
      </Alert>
    );
  };

  const renderApiKey = () => (
    <>
      {renderKeySourceHint()}
      {credentialFields.map(renderCredentialField)}
      {!appMode && (
      <FormControl>
        <FormLabel id="provider-auth-scope-label">
          {t('reactor.client.providers.auth.appliesTo', 'Applies to')}
        </FormLabel>
        <RadioGroup
          aria-labelledby="provider-auth-scope-label"
          value={scope}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setScope(e.target.value as ProviderAuthScope)}
        >
          <FormControlLabel
            value="session"
            control={<Radio size="small" />}
            disabled={!chatSessionId || !onSaveSession || !sessionScopeSupported}
            label={t('reactor.client.providers.auth.scope.session', 'This chat only (stored in this browser)')}
          />
          {accountScopeAvailable && (
            <FormControlLabel
              value="account"
              control={<Radio size="small" />}
              label={t('reactor.client.providers.auth.scope.account', 'My account')}
            />
          )}
          {appScopeAvailable && (
            <FormControlLabel
              value="app"
              control={<Radio size="small" />}
              label={t('reactor.client.providers.auth.scope.app', 'Everyone in this app')}
            />
          )}
        </RadioGroup>
      </FormControl>
      )}
      {scope === 'account' && (
        <FormControlLabel
          control={
            <Checkbox
              size="small"
              checked={accountDefault}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) => setAccountDefault(e.target.checked)}
            />
          }
          label={t('reactor.client.providers.auth.accountDefault', 'Use as my default provider')}
        />
      )}
      {onTest && (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
          {renderTestButton(hasUnsavedChanges)}
          <Typography variant="caption" color="text.secondary">
            {hasUnsavedChanges
              ? t('reactor.client.providers.auth.testUnsaved', 'Tests the saved credentials. Save your changes first.')
              : t('reactor.client.providers.auth.testSaved', 'Tests the saved credentials.')}
          </Typography>
        </Box>
      )}
    </>
  );

  const renderOAuthDevice = () => {
    if (signedIn) {
      return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          <Typography variant="body2">
            {signedInAs
              ? t('reactor.client.providers.auth.signedInAs', 'Signed in as {{account}}', { account: signedInAs })
              : t('reactor.client.providers.auth.signedIn', 'Signed in')}
          </Typography>
          {sessionExpiresAt && (
            <Typography variant="caption" color="text.secondary">
              {t('reactor.client.providers.auth.sessionExpires', 'Sign-in valid until {{date}}', {
                date: new Date(sessionExpiresAt).toLocaleString(),
              })}
            </Typography>
          )}
          <Box sx={{ display: 'flex', gap: 1 }}>
            {onSignOut && (
              <Button variant="outlined" size="small" color="warning" onClick={handleSignOut} disabled={signingOut}>
                {t('reactor.client.providers.auth.signOut', 'Sign out')}
              </Button>
            )}
            {renderTestButton()}
          </Box>
        </Box>
      );
    }

    if (signIn.phase === 'waiting' && signIn.challenge) {
      return <SignInChallengeView challenge={signIn.challenge} onCancel={signIn.reset} Material={Material} t={t} />;
    }

    const failureMessage = signInFailureText(signIn.failure, t);

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, alignItems: 'flex-start' }}>
        <Typography variant="body2">
          {t(
            'reactor.client.providers.auth.signInPrompt',
            'Sign in with your own account to use this provider. The sign-in applies to your account only.'
          )}
        </Typography>
        {failureMessage && <Alert severity="error">{failureMessage}</Alert>}
        <Button
          variant="contained"
          size="small"
          onClick={() => { void signIn.start(); }}
          disabled={signIn.phase === 'starting' || !onSignInStart || !onSignInPoll}
        >
          {t('reactor.client.providers.auth.signIn', 'Sign in')}
        </Button>
      </Box>
    );
  };

  // AWS_SIGV4 (Amazon Bedrock): the server signs requests with its own AWS
  // credentials, so there is nothing for a user to enter; the test calls AWS. When those
  // credentials come from an AWS SSO profile, an administrator can renew the sign-in here.
  const renderAwsSignIn = () => {
    if (signedIn) {
      return (
        <>
          <Typography variant="body2">
            {t('reactor.client.providers.auth.awsSignedIn', 'The server is signed in to AWS.')}
          </Typography>
          {sessionExpiresAt && (
            <Typography variant="caption" color="text.secondary">
              {t('reactor.client.providers.auth.sessionExpires', 'Sign-in valid until {{date}}', {
                date: new Date(sessionExpiresAt).toLocaleString(),
              })}
            </Typography>
          )}
        </>
      );
    }
    if (signIn.phase === 'waiting' && signIn.challenge) {
      return <SignInChallengeView challenge={signIn.challenge} onCancel={signIn.reset} Material={Material} t={t} />;
    }
    const failureMessage = signInFailureText(signIn.failure, t);
    return (
      <>
        <Typography variant="body2">
          {t(
            'reactor.client.providers.auth.awsSignedOut',
            "The server's AWS sign-in has ended, so requests to this provider fail until someone signs in again."
          )}
        </Typography>
        {failureMessage && <Alert severity="error">{failureMessage}</Alert>}
        {isAdmin ? (
          <Button
            variant="contained"
            size="small"
            onClick={() => { void signIn.start(); }}
            disabled={signIn.phase === 'starting' || !onSignInStart || !onSignInPoll}
          >
            {t('reactor.client.providers.auth.awsSignIn', 'Sign in to AWS')}
          </Button>
        ) : (
          <Typography variant="caption" color="text.secondary">
            {t('reactor.client.providers.auth.awsSignInAdmin', 'An administrator has to sign in: the sign-in applies to everyone using this provider.')}
          </Typography>
        )}
      </>
    );
  };

  const renderAws = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, alignItems: 'flex-start' }}>
      <Typography variant="body2">
        {t(
          'reactor.client.providers.auth.aws',
          "This provider uses the server's AWS credentials. There is nothing to enter here; an administrator sets its region and role."
        )}
      </Typography>
      {awsSignIn && renderAwsSignIn()}
      {renderTestButton()}
    </Box>
  );

  const renderNone = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, alignItems: 'flex-start' }}>
      <Typography variant="body2">
        {t('reactor.client.providers.auth.noCredentials', 'This provider does not need credentials.')}
      </Typography>
      {renderTestButton()}
    </Box>
  );

  return (
    <Dialog
      open={open}
      onClose={(_event: unknown, reason?: string) => {
        // A stray click outside must not throw away a typed or pasted credential.
        if (reason === 'backdropClick' && hasUnsavedChanges) return;
        onClose();
      }}
      maxWidth="sm"
      fullWidth
    >
      <DialogTitle>
        {appMode
          ? t('reactor.client.providers.auth.dialog.appTitle', `App key for ${provider.name}`, { name: provider.name })
          : t('reactor.client.providers.auth.dialog.title', `Configure ${provider.name}`, { name: provider.name })}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 1 }}>
          {authMethod === 'API_KEY' && renderApiKey()}
          {authMethod === 'OAUTH_DEVICE' && renderOAuthDevice()}
          {authMethod === 'NONE' && renderNone()}
          {authMethod === 'AWS_SIGV4' && renderAws()}
          {testResult && (
            <Alert severity={testResult.success ? 'success' : 'error'}>
              {testResult.success
                ? t('reactor.client.providers.auth.testSuccess', 'Connected ({{latency}} ms)', {
                  latency: Math.round(testResult.latencyMs),
                })
                : testResult.message}
            </Alert>
          )}
          {actionError && <Alert severity="error">{actionError}</Alert>}
        </Box>
      </DialogContent>
      <DialogActions>
        {authMethod === 'API_KEY' ? (
          <>
            <Button
              color="warning"
              disabled={reverting || !(appMode ? onRemoveApp : onRevert) || !authStatus?.configured}
              onClick={handleRevert}
            >
              {appMode
                ? t('reactor.client.providers.auth.removeAppKey', 'Remove app key')
                : t('reactor.client.providers.auth.revert', 'Revert to defaults')}
            </Button>
            <Box sx={{ flex: '1 1 auto' }} />
            <Button onClick={onClose}>{t('common.cancel', 'Cancel')}</Button>
            <Button variant="contained" disabled={!canSave} onClick={handleSave}>
              {t('common.save', 'Save')}
            </Button>
          </>
        ) : (
          <Button onClick={onClose}>{t('common.close', 'Close')}</Button>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ProviderConfigDialog;
