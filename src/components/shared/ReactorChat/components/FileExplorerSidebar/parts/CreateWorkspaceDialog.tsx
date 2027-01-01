import React from 'react';
import {
  REACTORY_WORKSPACE_DEFAULT_ROOT,
  WorkspaceDefaultRoot,
} from '../graphql/workspaceQueries';
import { createWorkspace } from '../graphql/workspaceMutations';
import { isWorkspaceError, Workspace, WorkspaceError } from '../hooks/useWorkspace';
import { workspaceErrorMessage } from './workspaceErrors';

/**
 * Create a new `.code-workspace` file from the explorer (WP-09, D4).
 *
 * The save location is the *suggestion* the server answers from
 * `ReactoryWorkspaceDefaultRoot` — outside `APP_DATA_ROOT`, which the CDN
 * publishes anonymously — and it stays editable: the user chooses where their
 * workspace lives (D4). There is no discovery / recent list (Q2); a new
 * workspace is opened straight after it is created.
 */

export interface CreateWorkspaceDialogProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  onClose: () => void;
  /** Called with the workspace the server just created — the explorer opens it. */
  onCreated: (workspace: Workspace) => void;
  /** Folders to list in the new workspace, e.g. the folder the dialog was opened on. */
  initialFolders?: string[];
}

const CreateWorkspaceDialog: React.FC<CreateWorkspaceDialogProps> = ({
  reactory,
  il8n,
  onClose,
  onCreated,
  initialFolders,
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

  const [name, setName] = React.useState('');
  const [location, setLocation] = React.useState('');
  const [locationTouched, setLocationTouched] = React.useState(false);
  const [rootHint, setRootHint] = React.useState<string | null>(null);
  const [folders, setFolders] = React.useState<string[]>(() => [...(initialFolders ?? [])]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const response = await reactory.graphqlQuery<
          { ReactoryWorkspaceDefaultRoot: WorkspaceDefaultRoot | WorkspaceError },
          Record<string, never>
        >(REACTORY_WORKSPACE_DEFAULT_ROOT, {} as Record<string, never>);
        if (cancelled) return;
        const result = response?.data?.ReactoryWorkspaceDefaultRoot;
        if (!result || isWorkspaceError(result)) return;
        // Only prefill while the user has not typed a location of their own.
        setLocation((current) => (current ? current : result.path));
        setRootHint(result.writable ? null : result.path);
      } catch {
        // A missing suggestion is not fatal — the location field stays empty and
        // the server falls back to its own default when `path` is left out.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [reactory]);

  const setFolderPath = (index: number, path: string) => {
    setFolders((current) => current.map((entry, i) => (i === index ? path : entry)));
  };

  const removeFolderRow = (index: number) => {
    setFolders((current) => current.filter((_, i) => i !== index));
  };

  const handleSave = async () => {
    const workspaceName = name.trim();
    if (workspaceName.length === 0) {
      setError(t('workspaceNameRequired', 'A name is required.'));
      return;
    }

    setBusy(true);
    setError(null);

    const outcome = await createWorkspace(reactory, {
      name: workspaceName,
      path: location.trim() || null,
      folders: folders
        .map((entry) => entry.trim())
        .filter((path) => path.length > 0)
        .map((path) => ({ path })),
    });

    setBusy(false);

    if (!outcome.ok) {
      setError(workspaceErrorMessage(outcome.error.code, outcome.error.message, il8n));
      return;
    }

    onCreated(outcome.workspace);
  };

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('newWorkspace', 'New workspace')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t(
            'newWorkspaceIntro',
            'A workspace is a standard .code-workspace file listing the folders you work in.',
          )}
        </DialogContentText>

        <TextField
          autoFocus
          fullWidth
          margin="dense"
          label={t('workspaceName', 'Workspace name')}
          value={name}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
          disabled={busy}
        />

        <TextField
          fullWidth
          margin="dense"
          label={t('workspaceLocation', 'Save location')}
          value={location}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
            setLocationTouched(true);
            setLocation(event.target.value);
          }}
          disabled={busy}
        />
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>
          {locationTouched
            ? t('workspaceLocationHint', 'The workspace file is written here.')
            : t(
                'workspaceLocationDefaultHint',
                'Suggested save location — you can change it to any folder you can write.',
              )}
        </Typography>
        {rootHint && (
          <Typography variant="caption" color="warning.main" sx={{ display: 'block' }}>
            {t('workspaceLocationNotWritable', 'That suggested folder may not be writable — pick another.')}
          </Typography>
        )}

        <Typography variant="subtitle2" sx={{ mt: 1.5 }}>
          {t('workspaceFolders', 'Folders')}
        </Typography>
        {folders.map((folderPath, index) => (
          <React.Fragment key={index}>
            <TextField
              fullWidth
              margin="dense"
              label={t('workspaceFolderPath', 'Folder path')}
              value={folderPath}
              onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                setFolderPath(index, event.target.value)
              }
              disabled={busy}
            />
            <Button
              size="small"
              onClick={() => removeFolderRow(index)}
              disabled={busy}
              aria-label={t('workspaceFolderRemove', 'Remove folder')}
            >
              {t('workspaceFolderRemove', 'Remove folder')}
            </Button>
          </React.Fragment>
        ))}
        <Button
          size="small"
          onClick={() => setFolders((current) => [...current, ''])}
          disabled={busy}
          aria-label={t('workspaceFolderAdd', 'Add folder')}
        >
          {t('workspaceFolderAdd', 'Add folder')}
        </Button>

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
          disabled={busy || name.trim().length === 0}
          aria-label={t('createWorkspaceSave', 'Create workspace')}
        >
          {busy ? (
            <CircularProgress size={16} />
          ) : (
            t('createWorkspaceSave', 'Create workspace')
          )}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default CreateWorkspaceDialog;
