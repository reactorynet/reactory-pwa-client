/**
 * Small pure formatters for the explorer.
 *
 * Kept free of `moment` (which the designer panels use) so the rendered text is
 * deterministic: an ISO-8601 string in, `YYYY-MM-DD HH:mm` out. The server sends
 * ISO-8601 on every timestamp field (`dispatchedAt`, `lastProgressAt`,
 * `completedAt`, `createdAt`, `updatedAt`, `pausedAt`, `abortedAt`).
 */

/** `2027-01-01T10:29:53.251Z` -> `2027-01-01 10:29`. Empty string for no value. */
export const formatTimestamp = (iso?: string | null): string => {
  if (!iso) return '';
  const text = String(iso);
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(text);
  if (match) return `${match[1]}-${match[2]}-${match[3]} ${match[4]}:${match[5]}`;
  return text;
};

/** Epoch ms -> `HH:mm:ss`, for the "as of" line. Local time, seconds only. */
export const formatClock = (epochMs?: number | null): string => {
  if (!epochMs) return '';
  const date = new Date(epochMs);
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
};

/**
 * Shorten an engine instance id for a node label.
 *
 * Instance ids are 24-char ObjectIds in practice but the contract says only
 * "String", so this keeps the head and tail and never truncates mid-id for a
 * short one.
 */
export const shortInstanceId = (instanceId?: string | null, keep = 8): string => {
  const id = String(instanceId ?? '');
  if (id.length <= keep * 2) return id;
  return `${id.slice(0, keep)}…${id.slice(-4)}`;
};

/** `mergedSha` shortened the way git itself shortens it (7 chars). */
export const shortSha = (sha?: string | null, length = 7): string => {
  const value = String(sha ?? '');
  return value.length <= length ? value : value.slice(0, length);
};

/** `wp-02` and a title -> `WP-02 · title`, so both id and title are on the node. */
export const packageHeading = (id: string, title?: string | null): string => {
  const name = String(title ?? '').trim();
  return name ? `${id} · ${name}` : String(id);
};
