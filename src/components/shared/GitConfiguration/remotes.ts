/**
 * Turning the WP-04 read model into rows, and wallet entries into the
 * credential a row is bound to.
 *
 * Two rules decide everything here:
 *
 *  - The **host** is derived from `webUrl` and nothing else. `webUrl` is the
 *    browsable https page with credentials stripped (WP-04, D2); the raw remote
 *    URL is never selected, so it cannot be rendered.
 *  - A **binding** is derived, not stored. A wallet entry is bound to a host
 *    when it is an active git credential of that host; WP-07's runner resolves
 *    the same way when no `credentialRef` is sent. The screen therefore needs
 *    no store of its own: nothing is written to the workspace folder,
 *    `.git/config`, `~/.git-credentials` or an `.env`.
 */

import type { UserSecret } from '../UserSecretWallet/types';
import type { GitRemoteRowModel, WorkspaceInfo } from './types';

/** Wallet kinds that can hold a git host credential. */
export const GIT_CREDENTIAL_KINDS: ReadonlyArray<UserSecret['kind']> = ['GIT_HOST_TOKEN', 'PAT'];

/**
 * Lower-case host without scheme, path, userinfo or a trailing dot, so
 * `GitHub.com`, `https://github.com/acme/repo` and `github.com` all compare
 * equal to what a user typed into the wallet's host field.
 */
export const normalizeHost = (value?: string | null): string => {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return '';
  const withoutScheme = raw.replace(/^[a-z][a-z0-9+.-]*:\/\//, '');
  const withoutUser = withoutScheme.split('/')[0].split('@').pop() ?? '';
  return withoutUser.replace(/\.$/, '');
};

/**
 * Hostname of a remote's `webUrl`. Null when the remote has no web page (a
 * local path, a file remote) - the row then says so instead of guessing.
 */
export const hostFromWebUrl = (webUrl?: string | null): string | null => {
  const raw = String(webUrl ?? '').trim();
  if (!raw) return null;
  try {
    const parsed = new URL(raw.includes('://') ? raw : `https://${raw}`);
    const host = parsed.hostname.trim().toLowerCase().replace(/\.$/, '');
    return host || null;
  } catch (error) {
    return null;
  }
};

/** An active wallet entry that can serve a git host. */
export const isGitCredential = (secret: UserSecret): boolean =>
  secret.revoked !== true && GIT_CREDENTIAL_KINDS.includes(secret.kind);

/** Most recently used first; an unused entry falls back to when it was created. */
const byRecency = (a: UserSecret, b: UserSecret): number => {
  const aAt = String(a.lastUsedAt ?? a.createdAt ?? '');
  const bAt = String(b.lastUsedAt ?? b.createdAt ?? '');
  if (aAt !== bAt) return aAt < bAt ? 1 : -1;
  return String(a.label ?? '').localeCompare(String(b.label ?? ''));
};

/**
 * The wallet entries bound to a host: active git credentials of that host,
 * most recently used first. The first one is the row's default binding.
 */
export const secretsForHost = (
  secrets: UserSecret[] | null | undefined,
  host: string | null | undefined,
): UserSecret[] => {
  const wanted = normalizeHost(host);
  if (!wanted) return [];
  return (secrets ?? [])
    .filter((entry) => isGitCredential(entry) && normalizeHost(entry.host) === wanted)
    .sort(byRecency);
};

interface RemoteSource {
  name: string;
  webUrl?: string | null;
  folder: string | null;
}

/**
 * The remotes of a workspace: one per repository the workspace's folders hold.
 * The workspace-level `git` roll-up is the fallback, for a payload where no
 * folder carries its own repository state.
 */
const collectRemoteSources = (workspace: WorkspaceInfo): RemoteSource[] => {
  const sources: RemoteSource[] = [];
  (workspace.folders ?? []).forEach((folder) => {
    (folder.git?.remotes ?? []).forEach((remote) => {
      sources.push({ name: remote.name, webUrl: remote.webUrl, folder: folder.name ?? null });
    });
  });
  if (sources.length === 0) {
    (workspace.git?.remotes ?? []).forEach((remote) => {
      sources.push({ name: remote.name, webUrl: remote.webUrl, folder: null });
    });
  }
  return sources;
};

/**
 * The rows of the screen. A remote with no web page still gets a row - with a
 * null host - so the user sees it exists and that no token can be bound to it.
 */
export const buildRemoteRows = (workspace?: WorkspaceInfo | null): GitRemoteRowModel[] => {
  if (!workspace) return [];
  const seen = new Set<string>();
  const rows: GitRemoteRowModel[] = [];

  collectRemoteSources(workspace).forEach((source) => {
    const host = hostFromWebUrl(source.webUrl);
    const id = `${source.folder ?? 'workspace'}:${source.name}:${host ?? 'no-host'}`;
    if (seen.has(id)) return;
    seen.add(id);
    rows.push({ id, name: source.name, host, folder: source.folder });
  });

  return rows;
};

/**
 * The wallet key a host is bound to: the key the parent chose when it is one
 * of the host's entries, otherwise the host's most recently used entry.
 */
export const resolveSelectedKey = (
  candidates: UserSecret[],
  preferredKey?: string | null,
): string | null => {
  if (preferredKey && candidates.some((candidate) => candidate.key === preferredKey)) {
    return preferredKey;
  }
  return candidates.length > 0 ? candidates[0].key : null;
};
