import React from 'react';
import type { WorkspaceGitInfo } from '../hooks/useWorkspace';
import { isRepository } from './FolderGitBadge';
import { gitRemoteLabel, gitRemoteTransport } from './remoteTransport';
import { GIT_ERROR_MESSAGES } from './GitOperationFeedback';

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
 *
 * **The remote's protocol is shown before the action** (WP-14,
 * REACTORY-302016408/20270101/2552218304): a label row names the remote and its
 * transport (`origin · ssh`), because an ssh remote is the one a hosted server
 * cannot use and the user should see that before pressing Pull, not learn it
 * from a refusal afterwards. Pull and Push are then disabled **only** when the
 * server says ssh is not allowed (`protocol === 'ssh' && sshAllowed === false`):
 * on a desktop install `sshAllowed` is true and the action stays enabled. An
 * absent `sshAllowed` is not a refusal either — the action is offered.
 */

export type FolderGitAction = 'pull' | 'push' | 'newBranch' | 'deleteBranch' | 'configureToken';

export const FOLDER_GIT_ACTIONS: ReadonlyArray<FolderGitAction> = [
  'pull',
  'push',
  'newBranch',
  'deleteBranch',
  'configureToken',
];

/** The git items the remote's transport can disable. */
export const TRANSPORT_GATED_ACTIONS: ReadonlyArray<FolderGitAction> = ['pull', 'push'];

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

  const transport = gitRemoteTransport(git);
  const remoteLabel = gitRemoteLabel(git, il8n);
  // Why Pull and Push are off, when they are: the server's own reason, in one
  // sentence — an ssh remote and a server that allows https token remotes only.
  const blockedReason = translate(
    'reactor.client.fileExplorer.git.remoteTransportUnsupported',
    GIT_ERROR_MESSAGES.REMOTE_TRANSPORT_UNSUPPORTED,
  );

  const item = (
    action: FolderGitAction,
    key: string,
    label: string,
    options: { disabled?: boolean; title?: string } = {},
  ) => {
    const disabled = busy === true || options.disabled === true;
    return (
      <MenuItem
        key={key}
        data-testid={`menu-git-${key}`}
        disabled={disabled}
        aria-disabled={disabled}
        title={options.title}
        onClick={() => {
          if (disabled) return;
          onClose();
          onAction(action);
        }}
      >
        {translate(`reactor.client.fileExplorer.git.${action}`, label)}
      </MenuItem>
    );
  };

  const transportGate = (action: FolderGitAction) =>
    TRANSPORT_GATED_ACTIONS.includes(action) && transport.blocked;

  const gitItems = repo ? (
    <>
      {remoteLabel ? (
        <MenuItem
          key="remote"
          disabled
          data-testid="menu-git-remote"
          data-protocol={transport.protocol ?? ''}
          data-ssh-allowed={transport.sshAllowed === null ? '' : String(transport.sshAllowed)}
        >
          {remoteLabel}
        </MenuItem>
      ) : null}
      {item('pull', 'pull', 'Pull', {
        disabled: transportGate('pull'),
        title: transportGate('pull') ? blockedReason : undefined,
      })}
      {item('push', 'push', 'Push', {
        disabled: transportGate('push'),
        title: transportGate('push') ? blockedReason : undefined,
      })}
      {transport.blocked ? (
        <MenuItem key="remote-blocked" disabled data-testid="menu-git-remote-blocked">
          {blockedReason}
        </MenuItem>
      ) : null}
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
