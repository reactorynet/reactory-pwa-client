import React from 'react';
import { addWorkspaceFolder } from '../graphql/workspaceMutations';
import useWorkspaceTree, { type TreeFolder } from '../hooks/useWorkspaceTree';
import type { Workspace } from '../hooks/useWorkspace';
import { workspaceErrorMessage } from './workspaceErrors';

/**
 * The folder picker: a browse-only slice of the explorer.
 *
 * Typing a path into `AddFolderDialog` means the user has to know the full path
 * before they can add a folder. This dialog answers the other half of that
 * question — "show me what is there and let me tick it" — and it is deliberately
 * *only* that: no pinning, no preview, no create / rename / delete, no git badge
 * or git action, no workspace switch, no drag and drop, and **folders only**
 * (files are not listed at all, because there is nothing a file could be
 * selected for here).
 *
 * It reads the same way the explorer does, through the same hook
 * (`useWorkspaceTree`) and so the same `ReactoryUserFiles(path, workspace,
 * loadOptions)` query, lazily listing a folder the first time it is expanded.
 * The listing is asked for **without** a workspace scope on purpose: the user is
 * browsing the folders they may reach, not the folders the workspace already
 * lists — the ones it does list are the ones that come back `FOLDER_EXISTS`.
 *
 * Folders can be ticked at any depth and the tick survives collapsing and
 * expanding. "Add selected" adds them one at a time, because the server takes
 * one folder per `ReactoryAddWorkspaceFolder` call, and a refusal on one folder
 * (already in the workspace, not on disk, feature disabled) is reported against
 * that folder without stopping the rest. The workspace the last successful add
 * answered is handed to `onAdded` once, so the tree refreshes in one go.
 */

export interface FolderPickerDialogProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  /** Absolute path of the active `.code-workspace` file — what a pick adds to. */
  workspace: string;
  /** A folder to start with selected, e.g. the row the dialog was opened on. */
  initialPath?: string;
  /**
   * Close the picker. The dialog answers with how many folders a finished batch
   * added, so the caller can close whatever opened it.
   */
  onClose: (outcome?: { added: number }) => void;
  /**
   * The workspace after the last folder of a batch was added — called once per
   * confirmed batch, never once per folder.
   */
  onAdded: (workspace: Workspace) => void;
}

interface PickedFolder {
  name: string;
  path: string;
}

const basenameOf = (folderPath: string): string => {
  const trimmed = String(folderPath ?? '').replace(/\/+$/, '');
  const index = trimmed.lastIndexOf('/');
  return index >= 0 ? trimmed.slice(index + 1) || trimmed : trimmed;
};

