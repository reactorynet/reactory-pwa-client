/**
 * `useProgrammes` - the caller's programmes, as the server returns them.
 *
 * `programmes(state, limit)` is filtered in the server's own query: a caller
 * with an administrative role sees every programme, anyone else sees their own.
 * **Nothing is filtered here.** The list this hook hands back is exactly the
 * array the server answered with, in the order it answered, so "admin sees all /
 * the owner sees their own" has one implementation and the UI cannot contradict
 * it.
 *
 * An anonymous caller is refused by the resolver with an error rather than an
 * empty array; that refusal is normalised to a code (see `messages.ts`) and
 * rendered as an error, never as "you have no programmes".
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  PROGRAMMES_QUERY,
  programmeListVariables,
  readProgrammesResult,
} from '../documents';
import { MESSAGE_CODES, classifyProgrammeError } from '../messages';
import type { Programme } from '../types';

export interface UseProgrammesOptions {
  /** Asked of the server as `state`; `null`/`undefined` asks for every state. */
  state?: string | null;
  /** Asked of the server as `limit`. */
  limit?: number;
  /** Skip the read entirely (no identity, or the surface is not mounted). */
  enabled?: boolean;
}

export interface UseProgrammesResult {
  programmes: Programme[];
  loading: boolean;
  /** Normalised error code of the last read, or null. */
  errorCode: string | null;
  /** Run the read again (the list's refresh button). */
  reload: () => void;
}

export const useProgrammes = (
  reactory: Reactory.Client.ReactorySDK,
  options: UseProgrammesOptions = {},
): UseProgrammesResult => {
  const { state: stateFilter = null, limit, enabled = true } = options;

  const [programmes, setProgrammes] = useState<Programme[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(enabled));
  const [errorCode, setErrorCode] = useState<string | null>(null);

  /**
   * Monotonic request id: a slow earlier answer must not replace the list a
   * newer filter already produced.
   */
  const requestRef = useRef(0);
  const mountedRef = useRef(true);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const reload = useCallback(() => setReloadToken((token) => token + 1), []);

  const variables = useMemo(
    () => programmeListVariables(stateFilter, limit),
    [stateFilter, limit],
  );

  useEffect(() => {
    if (!enabled) {
      setLoading(false);
      return;
    }

    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setLoading(true);

    const run = async (): Promise<void> => {
      try {
        const result = await reactory.graphqlQuery<{ programmes?: Programme[] }, typeof variables>(
          PROGRAMMES_QUERY,
          variables,
        );
        if (!mountedRef.current || requestId !== requestRef.current) return;

        const outcome = readProgrammesResult(result);
        if (outcome.error) {
          setErrorCode(classifyProgrammeError(outcome.error));
          return;
        }
        setProgrammes(outcome.programmes ?? []);
        setErrorCode(null);
      } catch (error: any) {
        if (!mountedRef.current || requestId !== requestRef.current) return;
        setErrorCode(classifyProgrammeError(error?.message ?? '') || MESSAGE_CODES.LOAD_ERROR);
      } finally {
        if (mountedRef.current && requestId === requestRef.current) setLoading(false);
      }
    };

    void run();
    // `variables` is derived from `stateFilter` / `limit`; it is in the deps so a
    // filter change re-reads from the server (never locally).
  }, [reactory, enabled, variables, reloadToken]);

  return { programmes, loading, errorCode, reload };
};
