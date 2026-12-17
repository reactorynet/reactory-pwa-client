import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { cloneDeep, get, set } from 'lodash';
import { resolveTemplates } from '../binding';
import { ArtifactDataSource, ArtifactDefinition, ArtifactScope, DataSourceStatus } from '../types';

const hasValue = (value: unknown): boolean => value !== undefined && value !== null && value !== '';

export interface ArtifactData {
  scope: ArtifactScope;
  /** The sources that load for this reader. */
  sourceIds: string[];
  statuses: Record<string, DataSourceStatus>;
  setValue: (path: string, value: unknown) => void;
  retry: (id: string) => void;
}

/**
 * Holds the data of a page: its initial values, what its forms write, and the
 * results of its data sources.
 *
 * A data source runs again when one of its variables changes, so a form bound
 * to `data.filters` refreshes every query that uses `${data.filters...}`.
 */
export const useArtifactData = (
  reactory: Reactory.Client.ReactorySDK,
  definition: ArtifactDefinition,
  outer: Omit<ArtifactScope, 'data'>,
): ArtifactData => {
  const [values, setValues] = useState<Record<string, unknown>>(() => cloneDeep(definition.data || {}));
  const [results, setResults] = useState<Record<string, unknown>>({});
  const [statuses, setStatuses] = useState<Record<string, DataSourceStatus>>({});
  const requests = useRef<Record<string, { key: string; run: number }>>({});
  const runs = useRef(0);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const scope = useMemo<ArtifactScope>(
    () => ({ ...outer, data: { ...values, ...results } }),
    [outer, values, results],
  );
  const scopeRef = useRef(scope);
  scopeRef.current = scope;

  const setValue = useCallback((path: string, value: unknown) => {
    setValues((current) => {
      const next = cloneDeep(current);
      set(next, path, value);
      return next;
    });
  }, []);

  const load = useCallback(async (source: ArtifactDataSource, variables: unknown, quiet = false) => {
    // One counter for the page: a source that went idle and started again must
    // not accept the answer to its earlier request.
    runs.current += 1;
    const run = runs.current;
    requests.current[source.id] = { key: JSON.stringify(variables), run };
    const isCurrent = () => mounted.current && requests.current[source.id]?.run === run;

    if (!quiet) setStatuses((current) => ({ ...current, [source.id]: 'loading' }));
    try {
      const { data, errors } = await reactory.graphqlQuery<any, any>(
        source.query,
        variables,
        { fetchPolicy: 'network-only' },
      );
      if (!isCurrent()) return;
      if (errors?.length) throw new Error(errors[0].message);
      const result = source.resultPath ? get(data, source.resultPath) : data;
      setResults((current) => ({ ...current, [source.id]: result }));
      setStatuses((current) => ({ ...current, [source.id]: 'ready' }));
    } catch (queryError) {
      if (!isCurrent()) return;
      reactory.error(`Artifact data source ${source.id} failed`, { queryError });
      // A failed refresh keeps the values that are already on the page.
      if (!quiet) setStatuses((current) => ({ ...current, [source.id]: 'error' }));
    }
  }, [reactory]);

  const sources = useMemo(
    () => (definition.dataSources || []).filter((source) => !source.roles?.length || reactory.hasRole(source.roles)),
    [definition, reactory],
  );

  // Runs after every change to the page's data. A source only loads when what
  // it asks for is different from what it last asked for.
  useEffect(() => {
    sources.forEach((source) => {
      if ((source.requires || []).some((path) => !hasValue(get(scope, path)))) {
        delete requests.current[source.id];
        setStatuses((current) => (current[source.id] === 'idle' ? current : { ...current, [source.id]: 'idle' }));
        return;
      }
      const variables = resolveTemplates(source.variables || {}, scope);
      if (requests.current[source.id]?.key === JSON.stringify(variables)) return;
      load(source, variables);
    });
  }, [sources, scope, load]);

  const refresh = useCallback((source: ArtifactDataSource) => {
    // A source without a first request is still waiting for a value.
    if (requests.current[source.id]) load(source, resolveTemplates(source.variables || {}, scopeRef.current), true);
  }, [load]);

  // A form announces that it saved something with `onSuccessEvent`.
  useEffect(() => {
    const listeners = sources.flatMap((source) =>
      (source.refreshOn || []).map((event) => ({ event, listener: () => refresh(source) })));
    listeners.forEach(({ event, listener }) => reactory.on(event, listener));
    return () => listeners.forEach(({ event, listener }) => reactory.removeListener(event, listener));
  }, [reactory, sources, refresh]);

  useEffect(() => {
    const timers = sources
      .filter((source) => source.refreshSeconds)
      .map((source) => setInterval(() => {
        // Nobody is looking at a hidden tab.
        if (!document.hidden) refresh(source);
      }, source.refreshSeconds * 1000));
    return () => timers.forEach(clearInterval);
  }, [sources, refresh]);

  const retry = useCallback((id: string) => {
    const source = sources.find((candidate) => candidate.id === id);
    if (source) load(source, resolveTemplates(source.variables || {}, scopeRef.current));
  }, [sources, load]);

  const sourceIds = useMemo(() => sources.map((source) => source.id), [sources]);

  return { scope, sourceIds, statuses, setValue, retry };
};

export default useArtifactData;
