import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  ProviderAuthStatus,
  ProviderSignInChallenge,
  ProviderSignInResult,
} from './useProviders';

export type DeviceSignInPhase = 'idle' | 'starting' | 'waiting' | 'complete' | 'failed';

export interface DeviceSignInFailure {
  state: 'EXPIRED' | 'DENIED' | 'ERROR';
  message?: string | null;
}

export interface UseProviderDeviceSignInOptions {
  providerId: string | null;
  /** Polling only runs while this is true; turning it off cancels any sign-in in flight. */
  active: boolean;
  startSignIn?: (providerId: string) => Promise<ProviderSignInChallenge>;
  pollSignIn?: (providerId: string) => Promise<ProviderSignInResult>;
}

export interface UseProviderDeviceSignInResult {
  phase: DeviceSignInPhase;
  challenge: ProviderSignInChallenge | null;
  failure: DeviceSignInFailure | null;
  /** The auth returned with COMPLETE, before the auth status refetch lands. */
  auth: ProviderAuthStatus | null;
  start: () => Promise<void>;
  reset: () => void;
}

/** RFC 8628 section 3.5: every slow_down adds 5 seconds to the interval from then on. */
const SLOW_DOWN_INCREMENT_SECONDS = 5;

const errorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export const useProviderDeviceSignIn = ({
  providerId,
  active,
  startSignIn,
  pollSignIn,
}: UseProviderDeviceSignInOptions): UseProviderDeviceSignInResult => {
  const [phase, setPhase] = useState<DeviceSignInPhase>('idle');
  const [challenge, setChallenge] = useState<ProviderSignInChallenge | null>(null);
  const [failure, setFailure] = useState<DeviceSignInFailure | null>(null);
  const [auth, setAuth] = useState<ProviderAuthStatus | null>(null);

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bumped on every start/reset/unmount so responses from an abandoned attempt are ignored.
  const attemptRef = useRef(0);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const reset = useCallback(() => {
    attemptRef.current += 1;
    clearTimer();
    setPhase('idle');
    setChallenge(null);
    setFailure(null);
    setAuth(null);
  }, []);

  const start = useCallback(async () => {
    if (!providerId || !startSignIn || !pollSignIn) return;
    attemptRef.current += 1;
    const attempt = attemptRef.current;
    clearTimer();
    setPhase('starting');
    setChallenge(null);
    setFailure(null);
    setAuth(null);

    const fail = (next: DeviceSignInFailure) => {
      clearTimer();
      setFailure(next);
      setPhase('failed');
    };

    let issued: ProviderSignInChallenge;
    try {
      issued = await startSignIn(providerId);
    } catch (error) {
      if (attempt === attemptRef.current) fail({ state: 'ERROR', message: errorMessage(error) });
      return;
    }
    if (attempt !== attemptRef.current) return;

    const expiresAtMs = Date.parse(issued.expiresAt);
    let intervalSeconds = Math.max(1, issued.intervalSeconds || 5);

    const isExpired = () => Number.isFinite(expiresAtMs) && Date.now() >= expiresAtMs;

    const schedule = () => {
      let delayMs = intervalSeconds * 1000;
      // Wake at expiry rather than a full interval later so the UI does not keep showing a dead code.
      if (Number.isFinite(expiresAtMs)) delayMs = Math.min(delayMs, Math.max(0, expiresAtMs - Date.now()));
      timerRef.current = setTimeout(tick, delayMs);
    };

    const tick = async () => {
      timerRef.current = null;
      if (attempt !== attemptRef.current) return;
      if (isExpired()) {
        fail({ state: 'EXPIRED' });
        return;
      }
      let outcome: ProviderSignInResult;
      try {
        outcome = await pollSignIn(providerId);
      } catch (error) {
        if (attempt === attemptRef.current) fail({ state: 'ERROR', message: errorMessage(error) });
        return;
      }
      if (attempt !== attemptRef.current) return;

      switch (outcome.state) {
        case 'PENDING':
          schedule();
          return;
        case 'SLOW_DOWN':
          intervalSeconds += SLOW_DOWN_INCREMENT_SECONDS;
          schedule();
          return;
        case 'COMPLETE':
          clearTimer();
          setAuth(outcome.auth ?? null);
          setPhase('complete');
          return;
        default:
          fail({ state: outcome.state, message: outcome.message });
      }
    };

    setChallenge(issued);
    setPhase('waiting');
    schedule();
  }, [providerId, startSignIn, pollSignIn]);

  useEffect(() => {
    if (!active) reset();
  }, [active, reset]);

  useEffect(() => {
    reset();
  }, [providerId, reset]);

  useEffect(
    () => () => {
      attemptRef.current += 1;
      clearTimer();
    },
    []
  );

  return { phase, challenge, failure, auth, start, reset };
};
