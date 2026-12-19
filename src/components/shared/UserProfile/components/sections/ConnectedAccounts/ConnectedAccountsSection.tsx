import React from 'react';
import { Alert, Box, Stack, Typography } from '@mui/material';
import { ConnectedAccountsSectionProps } from '../../../types';

/** The panels shown when the section configuration names none. */
export const DEFAULT_CONNECTION_COMPONENTS = ['google.GoogleConnectionPanel@1.0.0'];

/**
 * Connected Accounts — the outside services (Google Workspace, …) the signed-in
 * user lets this application use on their behalf.
 *
 * Each entry in `components` is a component FQN, rendered with `returnSection`
 * so a panel that sends the user to sign in elsewhere can bring them back to
 * this section, and `hideWhenUnavailable` so a service the server does not
 * offer is left out. The section is `ownerOnly`: the panels act on the
 * signed-in user's own connections.
 */
export const ConnectedAccountsSection: React.FC<ConnectedAccountsSectionProps> = ({
  reactory,
  components = DEFAULT_CONNECTION_COMPONENTS,
  sectionId = 'connections',
}) => {
  const sdk = reactory as any;
  const panels = components
    .map((fqn) => ({ fqn, Component: sdk?.getComponent?.(fqn) as React.ComponentType<any> | undefined }))
    .filter(({ fqn, Component }) => {
      if (!Component) sdk?.log?.(`Connected accounts: component ${fqn} is not registered`, {}, 'warning');
      return Boolean(Component);
    });

  return (
    <Box data-testid="connected-accounts-section">
      <Typography variant="h6" component="h2" sx={{ mb: 0.5 }}>
        Connected Accounts
      </Typography>
      <Typography variant="body2" sx={{ color: 'text.secondary', mb: 2 }}>
        Services this application can use on your behalf. Only you can see and change these.
      </Typography>
      {panels.length === 0 ? (
        <Alert severity="info">No connected services are available.</Alert>
      ) : (
        <Stack spacing={2}>
          {panels.map(({ fqn, Component }) => {
            const Panel = Component as React.ComponentType<any>;
            return <Panel key={fqn} reactory={reactory} returnSection={sectionId} hideWhenUnavailable={panels.length > 1} />;
          })}
        </Stack>
      )}
    </Box>
  );
};

export default ConnectedAccountsSection;
