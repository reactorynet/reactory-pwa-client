import React from 'react';
import { Skeleton, Typography } from '@mui/material';
import { useRouteComponent } from '@reactory/client-core/app/router/hooks/useRouteComponent';
import { resolveComponentKey } from '@reactory/client-core/api/componentResolution';
import { useArtifactContext } from '../ArtifactContext';
import { resolveTemplates } from '../binding';
import { useStable } from '../hooks/useStable';
import { ArtifactBlock } from '../types';

/** Props that a page cannot change, by component name. */
const FIXED_PROPS: Record<string, Record<string, unknown>> = {
  // A diagram may be drawn from data, and the component's default allows script.
  'core.MermaidDiagram': { securityLevel: 'strict' },
  'core.Mermaid': { securityLevel: 'strict' },
};

/** A registered component, given the props that the page binds to it. */
const ComponentBlock: React.FC<{ block: ArtifactBlock }> = ({ block }) => {
  const { reactory, scope } = useArtifactContext();
  // A plugin may register the component after the page has loaded.
  const { component: Component, status } = useRouteComponent(reactory, block.componentFqn);
  const props = useStable(resolveTemplates(block.props || {}, scope));
  // `getComponent` finds a component whatever its roles are.
  const register = reactory.componentRegister as Record<string, { roles?: string[] }>;
  const roles = register[resolveComponentKey(block.componentFqn, register).key]?.roles;

  if (status === 'resolving') return <Skeleton variant="rounded" height={120} />;
  if (Array.isArray(roles) && roles.length > 0 && !reactory.hasRole(roles)) {
    return (
      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
        You do not have access to this part of the page.
      </Typography>
    );
  }
  if (!Component) {
    return (
      <Typography variant="body2" color="error">
        The component {block.componentFqn} is not available in this application.
      </Typography>
    );
  }
  return <Component reactory={reactory} {...props} {...FIXED_PROPS[block.componentFqn.split('@')[0]]} />;
};

export default ComponentBlock;
