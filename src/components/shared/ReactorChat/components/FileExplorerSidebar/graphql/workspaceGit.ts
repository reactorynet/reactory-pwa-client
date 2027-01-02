import { gql } from '@apollo/client';
import type { WorkspaceGitInfo, WorkspaceError } from '../hooks/useWorkspace';
import { isWorkspaceError } from '../hooks/useWorkspace';

/**
 * The git reads and writes of the workspace explorer (WP-10).
 *
 * Contract: the WP-04 read model (`ReactoryWorkspaceGitInfo`,
 * `ReactoryWorkspaceGitBranches`) and the WP-07 mutations
 * (`ReactoryWorkspaceGitPull` / `Push` / `CreateBranch` / `Checkout` /
 * `DeleteBranch`), from `graph/types/System/Workspace.graphql`.
 *
 * Two rules the documents below keep:
 *
 *  - **A token is never an argument.** A mutation carries `credentialRef`, the
 *    key of an entry in the caller's own secret wallet (WP-06), and nothing
 *    else. There is no field here a credential could travel in.
 *  - **The raw remote URL is not selected.** `GIT_STATE_SELECTION` carries the
 *    branch, the counts and the flags a badge needs; the badge never shows a
 *    remote, so the remote list (and its `url`) stays out of this selection.
 *
 * Every call answers a union, and every helper here normalises it: a refusal
 * (including a transport failure) becomes a `WorkspaceError` with the server's
 * machine-readable `code`, so a caller renders a mapped message instead of
 * throwing into the tree.
 *
 * A **transport failure is not a git failure.** When the request itself throws
 * — the server is down, the gateway timed out, the fetch aborted — git was
 * never asked, so the outcome is `REQUEST_FAILED` and not `GIT_UNAVAILABLE`.
 * `GIT_UNAVAILABLE` is kept for the server's own answer: a host with no git
 * binary, or a repository git cannot read.
 */

/** The fields of `ReactoryWorkspaceGitInfo` the badge and the dialogs read. */
export const GIT_STATE_SELECTION = `
  repositoryRoot
  isGitRepo
  branch
  detached
  ahead
  behind
  head
  dirty
  changedCount
  sshAllowed
`;

/** The fields of `ReactoryGitBranch` a branch row reads. */
export const GIT_BRANCH_SELECTION = `
  name
  isCurrent
  isRemote
  remote
  head
  ahead
  behind
  lastCommitAt
`;

/** The git state of one directory inside the workspace — the nested badge (Q1). */
export const REACTORY_WORKSPACE_GIT_INFO = gql`
  query ReactoryWorkspaceGitInfo($workspace: String!, $path: String!) {
    ReactoryWorkspaceGitInfo(workspace: $workspace, path: $path) {
      __typename
      ... on ReactoryWorkspaceGitInfo {
        ${GIT_STATE_SELECTION}
      }
      ... on ReactoryWorkspaceError {
        code
        message
        details
      }
    }
  }
`;

/** The local and remote-tracking branches of the repository holding a folder. */
export const REACTORY_WORKSPACE_GIT_BRANCHES = gql`
  query ReactoryWorkspaceGitBranches($workspace: String!, $folder: String!) {
    ReactoryWorkspaceGitBranches(workspace: $workspace, folder: $folder) {
      __typename
      ... on ReactoryGitBranchList {
        current
        local {
          ${GIT_BRANCH_SELECTION}
        }
        remote {
          ${GIT_BRANCH_SELECTION}
        }
      }
      ... on ReactoryWorkspaceError {
        code
        message
        details
      }
    }
  }
`;

/** The answer of every git mutation: the repository as it was left, or a coded refusal. */
const GIT_OP_SELECTION = `
  __typename
  ... on ReactoryGitOperationSuccess {
    ok
    message
    git {
      ${GIT_STATE_SELECTION}
    }
  }
  ... on ReactoryWorkspaceError {
    code
    message
    details
  }
`;

