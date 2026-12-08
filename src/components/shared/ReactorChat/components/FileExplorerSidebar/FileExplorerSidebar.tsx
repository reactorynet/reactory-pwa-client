import React from 'react';
import { gql } from '@apollo/client';
import { ChatState } from '../../types';
import useDesktopEnvironment from '../../hooks/useDesktopEnvironment';
import File from '@reactory/client-core/components/shared/File';
import { sortByName } from '@reactory/client-core/utils/compareNames';
import { glassPanelSx } from '../../utils';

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

const FILE_PREVIEW_WIDTH = 520;
const MIN_PREVIEW_WIDTH = 320;
const MAX_PREVIEW_WIDTH = 1200;
const MIN_SIDEBAR_WIDTH = 240;
const MAX_SIDEBAR_WIDTH = 800;
const DRAG_HANDLE_WIDTH = 6;

export type DockSide = 'left' | 'right';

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
  il8n: any;
}

interface TreeFolder {
  name: string;
  path: string;
  loaded: boolean;
  children: TreeFolder[];
  files: TreeFile[];
}

interface TreeFile {
  id: string;
  name: string;
  mimetype: string;
  size: number;
  path: string;
  url?: string;
  created: string;
}

const GET_PATH_CONTENTS = gql`
  query ReactoryUserFiles($path: String, $workspace: String, $loadOptions: ReactoryUserFilesLoadOptionsInput) {
    ReactoryUserFiles(path: $path, workspace: $workspace, loadOptions: $loadOptions) {
      ... on ReactoryUserFiles {
        path
        workspace
        folders {
          name
          path
        }
        files {
          id
          filename
          mimetype
          size
          path
          created
          link
          alias
        }
      }
      ... on ReactoryUserFilesErrorResponse {
        error
        message
      }
    }
  }
`;

