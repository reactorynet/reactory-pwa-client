import React from 'react';
import { ChatState } from '../../types';
import useDesktopEnvironment from '../../hooks/useDesktopEnvironment';
import File from '@reactory/client-core/components/shared/File';
import { glassPanelSx } from '../../utils';
import { useWorkspace } from './hooks/useWorkspace';
import { useWorkspaceTree, TreeFile } from './hooks/useWorkspaceTree';
import WorkspaceHeader, { DockSide } from './parts/WorkspaceHeader';
import WorkspaceTree from './parts/WorkspaceTree';
import CreateWorkspaceDialog from './parts/CreateWorkspaceDialog';
import AddFolderDialog from './parts/AddFolderDialog';
import RenameFolderDialog from './parts/RenameFolderDialog';
import ItemActions, { ItemActionRequest } from './parts/ItemActions';
import BranchDialog from './parts/BranchDialog';
import GitOperationFeedback from './parts/GitOperationFeedback';
import type { FolderGitAction } from './parts/FolderContextMenu';
import { useFolderGitInfo } from './hooks/useFolderGitInfo';
import { useWorkspaceGitActions } from './hooks/useWorkspaceGitActions';
import { useWorkspaceGitEnabled } from './hooks/useWorkspaceGitEnabled';
import {
  FEATURE_DISABLED_CODE,
  FEATURE_DISABLED_MESSAGE,
  workspaceErrorMessage,
} from './parts/workspaceErrors';
import { removeWorkspaceFolder } from './graphql/workspaceMutations';
import { Workspace, WorkspaceGitInfo } from './hooks/useWorkspace';
import type { TreeFolder } from './hooks/useWorkspaceTree';
import GitConfigDialog from '../../../GitConfiguration/GitConfigDialog';
import { hostFromWebUrl } from '../../../GitConfiguration/remotes';

/**
 * The ReactorChat file explorer's layout: the resizable sidebar, the preview
 * drawer, and the wiring between the workspace read model, the tree and the
 * workspace dialogs.
 *
 * The monolith this was split out of (WP-09) is spread over:
 *   `graphql/`  the reads and writes it calls,
 *   `hooks/`    the workspace read model and the tree state,
 *   `parts/`    the header, the tree, and every dialog.
 */

/**
 * Convert a file path as returned by `ReactoryUserFiles` into the form
 * `<File scope="user" />` expects: a path rooted at the user's home folder
 * with a leading `/`.
 *
 * Two input shapes are possible depending on server config:
 *   1. Non-desktop: `/profiles/{userId}/files/{partnerId}/home/docs/note.md`
 *      → strip the profile prefix.
 *   2. Desktop / legacy: already a relative or absolute path.
 *
 * In all cases the result is normalised to start with `/` so the server's
 * user-scope resolver has an unambiguous root.
 */
function toUserHomeRelative(p: string): string {
  const profileMatch = p.match(/^\/profiles\/[^/]+\/files\/[^/]+\/home\/(.*)$/);
  const stripped = profileMatch ? profileMatch[1] : p.replace(/^\/+/, '');
  return `/${stripped}`;
}

/**
 * One sentence for a workspace read failure, with the server's own message
 * kept alongside it. The code drives the opening clause so the common cases
 * read as an explanation rather than as a code and a stack of text.
 */
function workspaceErrorCopy(
  error: { code: string; message: string },
  workspaceName: string | null,
): string {
  const label = workspaceName || 'The workspace';
  switch (error.code) {
    case 'WORKSPACE_NOT_FOUND':
      return `${label} could not be found — it may have been moved or deleted. ${error.message}`;
    case 'WORKSPACE_INVALID':
      return `${label} could not be read as a workspace file. ${error.message}`;
    case 'PATH_OUTSIDE_WORKSPACE':
      return `${label} points outside the folders you can reach. ${error.message}`;
    case 'ACCESS_DENIED':
      return `You do not have access to ${label}. ${error.message}`;
    case FEATURE_DISABLED_CODE:
      // WP-11 — a read the flag refuses. It should not happen: reading a
      // `.code-workspace` file is deliberately outside the flag. Stated plainly
      // rather than as a code, in case the server ever changes its mind.
      return FEATURE_DISABLED_MESSAGE;
    default:
      return `${label} could not be loaded. ${error.message}`;
  }
}

