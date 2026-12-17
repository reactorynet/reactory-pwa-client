import React, { useCallback, useMemo, useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { Alert, Box, Button, Chip, Container, Skeleton, Stack, Typography } from '@mui/material';
import { useReactory } from '@reactory/client-core/api/ApiProvider';
import { ArtifactContext, ArtifactContextValue } from './ArtifactContext';
import { ArtifactBlocks } from './blocks';
import { PUBLISH_ARTIFACT_MUTATION, UNPUBLISH_ARTIFACT_MUTATION } from './graphql';
import { useArtifact } from './hooks/useArtifact';
import { useArtifactData } from './hooks/useArtifactData';
import { Artifact, ArtifactResult } from './types';

export interface ReactoryArtifactProps {
  /** The page to show. The generic route passes its `:slug` parameter. */
  slug?: string;
  /** Shows the draft instead of what readers see. Only an editor gets it. */
  preview?: boolean | string;
}

const DEFAULT_SPACING = 2;

/** The page itself. Remounted when another version is shown, so its data starts afresh. */
const ArtifactPage: React.FC<{ artifact: Artifact }> = ({ artifact }) => {
  const reactory = useReactory();
  const params = useParams();
  const { search } = useLocation();
  const { definition } = artifact;
  const spacing = definition.spacing ?? DEFAULT_SPACING;
  const paramsKey = JSON.stringify(params);

  const outer = useMemo(() => {
    // The names come from the address, so they are defined as own properties
    // rather than assigned. The DOM types here lack the iterator.
    const query: Record<string, string> = Object.fromEntries(
      new URLSearchParams(search) as unknown as Iterable<[string, string]>,
    );
    const user = (reactory.getUser() as any)?.loggedIn?.user || (reactory.getUser() as any)?.loggedIn || {};
    return {
      params: JSON.parse(paramsKey),
      query,
      user: { id: user.id, firstName: user.firstName, lastName: user.lastName, email: user.email },
      artifact: { slug: artifact.slug, title: artifact.title, version: artifact.version },
    };
  }, [reactory, paramsKey, search, artifact]);

  const pageData = useArtifactData(reactory, definition, outer);
  const context = useMemo<ArtifactContextValue>(() => ({
    ...pageData,
    reactory,
    spacing,
  }), [pageData.scope, pageData.sourceIds, pageData.statuses, pageData.setValue, pageData.retry, reactory, spacing]);

  return (
    <ArtifactContext.Provider value={context}>
      <Container maxWidth={definition.maxWidth === 'full' ? false : definition.maxWidth || 'lg'} sx={{ py: 3 }}>
        {definition.hideHeader !== true && (
          <Box sx={{ mb: 3 }}>
            <Typography variant="h4" component="h1">{artifact.title}</Typography>
            {artifact.description && (
              <Typography variant="subtitle1" sx={{ color: 'text.secondary' }}>{artifact.description}</Typography>
            )}
          </Box>
        )}
        <ArtifactBlocks blocks={definition.blocks || []} />
      </Container>
    </ArtifactContext.Provider>
  );
};

interface EditorBarProps {
  artifact: Artifact;
  preview: boolean;
  onPreviewChange: (preview: boolean) => void;
  onChanged: () => void;
}

/** Tells an editor which version they are looking at, and lets a publisher act on it. */
const EditorBar: React.FC<EditorBarProps> = ({ artifact, preview, onPreviewChange, onChanged }) => {
  const reactory = useReactory();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const published = artifact.status === 'published';
  const canPublish = artifact.canPublish && artifact.preview && (!published || artifact.hasUnpublishedChanges);

  const run = async (mutation: string, field: string) => {
    setBusy(true);
    setProblem(null);
    try {
      const { data, errors } = await reactory.graphqlMutation<any, any>(mutation, { slug: artifact.slug }) as any;
      const result: ArtifactResult | undefined = data?.[field];
      if (errors?.length || !result?.success) {
        setProblem([
          errors?.[0]?.message || result?.message || 'The change was not made.',
          ...(result?.errors || []).map((issue) => `${issue.path}: ${issue.message}`),
        ].join(' '));
        return;
      }
      reactory.createNotification(result.message, { type: 'success', showInAppNotification: true });
      onChanged();
    } catch (mutationError) {
      setProblem((mutationError as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ borderBottom: 1, borderColor: 'divider', px: 2, py: 1 }}>
      <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <Chip
          size="small"
          color={artifact.preview ? 'warning' : 'success'}
          label={artifact.preview ? `Draft, version ${artifact.version}` : `Published, version ${artifact.version}`}
        />
        {published && artifact.hasUnpublishedChanges && (
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {artifact.preview
              ? `Readers see version ${artifact.publishedVersion}.`
              : 'There is a newer draft.'}
          </Typography>
        )}
        <Box sx={{ flexGrow: 1 }} />
        {published && (artifact.hasUnpublishedChanges || preview) && (
          <Button size="small" variant="text" disabled={busy} onClick={() => onPreviewChange(!preview)}>
            {preview ? 'Show published' : 'Show draft'}
          </Button>
        )}
        {artifact.canPublish && published && (
          <Button size="small" variant="text" disabled={busy} onClick={() => run(UNPUBLISH_ARTIFACT_MUTATION, 'ReactoryArtifactUnpublish')}>
            Unpublish
          </Button>
        )}
        {canPublish && (
          <Button
            size="small"
            variant="contained"
            disabled={busy}
            onClick={() => run(PUBLISH_ARTIFACT_MUTATION, 'ReactoryArtifactPublish')}
          >
            Publish
          </Button>
        )}
      </Stack>
      {problem && <Alert severity="error" sx={{ mt: 1 }} onClose={() => setProblem(null)}>{problem}</Alert>}
    </Box>
  );
};

/**
 * Shows an artifact: a page assembled from managed content, forms and
 * registered components, as its definition on the server describes.
 */
export const ReactoryArtifact: React.FC<ReactoryArtifactProps> = ({ slug, preview: startInPreview = false }) => {
  const reactory = useReactory();
  const [preview, setPreview] = useState(startInPreview === true || startInPreview === 'true');
  const { state, artifact, error, reload } = useArtifact(reactory, slug, preview);

  const handleChanged = useCallback(() => {
    // A page that was just published or withdrawn is shown as it now is.
    if (preview && !(startInPreview === true || startInPreview === 'true')) setPreview(false);
    else reload();
  }, [preview, startInPreview, reload]);

  if (state === 'loading') {
    return (
      <Container sx={{ py: 3 }} aria-busy="true" aria-label="Loading">
        <Skeleton variant="text" width="40%" height={48} />
        <Skeleton variant="rounded" height={240} />
      </Container>
    );
  }
  if (state === 'error') {
    return (
      <Container sx={{ py: 3 }}>
        <Alert severity="error" action={<Button color="inherit" size="small" onClick={reload}>Try again</Button>}>
          {error || 'This page could not be loaded.'}
        </Alert>
      </Container>
    );
  }
  if (!artifact) {
    return (
      <Container sx={{ py: 3 }}>
        <Alert severity="info">This page does not exist, or you do not have access to it.</Alert>
      </Container>
    );
  }

  return (
    <>
      {artifact.canEdit && (
        <EditorBar artifact={artifact} preview={preview} onPreviewChange={setPreview} onChanged={handleChanged} />
      )}
      <ArtifactPage key={`${artifact.slug}-${artifact.version}-${artifact.preview}`} artifact={artifact} />
    </>
  );
};

export default ReactoryArtifact;
