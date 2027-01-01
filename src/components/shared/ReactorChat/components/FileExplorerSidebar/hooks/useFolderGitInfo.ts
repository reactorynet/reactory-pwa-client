import React from 'react';
import { gitInfoForPath } from '../graphql/workspaceGit';
import type { WorkspaceGitInfo } from './useWorkspace';
import type { TreeFolder } from './useWorkspaceTree';

/**
 * The git state behind every folder row: the workspace payload, the nested
 * repositories (Q1), and the answer of a mutation (WP-10).
 *
 * The workspace payload already carries the state of every folder the
 * `.code-workspace` file lists. A folder that is a plain directory reports
 * `git: null` there (Q1) — and each child that is a repository root is resolved
 * on expand through `ReactoryWorkspaceGitInfo(workspace, path)`, so the badge is
 * per **repository root**, not per workspace folder.
 *
 * State is **read on open and on expand** — no websockets: the server caches
 * git readings for a few seconds, and the explorer's refresh button clears what
 * this hook learned so the next expand re-reads.
 */

export interface UseFolderGitInfoOptions {
  reactory: Reactory.Client.ReactorySDK;
  /** Absolute path of the open `.code-workspace` file, or null outside a workspace. */
  workspace: string | null;
  /** The tree, so expanding a folder can resolve its repository children. */
  tree: TreeFolder;
  /** The paths that are open. */
  expanded: Set<string>;
  /** Git state of the folders the workspace payload knows, keyed by path. */
  fromWorkspace: Record<string, WorkspaceGitInfo | null>;
}

export interface UseFolderGitInfoResult {
  /** The git state for a row, or null when the folder is not a repository. */
  gitFor: (path: string) => WorkspaceGitInfo | null;
  /** Record what a mutation answered, so the badge follows without a re-read. */
  setGit: (path: string, git: WorkspaceGitInfo | null) => void;
  /** Forget everything learned here (the refresh button). */
  reset: () => void;
}

export function useFolderGitInfo(options: UseFolderGitInfoOptions): UseFolderGitInfoResult {
  const { reactory, workspace, tree, expanded, fromWorkspace } = options;

  const [known, setKnown] = React.useState<Record<string, WorkspaceGitInfo | null>>({});
  const [nonce, setNonce] = React.useState(0);
  const asked = React.useRef<Set<string>>(new Set());

  const ask = React.useCallback(
    async (paths: string[]) => {
      if (!workspace) return;
      await Promise.all(
        paths.map(async (path) => {
          let git: WorkspaceGitInfo | null = null;
          try {
            git = await gitInfoForPath(reactory, workspace, path);
          } catch (err) {
            // A path that cannot be read is simply not a repository as far as
            // the badge is concerned; the row still lists.
            git = null;
          }
          setKnown((previous) => ({ ...previous, [path]: git }));
        }),
      );
    },
    [reactory, workspace],
  );

  React.useEffect(() => {
    if (!workspace) return;

    const paths: string[] = [];
    const walk = (node: TreeFolder) => {
      // Only an open folder can show its children, so only an open folder asks.
      if (node.path !== '/' && expanded.has(node.path)) {
        for (const child of node.children) {
          if (child.path in fromWorkspace) continue; // the payload already answered
          if (asked.current.has(child.path)) continue;
          asked.current.add(child.path);
          paths.push(child.path);
        }
      }
      node.children.forEach(walk);
    };
    walk(tree);

    if (paths.length > 0) void ask(paths);
  }, [ask, expanded, fromWorkspace, nonce, tree, workspace]);

  const gitFor = React.useCallback(
    (path: string): WorkspaceGitInfo | null => {
      if (path in known) return known[path] ?? null;
      if (path in fromWorkspace) return fromWorkspace[path] ?? null;
      return null;
    },
    [fromWorkspace, known],
  );

  const setGit = React.useCallback((path: string, git: WorkspaceGitInfo | null) => {
    asked.current.add(path);
    setKnown((previous) => ({ ...previous, [path]: git }));
  }, []);

  const reset = React.useCallback(() => {
    asked.current = new Set();
    setKnown({});
    setNonce((current) => current + 1);
  }, []);

  return { gitFor, setGit, reset };
}

export default useFolderGitInfo;
