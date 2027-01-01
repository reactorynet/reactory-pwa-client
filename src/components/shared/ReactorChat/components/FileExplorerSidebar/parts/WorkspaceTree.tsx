import React from 'react';
import { ChatState } from '../../../types';
import type { TreeFile, TreeFolder } from '../hooks/useWorkspaceTree';
import type { ItemActionRequest } from './ItemActions';
import RemoveFolderAction from './RemoveFolderAction';
import RenameFolderAction from './RenameFolderAction';
import FolderGitBadge from './FolderGitBadge';
import FolderContextMenu, { type FolderGitAction } from './FolderContextMenu';
import { RowGitProgress } from './GitOperationFeedback';
import type { WorkspaceGitInfo } from '../hooks/useWorkspace';

/**
 * The tree itself: folder and file rows, pinning, and the per-row actions.
 *
 * Rendering only — the listing state lives in `useWorkspaceTree`, the workspace
 * read model in `useWorkspace`. What an action *does* is the caller's business:
 * item CRUD (WP-03) and workspace edits (WP-01) are handed back as requests.
 */

export interface WorkspaceTreeProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  tree: TreeFolder;
  expanded: Set<string>;
  loadingPaths: Set<string>;
  onToggleFolder: (path: string, loaded: boolean) => void;
  previewFile: TreeFile | null;
  onPreviewFile: (file: TreeFile) => void;
  /** The `.code-workspace` file that is open, or null for the home view. */
  activeWorkspace: string | null;
  onOpenWorkspace: (event: React.MouseEvent, file: TreeFile) => void;
  chatState?: ChatState;
  isDesktop: boolean;
  onPinFile?: (
    fileId: string,
    path: string,
    options?: { referenceOnly?: boolean },
  ) => Promise<void>;
  onUnpinFile?: (fileId: string, path: string) => Promise<void>;
  onPinFolder?: (path: string, name: string) => Promise<void>;
  onUnpinFolder?: (path: string, name: string) => Promise<void>;
  /** Open the item CRUD dialog for a row (WP-03, decision D5). */
  onItemAction?: (request: ItemActionRequest) => void;
  /** Open "add folder to workspace", optionally seeded with a path. */
  onAddFolder?: (initialPath?: string) => void;
  /** Drop a folder from the workspace list — metadata only (D5). */
  onRemoveFolder?: (folder: { name: string; path: string }) => void;
  /**
   * Rename a workspace folder's label in the workspace file — metadata only:
   * the directory on disk keeps its name (D5).
   */
  onRenameFolder?: (folder: { name: string; path: string }) => void;
  /**
   * Git state per folder path (WP-10): the workspace payload, a nested
   * repository resolved on expand (Q1), or what a mutation just answered.
   */
  gitFor?: (path: string) => WorkspaceGitInfo | null;
  /** What is running on that row, in words — null when the row is idle. */
  gitBusyLabel?: (path: string) => string | null;
  /** True when the row's last git operation failed — the badge draws a red dot. */
  gitFailed?: (path: string) => boolean;
  /** A git action chosen from a repository folder's menu. */
  onGitAction?: (action: FolderGitAction, folder: TreeFolder) => void;
}

type MenuTarget =
  | {
      kind: 'folder';
      folder: TreeFolder;
      depth: number;
      workspaceFolder: string | null;
      parentPath: string;
    }
  | {
      kind: 'file';
      file: TreeFile;
      depth: number;
      workspaceFolder: string | null;
      parentPath: string;
    };

const parentPathOf = (itemPath: string): string => {
  const index = itemPath.lastIndexOf('/');
  if (index <= 0) return '/';
  return itemPath.slice(0, index);
};

const fileIdString = (f: Reactory.Models.IReactoryFile): string => {
  const id = (f as any).id ?? (f as any)._id;
  return id != null ? String(id) : '';
};

