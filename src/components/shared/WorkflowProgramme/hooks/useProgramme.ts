/**
 * `useProgramme` - one programme, kept fresh while the reconciler advances it.
 *
 * The reconciler (`reactor.WorkflowProgrammeReconciler@1.0.0`) ticks every
 * minute, so a mounted view polls `programme(programmeId)` on an interval:
 *
 *  - only while the document is visible (`document.visibilityState`), so a
 *    backgrounded tab does not spend a query a minute on nothing;
 *  - never once the programme is terminal (`completed | failed | aborted`) - the
 *    reconciler has stopped dispatching, so there is nothing left to observe;
 *  - and on demand through `reload()` (the header's Refresh button).
 *
 * A refusal is an error, never an empty page: `programme()` answers `null` for an
 * id that does not exist and RAISES for another owner's programme, and the two
 * must not look the same to the reader.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PROGRAMME_QUERY, readProgrammeResult } from '../documents';
import { MESSAGE_CODES, classifyProgrammeError } from '../messages';
import { isTerminalProgrammeState } from '../states';
import type { Programme } from '../types';

/** 15 s: about four reads per reconciler tick. */
export const DEFAULT_POLL_INTERVAL_MS = 15000;

export interface UseProgrammeOptions {
  /** Poll interval in ms. `0` (or less) turns polling off. */
  pollIntervalMs?: number;
  /** Skip the read entirely. */
  enabled?: boolean;
}

export interface UseProgrammeResult {
  programme: Programme | null;
  /** The first read of this programme id is in flight. */
  loading: boolean;
  /** A later read (poll or manual) is in flight and a programme is already shown. */
  refreshing: boolean;
  /** Normalised error code of the last read, or null. */
  errorCode: string | null;
  /** Epoch ms of the last successful read - "as of" in the header. */
  lastFetchedAt: number | null;
  /** True while the interval is armed for this programme. */
  polling: boolean;
  /** Read now (the header's Refresh button). */
  reload: () => void;
}

type LoadMode = 'initial' | 'refresh' | 'poll';

const isDocumentVisible = (): boolean => {
  if (typeof document === 'undefined') return true;
  return document.visibilityState !== 'hidden';
};

export const useProgramme = (
  reactory: Reactory.Client.ReactorySDK,
  programmeId: string | null | undefined,
  options: UseProgrammeOptions = {},
): UseProgrammeResult => {
  const { pollIntervalMs = DEFAULT_POLL_INTERVAL_MS, enabled = true } = options;

  const [programme, setProgramme] = useState<Programme | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [lastFetchedAt, setLastFetchedAt] = useState<number | null>(null);

  /** Monotonic: a slow earlier answer must not replace a newer one. */
  const requestRef = useRef(0);
  const mountedRef = useRef(true);
  /** Whether a programme is already on screen, so a later read is a refresh. */
  const hasProgrammeRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const load = useCallback(
    async (mode: LoadMode): Promise<void> => {
      const id = programmeId;
      if (!id) return;

      const requestId = requestRef.current + 1;
      requestRef.current = requestId;

      if (mode === 'initial') setLoading(true);
      else if (mode === 'refresh') setRefreshing(true);

      try {
        const result = await reactory.graphqlQuery<{ programme?: Programme | null }, { programmeId: string }>(
          PROGRAMME_QUERY,
          { programmeId: id },
        );
        if (!mountedRef.current || requestId !== requestRef.current) return;

        const outcome = readProgrammeResult(result);

        if (outcome.error) {
          // "You may not see this" - an error, never an empty page.
          hasProgrammeRef.current = false;
          setProgramme(null);
          setErrorCode(classifyProgrammeError(outcome.error));
          return;
        }

        if (outcome.missing || !outcome.programme) {
          hasProgrammeRef.current = false;
          setProgramme(null);
          setErrorCode(MESSAGE_CODES.NOT_FOUND);
          return;
        }

        hasProgrammeRef.current = true;
        setProgramme(outcome.programme);
        setErrorCode(null);
        setLastFetchedAt(Date.now());
      } catch (error: any) {
        if (!mountedRef.current || requestId !== requestRef.current) return;
        // A poll that fails transiently keeps the programme on screen: the last
        // answer is still the best information the reader has.
        if (!hasProgrammeRef.current) setProgramme(null);
        setErrorCode(classifyProgrammeError(error?.message ?? '') || MESSAGE_CODES.LOAD_ERROR);
      } finally {
        if (mountedRef.current && requestId === requestRef.current) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [reactory, programmeId],
  );

  // A different programme id starts from nothing - never from the last one.
  useEffect(() => {
    requestRef.current += 1;
    hasProgrammeRef.current = false;
    setProgramme(null);
    setErrorCode(null);
    setLastFetchedAt(null);
    setLoading(false);
    setRefreshing(false);

    if (!programmeId || !enabled) return;
    void load('initial');
  }, [programmeId, enabled, load]);

  const terminal = isTerminalProgrammeState(programme?.state);

  // The interval: armed while the programme may still move, disarmed the moment
  // it settles (or the document is hidden at tick time).
  useEffect(() => {
    if (!programmeId || !enabled) return undefined;
    if (terminal) return undefined;
    if (!(pollIntervalMs > 0)) return undefined;

    const timer = setInterval(() => {
      if (!isDocumentVisible()) return;
      void load('poll');
    }, pollIntervalMs);

    return () => clearInterval(timer);
  }, [programmeId, enabled, terminal, pollIntervalMs, load]);

  const reload = useCallback(() => {
    void load(hasProgrammeRef.current ? 'refresh' : 'initial');
  }, [load]);

  const polling = useMemo(
    () => Boolean(programmeId) && enabled && !terminal && pollIntervalMs > 0,
    [programmeId, enabled, terminal, pollIntervalMs],
  );

  return { programme, loading, refreshing, errorCode, lastFetchedAt, polling, reload };
};
