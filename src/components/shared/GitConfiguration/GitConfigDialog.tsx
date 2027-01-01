import React from 'react';
import type { GitConfigDialogProps } from './types';
import GitConfiguration from './GitConfiguration';
import { createTranslator } from './messages';

/**
 * The dialog the chat opens to set a git token (Q3).
 *
 * It is a thin shell: a Material dialog around `GitConfiguration`, taking the
 * workspace path the chat already holds as the open workspace. The dialog
 * stores nothing - closing it loses no state, because the wallet is the store.
 * Reopening re-reads the workspace and the wallet, which is also how a token
 * revoked in the wallet's own screen shows up here.
 */
const GitConfigDialog: React.FC<GitConfigDialogProps> = ({
  open,
  workspacePath,
  reactory,
  il8n,
  title,
  credentialRefs,
  onCredentialChange,
  onClose,
}) => {
  const { Material } = reactory.getComponents<{ Material: Reactory.Client.Web.IMaterialModule }>([
    'material-ui.Material',
  ]);
  const { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography } = Material.MaterialCore;

  const t = createTranslator(il8n);
  const heading = title ?? t('reactor.client.gitConfiguration.dialogTitle', 'Git configuration');

  return (
    <Dialog
      open={open}
      onClose={onClose}
      fullWidth
      maxWidth="sm"
      aria-label={heading}
      data-testid="git-config-dialog"
    >
      <DialogTitle>{heading}</DialogTitle>
      <DialogContent>
        {workspacePath ? null : (
          <Typography variant="body2" color="text.secondary">
            {t(
              'reactor.client.gitConfiguration.noWorkspace',
              'Open a workspace first, then come back to set a token for its remotes.',
            )}
          </Typography>
        )}
        {workspacePath ? (
          <GitConfiguration
            reactory={reactory}
            il8n={il8n}
            workspacePath={workspacePath}
            credentialRefs={credentialRefs}
            onCredentialChange={onCredentialChange}
          />
        ) : null}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>{t('common.close', 'Close')}</Button>
      </DialogActions>
    </Dialog>
  );
};

export default GitConfigDialog;
