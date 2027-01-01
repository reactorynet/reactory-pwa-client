import React from 'react';
import type { Workspace } from '../hooks/useWorkspace';
import {
  createWorkspaceFile,
  createWorkspaceFolder,
  deleteWorkspaceItem,
  renameWorkspaceItem,
} from '../graphql/workspaceMutations';
import { workspaceErrorMessage } from './workspaceErrors';

/**
 * Item CRUD inside a workspace folder (WP-03, decision D5).
 *
 * These are the confined `ReactoryWorkspace*` mutations, never the legacy
 * `ReactoryCreateFolder` / `ReactoryDeleteFolder` stubs. Deleting a folder that
 * still holds something is refused by the server unless `recursive: true`, so
 * the dialog asks for that explicitly and only then sends it.
 */

export type ItemActionKind = 'createFile' | 'createFolder' | 'rename' | 'delete';

export interface ItemActionRequest {
  kind: ItemActionKind;
  /** The workspace folder that holds the item — absolute path of a listed folder. */
  folder: string;
  /**
   * The path acted on: the folder a new item is created in for the create
   * actions, the item itself for rename and delete.
   */
  path: string;
  /** The folder to re-list once the action succeeded. */
  parentPath: string;
  /** Current leaf name, for rename and for the delete confirmation copy. */
  name?: string;
  /** True when the target is a folder. */
  isFolder?: boolean;
  /** True when the folder is known to still hold something. */
  nonEmpty?: boolean;
}

export interface ItemActionDoneResult {
  workspace: Workspace | null;
  /** The path whose listing the tree should re-list. */
  path: string;
}

export interface ItemActionsProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  /** Absolute path of the active `.code-workspace` file. */
  workspace: string;
  request: ItemActionRequest | null;
  onClose: () => void;
  onDone: (result: ItemActionDoneResult) => void;
}

const TITLES: Record<ItemActionKind, { key: string; defaultValue: string }> = {
  createFile: { key: 'itemCreateFile', defaultValue: 'New file' },
  createFolder: { key: 'itemCreateFolder', defaultValue: 'New folder' },
  rename: { key: 'itemRename', defaultValue: 'Rename' },
  delete: { key: 'itemDelete', defaultValue: 'Delete' },
};

const CONFIRM_LABELS: Record<ItemActionKind, { key: string; defaultValue: string }> = {
  createFile: { key: 'itemCreate', defaultValue: 'Create' },
  createFolder: { key: 'itemCreate', defaultValue: 'Create' },
  rename: { key: 'itemRenameAction', defaultValue: 'Rename' },
  delete: { key: 'itemDeleteAction', defaultValue: 'Delete' },
};

/**
 * The one dialog behind create file / create folder / rename / delete.
 *
 * It is a single part rather than four dialogs so the four actions share one
 * busy state, one error surface and one place where the `ReactoryWorkspace*`
 * mutations are called.
 */
