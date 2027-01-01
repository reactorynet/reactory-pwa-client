import React from 'react';
import {
  gitCreateBranch,
  gitDeleteBranch,
  gitPull,
  gitPush,
  gitCheckout,
  type GitOperationOutcome,
} from '../graphql/workspaceGit';
import type { WorkspaceGitInfo } from './useWorkspace';
import { gitErrorMessage, type GitNotice } from '../parts/GitOperationFeedback';

/**
 * The git mutations of the explorer: busy state per row, the notice an
 * operation ends in, and the repository as the operation left it (WP-10).
 *
 * Two behaviours this hook owns:
 *
 *  - **One operation per row at a time.** A row that is working refuses a
 *    second action — the second call returns `null` and sends nothing, which is
 *    the client half of the server's per-repository mutex. The row itself shows
 *    `busyLabel(path)`.
 *  - **The answer is the new state.** `ReactoryGitOperationSuccess.git` is the
 *    repository after the operation, so `onApplied` updates the badge from what
 *    the server just said instead of guessing. A refusal is mapped to its
 *    sentence by `gitErrorMessage`; the server's own message is never shown.
 *
 * No credential is an argument here: `credentialRef` is the wallet key the
 * git configuration dialog (WP-08) reported for a host.
 */

export type GitOperationKind = 'pull' | 'push' | 'createBranch' | 'checkout' | 'deleteBranch';

/** The words a row shows while an operation runs. */
export const GIT_OPERATION_LABELS: Readonly<Record<GitOperationKind, string>> = {
  pull: 'Pulling…',
  push: 'Pushing…',
  createBranch: 'Creating branch…',
  checkout: 'Switching branch…',
  deleteBranch: 'Deleting branch…',
};

export interface UseWorkspaceGitActionsOptions {
  reactory: Reactory.Client.ReactorySDK;
  /** Absolute path of the open `.code-workspace` file. */
  workspace: string | null;
  il8n?: any;
  /**
   * Called with the repository as the operation left it (or `null` when the
   * server did not re-read it), so the badge updates on success.
   */
  onApplied?: (folder: string, git: WorkspaceGitInfo | null) => void;
}

export interface UseWorkspaceGitActionsResult {
  /** The rows with an operation in flight. */
  busyPaths: Set<string>;
  /** Is an operation running on this row? */
  isBusy: (folder: string) => boolean;
  /** What is running on this row, in words — null when it is idle. */
  busyLabel: (folder: string) => string | null;
  /** The last notice: the snackbar shows it. */
  notice: GitNotice | null;
  dismissNotice: () => void;
  /** Report a completion that did not come through this hook (the branch dialog). */
  announce: (notice: GitNotice) => void;
  /** The row whose last operation failed — the badge draws a red dot for it. */
  failedPath: string | null;
  pull: (
    folder: string,
    options?: { remote?: string | null; branch?: string | null; rebase?: boolean; credentialRef?: string | null },
  ) => Promise<GitOperationOutcome | null>;
  push: (
    folder: string,
    options?: {
      remote?: string | null;
      branch?: string | null;
      setUpstream?: boolean;
      credentialRef?: string | null;
    },
  ) => Promise<GitOperationOutcome | null>;
  createBranch: (
    folder: string,
    input: { name: string; checkout?: boolean; startPoint?: string | null },
  ) => Promise<GitOperationOutcome | null>;
  checkout: (folder: string, name: string) => Promise<GitOperationOutcome | null>;
  deleteBranch: (
    folder: string,
    input: {
      name: string;
      remote?: string | null;
      deleteRemote?: boolean;
      force?: boolean;
      credentialRef?: string | null;
    },
  ) => Promise<GitOperationOutcome | null>;
}

