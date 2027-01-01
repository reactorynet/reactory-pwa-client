/**
 * The refusal copy of the workspace and git surface.
 *
 * The server answers every workspace write and every git call with a
 * machine-readable `code`. Most codes carry a sentence of their own that is
 * written for the person reading it (`FOLDER_EXISTS`, `WORKSPACE_NOT_FOUND`,
 * `DIRTY_WORKING_TREE` …), and the explorer shows that sentence as it comes.
 *
 * `FEATURE_DISABLED` is not one of those. It is the tenant-level answer WP-11
 * gives when `core.WorkspaceGit@1.0.0` is off: not a mistake the user made and
 * not something the explorer can retry — an administrator has to turn the flag
 * on. It therefore reads the same way everywhere (the workspace dialogs, the
 * row menu and the git feedback), and it names the flag to set.
 *
 * The explorer hides the controls the flag refuses (see
 * `hooks/useWorkspaceGitEnabled`), but this map still matters: a stale tab, or
 * a flag switched off mid-session, reaches the server and is refused.
 */

/**
 * The feature flag that guards the workspace and git write surface (WP-11).
 *
 * The platform spells it `<nameSpace>.<name>@<version>`; the server reads the
 * same string in `ReactoryWorkspaceService/featureFlag.ts`
 * (`WORKSPACE_GIT_FLAG`), so client and server cannot disagree about which
 * flag is being asked about.
 */
export const WORKSPACE_GIT_FEATURE_FQN = 'core.WorkspaceGit@1.0.0';

/** The server's code for a call the tenant's feature flag refuses. */
export const FEATURE_DISABLED_CODE = 'FEATURE_DISABLED';

/** What a `FEATURE_DISABLED` refusal reads as: one sentence, never a code. */
export const FEATURE_DISABLED_MESSAGE =
  'Workspace and git tools are not enabled for this application — ask an administrator to turn on core.WorkspaceGit@1.0.0.';

/**
 * The codes this surface answers with copy of its own.
 *
 * Anything absent from this map keeps the server's own message, which is what
 * the workspace dialogs have always shown for the codes they do not
 * special-case.
 */
export const WORKSPACE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  FEATURE_DISABLED: FEATURE_DISABLED_MESSAGE,
};

/** The codes this map knows — for the git feedback map, tests and the docs. */
export const WORKSPACE_ERROR_CODES: ReadonlyArray<string> = Object.keys(WORKSPACE_ERROR_MESSAGES);

const ERROR_KEY_PREFIX = 'reactor.client.fileExplorer.error.';

/**
 * The sentence for a workspace or git refusal.
 *
 * A code the map knows reads as its mapped sentence — translated when `il8n`
 * carries a string for it — and any other code falls back to `fallbackMessage`,
 * the server's own sentence, so a refusal the surface has no copy for is never
 * hidden behind a generic line.
 */
export function workspaceErrorMessage(
  code: string | null | undefined,
  fallbackMessage: string,
  il8n?: any,
): string {
  const key = String(code ?? '').trim().toUpperCase();
  const known =
    Boolean(key) && Object.prototype.hasOwnProperty.call(WORKSPACE_ERROR_MESSAGES, key);
  if (!known) return fallbackMessage;

  const defaultValue = WORKSPACE_ERROR_MESSAGES[key];
  return il8n?.t ? il8n.t(`${ERROR_KEY_PREFIX}${key}`, { defaultValue }) : defaultValue;
}