const FILE_PREVIEW_WIDTH = 520;
const MIN_PREVIEW_WIDTH = 320;
const MAX_PREVIEW_WIDTH = 1200;
const MIN_SIDEBAR_WIDTH = 240;
const MAX_SIDEBAR_WIDTH = 800;
const DRAG_HANDLE_WIDTH = 6;

const DRAG_HANDLE_SX = {
  width: DRAG_HANDLE_WIDTH,
  flexShrink: 0,
  cursor: 'col-resize',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  bgcolor: 'transparent',
  '&:hover': {
    bgcolor: 'action.hover',
  },
  '&:hover .drag-indicator': {
    opacity: 1,
  },
  transition: 'background-color 0.15s',
  zIndex: 1,
} as const;

export type { DockSide };

export interface FileExplorerSidebarProps {
  open: boolean;
  dock: DockSide;
  activeWorkspace?: string | null;
  activeWorkspaceName?: string | null;
  onDockChange: (dock: DockSide) => void;
  onClose: () => void;
  onWorkspaceChange?: (workspace: string | null, workspaceName: string | null) => void;
  reactory: Reactory.Client.ReactorySDK;
  chatState?: ChatState;
  /** Pin an existing cataloged file (or desktop reference when referenceOnly). */
  onPinFile?: (
    fileId: string,
    path: string,
    options?: { referenceOnly?: boolean },
  ) => Promise<void>;
  onUnpinFile?: (fileId: string, path: string) => Promise<void>;
  onPinFolder?: (path: string, name: string) => Promise<void>;
  onUnpinFolder?: (path: string, name: string) => Promise<void>;
  /** Set by the chat toolbar's "New workspace" entry point. */
  createWorkspaceOpen?: boolean;
  onCreateWorkspaceOpenChange?: (open: boolean) => void;
  il8n: any;
}

