import React from 'react';
import { renameWorkspaceFolder } from '../graphql/workspaceMutations';
import type { Workspace } from '../hooks/useWorkspace';
import { workspaceErrorMessage } from './workspaceErrors';

/**
 * Rename a workspace folder's **label** (`ReactoryRenameWorkspaceFolder`).
 *
 * A workspace folder carries two things a user can confuse: the directory on
 * disk and the `name` the `.code-workspace` file gives its entry. This dialog
 * changes the second one only — the copy says so in as many words, because an
 * explorer that offers "Rename…" on a folder row is otherwise read as a rename
 * on disk (which is `ReactoryWorkspaceRenameItem`, a different action, and is
 * not offered on a workspace folder row at all — D5).
 *
 * An empty label is not an error: it clears the alias, and the tree falls back
 * to the folder's own name. The folder keeps its place in the workspace's
 * `folders` array, so the order the file lists is unchanged by a rename.
 *
 * The mutation answers the refreshed workspace, and that answer is what the
 * tree shows — nothing is read again.
 */

export interface RenameFolderDialogProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  /** Absolute path of the active `.code-workspace` file. */
  workspace: string;
  /** The workspace folder whose label is being changed. */
  folder: { name: string; path: string };
  onClose: () => void;
  /** The workspace the server answered, folders still in file order. */
  onRenamed: (workspace: Workspace) => void;
}

const RenameFolderDialog: React.FC<RenameFolderDialogProps> = ({
  reactory,
  il8n,
  workspace,
  folder,
  onClose,
  onRenamed,
}) => {
  const { Material } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(['material-ui.Material']);

  const {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogContentText,
    DialogActions,
    TextField,
    Button,
    Typography,
    CircularProgress,
  } = Material.MaterialCore;

  const t = (key: string, defaultValue: string) =>
    il8n?.t(`reactor.client.fileExplorer.${key}`, { defaultValue }) ?? defaultValue;

  const [name, setName] = React.useState(folder.name ?? '');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const ownName = folder.path.slice(folder.path.lastIndexOf('/') + 1) || folder.path;
  const hint = t(
    'renameFolderAliasHint',
    'Leave the label empty to use the folder\u2019s own name ({folder}).',
  ).replace('{folder}', ownName);

  const handleSave = async () => {
    if (busy) return;

    setBusy(true);
    setError(null);

    // `renameWorkspaceFolder` trims the name and sends a blank one as null,
    // which is how the alias is cleared.
    const outcome = await renameWorkspaceFolder(reactory, workspace, folder.path, name);

    setBusy(false);

    if (!outcome.ok) {
      setError(workspaceErrorMessage(outcome.error.code, outcome.error.message, il8n));
      return;
    }

    onRenamed(outcome.workspace);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t('renameFolderTitle', 'Rename folder label')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t(
            'renameFolderIntro',
            'This changes the label in the workspace file only — the folder on disk is not renamed.',
          )}
        </DialogContentText>

        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label={t('renameFolderLabel', 'Label')}
          value={name}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
          disabled={busy}
          helperText={hint}
        />

        {error && (
          <Typography role="alert" color="error" variant="body2" sx={{ mt: 1 }}>
            {error}
          </Typography>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          variant="contained"
          onClick={handleSave}
          disabled={busy}
          aria-label={t('renameFolderSave', 'Rename folder label')}
        >
          {busy ? (
            <CircularProgress size={16} />
          ) : (
            t('renameFolderSave', 'Rename folder label')
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default RenameFolderDialog;
