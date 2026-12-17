import React, { useMemo } from 'react';
import { Typography } from '@mui/material';
import { ContentRenderer } from '@reactory/client-core/components/shared/ContentRenderer';
import { ReactoryStaticContentComponent as StaticContent } from '@reactory/client-core/components/shared/StaticContent';
import { useArtifactContext } from '../ArtifactContext';
import { resolveCaption, resolveText } from '../binding';
import { ArtifactBlock } from '../types';

/**
 * The renderer puts a button on shell snippets that runs them on the server. The
 * text here comes from a page, so its snippets are only shown.
 */
const SHELL_FENCE = /^([ \t]*(?:`{3,}|~{3,}))[ \t]*(?:shell|bash|sh|zsh|terminal|cli|console|powershell|cmd)\b/gim;

const EDIT_ROLES = ['ADMIN', 'DEVELOPER', 'CONTENT-EDITOR'];

/** Managed content, which an editor can change in place, or text of the page. */
const ContentBlock: React.FC<{ block: ArtifactBlock }> = ({ block }) => {
  const { reactory, scope } = useArtifactContext();
  const text = useMemo(() => {
    if (typeof block.content !== 'string') return '';
    return block.format === 'text'
      ? resolveCaption(block.content, scope)
      : resolveText(block.content, scope).replace(SHELL_FENCE, '$1text');
  }, [block.content, block.format, scope]);

  if (block.slug) {
    // Without a property bag the component does not evaluate templates, which
    // it would otherwise run as code.
    return <StaticContent slug={block.slug} title={block.title} editRoles={EDIT_ROLES} propertyBag={null} />;
  }
  if (block.format === 'text') {
    return <Typography sx={{ whiteSpace: 'pre-wrap' }}>{text}</Typography>;
  }
  // Components have blocks of their own, so tags in the text mount nothing.
  return <ContentRenderer content={text} reactory={reactory} mountComponents={false} />;
};

export default ContentBlock;
