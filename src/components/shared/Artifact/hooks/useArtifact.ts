import { useCallback, useEffect, useRef, useState } from 'react';
import { ARTIFACT_QUERY } from '../graphql';
import { Artifact } from '../types';

export type ArtifactLoadState = 'loading' | 'found' | 'missing' | 'error';

/** Loads an artifact, either as readers see it or as its draft. */
export const useArtifact = (
  reactory: Reactory.Client.ReactorySDK,
  slug: string | undefined,
  preview: boolean,
) => {
  const [state, setState] = useState<ArtifactLoadState>('loading');
  const [artifact, setArtifact] = useState<Artifact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    latest.current += 1;
    const request = latest.current;
    if (!slug) {
      setState('missing');
      return;
    }
    setState((current) => (current === 'found' ? current : 'loading'));
    try {
      const { data, errors } = await reactory.graphqlQuery<{ ReactoryArtifact: Artifact | null }, any>(
        ARTIFACT_QUERY,
        { slug, preview },
        { fetchPolicy: 'network-only' },
      );
      if (request !== latest.current) return;
      if (errors?.length) throw new Error(errors[0].message);
      setArtifact(data?.ReactoryArtifact || null);
      setError(null);
      setState(data?.ReactoryArtifact ? 'found' : 'missing');
    } catch (loadError) {
      if (request !== latest.current) return;
      setError((loadError as Error).message);
      setState('error');
    }
  }, [reactory, slug, preview]);

  useEffect(() => {
    setArtifact(null);
    setState('loading');
    reload();
    return () => { latest.current += 1; };
  }, [reload]);

  return { state, artifact, error, reload };
};

export default useArtifact;
