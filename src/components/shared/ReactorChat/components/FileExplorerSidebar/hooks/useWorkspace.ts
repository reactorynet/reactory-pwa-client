import React from 'react';
import { REACTORY_WORKSPACE } from '../graphql/workspaceQueries';

/**
 * The workspace read model (WP-01) as the explorer consumes it.
 *
 * `activeWorkspace` on the client is the path of the `.code-workspace` file
 * (finding F6: a string, not a model). This hook turns that string into the
 * model the UI can hang on: the folders the file lists, in file order, each
 * with its git state — `git: null` is the "not git controlled" signal.
 */

export interface WorkspaceGitRemote {
  name: string;
  webUrl?: string | null;
  url?: string | null;
  /**
   * The transport the configured address names: `https`, `http`, `ssh`, `git`,
   * `file` (a path on this host) or `other`. Read from the address by the
   * server, so an ssh remote is `ssh` whatever this deployment allows — the
   * deployment's answer is `WorkspaceGitInfo.sshAllowed`.
   *
   * Null while the server does not send it: a client that predates the field,
   * or a server that does not have it yet.
   */
  protocol?: string | null;
}

export interface WorkspaceGitInfo {
  /** The repository root git reported, or null for a multi-repository roll-up. */
  repositoryRoot?: string | null;
  isGitRepo: boolean;
  branch?: string | null;
  detached?: boolean;
  ahead?: number | null;
  behind?: number | null;
  head?: string | null;
  dirty?: boolean | null;
  changedCount?: number | null;
  remotes?: WorkspaceGitRemote[] | null;
  /**
   * Whether this deployment may use an ssh remote — true on a desktop install
   * (`IS_DESKTOP_INSTALL=true`), where ssh is the user's own credential, false
   * on a hosted server, which allows https token remotes only.
   *
   * The explorer disables Pull / Push for an ssh remote **only** on a `false`:
   * absent (an older server) leaves the action offered, exactly as it was.
   */
  sshAllowed?: boolean | null;
}

export interface WorkspaceFolder {
  name: string;
  path: string;
  relativePath?: string | null;
  exists?: boolean | null;
  git?: WorkspaceGitInfo | null;
}

export interface Workspace {
  id: string;
  name: string;
  path: string;
  folders: WorkspaceFolder[];
  git?: WorkspaceGitInfo | null;
}

export interface WorkspaceError {
  code: string;
  message: string;
  details?: string | null;
}

/** The server answers `ReactoryWorkspaceResult`, a union — this narrows it. */
export const isWorkspaceError = (value: unknown): value is WorkspaceError => {
  const candidate = value as { code?: unknown; message?: unknown } | null;
  return !!candidate && typeof candidate.code === 'string' && typeof candidate.message === 'string';
};

/** The rolled-up git picture the workspace header shows. */
export interface WorkspaceGitSummary {
  /** How many of the workspace's folders are git repositories. */
  repos: number;
  /** How many of those have uncommitted changes. */
  dirty: number;
  /** The branch, when exactly one repository is in play. */
  branch: string | null;
  ahead: number;
  behind: number;
}

/**
 * Roll the per-folder git state up for the header. Derived from the folders
 * rather than from `workspace.git` alone so "N repos · M dirty" is exact; a
 * workspace with no repository reports `repos: 0` and the header shows nothing.
 */
export function summarizeWorkspaceGit(
  folders: WorkspaceFolder[] | null | undefined,
): WorkspaceGitSummary {
  const repositories = (folders ?? []).filter((folder) => folder?.git?.isGitRepo === true);
  const dirty = repositories.filter((folder) => folder.git?.dirty === true).length;
  const ahead = repositories.reduce((total, folder) => total + (folder.git?.ahead ?? 0), 0);
  const behind = repositories.reduce((total, folder) => total + (folder.git?.behind ?? 0), 0);
  const branch =
    repositories.length === 1 && repositories[0].git?.branch
      ? String(repositories[0].git.branch)
      : null;
  return { repos: repositories.length, dirty, branch, ahead, behind };
}

export interface UseWorkspaceResult {
  workspace: Workspace | null;
  folders: WorkspaceFolder[];
  git: WorkspaceGitInfo | null;
  summary: WorkspaceGitSummary;
  loading: boolean;
  error: WorkspaceError | null;
  /** Re-read the workspace (optionally asking for a fresh git reading). */
  reload: (options?: { refresh?: boolean }) => void;
  /**
   * Adopt a workspace a mutation just answered (`ReactoryWorkspaceResult`) as the
   * model on screen, without asking for it again: the write already returned its
   * folders in file order, so a second `ReactoryWorkspace` read would only add a
   * round trip and a window in which the tree and the header disagree.
   */
  applyWorkspace: (workspace: Workspace) => void;
}

/**
 * Load `ReactoryWorkspace(workspace, refresh)` for the active workspace.
 *
 * Nothing is requested while there is no active workspace — the explorer then
 * shows the plain user home, exactly as it did before workspaces existed.
 */
export function useWorkspace(
  reactory: Reactory.Client.ReactorySDK,
  workspacePath: string | null | undefined,
  enabled: boolean = true,
): UseWorkspaceResult {
  const [workspace, setWorkspace] = React.useState<Workspace | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<WorkspaceError | null>(null);
  const [nonce, setNonce] = React.useState(0);
  const wantsRefresh = React.useRef(false);

  React.useEffect(() => {
    if (!enabled || !workspacePath) {
      setWorkspace(null);
      setError(null);
      setLoading(false);
      wantsRefresh.current = false;
      return;
    }

    let cancelled = false;
    setLoading(true);

    (async () => {
      try {
        const response = await reactory.graphqlQuery<
          { ReactoryWorkspace: Workspace | WorkspaceError },
          { workspace: string; refresh?: boolean }
        >(REACTORY_WORKSPACE, {
          workspace: workspacePath,
          refresh: wantsRefresh.current ? true : undefined,
        });
        if (cancelled) return;
        const result = response?.data?.ReactoryWorkspace;
        if (!result) {
          setWorkspace(null);
          setError({ code: 'NO_RESPONSE', message: 'The workspace could not be read.' });
          return;
        }
        if (isWorkspaceError(result)) {
          setWorkspace(null);
          setError(result);
          return;
        }
        setWorkspace(result);
        setError(null);
      } catch (err: any) {
        if (cancelled) return;
        setWorkspace(null);
        setError({ code: 'WORKSPACE_READ_FAILED', message: err?.message ?? String(err) });
      } finally {
        if (!cancelled) {
          wantsRefresh.current = false;
          setLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [reactory, workspacePath, enabled, nonce]);

  const reload = React.useCallback((options?: { refresh?: boolean }) => {
    wantsRefresh.current = options?.refresh === true;
    setNonce((current) => current + 1);
  }, []);

  /**
   * Take a workspace a mutation answered as the model on screen. No read follows:
   * the mutation already answered the folders in file order.
   */
  const applyWorkspace = React.useCallback((next: Workspace) => {
    setWorkspace(next);
    setError(null);
    setLoading(false);
  }, []);
  const folders = React.useMemo(() => workspace?.folders ?? [], [workspace]);
  const summary = React.useMemo(() => summarizeWorkspaceGit(folders), [folders]);

  return {
    workspace,
    folders,
    git: workspace?.git ?? null,
    summary,
    loading,
    error,
    reload,
    applyWorkspace,
  };
}

export default useWorkspace;