const ItemActions: React.FC<ItemActionsProps> = ({
  reactory,
  il8n,
  workspace,
  request,
  onClose,
  onDone,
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
    Checkbox,
    FormControlLabel,
    Typography,
    CircularProgress,
  } = Material.MaterialCore;

  const [name, setName] = React.useState('');
  const [recursive, setRecursive] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Set when the server refused a folder delete with DIRECTORY_NOT_EMPTY, i.e.
  // the folder holds something the client had not listed (never expanded).
  const [refusedNotEmpty, setRefusedNotEmpty] = React.useState(false);

  const kind = request?.kind ?? null;

  React.useEffect(() => {
    setName(request?.kind === 'rename' ? request.name ?? '' : '');
    setRecursive(false);
    setError(null);
    setBusy(false);
    setRefusedNotEmpty(false);
  }, [request]);

  if (!request || !kind) return null;

  const t = (key: string, defaultValue: string) =>
    il8n?.t(`reactor.client.fileExplorer.${key}`, { defaultValue }) ?? defaultValue;

  const isFolder = request.isFolder === true;
  const needsName = kind !== 'delete';
  const needsRecursive = kind === 'delete' && isFolder;
  // A folder known to hold something — from its listing, or because the server
  // answered DIRECTORY_NOT_EMPTY — cannot be deleted without saying so.
  const mustConfirmContents =
    needsRecursive && (request.nonEmpty === true || refusedNotEmpty);
  const trimmed = name.trim();
  const confirmDisabled =
    busy || (needsName && trimmed.length === 0) || (mustConfirmContents && !recursive);

  const handleConfirm = async () => {
    setBusy(true);
    setError(null);

    let outcome;
    switch (kind) {
      case 'createFile':
        outcome = await createWorkspaceFile(reactory, {
          workspace,
          folder: request.folder,
          path: request.path,
          name: trimmed,
        });
        break;
      case 'createFolder':
        outcome = await createWorkspaceFolder(reactory, {
          workspace,
          folder: request.folder,
          path: request.path,
          name: trimmed,
        });
        break;
      case 'rename':
        outcome = await renameWorkspaceItem(reactory, {
          workspace,
          folder: request.folder,
          path: request.path,
          name: trimmed,
        });
        break;
      case 'delete':
      default:
        outcome = await deleteWorkspaceItem(reactory, {
          workspace,
          folder: request.folder,
          path: request.path,
          recursive: needsRecursive ? recursive : false,
        });
        break;
    }

    setBusy(false);

    if (!outcome.ok) {
      // A folder the tree had never listed is only discovered to be non-empty
      // here. Turn the refusal into the confirmation rather than making the
      // user read the error and start over: tick the box, say why, stay open.
      if (outcome.error.code === 'DIRECTORY_NOT_EMPTY' && needsRecursive) {
        setRefusedNotEmpty(true);
        setRecursive(true);
        setError(null);
        return;
      }
      setError(workspaceErrorMessage(outcome.error.code, outcome.error.message, il8n));
      return;
    }

    onDone({ workspace: outcome.workspace, path: request.parentPath });
  };

  const title = TITLES[kind];
  const confirmLabel = CONFIRM_LABELS[kind];

  return (
    <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t(title.key, title.defaultValue)}</DialogTitle>
      <DialogContent>
        {kind === 'delete' ? (
          <>
            <DialogContentText>
              {isFolder
                ? t(
                    'itemDeleteFolderQuestion',
                    'Delete this folder from disk? This cannot be undone.',
                  )
                : t('itemDeleteFileQuestion', 'Delete this file from disk? This cannot be undone.')}
            </DialogContentText>
            <Typography variant="body2" sx={{ mt: 0.5, fontWeight: 600 }}>
              {request.name}
            </Typography>
          </>
        ) : (
          <DialogContentText>
            {kind === 'rename'
              ? t('itemRenamePrompt', 'New name for this item')
              : t('itemCreatePrompt', 'Name for the new item')}
          </DialogContentText>
        )}

        {needsName && (
          <TextField
            autoFocus
            fullWidth
            margin="dense"
            label={t('itemName', 'Name')}
            value={name}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setName(event.target.value)}
            disabled={busy}
          />
        )}

        {refusedNotEmpty && (
          <Typography role="alert" color="warning.main" variant="body2" sx={{ mt: 1 }}>
            {t(
              'itemDeleteNotEmpty',
              'That folder is not empty. Tick below to delete it and everything in it.',
            )}
          </Typography>
        )}

        {needsRecursive && (
          <FormControlLabel
            sx={{ mt: 1 }}
            control={
              <Checkbox
                checked={recursive}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  setRecursive(event.target.checked)
                }
                disabled={busy}
                slotProps={{ input: { 'aria-label': t('itemDeleteRecursive', 'Delete contents too') } }}
              />
            }
            label={t(
              'itemDeleteRecursive',
              'Delete the folder and everything in it (recursive)',
            )}
          />
        )}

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
          color={kind === 'delete' ? 'error' : 'primary'}
          onClick={handleConfirm}
          disabled={confirmDisabled}
          aria-label={t(confirmLabel.key, confirmLabel.defaultValue)}
        >
          {busy ? <CircularProgress size={16} /> : t(confirmLabel.key, confirmLabel.defaultValue)}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default ItemActions;