export function useWorkspaceGitActions(
  options: UseWorkspaceGitActionsOptions,
): UseWorkspaceGitActionsResult {
  const { reactory, workspace, il8n, onApplied } = options;

  const [busy, setBusy] = React.useState<Record<string, GitOperationKind>>({});
  const [notice, setNotice] = React.useState<GitNotice | null>(null);
  const [failedPath, setFailedPath] = React.useState<string | null>(null);
  const busyRef = React.useRef<Map<string, GitOperationKind>>(new Map());
  const appliedRef = React.useRef(onApplied);
  appliedRef.current = onApplied;

  const translate = React.useCallback(
    (key: string, defaultValue: string) =>
      il8n?.t ? il8n.t(key, { defaultValue }) : defaultValue,
    [il8n],
  );

  const run = React.useCallback(
    async (
      folder: string,
      kind: GitOperationKind,
      send: () => Promise<GitOperationOutcome>,
    ): Promise<GitOperationOutcome | null> => {
      if (!workspace) return null;
      // A second action on a row that is working is refused, not queued.
      if (busyRef.current.has(folder)) return null;

      busyRef.current.set(folder, kind);
      setBusy(Object.fromEntries(busyRef.current));

      try {
        const outcome = await send();

        if (outcome.ok) {
          setFailedPath((current) => (current === folder ? null : current));
          appliedRef.current?.(folder, outcome.git);
          setNotice({
            severity: 'success',
            message:
              outcome.message ||
              translate('reactor.client.fileExplorer.git.done', 'The git operation completed.'),
          });
        } else {
          const mapped = gitErrorMessage(outcome.error.code, il8n);
          setFailedPath(folder);
          setNotice({
            severity: 'error',
            code: mapped.code,
            needsToken: mapped.needsToken,
            message: mapped.message,
          });
        }

        return outcome;
      } finally {
        busyRef.current.delete(folder);
        setBusy(Object.fromEntries(busyRef.current));
      }
    },
    [il8n, translate, workspace],
  );

  const pull = React.useCallback(
    (folder: string, pullOptions: { remote?: string | null; branch?: string | null; rebase?: boolean; credentialRef?: string | null } = {}) =>
      run(folder, 'pull', () =>
        gitPull(reactory, { workspace: workspace as string, folder, ...pullOptions }),
      ),
    [reactory, run, workspace],
  );

  const push = React.useCallback(
    (
      folder: string,
      pushOptions: {
        remote?: string | null;
        branch?: string | null;
        setUpstream?: boolean;
        credentialRef?: string | null;
      } = {},
    ) =>
      run(folder, 'push', () =>
        gitPush(reactory, { workspace: workspace as string, folder, ...pushOptions }),
      ),
    [reactory, run, workspace],
  );

  const createBranch = React.useCallback(
    (folder: string, input: { name: string; checkout?: boolean; startPoint?: string | null }) =>
      run(folder, 'createBranch', () =>
        gitCreateBranch(reactory, { workspace: workspace as string, folder, ...input }),
      ),
    [reactory, run, workspace],
  );

  const checkout = React.useCallback(
    (folder: string, name: string) =>
      run(folder, 'checkout', () =>
        gitCheckout(reactory, { workspace: workspace as string, folder, name }),
      ),
    [reactory, run, workspace],
  );

  const deleteBranch = React.useCallback(
    (
      folder: string,
      input: {
        name: string;
        remote?: string | null;
        deleteRemote?: boolean;
        force?: boolean;
        credentialRef?: string | null;
      },
    ) =>
      run(folder, 'deleteBranch', () =>
        gitDeleteBranch(reactory, { workspace: workspace as string, folder, ...input }),
      ),
    [reactory, run, workspace],
  );

  const isBusy = React.useCallback((folder: string) => folder in busy, [busy]);

  const busyLabel = React.useCallback(
    (folder: string) => {
      const kind = busy[folder];
      if (!kind) return null;
      return translate(
        `reactor.client.fileExplorer.git.running.${kind}`,
        GIT_OPERATION_LABELS[kind],
      );
    },
    [busy, translate],
  );

  const dismissNotice = React.useCallback(() => setNotice(null), []);

  const announce = React.useCallback((next: GitNotice) => setNotice(next), []);

  return {
    busyPaths: React.useMemo(() => new Set(Object.keys(busy)), [busy]),
    isBusy,
    busyLabel,
    notice,
    dismissNotice,
    announce,
    failedPath,
    pull,
    push,
    createBranch,
    checkout,
    deleteBranch,
  };
}

export default useWorkspaceGitActions;
