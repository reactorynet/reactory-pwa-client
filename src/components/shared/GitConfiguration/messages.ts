/**
 * Text and error mapping for the git configuration screen.
 *
 * Every string is an `il8n.t(key, { defaultValue })` under the
 * `reactor.client.gitConfiguration.*` namespace, so the screen renders in the
 * user's language and still reads correctly without translations loaded.
 *
 * Server errors arrive as a machine-readable `code`; the raw `message` is never
 * rendered. The codes below are the ones the WP-01/04 workspace read model can
 * answer with (`ReactoryWorkspaceError`, Workspace.graphql), plus the generic
 * fallbacks a transport failure needs.
 *
 * The wallet's own messages (`reactor.client.userSecretWallet.*`) are reused
 * as they are: an error from the wallet is mapped by WP-06's own mapper, so a
 * code means the same sentence wherever it surfaces.
 */

import type { Translate } from '../UserSecretWallet/types';
import { createTranslator } from '../UserSecretWallet/messages';

export const NAMESPACE = 'reactor.client.gitConfiguration';

interface MessageEntry {
  key: string;
  defaultValue: string;
}

const entry = (path: string, defaultValue: string): MessageEntry => ({
  key: `${NAMESPACE}.${path}`,
  defaultValue,
});

/** The workspace file could not be read or is not a workspace. */
const NOT_FOUND_ENTRY = entry('errors.workspaceNotFound', 'That workspace could not be found.');

/** `code` -> plain message. */
const CODE_MESSAGES: Record<string, MessageEntry> = {
  // --- the codes the WP-01 / WP-04 read model emits -------------------------
  WORKSPACE_NOT_FOUND: NOT_FOUND_ENTRY,
  WORKSPACE_INVALID: entry(
    'errors.workspaceInvalid',
    'That workspace file could not be read. Check the file and try again.',
  ),
  INVALID_PATH: entry('errors.invalidPath', 'That workspace path is not valid.'),
  PATH_OUTSIDE_WORKSPACE: entry(
    'errors.pathOutsideWorkspace',
    'That folder is not one your account may reach.',
  ),
  FOLDER_MISSING: entry('errors.folderMissing', 'One of the workspace folders is no longer there.'),
  NOT_A_GIT_REPO: entry(
    'errors.notAGitRepo',
    'This workspace has no git repository, so there is no remote to configure.',
  ),
  GIT_UNAVAILABLE: entry(
    'errors.gitUnavailable',
    'Git could not read the repository on the server. Try again in a moment.',
  ),

  // --- generic / transport fallbacks ---------------------------------------
  FORBIDDEN: entry(
    'errors.forbidden',
    'You are not allowed to read this workspace.',
  ),
  UNAUTHENTICATED: entry(
    'errors.unauthenticated',
    'Your session has expired. Sign in again to configure git.',
  ),
  UNAUTHORIZED: entry(
    'errors.unauthenticated',
    'Your session has expired. Sign in again to configure git.',
  ),
  UNKNOWN: entry('errors.generic', 'Something went wrong reading this workspace. Try again.'),
  INTERNAL_ERROR: entry('errors.generic', 'Something went wrong reading this workspace. Try again.'),
  SERVER_ERROR: entry('errors.generic', 'Something went wrong reading this workspace. Try again.'),
};

const GENERIC_ERROR = entry('errors.generic', 'Something went wrong reading this workspace. Try again.');

/** Transport/query failure - nothing reached the resolver. */
export const LOAD_ERROR = entry(
  'errors.load',
  'The workspace could not be loaded. Check your connection and try again.',
);

/** The wallet list could not be read (the remotes are still shown). */
export const WALLET_ERROR = entry(
  'errors.wallet',
  'Your saved tokens could not be loaded. Reload to try again.',
);

export const normalizeWorkspaceErrorCode = (code?: string | null): string =>
  String(code ?? '').trim().toUpperCase();

/**
 * Map a workspace error code to a sentence the user can act on. An unknown or
 * missing code yields the generic message - never the server's own text.
 */
export const workspaceErrorMessage = (code: string | null | undefined, t: Translate): string => {
  const message = CODE_MESSAGES[normalizeWorkspaceErrorCode(code)];
  return message ? t(message.key, message.defaultValue) : t(GENERIC_ERROR.key, GENERIC_ERROR.defaultValue);
};

/** Re-exported so a consumer of this screen has one translator helper to reach for. */
export { createTranslator };