const FolderPickerDialog: React.FC<FolderPickerDialogProps> = ({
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
    Box,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogContentText,
    DialogActions,
    Button,
    Typography,
    IconButton,
    Checkbox,
    CircularProgress,
  } = Material.MaterialCore;

  const { ExpandMore, ChevronRight } = Material.MaterialIcons;

  const t = (key: string, defaultValue: string) =>
    il8n?.t(`reactor.client.fileExplorer.${key}`, { defaultValue }) ?? defaultValue;

  // The user's home is the root (`/`), listed the way the explorer lists it and
  // never scoped to the workspace: the picker adds folders the workspace does
  // not hold yet.
  const treeState = useWorkspaceTree({
    reactory,
    open: true,
    workspace: null,
    showHidden: false,
  });

  const [selected, setSelected] = React.useState<PickedFolder[]>(() =>
    initialPath && initialPath.trim().length > 0
      ? [{ name: basenameOf(initialPath.trim()), path: initialPath.trim() }]
      : [],
  );
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<string[]>([]);

  const selectedPaths = React.useMemo(() => selected.map((folder) => folder.path), [selected]);

  const toggleSelected = React.useCallback((folder: PickedFolder) => {
    setSelected((previous) =>
      previous.some((entry) => entry.path === folder.path)
        ? previous.filter((entry) => entry.path !== folder.path)
        : [...previous, folder],
    );
  }, []);

  const summary =
    selected.length === 0
      ? t('pickerNoFoldersSelected', 'No folders selected')
      : selected.length === 1
        ? t('pickerOneFolderSelected', '1 folder selected')
        : t('pickerFoldersSelected', '{count} folders selected').replace(
            '{count}',
            String(selected.length),
          );

  const handleAdd = async () => {
    if (busy || selected.length === 0) return;

    setBusy(true);
    setErrors([]);

    let lastWorkspace: Workspace | null = null;
    const added: string[] = [];
    const failures: string[] = [];

    // One folder per call — the server takes a single folder — and one refusal
    // never stops the folders after it.
    for (const folder of selected) {
      // eslint-disable-next-line no-await-in-loop
      const outcome = await addWorkspaceFolder(reactory, workspace, {
        path: folder.path,
        name: null,
      });
      if (outcome.ok) {
        lastWorkspace = outcome.workspace;
        added.push(folder.path);
      } else {
        failures.push(
          `${folder.name}: ${workspaceErrorMessage(
            outcome.error.code,
            outcome.error.message,
            il8n,
          )}`,
        );
        reactory.error('FolderPickerDialog: add folder to workspace failed', outcome.error);
      }
    }

    setBusy(false);

    if (lastWorkspace) onAdded(lastWorkspace);

    if (failures.length > 0) {
      // The folders that went in leave the selection; the refused ones stay
      // ticked, so a second press retries only what is left.
      setSelected((previous) => previous.filter((entry) => !added.includes(entry.path)));
      setErrors(failures);
      return;
    }

    setSelected([]);
    onClose({ added: added.length });
  };

  const renderFolder = (folder: TreeFolder, depth: number): React.ReactNode => {
    const isExpanded = treeState.expanded.has(folder.path);
    const isLoading = treeState.loadingPaths.has(folder.path);
    const isSelected = selectedPaths.includes(folder.path);

    const expandLabel = (
      isExpanded
        ? t('pickerCollapseFolder', 'Collapse {folder}')
        : t('pickerExpandFolder', 'Expand {folder}')
    ).replace('{folder}', folder.name);

    return (
      <React.Fragment key={folder.path}>
        <Box
          data-testid={`picker-row-${folder.path}`}
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            pl: 0.5 + depth * 1.5,
            py: 0.25,
          }}
        >
          <IconButton
            size="small"
            aria-label={expandLabel}
            disabled={busy}
            onClick={() => treeState.toggleFolder(folder.path, folder.loaded)}
          >
            {isExpanded ? <ExpandMore fontSize="small" /> : <ChevronRight fontSize="small" />}
          </IconButton>

          <Checkbox
            checked={isSelected}
            disabled={busy}
            slotProps={{ input: { 'aria-label': folder.name } }}
            onChange={() => toggleSelected({ name: folder.name, path: folder.path })}
          />

          <Box
            data-testid={`picker-name-${folder.path}`}
            sx={{
              typography: 'body2',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {folder.name}
          </Box>

          {isLoading && <CircularProgress size={12} />}
        </Box>

        {isExpanded &&
          folder.children.map((child) => renderFolder(child, depth + 1))}
      </React.Fragment>
    );
  };

  const rows = treeState.tree.children;

  return (
    <Dialog open onClose={busy ? undefined : () => onClose()} fullWidth maxWidth="sm">
      <DialogTitle>{t('pickerTitle', 'Choose folders to add')}</DialogTitle>
      <DialogContent>
        <DialogContentText>
          {t(
            'pickerIntro',
            'Browse the folders you can reach and tick the ones to add to this workspace.',
          )}
        </DialogContentText>

        <Box
          data-testid="folder-picker-tree"
          role="tree"
          aria-label={t('pickerTreeLabel', 'Folders')}
          sx={{
            mt: 1,
            maxHeight: 320,
            overflow: 'auto',
            border: '1px solid',
            borderColor: 'divider',
            borderRadius: 1,
          }}
        >
          {rows.length === 0 ? (
            <Typography variant="body2" color="text.secondary" sx={{ p: 1 }} data-testid="picker-empty">
              {t('pickerEmpty', 'No folders are listed here.')}
            </Typography>
          ) : (
            rows.map((folder) => renderFolder(folder, 0))
          )}
        </Box>

        <Box sx={{ mt: 1 }}>
          <Box data-testid="picker-selection-summary" sx={{ typography: 'body2' }}>
            {summary}
          </Box>
          {selected.length > 0 && (
            <Box data-testid="picker-selection-list" sx={{ mt: 0.5 }}>
              {selected.map((folder) => (
                <Box
                  key={folder.path}
                  data-testid="picker-selected-folder"
                  sx={{ typography: 'caption', color: 'text.secondary', display: 'block' }}
                >
                  {folder.path}
                </Box>
              ))}
            </Box>
          )}
        </Box>

        {errors.length > 0 && (
          <Box data-testid="picker-errors" sx={{ mt: 1 }}>
            {errors.map((line) => (
              <Typography key={line} role="alert" color="error" variant="body2">
                {line}
              </Typography>
            ))}
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose()} disabled={busy}>
          {t('cancel', 'Cancel')}
        </Button>
        <Button
          variant="contained"
          onClick={handleAdd}
          disabled={busy || selected.length === 0}
          aria-label={t('pickerAddSelected', 'Add selected')}
        >
          {busy ? <CircularProgress size={16} /> : t('pickerAddSelected', 'Add selected')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default FolderPickerDialog;