const WorkspaceTree: React.FC<WorkspaceTreeProps> = ({
  reactory,
  il8n,
  tree,
  expanded,
  loadingPaths,
  onToggleFolder,
  previewFile,
  onPreviewFile,
  activeWorkspace,
  onOpenWorkspace,
  chatState,
  isDesktop,
  onPinFile,
  onUnpinFile,
  onPinFolder,
  onUnpinFolder,
  onItemAction,
  onAddFolder,
  onRemoveFolder,
  onRenameFolder,
  gitFor,
  gitBusyLabel,
  gitFailed,
  onGitAction,
}) => {
  const { Material } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(['material-ui.Material']);

  const {
    Box,
    Typography,
    IconButton,
    Tooltip,
    Collapse,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    MenuItem,
    CircularProgress,
  } = Material.MaterialCore;

  const {
    FolderOpen,
    Folder,
    ExpandMore,
    ExpandLess,
    InsertDriveFile,
    Image,
    PictureAsPdf,
    Description,
    Code,
    PushPin,
    PushPinOutlined,
    Workspaces,
    MoreVert,
  } = Material.MaterialIcons;

  const [pinningKey, setPinningKey] = React.useState<string | null>(null);
  const [menu, setMenu] = React.useState<{ anchorEl: HTMLElement; target: MenuTarget } | null>(
    null,
  );

  const pinnedFileIds = React.useMemo(() => {
    const files = chatState?.files || [];
    const set = new Set<string>();
    for (const f of files) {
      const id = fileIdString(f);
      if (id) set.add(id);
    }
    return set;
  }, [chatState?.files]);

  const pinnedFilePaths = React.useMemo(() => {
    const files = chatState?.files || [];
    const set = new Set<string>();
    for (const f of files) {
      const p = (f as any)?.path;
      if (p) set.add(String(p));
    }
    return set;
  }, [chatState?.files]);

  const pinnedFolderPaths = React.useMemo(() => {
    const folders = chatState?.folders || [];
    return new Set(folders.map((f) => f.path));
  }, [chatState?.folders]);

  const isFilePinned = React.useCallback(
    (file: TreeFile) =>
      pinnedFileIds.has(file.id) || (!!file.path && pinnedFilePaths.has(file.path)),
    [pinnedFileIds, pinnedFilePaths],
  );

  const isFolderPinned = React.useCallback(
    (folderPath: string) => pinnedFolderPaths.has(folderPath),
    [pinnedFolderPaths],
  );

  const sessionFileIdForUnpin = React.useCallback(
    (file: TreeFile) => {
      const files = chatState?.files || [];
      if (pinnedFileIds.has(file.id)) return file.id;
      const byPath = files.find((f) => (f as any)?.path && String((f as any).path) === file.path);
      return byPath ? fileIdString(byPath) : file.id;
    },
    [chatState?.files, pinnedFileIds],
  );

  const handlePinToggleFile = React.useCallback(
    async (event: React.MouseEvent, file: TreeFile) => {
      event.stopPropagation();
      const pinned = isFilePinned(file);
      setPinningKey(`f:${file.id}`);
      try {
        if (pinned) {
          await onUnpinFile?.(sessionFileIdForUnpin(file), file.path);
        } else {
          const referenceOnly = isDesktop;
          await onPinFile?.(
            file.id,
            file.path,
            referenceOnly ? { referenceOnly: true } : undefined,
          );
        }
      } catch (err) {
        reactory.error('FileExplorerSidebar: pin/unpin file failed', err);
      } finally {
        setPinningKey(null);
      }
    },
    [isDesktop, isFilePinned, onPinFile, onUnpinFile, reactory, sessionFileIdForUnpin],
  );

  const handlePinToggleFolder = React.useCallback(
    async (event: React.MouseEvent, folder: TreeFolder) => {
      event.stopPropagation();
      const pinned = isFolderPinned(folder.path);
      setPinningKey(`d:${folder.path}`);
      try {
        if (pinned) {
          await onUnpinFolder?.(folder.path, folder.name);
        } else {
          await onPinFolder?.(folder.path, folder.name);
        }
      } catch (err) {
        reactory.error('FileExplorerSidebar: pin/unpin folder failed', err);
      } finally {
        setPinningKey(null);
      }
    },
    [isFolderPinned, onPinFolder, onUnpinFolder, reactory],
  );

  const getFileIcon = React.useCallback(
    (mimetype: string) => {
      if (mimetype.startsWith('image/')) return <Image sx={{ fontSize: 16 }} />;
      if (mimetype === 'application/pdf') return <PictureAsPdf sx={{ fontSize: 16 }} />;
      if (mimetype.startsWith('text/') || mimetype.includes('document'))
        return <Description sx={{ fontSize: 16 }} />;
      if (mimetype.includes('json') || mimetype.includes('javascript') || mimetype.includes('code'))
        return <Code sx={{ fontSize: 16 }} />;
      return <InsertDriveFile sx={{ fontSize: 16 }} />;
    },
    [Image, PictureAsPdf, Description, Code, InsertDriveFile],
  );

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const openMenu = (event: React.MouseEvent, target: MenuTarget) => {
    event.preventDefault();
    event.stopPropagation();
    setMenu({ anchorEl: (event.currentTarget as HTMLElement) ?? (event.target as HTMLElement), target });
  };

  const closeMenu = () => setMenu(null);

  const startItemAction = (request: ItemActionRequest) => {
    closeMenu();
    onItemAction?.(request);
  };

  /** The folder a row's "add folder" action should start with. */
  const addFolderSeedPath = (target: MenuTarget): string | undefined => {
    if (target.kind === 'folder') {
      return target.folder.path === '/' ? undefined : target.folder.path;
    }
    return parentPathOf(target.file.path);
  };

  /** The menu items a row offers, given what it is and where it sits. */
  const renderMenuItems = (target: MenuTarget) => {
    const items: React.ReactNode[] = [];

    if (onAddFolder) {
      items.push(
        <MenuItem
          key="addFolder"
          data-testid="menu-add-folder"
          onClick={() => {
            closeMenu();
            onAddFolder(addFolderSeedPath(target));
          }}
        >
          {il8n?.t('reactor.client.fileExplorer.addFolder', { defaultValue: 'Add folder to workspace…' })}
        </MenuItem>,
      );
    }

    if (onItemAction && target.workspaceFolder) {
      if (target.kind === 'folder') {
        items.push(
          <MenuItem
            key="newFile"
            data-testid="menu-new-file"
            onClick={() =>
              startItemAction({
                kind: 'createFile',
                folder: target.workspaceFolder as string,
                path: target.folder.path,
                parentPath: target.folder.path,
                isFolder: true,
              })
            }
          >
            {il8n?.t('reactor.client.fileExplorer.itemCreateFile', { defaultValue: 'New file…' })}
          </MenuItem>,
          <MenuItem
            key="newFolder"
            data-testid="menu-new-folder"
            onClick={() =>
              startItemAction({
                kind: 'createFolder',
                folder: target.workspaceFolder as string,
                path: target.folder.path,
                parentPath: target.folder.path,
                isFolder: true,
              })
            }
          >
            {il8n?.t('reactor.client.fileExplorer.itemCreateFolder', { defaultValue: 'New folder…' })}
          </MenuItem>,
        );
      }

      // A workspace folder itself cannot be renamed or deleted through item CRUD
      // — the server refuses it (D5) — so those two are offered below it only.
      const isWorkspaceFolderRow =
        target.kind === 'folder' && target.workspaceFolder === target.folder.path;

      if (!isWorkspaceFolderRow) {
        items.push(
          <MenuItem
            key="rename"
            data-testid="menu-rename"
            onClick={() =>
              startItemAction(
                target.kind === 'folder'
                  ? {
                      kind: 'rename',
                      folder: target.workspaceFolder as string,
                      path: target.folder.path,
                      parentPath: target.parentPath,
                      name: target.folder.name,
                      isFolder: true,
                    }
                  : {
                      kind: 'rename',
                      folder: target.workspaceFolder as string,
                      path: target.file.path,
                      parentPath: target.parentPath,
                      name: target.file.name,
                      isFolder: false,
                    },
              )
            }
          >
            {il8n?.t('reactor.client.fileExplorer.itemRename', { defaultValue: 'Rename…' })}
          </MenuItem>,
          <MenuItem
            key="delete"
            data-testid="menu-delete"
            onClick={() =>
              startItemAction(
                target.kind === 'folder'
                  ? {
                      kind: 'delete',
                      folder: target.workspaceFolder as string,
                      path: target.folder.path,
                      parentPath: target.parentPath,
                      name: target.folder.name,
                      isFolder: true,
                      nonEmpty:
                        target.folder.loaded === true &&
                        (target.folder.children.length > 0 || target.folder.files.length > 0),
                    }
                  : {
                      kind: 'delete',
                      folder: target.workspaceFolder as string,
                      path: target.file.path,
                      parentPath: target.parentPath,
                      name: target.file.name,
                      isFolder: false,
                    },
              )
            }
          >
            {il8n?.t('reactor.client.fileExplorer.itemDelete', { defaultValue: 'Delete…' })}
          </MenuItem>,
        );
      }
    }

    const isWorkspaceFolderEntry =
      target.kind === 'folder' &&
      Boolean(target.workspaceFolder) &&
      target.workspaceFolder === target.folder.path;

    if (onRenameFolder && isWorkspaceFolderEntry && target.kind === 'folder') {
      items.push(
        <RenameFolderAction
          key="renameFolderLabel"
          reactory={reactory}
          il8n={il8n}
          folder={{ name: target.folder.name, path: target.folder.path }}
          onSelect={(folder) => {
            closeMenu();
            onRenameFolder(folder);
          }}
        />,
      );
    }

    if (
      onRemoveFolder &&
      target.kind === 'folder' &&
      target.workspaceFolder &&
      target.workspaceFolder === target.folder.path
    ) {
      items.push(
        <RemoveFolderAction
          key="removeFromWorkspace"
          reactory={reactory}
          il8n={il8n}
          folder={{ name: target.folder.name, path: target.folder.path }}
          onSelect={(folder) => {
            closeMenu();
            onRemoveFolder(folder);
          }}
        />,
      );
    }

    return items;
  };

  /**
   * True when a row has anything to offer in its menu.
   *
   * With the tenant's `core.WorkspaceGit@1.0.0` off (WP-11) the explorer hands
   * the tree no handlers at all, and a row's "actions" button would then open
   * an empty menu — so the button is not offered either.
   */
  const hasRowActions = Boolean(
    onItemAction || onAddFolder || onRemoveFolder || onRenameFolder || onGitAction,
  );

  /**
   * The git state of the row whose menu is open — a file row has none.
   *
   * `onGitAction` is absent while the tenant's `core.WorkspaceGit@1.0.0` is off
   * (WP-11), and the menu then carries no git item at all: a menu entry the
   * server is certain to refuse is worse than no entry. The badge itself stays
   * data-driven — with the flag off the server reports no git state, so there
   * is nothing to badge either.
   */
  const menuGit = (): WorkspaceGitInfo | null => {
    if (!menu || menu.target.kind !== 'folder' || !onGitAction) return null;
    return gitFor ? gitFor(menu.target.folder.path) : null;
  };

  const menuTargetPath = (): string =>
    menu ? (menu.target.kind === 'folder' ? menu.target.folder.path : menu.target.file.path) : '';

  /** True while a git operation runs on the row whose menu is open. */
  const menuBusy = (): boolean => Boolean(menu && gitBusyLabel && gitBusyLabel(menuTargetPath()));

  const menuFolderName = (): string => {
    if (!menu) return '';
    return menu.target.kind === 'folder' ? menu.target.folder.name : menu.target.file.name;
  };

  const handleGitAction = (action: FolderGitAction) => {
    if (!menu || menu.target.kind !== 'folder' || !onGitAction) return;
    onGitAction(action, menu.target.folder);
  };

  const renderFolder = (
    folder: TreeFolder,
    depth: number = 0,
    workspaceFolder: string | null = null,
    parentPath: string = '/',
  ) => {
    const isExpanded = expanded.has(folder.path);
    const isLoading = loadingPaths.has(folder.path);
    const folderPinned = isFolderPinned(folder.path);
    const folderGit = gitFor ? gitFor(folder.path) : null;
    const gitRunning = gitBusyLabel ? gitBusyLabel(folder.path) : null;
    const gitIsFailed = gitFailed ? gitFailed(folder.path) : false;
    const folderPinBusy = pinningKey === `d:${folder.path}`;
    const folderPinLabel = folderPinned
      ? il8n?.t('reactor.client.fileExplorer.unpinFolder', { defaultValue: 'Unpin folder' })
      : il8n?.t('reactor.client.fileExplorer.pinFolder', {
          defaultValue: 'Pin folder to chat',
        });
    // In a workspace the root's children are the folders the file lists (Q1):
    // each one is its own allow-list root for item CRUD inside it.
    const effectiveWorkspaceFolder =
      activeWorkspace && depth === 1 ? folder.path : workspaceFolder;

    return (
      <React.Fragment key={folder.path}>
        <ListItemButton
          onClick={() => onToggleFolder(folder.path, folder.loaded)}
          onContextMenu={(event: React.MouseEvent) =>
            openMenu(event, {
              kind: 'folder',
              folder,
              depth,
              workspaceFolder: effectiveWorkspaceFolder,
              parentPath,
            })
          }
          sx={{
            pl: 1.5 + depth * 2,
            py: 0.25,
            minHeight: 32,
          }}
          dense
        >
          <ListItemIcon sx={{ minWidth: 28 }}>
            {isLoading ? (
              <CircularProgress size={14} />
            ) : isExpanded ? (
              <FolderOpen sx={{ fontSize: 18, color: 'warning.main' }} />
            ) : (
              <Folder sx={{ fontSize: 18, color: 'warning.main' }} />
            )}
          </ListItemIcon>
          <ListItemText
            primary={folder.name === '/' ? 'Home' : folder.name}
            slotProps={{
              primary: {
                variant: 'body2',
                noWrap: true,
                sx: { fontSize: '0.8rem', fontWeight: isExpanded ? 600 : 400 },
              },
            }}
          />
          <FolderGitBadge
            git={folderGit}
            il8n={il8n}
            Material={Material}
            failed={gitIsFailed}
          />
          {gitRunning && (
            <RowGitProgress label={gitRunning} Material={Material} il8n={il8n} />
          )}
          {activeWorkspace && hasRowActions && (
            <span>
              <IconButton
                size="small"
                aria-label={`${il8n?.t('reactor.client.fileExplorer.folderRowActions', {
                  defaultValue: 'Folder actions',
                })} ${folder.name}`}
                onClick={(event: React.MouseEvent) =>
                  openMenu(event, {
                    kind: 'folder',
                    folder,
                    depth,
                    workspaceFolder: effectiveWorkspaceFolder,
                    parentPath,
                  })
                }
              >
                <MoreVert sx={{ fontSize: 16 }} />
              </IconButton>
            </span>
          )}
          {(onPinFolder || onUnpinFolder) && (
            <Tooltip title={folderPinLabel}>
              <span>
                <IconButton
                  size="small"
                  disabled={folderPinBusy}
                  onClick={(e: React.MouseEvent) => handlePinToggleFolder(e, folder)}
                  sx={{ ml: 0.5 }}
                  aria-label={folderPinLabel}
                >
                  {folderPinBusy ? (
                    <CircularProgress size={14} />
                  ) : folderPinned ? (
                    <PushPin sx={{ fontSize: 16 }} color="primary" />
                  ) : (
                    <PushPinOutlined sx={{ fontSize: 16 }} />
                  )}
                </IconButton>
              </span>
            </Tooltip>
          )}
          {isExpanded ? <ExpandLess sx={{ fontSize: 16 }} /> : <ExpandMore sx={{ fontSize: 16 }} />}
        </ListItemButton>
        <Collapse in={isExpanded} timeout="auto" unmountOnExit>
          <List disablePadding>
            {folder.children.map((child) =>
              renderFolder(child, depth + 1, effectiveWorkspaceFolder, folder.path),
            )}
            {folder.files.map((file) =>
              renderFile(file, depth + 1, effectiveWorkspaceFolder, folder.path),
            )}
            {folder.loaded && folder.children.length === 0 && folder.files.length === 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ pl: 3.5 + depth * 2, py: 0.5, display: 'block', fontStyle: 'italic', fontSize: '0.7rem' }}
              >
                {il8n?.t('reactor.client.fileExplorer.emptyFolder', { defaultValue: 'Empty folder' })}
              </Typography>
            )}
          </List>
        </Collapse>
      </React.Fragment>
    );
  };

  const renderFile = (
    file: TreeFile,
    depth: number,
    workspaceFolder: string | null,
    parentPath: string,
  ) => {
    const pinned = isFilePinned(file);
    const busy = pinningKey === `f:${file.id}`;
    const selected = previewFile?.id === file.id;
    const isWorkspaceFile = /\.code-workspace$/i.test(file.name);
    const filePinLabel = pinned
      ? il8n?.t('reactor.client.fileExplorer.unpinFile', { defaultValue: 'Unpin from chat' })
      : il8n?.t('reactor.client.fileExplorer.pinFile', { defaultValue: 'Pin to chat' });

    return (
      <ListItemButton
        key={file.id}
        sx={{
          pl: 1.5 + depth * 2,
          py: 0.25,
          minHeight: 32,
        }}
        dense
        selected={selected}
        onClick={() => onPreviewFile(file)}
        onContextMenu={(event: React.MouseEvent) =>
          openMenu(event, {
            kind: 'file',
            file,
            depth,
            workspaceFolder,
            parentPath,
          })
        }
      >
        <ListItemIcon sx={{ minWidth: 28 }}>
          {busy ? <CircularProgress size={14} /> : getFileIcon(file.mimetype)}
        </ListItemIcon>
        <ListItemText
          primary={file.name}
          secondary={formatSize(file.size)}
          slotProps={{
            primary: {
              variant: 'body2',
              noWrap: true,
              sx: { fontSize: '0.75rem' },
            },
            secondary: {
              variant: 'caption',
              sx: { fontSize: '0.65rem' },
            },
          }}
        />
        {activeWorkspace && workspaceFolder && hasRowActions && (
          <span>
            <IconButton
              size="small"
              aria-label={`${il8n?.t('reactor.client.fileExplorer.fileRowActions', {
                defaultValue: 'File actions',
              })} ${file.name}`}
              onClick={(event: React.MouseEvent) =>
                openMenu(event, {
                  kind: 'file',
                  file,
                  depth,
                  workspaceFolder,
                  parentPath,
                })
              }
            >
              <MoreVert sx={{ fontSize: 16 }} />
            </IconButton>
          </span>
        )}
        {isWorkspaceFile && (
          <Tooltip
            title={il8n?.t('reactor.client.fileExplorer.openWorkspace', {
              defaultValue: 'Open workspace',
            })}
          >
            <span>
              <IconButton
                size="small"
                onClick={(e: React.MouseEvent) => onOpenWorkspace(e, file)}
                sx={{ ml: 0.5 }}
                color="primary"
                aria-label={il8n?.t('reactor.client.fileExplorer.openWorkspace', {
                  defaultValue: 'Open workspace',
                })}
              >
                <Workspaces sx={{ fontSize: 16 }} />
              </IconButton>
            </span>
          </Tooltip>
        )}
        {(onPinFile || onUnpinFile) && (
          <Tooltip title={filePinLabel}>
            <span>
              <IconButton
                size="small"
                disabled={busy}
                onClick={(e: React.MouseEvent) => handlePinToggleFile(e, file)}
                sx={{ ml: 0.5 }}
                aria-label={filePinLabel}
              >
                {pinned ? (
                  <PushPin sx={{ fontSize: 16 }} color="primary" />
                ) : (
                  <PushPinOutlined sx={{ fontSize: 16 }} />
                )}
              </IconButton>
            </span>
          </Tooltip>
        )}
      </ListItemButton>
    );
  };

  return (
    <Box data-testid="workspace-tree" sx={{ flex: 1, overflow: 'auto' }}>
      <List disablePadding dense>
        {renderFolder(tree, 0, null, '/')}
      </List>
      {menu && (
        <FolderContextMenu
          open
          anchorEl={menu.anchorEl}
          il8n={il8n}
          Material={Material}
          git={menuGit()}
          busy={menuBusy()}
          folderName={menuFolderName()}
          testId="workspace-row-menu"
          onClose={closeMenu}
          onAction={handleGitAction}
          extraItems={renderMenuItems(menu.target)}
        />
      )}
    </Box>
  );
};

export default WorkspaceTree;
