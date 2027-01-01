import React from 'react';

/**
 * "Remove from workspace" — metadata only (decision D5).
 *
 * It takes the folder off the workspace's `folders` array and touches nothing on
 * disk. The label and the supporting copy therefore have to read as a list edit,
 * not as a delete: nothing here is red, nothing here says "delete", and the
 * action that *does* delete a folder from disk lives in `ItemActions`.
 */

export interface RemoveFolderActionProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  folder: { name: string; path: string };
  disabled?: boolean;
  /** Close the menu and drop the folder from the workspace list. */
  onSelect: (folder: { name: string; path: string }) => void;
}

export const REMOVE_FOLDER_LABEL_KEY = 'reactor.client.fileExplorer.removeFromWorkspace';
export const REMOVE_FOLDER_LABEL_DEFAULT = 'Remove from workspace';
export const REMOVE_FOLDER_HINT_KEY = 'reactor.client.fileExplorer.removeFromWorkspaceHint';
export const REMOVE_FOLDER_HINT_DEFAULT =
  'Takes the folder off this workspace list only — the folder and its files stay on disk.';

const RemoveFolderAction: React.FC<RemoveFolderActionProps> = ({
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
    il8n?.t(REMOVE_FOLDER_LABEL_KEY, { defaultValue: REMOVE_FOLDER_LABEL_DEFAULT }) ??
    REMOVE_FOLDER_LABEL_DEFAULT;
  const hint =
    il8n?.t(REMOVE_FOLDER_HINT_KEY, { defaultValue: REMOVE_FOLDER_HINT_DEFAULT }) ??
    REMOVE_FOLDER_HINT_DEFAULT;

  return (
    <MenuItem
      data-testid="remove-folder-action"
      disabled={disabled}
      onClick={() => onSelect({ name: folder.name, path: folder.path })}
      aria-label={label}
    >
      <ListItemText primary={label} secondary={hint} />
    </MenuItem>
  );
};

export default RemoveFolderAction;
