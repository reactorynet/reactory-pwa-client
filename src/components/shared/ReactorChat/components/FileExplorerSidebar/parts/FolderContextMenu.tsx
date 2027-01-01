import React from 'react';
import type { WorkspaceGitInfo } from '../hooks/useWorkspace';
import { isRepository } from './FolderGitBadge';

/**
 * The git actions of a repository folder, as a row menu (WP-10).
 *
 * It is the row menu the tree already opens — a `Menu` anchored on the row —
 * with the git items first and whatever the row already offered (item CRUD,
 * remove from workspace) passed in as `extraItems`. A folder that is not a
 * repository gets **no git items at all**: there is nothing to pull, and
 * offering it would suggest the folder was under version control when the
 * badge is telling the user it is not.
 *
 * "Configure git token…" opens the WP-08 configuration dialog; a credential is
 * never typed into the explorer.
 *
 * While an operation runs on this row every git item is disabled — the row
 * shows its progress instead, and a second action on it is refused.
 */

export type FolderGitAction = 'pull' | 'push' | 'newBranch' | 'deleteBranch' | 'configureToken';

export const FOLDER_GIT_ACTIONS: ReadonlyArray<FolderGitAction> = [
  'pull',
  'push',
  'newBranch',
  'deleteBranch',
  'configureToken',
];

export interface FolderContextMenuProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  il8n?: any;
  Material: Reactory.Client.Web.IMaterialModule;
  /** The row's git state. Git items appear only when this is a repository. */
  git?: WorkspaceGitInfo | null;
  /** True while a git operation runs on this row. */
  busy?: boolean;
  /** The repository's name, for the accessible description of the menu. */
  folderName?: string;
  /** The row's other menu items (item CRUD, remove from workspace …). */
  extraItems?: React.ReactNode;
  testId?: string;
  onClose: () => void;
  onAction: (action: FolderGitAction) => void;
}

const FolderContextMenu: React.FC<FolderContextMenuProps> = ({
  open,
  anchorEl,
  il8n,
  Material,
  git,
  busy,
  folderName,
  extraItems,
  testId = 'folder-git-menu',
  onClose,
  onAction,
}) => {
  const { Menu, MenuItem, Divider } = Material.MaterialCore;
  const repo = isRepository(git);

  const translate = (key: string, defaultValue: string) =>
    il8n?.t ? il8n.t(key, { defaultValue }) : defaultValue;

  const item = (action: FolderGitAction, key: string, label: string) => (
    <MenuItem
      key={key}
      data-testid={`menu-git-${key}`}
      disabled={busy === true}
      onClick={() => {
        if (busy === true) return;
        onClose();
        onAction(action);
      }}
    >
      {translate(`reactor.client.fileExplorer.git.${action}`, label)}
    </MenuItem>
  );

  const gitItems = repo ? (
    <>
      {item('pull', 'pull', 'Pull')}
      {item('push', 'push', 'Push')}
      {item('newBranch', 'new-branch', 'New branch…')}
      {item('deleteBranch', 'delete-branch', 'Delete branch…')}
      {item('configureToken', 'configure-token', 'Configure git token…')}
    </>
  ) : null;

  return (
    <Menu
      anchorEl={anchorEl}
      open={open}
      onClose={onClose}
      data-testid={testId}
      aria-label={
        repo && folderName
          ? translate(
              'reactor.client.fileExplorer.git.menuLabel',
              `Git actions for ${folderName}`,
            ).replace('${folderName}', folderName)
          : undefined
      }
    >
      {gitItems}
      {repo && extraItems ? <Divider key="git-divider" /> : null}
      {extraItems}
    </Menu>
  );
};

export default FolderContextMenu;
