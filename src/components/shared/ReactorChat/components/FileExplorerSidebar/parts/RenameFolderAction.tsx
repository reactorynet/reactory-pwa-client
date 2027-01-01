import React from 'react';

/**
 * "Rename…" for a workspace folder row — the folder's **label**, not the
 * directory on disk.
 *
 * The row menu already carries a "Rename…" for items *inside* a folder
 * (`ReactoryWorkspaceRenameItem`, which is a rename on disk). A workspace folder
 * itself is not offered that one (D5) — what this action edits is the `name` the
 * `.code-workspace` file gives the entry, so the hint underneath the label says
 * so before the dialog is even open.
 */

export interface RenameFolderActionProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  folder: { name: string; path: string };
  disabled?: boolean;
  /** Close the menu and open the rename dialog for this folder. */
  onSelect: (folder: { name: string; path: string }) => void;
}

export const RENAME_FOLDER_LABEL_KEY = 'reactor.client.fileExplorer.renameFolder';
export const RENAME_FOLDER_LABEL_DEFAULT = 'Rename label…';
export const RENAME_FOLDER_HINT_KEY = 'reactor.client.fileExplorer.renameFolderHint';
export const RENAME_FOLDER_HINT_DEFAULT =
  'Changes the label in the workspace file only — the folder on disk is not renamed.';

const RenameFolderAction: React.FC<RenameFolderActionProps> = ({
  reactory,
  il8n,
  folder,
  disabled,
  onSelect,
}) => {
  const { Material } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(['material-ui.Material']);

  const { MenuItem, ListItemText } = Material.MaterialCore;

  const label =
    il8n?.t(RENAME_FOLDER_LABEL_KEY, { defaultValue: RENAME_FOLDER_LABEL_DEFAULT }) ??
    RENAME_FOLDER_LABEL_DEFAULT;
  const hint =
    il8n?.t(RENAME_FOLDER_HINT_KEY, { defaultValue: RENAME_FOLDER_HINT_DEFAULT }) ??
    RENAME_FOLDER_HINT_DEFAULT;

  return (
    <MenuItem
      data-testid="rename-folder-action"
      disabled={disabled}
      onClick={() => onSelect({ name: folder.name, path: folder.path })}
      aria-label={label}
    >
      <ListItemText primary={label} secondary={hint} />
    </MenuItem>
  );
};

export default RenameFolderAction;
