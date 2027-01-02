import type { WorkspaceGitInfo, WorkspaceGitRemote } from '../hooks/useWorkspace';

/**
 * Which transport a repository's remote uses, and whether this deployment may
 * use it (REACTORY-302016408/20270101/2552218304).
 *
 * The server answers two fields for this, and they are deliberately separate:
 *
 *  - `ReactoryGitRemote.protocol` — the transport the configured address names:
 *    `https`, `http`, `ssh`, `git`, `file` or `other`. An ssh remote is `ssh`
 *    whatever this deployment allows (both `ssh://git@host/path` and the
 *    scp-like `git@host:path`).
 *  - `ReactoryWorkspaceGitInfo.sshAllowed` — a **deployment-level** fact: true on
 *    a desktop install (`IS_DESKTOP_INSTALL=true`), where the server runs on the
 *    user's own machine and ssh is their own credential, false on a hosted
 *    server, which allows https token remotes only.
 *
 * So Pull / Push are disabled for an ssh remote **only** when the server says
 * ssh is not allowed — `protocol === 'ssh' && sshAllowed === false`. On a
 * desktop install the action stays enabled, and while a server does not send
 * the fields at all (an older build) the remote is treated as usable: an
 * absent answer is never a refusal, and disabling on `protocol` alone would
 * break every desktop install.
 *
 * Nothing here reads the remote's address: `protocol` is the server's word for
 * it, and `webUrl` / `url` stay out of this module.
 */

/** The protocol sentence, spelled as the server spells it. */
export const SSH_PROTOCOL = 'ssh';
export const HTTPS_PROTOCOL = 'https';

/** One remote as the read model answers it, defaulting to nothing at all. */
export const gitRemotes = (git?: WorkspaceGitInfo | null): WorkspaceGitRemote[] =>
  Array.isArray(git?.remotes) ? (git?.remotes as WorkspaceGitRemote[]) : [];

/**
 * The remote the Pull / Push items act on: `origin` when there is one, else the
 * repository's first remote. Pull and Push are sent without a remote name, so
 * this is the one git itself would use in the common case.
 */
export function primaryRemote(git?: WorkspaceGitInfo | null): WorkspaceGitRemote | null {
  const remotes = gitRemotes(git);
  if (remotes.length === 0) return null;
  return remotes.find((remote) => String(remote?.name ?? '').toLowerCase() === 'origin') ?? remotes[0];
}

/** The transport of the primary remote, lower-cased, or null when unknown. */
export function gitRemoteProtocol(git?: WorkspaceGitInfo | null): string | null {
  const raw = String(primaryRemote(git)?.protocol ?? '').trim().toLowerCase();
  return raw || null;
}

/**
 * Does this deployment allow ssh? `null` when the server did not say — an older
 * build, or a payload without the field. Absence is not a refusal.
 */
export function gitSshAllowed(git?: WorkspaceGitInfo | null): boolean | null {
  const value = git?.sshAllowed;
  if (value === true) return true;
  if (value === false) return false;
  return null;
}

/** The transport picture of one repository, as the row menu acts on it. */
export interface GitRemoteTransport {
  /** Name of the remote the actions would use, or null when there is none. */
  remote: string | null;
  /** `https` | `http` | `ssh` | `git` | `file` | `other`, or null when unknown. */
  protocol: string | null;
  /** The deployment's answer: true, false, or null when it did not say. */
  sshAllowed: boolean | null;
  /**
   * True only when the server said ssh is not allowed **and** the remote is
   * ssh. This is the one condition that disables Pull / Push.
   */
  blocked: boolean;
}

export function gitRemoteTransport(git?: WorkspaceGitInfo | null): GitRemoteTransport {
  const remote = primaryRemote(git);
  const protocol = gitRemoteProtocol(git);
  const sshAllowed = gitSshAllowed(git);
  return {
    remote: remote?.name ?? null,
    protocol,
    sshAllowed,
    blocked: protocol === SSH_PROTOCOL && sshAllowed === false,
  };
}

/**
 * The remote as the menu labels it: `origin · ssh`. Null when the repository
 * has no remote at all — there is then nothing to name, and the menu stays as
 * it was.
 */
export function gitRemoteLabel(
  git?: WorkspaceGitInfo | null,
  il8n?: any,
): string | null {
  const { remote, protocol } = gitRemoteTransport(git);
  if (!remote && !protocol) return null;

  const translate = (key: string, defaultValue: string) =>
    il8n?.t ? il8n.t(key, { defaultValue }) : defaultValue;

  const name = remote ?? translate('reactor.client.fileExplorer.git.remote', 'remote');
  return protocol ? `${name} · ${protocol}` : name;
}

export default gitRemoteTransport;
