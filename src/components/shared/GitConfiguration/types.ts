/**
 * Shared types for the git configuration screen (WP-08).
 *
 * The screen is a **pure consumer** of the user secret wallet (WP-06): it reads
 * the wallet's metadata and writes through `ReactorySaveUserSecret` /
 * `ReactoryRevokeUserSecret`. It has no store of its own - nothing is written to
 * the workspace folder, `.git/config`, `~/.git-credentials` or an `.env`.
 *
 * Git state comes from the WP-04 read model (`ReactoryWorkspace` ->
 * `ReactoryWorkspaceGitInfo`). A remote leaves the server as `webUrl` (the
 * browsable https page, credentials stripped); the raw configured address is
 * never selected by the query and never rendered - the screen shows the host
 * derived from `webUrl` and nothing else.
 */

import type { UserSecret } from '../UserSecretWallet/types';

export type { UserSecret } from '../UserSecretWallet/types';

/** One remote of a repository, as the WP-04 read model returns it. */
export interface GitRemoteInfo {
  name: string;
  /** The browsable https page, credentials stripped. Null for a local path or an unknown host. */
  webUrl?: string | null;
  /**
   * The configured address, present only when it carries no userinfo. The
   * screen's query does not select this field: a remote URL can hold a token.
   */
  url?: string | null;
}

/** `ReactoryWorkspaceGitInfo`, narrowed to what the screen reads. */
export interface WorkspaceGitInfo {
  repositoryRoot?: string | null;
  isGitRepo?: boolean | null;
  branch?: string | null;
  detached?: boolean | null;
  ahead?: number | null;
  behind?: number | null;
  head?: string | null;
  dirty?: boolean | null;
  changedCount?: number | null;
  remotes?: GitRemoteInfo[] | null;
}

/** `ReactoryWorkspaceFolder`. */
export interface WorkspaceFolderInfo {
  name: string;
  path?: string | null;
  relativePath?: string | null;
  exists?: boolean | null;
  git?: WorkspaceGitInfo | null;
}

/** `ReactoryWorkspace`. */
export interface WorkspaceInfo {
  id: string;
  name: string;
  path: string;
  folders?: WorkspaceFolderInfo[] | null;
  git?: WorkspaceGitInfo | null;
}

/** The error arm of the `ReactoryWorkspaceResult` union. */
export interface WorkspaceErrorPayload {
  __typename?: string | null;
  code?: string | null;
  message?: string | null;
}

/**
 * One row of the screen: a remote of the workspace, the host derived from its
 * `webUrl`, and (resolved separately, from the wallet list) the credential
 * bound to that host.
 */
export interface GitRemoteRowModel {
  /** Stable row identity - the same remote name can exist in two workspace folders. */
  id: string;
  name: string;
  /** Hostname derived from `webUrl`, or null when the remote has no web page. */
  host: string | null;
  /** The workspace folder the remote came from, when the row came from one. */
  folder: string | null;
}

export interface GitRemoteRowProps {
  row: GitRemoteRowModel;
  il8n?: any;
  Material: Reactory.Client.Web.IMaterialModule;
  /** Active wallet entries for this remote's host (most recently used first). */
  candidates: UserSecret[];
  /** The wallet key currently used for this host, when the host has one. */
  selectedKey: string | null;
  /** True while a revoke is in flight for this row. */
  busy?: boolean;
  /** Open the wallet's secret editor for this remote's host. */
  onSetToken: (row: GitRemoteRowModel) => void;
  /** Use an existing wallet entry for this host instead of adding a new one. */
  onSelectSecret: (row: GitRemoteRowModel, secret: UserSecret) => void;
  /** Revoke the bound wallet entry (the only removal path). */
  onRemoveToken: (row: GitRemoteRowModel, secret: UserSecret) => void;
}

export interface GitConfigurationProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n?: any;
  /** Absolute path of the `.code-workspace` file to configure. */
  workspacePath: string;
  /** Heading of the section. Defaults to "Git configuration". */
  title?: string;
  /**
   * The wallet key chosen per host, when the parent already holds a choice
   * (WP-10 passes the `credentialRef` it will send with git mutations). The
   * screen keeps no store of its own; a choice is reported through
   * `onCredentialChange`.
   */
  credentialRefs?: Record<string, string>;
  /** Called with the wallet key chosen for a host, or null when none is bound. */
  onCredentialChange?: (host: string, credentialRef: string | null) => void;
  /** Notified after a wallet entry was added or revoked. */
  onChanged?: () => void;
}

export interface GitConfigDialogProps {
  open: boolean;
  /** Absolute path of the `.code-workspace` file to configure. */
  workspacePath: string;
  reactory: Reactory.Client.ReactorySDK;
  il8n?: any;
  title?: string;
  credentialRefs?: Record<string, string>;
  onCredentialChange?: (host: string, credentialRef: string | null) => void;
  onClose: () => void;
}