function fileIdString(f: Reactory.Models.IReactoryFile): string {
  const id = (f as any).id ?? (f as any)._id;
  return id != null ? String(id) : '';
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
  il8n,
}) => {
  const {
    Material,
  } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(["material-ui.Material"]);

  const {
    Box,
    Paper,
    Typography,
    IconButton,
    Tooltip,
    Drawer,
    CircularProgress,
    Collapse,
    List,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Chip,
  } = Material.MaterialCore;

  const {
    Close,
    ChevronLeft,
    ChevronRight,
    FolderOpen,
    Folder,
    ExpandMore,
    ExpandLess,
    InsertDriveFile,
    Image,
    PictureAsPdf,
    Description,
    Code,
    Refresh,
    PushPin,
    PushPinOutlined,
    Visibility,
    VisibilityOff,
    Workspaces,
    HighlightOff,
  } = Material.MaterialIcons;

  const [tree, setTree] = React.useState<TreeFolder>({
    name: '/',
    path: '/',
    loaded: false,
    children: [],
    files: [],
  });
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set(['/']));
  const [loadingPaths, setLoadingPaths] = React.useState<Set<string>>(new Set());
  const [pinningKey, setPinningKey] = React.useState<string | null>(null);
  const [showHidden, setShowHidden] = React.useState(false);
  const [previewFile, setPreviewFile] = React.useState<TreeFile | null>(null);
  const [activeWorkspace, setActiveWorkspace] = React.useState<string | null>(
    () => propsActiveWorkspace ?? chatState?.fileExplorer?.activeWorkspace ?? null
  );
  const [activeWorkspaceName, setActiveWorkspaceName] = React.useState<string | null>(
    () => propsActiveWorkspaceName ?? chatState?.fileExplorer?.activeWorkspaceName ?? null
  );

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

  const loadOptions = React.useMemo(
    () => ({ includeHidden: showHidden }),
    [showHidden],
  );

  const loadPath = React.useCallback(async (path: string, workspaceOverride?: string | null) => {
    const ws = workspaceOverride !== undefined ? workspaceOverride : activeWorkspace;
    setLoadingPaths(prev => new Set(prev).add(path));
    try {
      const response = await reactory.graphqlQuery<{
        ReactoryUserFiles: {
          path: string;
          workspace?: string;
          folders: { name: string; path: string }[];
          files: {
            id: string;
            filename: string;
            mimetype: string;
            size: number;
            path: string;
            created: string;
            link: string;
            alias: string;
          }[];
        } | { error: string; message: string };
      }, { path: string; workspace?: string; loadOptions: { includeHidden: boolean } }>(
        GET_PATH_CONTENTS,
        { path, workspace: ws || undefined, loadOptions }
      );

      const data = response?.data?.ReactoryUserFiles;
      if (!data || 'error' in data) return;

      const folders: TreeFolder[] = (data.folders || []).map(f => ({
        name: f.name,
        path: f.path,
        loaded: false,
        children: [],
        files: [],
      }));

      // A workspace root keeps the folder order its .code-workspace file
      // defines, as VS Code does; every other listing is shown by name.
      const isWorkspaceRoot = !!ws && path === '/';
      const childFolders = isWorkspaceRoot ? folders : sortByName(folders);

      const childFiles: TreeFile[] = sortByName((data.files || []).map(f => ({
        id: f.id,
        name: f.filename || f.alias || 'Unknown',
        mimetype: f.mimetype,
        size: f.size,
        path: f.path,
        url: f.link,
        created: f.created,
      })));

      setTree(prev => insertAtPath(prev, path, childFolders, childFiles));
    } catch (err) {
      reactory.error('FileExplorerSidebar: failed to load path', err);
    } finally {
      setLoadingPaths(prev => {
        const next = new Set(prev);
        next.delete(path);
        return next;
      });
    }
  }, [reactory, loadOptions, activeWorkspace]);

  const insertAtPath = (
    node: TreeFolder,
    targetPath: string,
    folders: TreeFolder[],
    files: TreeFile[],
  ): TreeFolder => {
    if (node.path === targetPath) {
      return { ...node, loaded: true, children: folders, files };
    }
    return {
      ...node,
      children: node.children.map(child => insertAtPath(child, targetPath, folders, files)),
    };
  };

  React.useEffect(() => {
    if (!open) return;
    setTree({ name: '/', path: '/', loaded: false, children: [], files: [] });
    setExpanded(new Set(['/']));
    loadPath('/', activeWorkspace);
  }, [open, showHidden, activeWorkspace, loadPath]);

  const handleToggleFolder = React.useCallback((path: string, loaded: boolean) => {
    setExpanded(prev => {
      const next = new Set(prev);
      if (next.has(path)) {
        next.delete(path);
      } else {
        next.add(path);
      }
      return next;
    });
    if (!loaded) {
      loadPath(path);
    }
  }, [loadPath]);

  const handleRefresh = React.useCallback(() => {
    setTree({ name: '/', path: '/', loaded: false, children: [], files: [] });
    setExpanded(new Set(['/']));
    loadPath('/', activeWorkspace);
  }, [loadPath, activeWorkspace]);

  const handleOpenWorkspace = React.useCallback((e: React.MouseEvent, file: TreeFile) => {
    e.stopPropagation();
    const wsPath = file.path || file.name;
    const rawName = file.name || 'Workspace';
    const cleanName = rawName.replace(/\.code-workspace$/i, '');
    setActiveWorkspace(wsPath);
    setActiveWorkspaceName(cleanName);
    onWorkspaceChange?.(wsPath, cleanName);
    setTree({ name: '/', path: '/', loaded: false, children: [], files: [] });
    setExpanded(new Set(['/']));
    loadPath('/', wsPath);
  }, [loadPath, onWorkspaceChange]);

  const handleCloseWorkspace = React.useCallback(() => {
    setActiveWorkspace(null);
    setActiveWorkspaceName(null);
    onWorkspaceChange?.(null, null);
    setTree({ name: '/', path: '/', loaded: false, children: [], files: [] });
    setExpanded(new Set(['/']));
    loadPath('/', null);
  }, [loadPath, onWorkspaceChange]);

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
    return new Set(folders.map(f => f.path));
  }, [chatState?.folders]);

  const isFilePinned = React.useCallback(
    (file: TreeFile) =>
      pinnedFileIds.has(file.id) ||
      (!!file.path && pinnedFilePaths.has(file.path)),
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
      const byPath = files.find(
        (f) => (f as any)?.path && String((f as any).path) === file.path,
      );
      return byPath ? fileIdString(byPath) : file.id;
    },
    [chatState?.files, pinnedFileIds],
  );

  const handlePinToggleFile = React.useCallback(
    async (e: React.MouseEvent, file: TreeFile) => {
      e.stopPropagation();
      const pinned = isFilePinned(file);
      const key = `f:${file.id}`;
      setPinningKey(key);
      try {
        if (pinned) {
          await onUnpinFile?.(sessionFileIdForUnpin(file), file.path);
        } else {
          const referenceOnly = desktopEnv.isDesktop;
          await onPinFile?.(file.id, file.path, referenceOnly ? { referenceOnly: true } : undefined);
        }
      } catch (err) {
        reactory.error('FileExplorerSidebar: pin/unpin file failed', err);
      } finally {
        setPinningKey(null);
      }
    },
    [desktopEnv.isDesktop, isFilePinned, onPinFile, onUnpinFile, reactory, sessionFileIdForUnpin],
  );

  const handlePinToggleFolder = React.useCallback(
    async (e: React.MouseEvent, folder: TreeFolder) => {
      e.stopPropagation();
      const pinned = isFolderPinned(folder.path);
      const key = `d:${folder.path}`;
      setPinningKey(key);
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

  const getFileIcon = React.useCallback((mimetype: string) => {
    if (mimetype.startsWith('image/')) return <Image sx={{ fontSize: 16 }} />;
    if (mimetype === 'application/pdf') return <PictureAsPdf sx={{ fontSize: 16 }} />;
    if (mimetype.startsWith('text/') || mimetype.includes('document')) return <Description sx={{ fontSize: 16 }} />;
    if (mimetype.includes('json') || mimetype.includes('javascript') || mimetype.includes('code'))
      return <Code sx={{ fontSize: 16 }} />;
    return <InsertDriveFile sx={{ fontSize: 16 }} />;
  }, [Image, PictureAsPdf, Description, Code, InsertDriveFile]);

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  };

  const renderFolder = (folder: TreeFolder, depth: number = 0) => {
    const isExpanded = expanded.has(folder.path);
    const isLoading = loadingPaths.has(folder.path);
    const folderPinned = isFolderPinned(folder.path);
    const folderPinBusy = pinningKey === `d:${folder.path}`;

    return (
      <React.Fragment key={folder.path}>
        <ListItemButton
          onClick={() => handleToggleFolder(folder.path, folder.loaded)}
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
                sx: { fontSize: '0.8rem', fontWeight: isExpanded ? 600 : 400 }
              }
            }}
          />
          {(onPinFolder || onUnpinFolder) && (
            <Tooltip
              title={
                folderPinned
                  ? il8n?.t('reactor.client.fileExplorer.unpinFolder', { defaultValue: 'Unpin folder' })
                  : il8n?.t('reactor.client.fileExplorer.pinFolder', { defaultValue: 'Pin folder to chat' })
              }
            >
              <span>
                <IconButton
                  size="small"
                  disabled={folderPinBusy}
                  onClick={e => handlePinToggleFolder(e, folder)}
                  sx={{ ml: 0.5 }}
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
            {folder.children.map(child => renderFolder(child, depth + 1))}
            {folder.files.map(file => renderFile(file, depth + 1))}
            {folder.loaded && folder.children.length === 0 && folder.files.length === 0 && (
              <Typography
                variant="caption"
                color="text.secondary"
                sx={{ pl: 3.5 + depth * 2, py: 0.5, display: 'block', fontStyle: 'italic', fontSize: '0.7rem' }}
              >
                Empty folder
              </Typography>
            )}
          </List>
        </Collapse>
      </React.Fragment>
    );
  };

  const renderFile = (file: TreeFile, depth: number) => {
    const pinned = isFilePinned(file);
    const busy = pinningKey === `f:${file.id}`;
    const selected = previewFile?.id === file.id;
    const isWorkspaceFile = /\.code-workspace$/i.test(file.name);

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
        onClick={() => setPreviewFile(file)}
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
              sx: { fontSize: '0.75rem' }
            },

            secondary: {
              variant: 'caption',
              sx: { fontSize: '0.65rem' }
            }
          }} />
        {isWorkspaceFile && (
          <Tooltip
            title={il8n?.t('reactor.client.fileExplorer.openWorkspace', { defaultValue: 'Open workspace' })}
          >
            <span>
              <IconButton
                size="small"
                onClick={e => handleOpenWorkspace(e, file)}
                sx={{ ml: 0.5 }}
                color="primary"
              >
                <Workspaces sx={{ fontSize: 16 }} />
              </IconButton>
            </span>
          </Tooltip>
        )}
        {(onPinFile || onUnpinFile) && (
          <Tooltip
            title={
              pinned
                ? il8n?.t('reactor.client.fileExplorer.unpinFile', { defaultValue: 'Unpin from chat' })
                : il8n?.t('reactor.client.fileExplorer.pinFile', { defaultValue: 'Pin to chat' })
            }
          >
            <span>
              <IconButton
                size="small"
                disabled={busy}
                onClick={e => handlePinToggleFile(e, file)}
                sx={{ ml: 0.5 }}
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

  const dockToggleIcon = dock === 'right'
    ? <ChevronLeft fontSize="small" />
    : <ChevronRight fontSize="small" />;
  const dockToggleTitle = dock === 'right'
    ? il8n?.t('reactor.client.fileExplorer.dockLeft', { defaultValue: 'Dock to left' })
    : il8n?.t('reactor.client.fileExplorer.dockRight', { defaultValue: 'Dock to right' });

  const fileCount = React.useMemo(() => {
    const count = (node: TreeFolder): number =>
      node.files.length + node.children.reduce((acc, c) => acc + count(c), 0);
    return count(tree);
  }, [tree]);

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
      {/* Header */}
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          px: 1.5,
          py: 0.75,
          borderBottom: '1px solid',
          borderColor: 'divider',
          flexShrink: 0,
          gap: 0.5,
        }}
      >
        {activeWorkspace ? (
          <Workspaces sx={{ fontSize: 18 }} color="primary" />
        ) : (
          <FolderOpen sx={{ fontSize: 18 }} color="primary" />
        )}
        <Typography variant="subtitle2" sx={{ flex: 1, fontWeight: 600, fontSize: '0.85rem' }} noWrap>
          {activeWorkspaceName || il8n?.t('reactor.client.fileExplorer.title', { defaultValue: 'My Files' })} {desktopEnv.isDesktop ? '(Local)' : '(Cloud)'}
        </Typography>
        {fileCount > 0 && (
          <Chip label={fileCount} size="small" color="default" sx={{ height: 20, fontSize: '0.7rem' }} />
        )}
        {activeWorkspace && (
          <Tooltip title={il8n?.t('reactor.client.fileExplorer.closeWorkspace', { defaultValue: 'Close workspace' })}>
            <IconButton size="small" onClick={handleCloseWorkspace} color="secondary">
              <HighlightOff sx={{ fontSize: 16 }} />
            </IconButton>
          </Tooltip>
        )}
        <Tooltip
          title={
            showHidden
              ? il8n?.t('reactor.client.fileExplorer.hideHidden', { defaultValue: 'Hide hidden files' })
              : il8n?.t('reactor.client.fileExplorer.showHidden', { defaultValue: 'Show hidden files' })
          }
        >
          <IconButton size="small" onClick={() => setShowHidden(h => !h)}>
            {showHidden ? <Visibility sx={{ fontSize: 16 }} /> : <VisibilityOff sx={{ fontSize: 16 }} />}
          </IconButton>
        </Tooltip>
        <Tooltip title={il8n?.t('reactor.client.fileExplorer.refresh', { defaultValue: 'Refresh' })}>
          <IconButton size="small" onClick={handleRefresh}>
            <Refresh sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
        {!isNarrowScreen && (
          <Tooltip title={dockToggleTitle}>
            <IconButton
              size="small"
              onClick={() => onDockChange(dock === 'right' ? 'left' : 'right')}
              aria-label={dockToggleTitle}
            >
              {dockToggleIcon}
            </IconButton>
          </Tooltip>
        )}
        <Tooltip title={il8n?.t('reactor.client.fileExplorer.close', { defaultValue: 'Close' })}>
          <IconButton size="small" onClick={onClose}>
            <Close sx={{ fontSize: 16 }} />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Tree */}
      <Box sx={{ flex: 1, overflow: 'auto' }}>
        <List disablePadding dense>
          {renderFolder(tree, 0)}
        </List>
      </Box>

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
        }
      }}
    >
      {!isNarrowScreen && (
        <Box
          onMouseDown={handlePreviewMouseDown}
          sx={{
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
          }}
        >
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
      )}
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
              path={toUserHomeRelative(previewFile.path)}
              mimetype={previewFile.mimetype}
              scope="user"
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
      </>
    );
  }

  const dragHandle = (
    <Box
      onMouseDown={handleMouseDown}
      sx={{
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
      }}
    >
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
    </>
  );
};

export default FileExplorerSidebar;
