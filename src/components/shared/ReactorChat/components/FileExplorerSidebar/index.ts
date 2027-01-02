export { default } from './FileExplorerSidebar';
export { default as FileExplorerSidebar } from './FileExplorerSidebar';
export type { FileExplorerSidebarProps, DockSide } from './FileExplorerSidebar';

export { default as WorkspaceHeader } from './parts/WorkspaceHeader';
export { default as WorkspaceTree } from './parts/WorkspaceTree';
export { default as CreateWorkspaceDialog } from './parts/CreateWorkspaceDialog';
export { default as AddFolderDialog } from './parts/AddFolderDialog';
export { default as FolderPickerDialog } from './parts/FolderPickerDialog';
export type { FolderPickerDialogProps } from './parts/FolderPickerDialog';
export { default as RenameFolderDialog } from './parts/RenameFolderDialog';
export type { RenameFolderDialogProps } from './parts/RenameFolderDialog';
export { default as RenameFolderAction } from './parts/RenameFolderAction';
export { default as ItemActions } from './parts/ItemActions';
export { default as RemoveFolderAction } from './parts/RemoveFolderAction';
export type { ItemActionRequest, ItemActionDoneResult } from './parts/ItemActions';

// Git UI (WP-10): the badge, the row menu, the branch dialog and the feedback.
export { default as FolderGitBadge } from './parts/FolderGitBadge';
export {
  gitBadgeState,
  gitBadgeTooltip,
  gitBadgeBranchLabel,
  isDetachedHead,
  isRepository,
  GIT_BADGE_COLORS,
} from './parts/FolderGitBadge';
export { default as FolderContextMenu } from './parts/FolderContextMenu';
export type { FolderGitAction, FolderContextMenuProps } from './parts/FolderContextMenu';
export { default as BranchDialog } from './parts/BranchDialog';
export { default as GitOperationFeedback, RowGitProgress } from './parts/GitOperationFeedback';
export {
  gitErrorMessage,
  GIT_ERROR_MESSAGES,
  GIT_ERROR_CODES,
} from './parts/GitOperationFeedback';
export type { GitNotice, GitErrorMessage } from './parts/GitOperationFeedback';

// WP-14 — the remote's transport, read beside the deployment's ssh answer.
export {
  gitRemoteTransport,
  gitRemoteLabel,
  gitRemoteProtocol,
  gitSshAllowed,
  primaryRemote,
  SSH_PROTOCOL,
} from './parts/remoteTransport';
export type { GitRemoteTransport } from './parts/remoteTransport';

// WP-11 — the tenant feature flag that guards the workspace and git writes.
export { useWorkspaceGitEnabled } from './hooks/useWorkspaceGitEnabled';
export type { WorkspaceGitGate } from './hooks/useWorkspaceGitEnabled';
export {
  workspaceErrorMessage,
  WORKSPACE_ERROR_MESSAGES,
  WORKSPACE_ERROR_CODES,
  WORKSPACE_GIT_FEATURE_FQN,
  FEATURE_DISABLED_CODE,
  FEATURE_DISABLED_MESSAGE,
  FOLDER_EXISTS_MESSAGE,
  FOLDER_MISSING_MESSAGE,
  INVALID_PATH_MESSAGE,
} from './parts/workspaceErrors';

export { useWorkspace, summarizeWorkspaceGit } from './hooks/useWorkspace';
export { useWorkspaceTree } from './hooks/useWorkspaceTree';
export { useWorkspaceGitActions } from './hooks/useWorkspaceGitActions';
export { useFolderGitInfo } from './hooks/useFolderGitInfo';
export type { Workspace, WorkspaceFolder, WorkspaceError, WorkspaceGitInfo } from './hooks/useWorkspace';
export type { TreeFile, TreeFolder } from './hooks/useWorkspaceTree';
