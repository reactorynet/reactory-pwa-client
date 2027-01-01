import React from 'react';
import { sortByName } from '@reactory/client-core/utils/compareNames';
import { REACTORY_USER_FILES, UserFilesResult } from '../graphql/workspaceQueries';

/**
 * Tree state for the explorer: what has been listed, which folders are open and
 * which paths are still loading.
 *
 * The listing comes from `ReactoryUserFiles(path, workspace, loadOptions)` per
 * expanded folder. A workspace root keeps the folder order its `.code-workspace`
 * file defines (as VS Code does); every other listing is shown by name.
 */

export interface TreeFile {
  id: string;
  name: string;
  mimetype: string;
  size: number;
  path: string;
  url?: string;
  created: string;
}

export interface TreeFolder {
  name: string;
  path: string;
  loaded: boolean;
  children: TreeFolder[];
  files: TreeFile[];
}

const emptyRoot = (): TreeFolder => ({
  name: '/',
  path: '/',
  loaded: false,
  children: [],
  files: [],
});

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
    children: node.children.map((child) => insertAtPath(child, targetPath, folders, files)),
  };
};

export interface UseWorkspaceTreeOptions {
  reactory: Reactory.Client.ReactorySDK;
  /** Only list while the explorer is open. */
  open: boolean;
  /** The `.code-workspace` file to list through, or null for the user home. */
  workspace: string | null;
  showHidden: boolean;
}

export interface UseWorkspaceTreeResult {
  tree: TreeFolder;
  expanded: Set<string>;
  loadingPaths: Set<string>;
  /** Expand or collapse a folder, loading it the first time it opens. */
  toggleFolder: (path: string, loaded: boolean) => void;
  /** Clear the tree and list the root again (the refresh button). */
  reload: () => void;
  /** Re-list one path without collapsing the tree — used after an item edit. */
  refreshPath: (path: string) => Promise<void>;
}

export function useWorkspaceTree(options: UseWorkspaceTreeOptions): UseWorkspaceTreeResult {
  const { reactory, open, workspace, showHidden } = options;

  const [tree, setTree] = React.useState<TreeFolder>(emptyRoot);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set(['/']));
  const [loadingPaths, setLoadingPaths] = React.useState<Set<string>>(new Set());
  const [nonce, setNonce] = React.useState(0);

  const loadOptions = React.useMemo(() => ({ includeHidden: showHidden }), [showHidden]);

  const loadPath = React.useCallback(
    async (path: string, workspaceOverride?: string | null) => {
      const activeWorkspace = workspaceOverride !== undefined ? workspaceOverride : workspace;
      setLoadingPaths((prev) => new Set(prev).add(path));
      try {
        const response = await reactory.graphqlQuery<
          { ReactoryUserFiles: UserFilesResult },
          { path: string; workspace?: string; loadOptions: { includeHidden: boolean } }
        >(REACTORY_USER_FILES, {
          path,
          workspace: activeWorkspace || undefined,
          loadOptions,
        });

        const data: UserFilesResult | undefined = response?.data?.ReactoryUserFiles;
        if (!data || 'error' in data) return;

        const folders: TreeFolder[] = (data.folders || []).map((folder) => ({
          name: folder.name,
          path: folder.path,
          loaded: false,
          children: [],
          files: [],
        }));

        // A workspace root keeps the folder order its .code-workspace file
        // defines, as VS Code does; every other listing is shown by name.
        const isWorkspaceRoot = !!activeWorkspace && path === '/';
        const childFolders = isWorkspaceRoot ? folders : sortByName(folders);

        const childFiles: TreeFile[] = sortByName(
          (data.files || []).map((file) => ({
            id: file.id,
            name: file.filename || file.alias || 'Unknown',
            mimetype: file.mimetype,
            size: file.size,
            path: file.path,
            url: file.link,
            created: file.created,
          })),
        );

        setTree((prev) => insertAtPath(prev, path, childFolders, childFiles));
      } catch (err) {
        reactory.error('FileExplorerSidebar: failed to load path', err);
      } finally {
        setLoadingPaths((prev) => {
          const next = new Set(prev);
          next.delete(path);
          return next;
        });
      }
    },
    [reactory, loadOptions, workspace],
  );

  React.useEffect(() => {
    if (!open) return;
    setTree(emptyRoot());
    setExpanded(new Set(['/']));
    loadPath('/', workspace);
    // loadPath already carries `workspace` and `showHidden` in its identity.
  }, [open, showHidden, workspace, nonce, loadPath]);

  const toggleFolder = React.useCallback(
    (path: string, loaded: boolean) => {
      setExpanded((prev) => {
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
    },
    [loadPath],
  );

  const reload = React.useCallback(() => {
    setTree(emptyRoot());
    setExpanded(new Set(['/']));
    setNonce((current) => current + 1);
  }, []);

  const refreshPath = React.useCallback(
    (path: string) => loadPath(path, workspace),
    [loadPath, workspace],
  );

  return { tree, expanded, loadingPaths, toggleFolder, reload, refreshPath };
}

export default useWorkspaceTree;
