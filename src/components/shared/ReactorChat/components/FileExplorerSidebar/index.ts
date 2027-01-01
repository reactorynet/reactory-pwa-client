export { default } from './FileExplorerSidebar';
export { default as FileExplorerSidebar } from './FileExplorerSidebar';
export type { FileExplorerSidebarProps, DockSide } from './FileExplorerSidebar';

export { default as WorkspaceHeader } from './parts/WorkspaceHeader';
export { default as WorkspaceTree } from './parts/WorkspaceTree';
export { default as CreateWorkspaceDialog } from './parts/CreateWorkspaceDialog';
export { default as AddFolderDialog } from './parts/AddFolderDialog';
export { default as ItemActions } from './parts/ItemActions';
export { default as RemoveFolderAction } from './parts/RemoveFolderAction';
export type { ItemActionRequest, ItemActionDoneResult } from './parts/ItemActions';

export { useWorkspace, summarizeWorkspaceGit } from './hooks/useWorkspace';
export { useWorkspaceTree } from './hooks/useWorkspaceTree';
export type { Workspace, WorkspaceFolder, WorkspaceError, WorkspaceGitInfo } from './hooks/useWorkspace';
export type { TreeFile, TreeFolder } from './hooks/useWorkspaceTree';
