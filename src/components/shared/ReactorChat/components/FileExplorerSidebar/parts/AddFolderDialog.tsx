import React from 'react';
import { addWorkspaceFolder } from '../graphql/workspaceMutations';
import { Workspace } from '../hooks/useWorkspace';
import { workspaceErrorMessage } from './workspaceErrors';

/**
 * Add a folder to the open workspace (`ReactoryAddWorkspaceFolder`).
 *
 * The server writes only the `folders` array of the `.code-workspace` file, so
 * comments, `settings` and key order survive (D3). The folder must exist on
 * disk; its label defaults to the folder's own name.
 */

export interface AddFolderDialogProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  /** Absolute path of the active `.code-workspace` file. */
  workspace: string;
  /** A folder path to start with, e.g. the row the dialog was opened on. */
  initialPath?: string;
  onClose: () => void;
  /** Called with the workspace the server answered, folders in file order. */
  onAdded: (workspace: Workspace) => void;
}

const AddFolderDialog: React.FC<AddFolderDialogProps> = ({
  reactory,
  il8n,
  workspace,
  initialPath,
  onClose,
  onAdded,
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

  const [path, setPath] = React.useState(initialPath ?? '');
  const [name, setName] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const handleSave = async () => {
    const folderPath = path.trim();
    if (folderPath.length === 0) {
      setError(t('addFolderPathRequired', 'A folder path is required.'));
      return;
    }

    setBusy(true);
    setError(null);

    const outcome = await addWorkspaceFolder(reactory, workspace, {
      path: folderPath,
      name: name.trim() || null,
    });

    setBusy(false);

    if (!outcome.ok) {
      setError(workspaceErrorMessage(outcome.error.code, outcome.error.message, il8n));
      return;
    }

    onAdded(outcome.workspace);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('addFolderTitle', 'Add folder to workspace')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t(
            'addFolderIntro',
            'Add a folder that already exists on disk to this workspace. Removing it later leaves it on disk.',
          )}
        </DialogContentText>

        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label={t('addFolderPath', 'Folder path')}
          value={path}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setPath(event.target.value)}
          disabled={busy}
        />
        <TextField
          fullWidth
          margin="dense"
          label={t('addFolderName', 'Name (optional)')}
          value={name}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
          disabled={busy}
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
          disabled={busy || path.trim().length === 0}
          aria-label={t('addFolderSave', 'Add folder to workspace')}
        >
          {busy ? (
            <CircularProgress size={16} />
          ) : (
            t('addFolderSave', 'Add folder to workspace')
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default AddFolderDialog;
