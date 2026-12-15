import React, { useEffect, useRef } from 'react';
import type { ProviderSignInChallenge, ProviderSignInResult } from '../hooks/useProviders';
import { useProviderDeviceSignIn, type DeviceSignInFailure } from '../hooks/useProviderDeviceSignIn';

/** `t(key, defaultValue, params)`: the translation, or the default text. */
export type SignInTranslate = (key: string, defaultValue: string, params?: Record<string, unknown>) => string;

/** Only an https: URL from the identity provider is rendered as a link, never javascript: or data:. */
export const safeVerificationUrl = (url?: string | null): string | null => {
  if (!url) return null;
  try {
    return new URL(url).protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
};

/** What to tell the user about a sign-in that ended without signing in. */
export const signInFailureText = (failure: DeviceSignInFailure | null, t: SignInTranslate): string | null => {
  if (!failure) return null;
  if (failure.message) return failure.message;
  if (failure.state === 'EXPIRED') {
    return t('reactor.client.providers.auth.signInExpired', 'The sign-in code expired. Start again.');
  }
  if (failure.state === 'DENIED') {
    return t('reactor.client.providers.auth.signInDenied', 'Sign-in was declined.');
  }
  return t('reactor.client.providers.auth.signInError', 'Sign-in failed.');
};

export interface SignInChallengeViewProps {
  challenge: ProviderSignInChallenge;
  onCancel?: () => void;
  Material: Reactory.Client.Web.IMaterialModule;
  t: SignInTranslate;
}

/** The code to enter, a link to the sign-in page, and a waiting indicator. */
export const SignInChallengeView: React.FC<SignInChallengeViewProps> = ({ challenge, onCancel, Material, t }) => {
  const { Box, Typography, Button, Alert, CircularProgress } = Material.MaterialCore;
  const signInUrl = safeVerificationUrl(challenge.verificationUriComplete)
    ?? safeVerificationUrl(challenge.verificationUri);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, alignItems: 'flex-start' }}>
      <Typography variant="body2">
        {t('reactor.client.providers.auth.deviceInstructions', 'Open the sign-in page and enter this code:')}
      </Typography>
      <Typography
        variant="h5"
        data-testid="provider-sign-in-code"
        sx={{ fontFamily: 'monospace', letterSpacing: '0.2em', userSelect: 'all' }}
      >
        {challenge.userCode}
      </Typography>
      {signInUrl ? (
        <Button
          variant="contained"
          size="small"
          component="a"
          href={signInUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          {t('reactor.client.providers.auth.openSignInPage', 'Open sign-in page')}
        </Button>
      ) : (
        <Alert severity="warning">
          {t(
            'reactor.client.providers.auth.unsafeSignInUrl',
            'The sign-in page address is not a secure https link. Ask your administrator to check the provider.'
          )}
        </Alert>
      )}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <CircularProgress size={16} />
        <Typography variant="caption" color="text.secondary">
          {t('reactor.client.providers.auth.waitingForSignIn', 'Waiting for you to finish signing in...')}
        </Typography>
      </Box>
      {onCancel && (
        <Button size="small" onClick={onCancel}>
          {t('reactor.client.providers.auth.cancelSignIn', 'Cancel sign-in')}
        </Button>
      )}
    </Box>
  );
};

export interface ProviderSignInPromptProps {
  providerId: string;
  startSignIn: (providerId: string) => Promise<ProviderSignInChallenge>;
  pollSignIn: (providerId: string) => Promise<ProviderSignInResult>;
  /** Sends the failed message again; offered once the sign-in completes. */
  onRetry?: () => void;
  Material: Reactory.Client.Web.IMaterialModule;
  t: SignInTranslate;
}

/**
 * A sign-in inside a chat error card, for a failure that signing in fixes (an expired AWS
 * SSO session). It starts on its own, so the code is on screen with the error; once the
 * sign-in completes it offers to send the failed message again.
 */
export const ProviderSignInPrompt: React.FC<ProviderSignInPromptProps> = ({
  providerId,
  startSignIn,
  pollSignIn,
  onRetry,
  Material,
  t,
}) => {
  const { Box, Typography, Button, CircularProgress } = Material.MaterialCore;
  const signIn = useProviderDeviceSignIn({ providerId, active: true, startSignIn, pollSignIn });

  // Start when the card mounts, so the code is shown with the error without another click.
  // `start` changes with every render of the caller, so the latest one is read from a ref.
  // Under StrictMode the hook's unmount cleanup cancels the first start and the remount
  // starts again; the server keeps only the newest sign-in.
  const startRef = useRef(signIn.start);
  startRef.current = signIn.start;
  const started = useRef(false);
  useEffect(() => {
    started.current = true;
    void startRef.current();
  }, []);

  if (signIn.phase === 'waiting' && signIn.challenge) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }} data-testid="provider-sign-in-prompt">
        <Typography variant="body2">
          {t(
            'reactor.client.chat.signIn.needed',
            'Signing in again fixes this. The sign-in renews the credentials the server uses for this provider.'
          )}
        </Typography>
        <SignInChallengeView challenge={signIn.challenge} onCancel={signIn.reset} Material={Material} t={t} />
      </Box>
    );
  }

  if (signIn.phase === 'complete') {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} data-testid="provider-sign-in-prompt">
        <Typography variant="body2">
          {t('reactor.client.chat.signIn.complete', 'Signed in.')}
        </Typography>
        {onRetry && (
          <Button variant="contained" size="small" onClick={onRetry}>
            {t('reactor.client.chat.signIn.retry', 'Send the message again')}
          </Button>
        )}
      </Box>
    );
  }

  if (signIn.phase === 'failed' || (signIn.phase === 'idle' && started.current)) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'flex-start' }} data-testid="provider-sign-in-prompt">
        {signIn.failure && (
          <Typography variant="body2" color="error.main">
            {signInFailureText(signIn.failure, t)}
          </Typography>
        )}
        <Button variant="outlined" size="small" onClick={() => { void signIn.start(); }}>
          {t('reactor.client.providers.auth.signIn', 'Sign in')}
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} data-testid="provider-sign-in-prompt">
      <CircularProgress size={16} />
      <Typography variant="caption" color="text.secondary">
        {t('reactor.client.chat.signIn.starting', 'Starting the sign-in...')}
      </Typography>
    </Box>
  );
};

export default ProviderSignInPrompt;
