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
 * `FOLDER_EXISTS` — the folder is already one of the workspace's folders.
 *
 * The folder picker adds a batch of folders one at a time, so this is the
 * refusal a user is most likely to meet: one of the folders they ticked is in
 * the list already. The picker puts the folder's name in front of the sentence,
 * so a batch of five says which of them failed.
 */
export const FOLDER_EXISTS_MESSAGE = 'That folder is already part of this workspace.';

/** `FOLDER_MISSING` — the entry is gone, or the folder is not on disk. */
export const FOLDER_MISSING_MESSAGE =
  'That folder is not there — it is not a folder on disk, or it is no longer part of this workspace.';

/** `INVALID_PATH` — a blank path, a `..` segment, or a name with a separator. */
export const INVALID_PATH_MESSAGE =
  'That path cannot be used in a workspace — a blank path, a `..` segment and a name holding a path separator are refused.';

/**
 * The codes this surface answers with copy of its own.
 *
 * Anything absent from this map keeps the server's own message, which is what
 * the workspace dialogs have always shown for the codes they do not
 * special-case.
 */
export const WORKSPACE_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  FEATURE_DISABLED: FEATURE_DISABLED_MESSAGE,
  FOLDER_EXISTS: FOLDER_EXISTS_MESSAGE,
  FOLDER_MISSING: FOLDER_MISSING_MESSAGE,
  INVALID_PATH: INVALID_PATH_MESSAGE,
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