export const REACTORY_WORKSPACE_GIT_PULL = gql`
  mutation ReactoryWorkspaceGitPull(
    $workspace: String!
    $folder: String!
    $remote: String
    $branch: String
    $rebase: Boolean
    $credentialRef: String
  ) {
    ReactoryWorkspaceGitPull(
      workspace: $workspace
      folder: $folder
      remote: $remote
      branch: $branch
      rebase: $rebase
      credentialRef: $credentialRef
    ) {
      ${GIT_OP_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_GIT_PUSH = gql`
  mutation ReactoryWorkspaceGitPush(
    $workspace: String!
    $folder: String!
    $remote: String
    $branch: String
    $setUpstream: Boolean
    $credentialRef: String
  ) {
    ReactoryWorkspaceGitPush(
      workspace: $workspace
      folder: $folder
      remote: $remote
      branch: $branch
      setUpstream: $setUpstream
      credentialRef: $credentialRef
    ) {
      ${GIT_OP_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_GIT_CREATE_BRANCH = gql`
  mutation ReactoryWorkspaceGitCreateBranch(
    $workspace: String!
    $folder: String!
    $name: String!
    $checkout: Boolean
    $startPoint: String
  ) {
    ReactoryWorkspaceGitCreateBranch(
      workspace: $workspace
      folder: $folder
      name: $name
      checkout: $checkout
      startPoint: $startPoint
    ) {
      ${GIT_OP_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_GIT_CHECKOUT = gql`
  mutation ReactoryWorkspaceGitCheckout($workspace: String!, $folder: String!, $name: String!) {
    ReactoryWorkspaceGitCheckout(workspace: $workspace, folder: $folder, name: $name) {
      ${GIT_OP_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_GIT_DELETE_BRANCH = gql`
  mutation ReactoryWorkspaceGitDeleteBranch(
    $workspace: String!
    $folder: String!
    $name: String!
    $remote: String
    $deleteRemote: Boolean
    $force: Boolean
    $credentialRef: String
  ) {
    ReactoryWorkspaceGitDeleteBranch(
      workspace: $workspace
      folder: $folder
      name: $name
      remote: $remote
      deleteRemote: $deleteRemote
      force: $force
      credentialRef: $credentialRef
    ) {
      ${GIT_OP_SELECTION}
    }
  }
`;

/** One branch of a repository (`ReactoryGitBranch`). */
export interface GitBranch {
  name: string;
  isCurrent?: boolean | null;
  isRemote?: boolean | null;
  remote?: string | null;
  head?: string | null;
  ahead?: number | null;
  behind?: number | null;
  lastCommitAt?: string | null;
}

/** `ReactoryGitBranchList`: `current` is null when HEAD is detached. */
export interface GitBranchList {
  current?: string | null;
  local: GitBranch[];
  remote: GitBranch[];
}

/** The outcome of a git mutation. */
export type GitOperationOutcome =
  | { ok: true; message: string | null; git: WorkspaceGitInfo | null; error: null }
  | { ok: false; message: null; git: null; error: WorkspaceError };

/** The outcome of reading the branch list. */
export type GitBranchOutcome =
  | { ok: true; branches: GitBranchList; error: null }
  | { ok: false; branches: null; error: WorkspaceError };

const gitFailure = (code: string, message: string, details?: string): GitOperationOutcome => ({
  ok: false,
  message: null,
  git: null,
  error: { code, message, details },
});

const firstField = (response: any): any => {
  const data = response?.data;
  const key = data ? Object.keys(data)[0] : undefined;
  return key ? data[key] : undefined;
};

const plainError = (error: WorkspaceError): WorkspaceError => ({
  code: error.code,
  message: error.message,
  details: error.details,
});

/**
 * Run one `ReactoryGitOpResult` mutation and normalise its union answer.
 *
 * `ReactoryGitOperationSuccess` carries the repository as the operation left
 * it, so the caller can update the badge without asking for the workspace
 * again; `ReactoryWorkspaceError` carries the `code` the message map keys on.
 */
async function runGitMutation(
  reactory: Reactory.Client.ReactorySDK,
  document: any,
  variables: Record<string, unknown>,
): Promise<GitOperationOutcome> {
  try {
    const response = await reactory.graphqlMutation<Record<string, unknown>, Record<string, unknown>>(
      document,
      variables,
    );
    const result = firstField(response);

    if (!result) {
      return gitFailure('NO_RESPONSE', 'The server did not answer the git request.');
    }
    if (isWorkspaceError(result)) {
      return { ok: false, message: null, git: null, error: plainError(result) };
    }
    const success = result as { ok?: boolean; message?: string | null; git?: WorkspaceGitInfo | null };
    return {
      ok: true,
      message: success.message ?? null,
      git: success.git ?? null,
      error: null,
    };
  } catch (err: any) {
    // The request never reached the server (or the server never answered):
    // git was not asked, so this is not `GIT_UNAVAILABLE`.
    return gitFailure('REQUEST_FAILED', err?.message ?? String(err));
  }
}

export interface GitMutationTarget {
  /** Absolute path of the `.code-workspace` file. */
  workspace: string;
  /** The workspace folder — or a directory inside one — the repository holds. */
  folder: string;
}

/**
 * The git state of the repository holding `path` (Q1). A path that is not
 * inside a repository is not an error for the explorer: it answers `null`,
 * which is the "no badge" signal.
 */
export async function gitInfoForPath(
  reactory: Reactory.Client.ReactorySDK,
  workspace: string,
  path: string,
): Promise<WorkspaceGitInfo | null> {
  const response = await reactory.graphqlQuery<
    { ReactoryWorkspaceGitInfo: WorkspaceGitInfo | WorkspaceError },
    { workspace: string; path: string }
  >(REACTORY_WORKSPACE_GIT_INFO, { workspace, path });

  const result = response?.data?.ReactoryWorkspaceGitInfo;
  if (!result || isWorkspaceError(result)) return null;
  if ((result as WorkspaceGitInfo).isGitRepo !== true) return null;
  return result as WorkspaceGitInfo;
}

/** The local and remote-tracking branches of the repository holding `folder`. */
export async function gitBranches(
  reactory: Reactory.Client.ReactorySDK,
  workspace: string,
  folder: string,
): Promise<GitBranchOutcome> {
  try {
    const response = await reactory.graphqlQuery<
      { ReactoryWorkspaceGitBranches: GitBranchList | WorkspaceError },
      { workspace: string; folder: string }
    >(REACTORY_WORKSPACE_GIT_BRANCHES, { workspace, folder });

    const result = response?.data?.ReactoryWorkspaceGitBranches;
    if (!result) {
      return {
        ok: false,
        branches: null,
        error: { code: 'NO_RESPONSE', message: 'The server did not answer the branch request.' },
      };
    }
    if (isWorkspaceError(result)) {
      return { ok: false, branches: null, error: plainError(result) };
    }
    const list = result as GitBranchList;
    return {
      ok: true,
      branches: {
        current: list.current ?? null,
        local: list.local ?? [],
        remote: list.remote ?? [],
      },
      error: null,
    };
  } catch (err: any) {
    return {
      ok: false,
      branches: null,
      // A thrown request is a transport failure, not a missing git binary.
      error: { code: 'REQUEST_FAILED', message: err?.message ?? String(err) },
    };
  }
}

/** Fetch and fast-forward (or rebase) the branch HEAD is on. */
export const gitPull = (
  reactory: Reactory.Client.ReactorySDK,
  input: GitMutationTarget & {
    remote?: string | null;
    branch?: string | null;
    rebase?: boolean;
    credentialRef?: string | null;
  },
) =>
  runGitMutation(reactory, REACTORY_WORKSPACE_GIT_PULL, {
    workspace: input.workspace,
    folder: input.folder,
    remote: input.remote || null,
    branch: input.branch || null,
    rebase: input.rebase === true,
    credentialRef: input.credentialRef || null,
  });

/** Push the current branch, setting the upstream when `setUpstream` is asked. */
export const gitPush = (
  reactory: Reactory.Client.ReactorySDK,
  input: GitMutationTarget & {
    remote?: string | null;
    branch?: string | null;
    setUpstream?: boolean;
    credentialRef?: string | null;
  },
) =>
  runGitMutation(reactory, REACTORY_WORKSPACE_GIT_PUSH, {
    workspace: input.workspace,
    folder: input.folder,
    remote: input.remote || null,
    branch: input.branch || null,
    setUpstream: input.setUpstream === true,
    credentialRef: input.credentialRef || null,
  });

/** Create a branch, optionally checking it out in the same step. */
export const gitCreateBranch = (
  reactory: Reactory.Client.ReactorySDK,
  input: GitMutationTarget & {
    name: string;
    checkout?: boolean;
    startPoint?: string | null;
  },
) =>
  runGitMutation(reactory, REACTORY_WORKSPACE_GIT_CREATE_BRANCH, {
    workspace: input.workspace,
    folder: input.folder,
    name: input.name,
    checkout: input.checkout === true,
    startPoint: input.startPoint || null,
  });

/** Switch the repository to an existing branch. */
export const gitCheckout = (
  reactory: Reactory.Client.ReactorySDK,
  input: GitMutationTarget & { name: string },
) =>
  runGitMutation(reactory, REACTORY_WORKSPACE_GIT_CHECKOUT, {
    workspace: input.workspace,
    folder: input.folder,
    name: input.name,
  });

/**
 * Delete a branch — locally, and on `remote` when `deleteRemote` is set.
 *
 * `force` is `git branch -D`: the server refuses an unmerged branch with
 * `BRANCH_NOT_MERGED` under `-d`, and `force` discards those commits.
 */
export const gitDeleteBranch = (
  reactory: Reactory.Client.ReactorySDK,
  input: GitMutationTarget & {
    name: string;
    remote?: string | null;
    deleteRemote?: boolean;
    force?: boolean;
    credentialRef?: string | null;
  },
) =>
  runGitMutation(reactory, REACTORY_WORKSPACE_GIT_DELETE_BRANCH, {
    workspace: input.workspace,
    folder: input.folder,
    name: input.name,
    remote: input.remote || null,
    deleteRemote: input.deleteRemote === true,
    force: input.force === true,
    credentialRef: input.credentialRef || null,
  });
