import React from 'react';
import { Alert, Box, Button, Card, CardContent, Grid, Paper, Skeleton, Typography } from '@mui/material';
import { ErrorBoundary } from '@reactory/client-core/api/ErrorBoundary';
import { useArtifactContext } from '../ArtifactContext';
import { conditionHolds, dataKeysIn, dataKeysOf, resolveCaption } from '../binding';
import { ArtifactBlock } from '../types';
import ComponentBlock from './ComponentBlock';
import ContentBlock from './ContentBlock';
import FormBlock from './FormBlock';
import { AccordionBlock, TabsBlock } from './PanelsBlock';

const BlockBody: React.FC<{ block: ArtifactBlock }> = ({ block }) => {
  const renderBlocks = (blocks: ArtifactBlock[]) => <ArtifactBlocks blocks={blocks} />;
  switch (block.type) {
    case 'content': return <ContentBlock block={block} />;
    case 'form': return <FormBlock block={block} />;
    case 'component': return <ComponentBlock block={block} />;
    case 'section': return <ArtifactBlocks blocks={block.blocks || []} />;
    case 'tabs': return <TabsBlock block={block} renderBlocks={renderBlocks} />;
    case 'accordion': return <AccordionBlock block={block} renderBlocks={renderBlocks} />;
    default: return null;
  }
};

/** Shows a block once the data sources it reads have answered. */
const BlockData: React.FC<{ block: ArtifactBlock }> = ({ block }) => {
  const { sourceIds, statuses, retry } = useArtifactContext();
  const needed = dataKeysOf(block).filter((key) => sourceIds.includes(key));
  const failed = needed.find((key) => statuses[key] === 'error');

  if (failed) {
    return (
      <Alert severity="error" action={<Button color="inherit" size="small" onClick={() => retry(failed)}>Try again</Button>}>
        The data for this part of the page could not be loaded.
      </Alert>
    );
  }
  if (needed.some((key) => (statuses[key] || 'loading') === 'loading')) {
    return <Skeleton variant="rounded" height={120} />;
  }
  if (needed.some((key) => statuses[key] === 'idle')) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        Make a selection to see this part of the page.
      </Typography>
    );
  }
  return <BlockBody block={block} />;
};

const Surface: React.FC<React.PropsWithChildren<{ block: ArtifactBlock }>> = ({ block, children }) => {
  switch (block.surface) {
    case 'paper': return <Paper sx={{ p: 2, height: '100%' }}>{children}</Paper>;
    case 'outlined': return <Paper variant="outlined" sx={{ p: 2, height: '100%' }}>{children}</Paper>;
    case 'card': return <Card sx={{ height: '100%' }}><CardContent>{children}</CardContent></Card>;
    default: return <Box>{children}</Box>;
  }
};

/** A heading or description, or null while the data it names is not there. */
const useCaption = (text?: string): string | null => {
  const { scope, sourceIds, statuses } = useArtifactContext();
  if (!text) return null;
  const waiting = dataKeysIn(text).some((key) => sourceIds.includes(key) && statuses[key] !== 'ready');
  return waiting ? null : resolveCaption(text, scope);
};

const ArtifactBlockView: React.FC<{ block: ArtifactBlock }> = ({ block }) => {
  const title = useCaption(block.title);
  const description = useCaption(block.description);
  return (
    <Surface block={block}>
      {title && (
        <Typography variant="h6" component="h2" gutterBottom={!description}>{title}</Typography>
      )}
      {description && (
        <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1.5 }}>{description}</Typography>
      )}
      {/* One broken block must not take the rest of the page with it. */}
      <ErrorBoundary
        resetKeys={[block]}
        fallback={<Alert severity="error">This part of the page could not be shown.</Alert>}
      >
        <BlockData block={block} />
      </ErrorBoundary>
    </Surface>
  );
};

/** Lays out blocks on a 12 column grid, leaving out those that should not show. */
export const ArtifactBlocks: React.FC<{ blocks: ArtifactBlock[] }> = ({ blocks }) => {
  const { reactory, scope, spacing } = useArtifactContext();
  return (
    <Grid container spacing={spacing}>
      {blocks
        .filter((block) => conditionHolds(block.when, scope))
        .filter((block) => !block.roles?.length || reactory.hasRole(block.roles))
        .map((block) => (
          <Grid key={block.id} size={{ xs: 12, ...(block.size || {}) }} sx={{ minWidth: 0 }}>
            <ArtifactBlockView block={block} />
          </Grid>
        ))}
    </Grid>
  );
};

export default ArtifactBlocks;
