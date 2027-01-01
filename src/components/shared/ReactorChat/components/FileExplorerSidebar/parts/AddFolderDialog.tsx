import React from 'react';
import { addWorkspaceFolder } from '../graphql/workspaceMutations';
import { Workspace } from '../hooks/useWorkspace';
import FolderPickerDialog from './FolderPickerDialog';
import { workspaceErrorMessage } from './workspaceErrors';

/**
 * Add a folder to the open workspace (`ReactoryAddWorkspaceFolder`).
 *
 * The server writes only the `folders` array of the `.code-workspace` file, so
 * comments, `settings` and key order survive (D3). The folder must exist on
 * disk; its label defaults to the folder's own name.
 *
 * The typed path stays the quick path for someone who already knows it. "Browse…"
 * opens `FolderPickerDialog` — a browse-only slice of the explorer that lists
 * folders, lets several be ticked at once and adds each one through the same
 * mutation — so the path never has to be typed at all.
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
  /**
   * Called with the workspace after the picker added a batch of folders.
   *
   * A batch can add more than one folder, and the picker stays open to report
   * the ones that were refused, so the caller may want to refresh the tree
   * without closing this dialog. Defaults to `onAdded`.
   */
  onBatchAdded?: (workspace: Workspace) => void;
}

const AddFolderDialog: React.FC<AddFolderDialogProps> = ({
  reactory,
  il8n,
  workspace,
  initialPath,
  onClose,
  onAdded,
  onBatchAdded,
}) => {
  const { Material } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(['material-ui.Material']);

  const {
    Box,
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
  const [browseOpen, setBrowseOpen] = React.useState(false);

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

        <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label={t('addFolderPath', 'Folder path')}
            value={path}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setPath(event.target.value)}
            disabled={busy}
          />
          <Button
            variant="outlined"
            sx={{ mt: 1, whiteSpace: 'nowrap' }}
            onClick={() => setBrowseOpen(true)}
            disabled={busy}
            aria-label={t('addFolderBrowse', 'Browse…')}
            data-testid="add-folder-browse"
          >
            {t('addFolderBrowse', 'Browse…')}
          </Button>
        </Box>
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

      {browseOpen && (
        <FolderPickerDialog
          reactory={reactory}
          il8n={il8n}
          workspace={workspace}
          initialPath={path.trim().length > 0 ? path.trim() : initialPath}
          onAdded={(added) => (onBatchAdded ?? onAdded)(added)}
          onClose={(outcome) => {
            setBrowseOpen(false);
            // A finished batch means the picker did the job this dialog was
            // opened for, so the dialog closes with it. A cancel leaves the
            // typed path where the user left it.
            if (outcome && outcome.added > 0) onClose();
          }}
        />
      )}
    </Dialog>
  );
};

export default AddFolderDialog;