const FileExplorerSidebar: React.FC<FileExplorerSidebarProps> = ({
  open,
  dock,
  activeWorkspace: propsActiveWorkspace,
  activeWorkspaceName: propsActiveWorkspaceName,
  onDockChange,
  onClose,
  onWorkspaceChange,
  reactory,
  chatState,
  onPinFile,
  onUnpinFile,
  onPinFolder,
  onUnpinFolder,
  createWorkspaceOpen,
  onCreateWorkspaceOpenChange,
  il8n,
}) => {
  const { Material } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(['material-ui.Material']);

  const { Box, Paper, Typography, IconButton, Drawer, Alert } = Material.MaterialCore;
  const { Close } = Material.MaterialIcons;

  /**
   * WP-11 — the tenant's `core.WorkspaceGit@1.0.0`. The server refuses every
   * workspace write and every git call while it is off, so the explorer does
   * not offer them: no "New workspace", no add/remove folder, no item CRUD, no
   * git menu and no token configuration. Opening a `.code-workspace` and
   * browsing its folders stays available — reads are deliberately outside the
   * flag.
   *
   * A flag that has not resolved yet counts as off (the hook answers its
   * `false` default), and nothing here closes an already-open workspace: the
   * gate decides what is *offered*, never what is shown.
   */
  const { writesEnabled } = useWorkspaceGitEnabled();

  /** The col-resize grip shared by the sidebar and the preview drawer. */
  const DragHandle: React.FC<{ onMouseDown: (event: React.MouseEvent) => void }> = ({
    onMouseDown,
  }) => (
    <Box onMouseDown={onMouseDown} sx={DRAG_HANDLE_SX}>
      <Box
        className="drag-indicator"
        sx={{
          width: 3,
          height: 40,
          borderRadius: 1,
          bgcolor: 'divider',
          opacity: 0.4,
          transition: 'opacity 0.15s',
        }}
      />
    </Box>
  );

  const [showHidden, setShowHidden] = React.useState(false);
  const [previewFile, setPreviewFile] = React.useState<TreeFile | null>(null);
  const [activeWorkspace, setActiveWorkspace] = React.useState<string | null>(
    () => propsActiveWorkspace ?? chatState?.fileExplorer?.activeWorkspace ?? null,
  );
  const [activeWorkspaceName, setActiveWorkspaceName] = React.useState<string | null>(
    () => propsActiveWorkspaceName ?? chatState?.fileExplorer?.activeWorkspaceName ?? null,
  );

  const [createOpen, setCreateOpen] = React.useState(false);
  const [addFolderOpen, setAddFolderOpen] = React.useState(false);
  const [addFolderSeed, setAddFolderSeed] = React.useState<string | undefined>(undefined);
  const [renameFolder, setRenameFolder] = React.useState<{ name: string; path: string } | null>(
    null,
  );
  const [itemAction, setItemAction] = React.useState<ItemActionRequest | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  // WP-10: the branch dialog of one repository, the git token configuration
  // (WP-08), and the wallet key chosen per host in that dialog.
  const [branchDialog, setBranchDialog] = React.useState<{
    folder: string;
    name: string;
    intent: 'create' | 'delete';
  } | null>(null);
  const [gitConfigOpen, setGitConfigOpen] = React.useState(false);
  const [credentialRefs, setCredentialRefs] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (propsActiveWorkspace !== undefined) {
      setActiveWorkspace(propsActiveWorkspace);
    }
  }, [propsActiveWorkspace]);

  React.useEffect(() => {
    if (propsActiveWorkspaceName !== undefined) {
      setActiveWorkspaceName(propsActiveWorkspaceName);
    }
  }, [propsActiveWorkspaceName]);

  // The chat toolbar can ask for the create dialog directly.
  React.useEffect(() => {
    if (!createWorkspaceOpen) return;
    if (writesEnabled) {
      setCreateOpen(true);
      setActionError(null);
      return;
    }
    // WP-11 — the toolbar entry outlives the flag: say why the dialog does not
    // open, rather than doing nothing at all.
    setActionError(FEATURE_DISABLED_MESSAGE);
  }, [createWorkspaceOpen, writesEnabled]);

  const closeCreateWorkspace = React.useCallback(() => {
    setCreateOpen(false);
    onCreateWorkspaceOpenChange?.(false);
  }, [onCreateWorkspaceOpenChange]);

  const workspaceState = useWorkspace(reactory, activeWorkspace, open);
  const treeState = useWorkspaceTree({
    reactory,
    open,
    workspace: activeWorkspace,
    showHidden,
  });

  /**
   * The git state of the workspace folders, as the payload reports it. It is
   * re-derived when the payload is re-read, which is the only refresh path —
   * there are no websockets.
   */
  const fromWorkspaceGit = React.useMemo(() => {
    const map: Record<string, WorkspaceGitInfo | null> = {};
    for (const folder of workspaceState.folders) {
      map[folder.path] = folder.git ?? null;
    }
    return map;
  }, [workspaceState.folders]);

  /**
   * Every row's badge source: the payload, a nested repository resolved on
   * expand (Q1), or what a mutation just answered.
   */
  const { gitFor, setGit: setFolderGit, reset: resetFolderGit } = useFolderGitInfo({
    reactory,
    workspace: activeWorkspace,
    tree: treeState.tree,
    expanded: treeState.expanded,
    fromWorkspace: fromWorkspaceGit,
  });

  /** The git mutations: one per row at a time, mapped refusals, a notice. */
  const {
    busyLabel: gitBusyLabel,
    notice: gitNotice,
    dismissNotice: dismissGitNotice,
    announce: announceGitNotice,
    failedPath: gitFailedPath,
    pull: gitPullAction,
    push: gitPushAction,
  } = useWorkspaceGitActions({
    reactory,
    workspace: activeWorkspace,
    il8n,
    onApplied: React.useCallback(
      (folder: string, git: WorkspaceGitInfo | null) => {
        // The answer is the repository as the operation left it, so the badge
        // follows at once; the workspace is re-read behind it.
        setFolderGit(folder, git);
        if (workspaceState.workspace) workspaceState.reload();
      },
      [setFolderGit, workspaceState],
    ),
  });

  /**
   * The wallet key to send with a git mutation: the one the user bound to the
   * repository's host in the git configuration dialog. A credential is never
   * typed here, and without a host there is nothing to send — the server then
   * resolves the caller's own wallet entry itself.
   */
  const credentialFor = React.useCallback(
    (folderPath: string): string | null => {
      const git = gitFor(folderPath);
      const webUrl = git?.remotes?.[0]?.webUrl ?? null;
      const host = webUrl ? hostFromWebUrl(webUrl) : null;
      return host ? credentialRefs[host] ?? null : null;
    },
    [credentialRefs, gitFor],
  );

  // Resizable preview drawer width state
  const [previewWidth, setPreviewWidth] = React.useState<number>(() => {
    try {
      const saved = localStorage.getItem('reactorChat.filePreviewWidth');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= MIN_PREVIEW_WIDTH && val <= MAX_PREVIEW_WIDTH) return val;
      }
    } catch { /* ignore */ }
    return FILE_PREVIEW_WIDTH;
  });

  const isPreviewDragging = React.useRef(false);
  const previewRafId = React.useRef<number>(0);

  const handlePreviewMouseDown = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isPreviewDragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (ev: MouseEvent) => {
      if (!isPreviewDragging.current) return;
      if (previewRafId.current) cancelAnimationFrame(previewRafId.current);
      previewRafId.current = requestAnimationFrame(() => {
        let newWidth = window.innerWidth - ev.clientX;
        newWidth = Math.min(Math.floor(window.innerWidth * 0.95), Math.max(MIN_PREVIEW_WIDTH, newWidth));
        setPreviewWidth(newWidth);
      });
    };

    const onMouseUp = () => {
      isPreviewDragging.current = false;
      if (previewRafId.current) cancelAnimationFrame(previewRafId.current);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      try {
        setPreviewWidth((current) => {
          localStorage.setItem('reactorChat.filePreviewWidth', String(current));
          return current;
        });
      } catch { /* ignore */ }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, []);

  const [sidebarWidth, setSidebarWidth] = React.useState<number>(() => {
    try {
      const saved = localStorage.getItem('reactorChat.fileExplorerWidth');
      if (saved) {
        const val = parseInt(saved, 10);
        if (!isNaN(val) && val >= MIN_SIDEBAR_WIDTH && val <= MAX_SIDEBAR_WIDTH) return val;
      }
    } catch { /* ignore */ }
    return 320;
  });

  const containerRef = React.useRef<HTMLDivElement>(null);
  const isDragging = React.useRef(false);
  const rafId = React.useRef<number>(0);

  const handleMouseDown = React.useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    isDragging.current = true;
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    const onMouseMove = (ev: MouseEvent) => {
      if (!isDragging.current) return;
      if (rafId.current) cancelAnimationFrame(rafId.current);
      rafId.current = requestAnimationFrame(() => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;

        let newWidth = 320;
        if (dock === 'right') {
          // If docked on the right, distance from mouse to the right edge of the sidebar
          newWidth = rect.right - ev.clientX;
        } else {
          // If docked on the left, distance from the left edge of the sidebar to the mouse
          newWidth = ev.clientX - rect.left;
        }

        newWidth = Math.min(MAX_SIDEBAR_WIDTH, Math.max(MIN_SIDEBAR_WIDTH, newWidth));
        setSidebarWidth(newWidth);
      });
    };

    const onMouseUp = () => {
      isDragging.current = false;
      if (rafId.current) cancelAnimationFrame(rafId.current);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      try {
        setSidebarWidth((current) => {
          localStorage.setItem('reactorChat.fileExplorerWidth', String(current));
          return current;
        });
      } catch { /* ignore */ }
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, [dock]);

  React.useEffect(() => {
    return () => {
      if (rafId.current) cancelAnimationFrame(rafId.current);
      if (previewRafId.current) cancelAnimationFrame(previewRafId.current);
    };
  }, []);

  const isNarrowScreen = React.useMemo(() => {
    const width = window.innerWidth || document.documentElement.clientWidth;
    return width < 900;
  }, []);

  const desktopEnv = useDesktopEnvironment();

  /** Open a workspace: the tree and the workspace read model follow the path. */
  const openWorkspace = React.useCallback(
    (workspacePath: string | null, workspaceName: string | null) => {
      setActiveWorkspace(workspacePath);
      setActiveWorkspaceName(workspaceName);
      setPreviewFile(null);
      onWorkspaceChange?.(workspacePath, workspaceName);
    },
    [onWorkspaceChange],
  );

  const handleOpenWorkspace = React.useCallback(
    (e: React.MouseEvent, file: TreeFile) => {
      e.stopPropagation();
      const wsPath = file.path || file.name;
      const rawName = file.name || 'Workspace';
      const cleanName = rawName.replace(/\.code-workspace$/i, '');
      openWorkspace(wsPath, cleanName);
    },
    [openWorkspace],
  );

  const handleCloseWorkspace = React.useCallback(() => {
    openWorkspace(null, null);
  }, [openWorkspace]);

  const handleWorkspaceCreated = React.useCallback(
    (workspace: Workspace) => {
      closeCreateWorkspace();
      openWorkspace(workspace.path, workspace.name);
      workspaceState.reload();
    },
    [closeCreateWorkspace, openWorkspace, workspaceState],
  );

  const handleRefresh = React.useCallback(() => {
    treeState.reload();
    workspaceState.reload({ refresh: true });
    // The refresh button is the only force: forget the nested readings too, so
    // the next expand asks the server again.
    resetFolderGit();
  }, [resetFolderGit, treeState, workspaceState]);

  /** After any workspace write: re-read the model and the affected listing. */
  const handleWorkspaceMutated = React.useCallback(
    (workspace: Workspace | null, path?: string) => {
      setActionError(null);
      if (workspace?.path && workspace.path !== activeWorkspace) {
        openWorkspace(workspace.path, workspace.name);
        return;
      }
      if (workspaceState.workspace) workspaceState.reload();
      if (path) treeState.refreshPath(path);
    },
    [activeWorkspace, openWorkspace, treeState, workspaceState],
  );

  const handleItemActionDone = React.useCallback(
    (result: { workspace: Workspace | null; path: string }) => {
      setItemAction(null);
      handleWorkspaceMutated(result.workspace, result.path);
    },
    [handleWorkspaceMutated],
  );

  const handleRemoveFolder = React.useCallback(
    async (folder: { name: string; path: string }) => {
      if (!activeWorkspace) return;
      const outcome = await removeWorkspaceFolder(reactory, activeWorkspace, folder.path);
      if (!outcome.ok) {
        setActionError(
          workspaceErrorMessage(outcome.error.code, outcome.error.message, il8n),
        );
        reactory.error('FileExplorerSidebar: remove folder from workspace failed', outcome.error);
        return;
      }
      // Metadata only (D5): the workspace file loses the folder, the folder on
      // disk is untouched, so the listing is re-read rather than edited locally.
      handleWorkspaceMutated(outcome.workspace, undefined);
      treeState.reload();
    },
    [activeWorkspace, handleWorkspaceMutated, reactory, treeState],
  );

  const handleOpenAddFolder = React.useCallback((initialPath?: string) => {
    setAddFolderSeed(initialPath);
    setAddFolderOpen(true);
  }, []);

  const handleFolderAdded = React.useCallback(
    (workspace: Workspace) => {
      setAddFolderOpen(false);
      handleWorkspaceMutated(workspace, undefined);
      treeState.reload();
    },
    [handleWorkspaceMutated, treeState],
  );

  /**
   * The folder picker added a batch. It stays open to report a folder the server
   * refused, so this refreshes the tree without closing the dialogs it sits in.
   */
  const handleBatchAdded = React.useCallback(
    (workspace: Workspace) => {
      handleWorkspaceMutated(workspace, undefined);
      treeState.reload();
    },
    [handleWorkspaceMutated, treeState],
  );

  /**
   * A workspace folder's label was renamed (metadata only, D5).
   *
   * The mutation answered the refreshed workspace, and that answer *is* the new
   * model — no `ReactoryWorkspace` read follows. The root listing carries the
   * labels the workspace file gives its folders, so it is listed again (without
   * collapsing the tree) for the new one to show on the row.
   */
  const handleFolderRenamed = React.useCallback(
    (workspace: Workspace) => {
      setRenameFolder(null);
      setActionError(null);
      workspaceState.applyWorkspace(workspace);
      void treeState.refreshPath('/');
    },
    [treeState, workspaceState],
  );

  /**
   * A git action from a repository folder's row menu (WP-10). Pull and push run
   * here — the row shows their progress and refuses a second action on it — and
   * the branch actions open the branch dialog on that repository.
   */
  const handleGitAction = React.useCallback(
    (action: FolderGitAction, folder: TreeFolder) => {
      if (!activeWorkspace) return;
      switch (action) {
        case 'pull':
          void gitPullAction(folder.path, { credentialRef: credentialFor(folder.path) });
          break;
        case 'push':
          void gitPushAction(folder.path, { credentialRef: credentialFor(folder.path) });
          break;
        case 'newBranch':
          setBranchDialog({ folder: folder.path, name: folder.name, intent: 'create' });
          break;
        case 'deleteBranch':
          setBranchDialog({ folder: folder.path, name: folder.name, intent: 'delete' });
          break;
        case 'configureToken':
          setGitConfigOpen(true);
          break;
        default:
          break;
      }
    },
    [activeWorkspace, credentialFor, gitPullAction, gitPushAction],
  );

  const fileCount = React.useMemo(() => {
    const count = (node: { files: TreeFile[]; children: any[] }): number =>
      node.files.length + node.children.reduce((acc: number, c) => acc + count(c), 0);
    return count(treeState.tree);
  }, [treeState.tree]);

  /**
   * The workspace write controls need an open workspace *and* the flag (WP-11).
   * An absent handler is how the tree hides a control: `WorkspaceTree` renders
   * the item menu, the add/remove-folder entries and the git items only when
   * the explorer hands it the handler for them.
   */
  const canWrite = Boolean(activeWorkspace) && writesEnabled;

  const sidebarContent = (
    <Box
      sx={{
        width: isNarrowScreen ? '85vw' : '100%',
        maxWidth: isNarrowScreen ? 400 : undefined,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      <WorkspaceHeader
        reactory={reactory}
        il8n={il8n}
        isDesktop={desktopEnv.isDesktop}
        isNarrowScreen={isNarrowScreen}
        activeWorkspace={activeWorkspace}
        workspaceName={activeWorkspaceName}
        workspace={workspaceState.workspace}
        folderCount={workspaceState.folders.length || treeState.tree.children.length}
        fileCount={fileCount}
        summary={workspaceState.summary}
        showHidden={showHidden}
        onToggleHidden={() => setShowHidden((h) => !h)}
        onRefresh={handleRefresh}
        onNewWorkspace={writesEnabled ? () => setCreateOpen(true) : undefined}
        onCloseWorkspace={handleCloseWorkspace}
        dock={dock}
        onDockChange={onDockChange}
        onClose={onClose}
      />

      {/*
        A workspace that cannot be read must say so. `activeWorkspace` is
        persisted in localStorage, so a workspace file that was moved, deleted
        or is no longer reachable would otherwise leave an empty tree with
        nothing explaining why (WORKSPACE_NOT_FOUND, ACCESS_DENIED,
        PATH_OUTSIDE_WORKSPACE ...).
      */}
      {workspaceState.error && (
        <Alert severity="error" data-testid="workspace-error">
          {workspaceErrorCopy(workspaceState.error, activeWorkspaceName)}
        </Alert>
      )}

      {actionError && (
        <Alert severity="error" onClose={() => setActionError(null)} data-testid="action-error">
          {actionError}
        </Alert>
      )}

      <WorkspaceTree
        reactory={reactory}
        il8n={il8n}
        tree={treeState.tree}
        expanded={treeState.expanded}
        loadingPaths={treeState.loadingPaths}
        onToggleFolder={treeState.toggleFolder}
        previewFile={previewFile}
        onPreviewFile={setPreviewFile}
        activeWorkspace={activeWorkspace}
        onOpenWorkspace={handleOpenWorkspace}
        chatState={chatState}
        isDesktop={desktopEnv.isDesktop}
        onPinFile={onPinFile}
        onUnpinFile={onUnpinFile}
        onPinFolder={onPinFolder}
        onUnpinFolder={onUnpinFolder}
        onItemAction={canWrite ? setItemAction : undefined}
        onAddFolder={canWrite ? handleOpenAddFolder : undefined}
        onRemoveFolder={canWrite ? handleRemoveFolder : undefined}
        onRenameFolder={canWrite ? setRenameFolder : undefined}
        gitFor={activeWorkspace ? gitFor : undefined}
        gitBusyLabel={activeWorkspace ? gitBusyLabel : undefined}
        gitFailed={activeWorkspace ? (path: string) => gitFailedPath === path : undefined}
        onGitAction={canWrite ? handleGitAction : undefined}
      />

      {/* Hint */}
      <Box
        sx={{
          px: 1.5,
          py: 0.75,
          borderTop: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
        }}
      >
        <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.65rem' }}>
          {il8n?.t('reactor.client.fileExplorer.hintPin', {
            defaultValue: 'Use the pin to add files or folders to this chat for the agent. Desktop pins use local references without re-uploading.',
          })}
        </Typography>
      </Box>
    </Box>
  );

  const dialogs = (
    <>
      {createOpen && writesEnabled && (
        <CreateWorkspaceDialog
          reactory={reactory}
          il8n={il8n}
          onClose={closeCreateWorkspace}
          onCreated={handleWorkspaceCreated}
        />
      )}
      {addFolderOpen && canWrite && (
        <AddFolderDialog
          reactory={reactory}
          il8n={il8n}
          workspace={activeWorkspace}
          initialPath={addFolderSeed}
          onClose={() => setAddFolderOpen(false)}
          onAdded={handleFolderAdded}
          onBatchAdded={handleBatchAdded}
        />
      )}
      {renameFolder && canWrite && activeWorkspace && (
        <RenameFolderDialog
          reactory={reactory}
          il8n={il8n}
          workspace={activeWorkspace}
          folder={renameFolder}
          onClose={() => setRenameFolder(null)}
          onRenamed={handleFolderRenamed}
        />
      )}
      {itemAction && canWrite && (
        <ItemActions
          reactory={reactory}
          il8n={il8n}
          workspace={activeWorkspace}
          request={itemAction}
          onClose={() => setItemAction(null)}
          onDone={handleItemActionDone}
        />
      )}
      {branchDialog && canWrite && (
        <BranchDialog
          reactory={reactory}
          il8n={il8n}
          Material={Material}
          workspace={activeWorkspace}
          folder={branchDialog.folder}
          folderName={branchDialog.name}
          intent={branchDialog.intent}
          onClose={() => setBranchDialog(null)}
          onApplied={(folder, git) => {
            setFolderGit(folder, git);
            if (workspaceState.workspace) workspaceState.reload();
          }}
          onNotice={announceGitNotice}
          onConfigureToken={() => {
            setBranchDialog(null);
            setGitConfigOpen(true);
          }}
        />
      )}
      {gitConfigOpen && canWrite && (
        <GitConfigDialog
          open
          workspacePath={activeWorkspace}
          reactory={reactory}
          il8n={il8n}
          credentialRefs={credentialRefs}
          onCredentialChange={(host, credentialRef) =>
            setCredentialRefs((previous) => {
              const next = { ...previous };
              if (credentialRef) next[host] = credentialRef;
              else delete next[host];
              return next;
            })
          }
          onClose={() => setGitConfigOpen(false)}
        />
      )}
      {/* The snackbar an operation ends in, plus the token path on AUTH_FAILED. */}
      <GitOperationFeedback
        notice={gitNotice}
        il8n={il8n}
        Material={Material}
        onClose={dismissGitNotice}
        onConfigureToken={writesEnabled ? () => setGitConfigOpen(true) : undefined}
      />
    </>
  );

  const previewDrawer = (
    <Drawer
      anchor="right"
      open={Boolean(previewFile)}
      onClose={() => setPreviewFile(null)}
      slotProps={{
        paper: {
          sx: {
            width: isNarrowScreen ? '95vw' : previewWidth,
            maxWidth: '95vw',
            display: 'flex',
            flexDirection: 'row',
            overflow: 'hidden',
          },
        },
      }}
    >
      {!isNarrowScreen && <DragHandle onMouseDown={handlePreviewMouseDown} />}
      <Box
        sx={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          overflow: 'hidden',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'center',
            gap: 1,
            px: 1,
            py: 0.5,
            borderBottom: '1px solid',
            borderColor: 'divider',
          }}
        >
          <Typography
            variant="subtitle2"
            sx={{ flex: 1, minWidth: 0 }}
            noWrap
            title={previewFile?.name}
          >
            {previewFile?.name}
          </Typography>
          <IconButton size="small" onClick={() => setPreviewFile(null)} aria-label="close preview">
            <Close fontSize="small" />
          </IconButton>
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex' }}>
          {previewFile && (
            <File
              key={previewFile.id}
              path={
                activeWorkspace ? previewFile.path : toUserHomeRelative(previewFile.path)
              }
              mimetype={previewFile.mimetype}
              // A workspace folder may sit outside the user's home, so a
              // workspace file is previewed through the workspace scope — the
              // allow-list is the workspace file's own folders (WP-02).
              scope={activeWorkspace ? 'workspace' : 'user'}
              workspace={activeWorkspace || undefined}
            />
          )}
        </Box>
      </Box>
    </Drawer>
  );

  if (isNarrowScreen) {
    return (
      <>
        <Drawer
          anchor={dock}
          open={open}
          onClose={onClose}
          slotProps={{
            paper: { sx: { width: '85vw', maxWidth: 400, ...glassPanelSx(reactory?.muiTheme?.palette?.mode ?? 'dark') } }
          }}
        >
          {sidebarContent}
        </Drawer>
        {previewDrawer}
        {dialogs}
      </>
    );
  }

  const dragHandle = <DragHandle onMouseDown={handleMouseDown} />;

  return (
    <>
      <Box
        ref={containerRef}
        sx={{
          width: sidebarWidth,
          minWidth: MIN_SIDEBAR_WIDTH,
          maxWidth: MAX_SIDEBAR_WIDTH,
          flexShrink: 0,
          height: '100%',
          display: 'flex',
          flexDirection: 'row',
          overflow: 'hidden',
          transition: isDragging.current ? 'none' : 'width 0.2s ease',
          willChange: 'width',
        }}
      >
        {dock === 'right' && dragHandle}
        <Paper
          elevation={2}
          square
          sx={{
            ...glassPanelSx(reactory?.muiTheme?.palette?.mode ?? 'dark'),
            flex: 1,
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderLeft: dock === 'right' ? '1px solid' : 'none',
            borderRight: dock === 'left' ? '1px solid' : 'none',
            borderColor: 'divider',
          }}
        >
          {sidebarContent}
        </Paper>
        {dock === 'left' && dragHandle}
      </Box>
      {previewDrawer}
      {dialogs}
    </>
  );
};

export default FileExplorerSidebar;
