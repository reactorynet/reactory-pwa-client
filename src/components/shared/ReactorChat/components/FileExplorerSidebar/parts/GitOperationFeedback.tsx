import React from 'react';
import { FEATURE_DISABLED_MESSAGE } from './workspaceErrors';

/**
 * What a git operation says while it runs, when it finishes, and when git
 * refuses (WP-10).
 *
 * The server answers a machine-readable `code` on every refusal, so the text
 * the user sees is a **map**, not the server's own sentence: the same code
 * always reads the same way, and no stderr, path or remote ever reaches the
 * screen through it. `CONFLICT` says a merge must be resolved in VS Code or a
 * terminal — Reactory does not resolve conflicts and never claims to.
 *
 * `AUTH_FAILED` is the one code that carries an action: a git token is set in
 * the wallet through the WP-08 configuration dialog, never typed into the
 * explorer.
 */

/** A git refusal, as the explorer renders it. */
export interface GitErrorMessage {
  /** The server's code, or `GIT_OPERATION_FAILED` when it sent none. */
  code: string;
  /** One sentence, in the user's language. */
  message: string;
  /** True when the fix is a git token in the wallet (`AUTH_FAILED`). */
  needsToken: boolean;
}

/**
 * One sentence per code the git surface can answer. The keys are the codes
 * `graph/types/System/Workspace.graphql` documents: the eleven the git UI was
 * specified against, plus the ones WP-07 added for the branch operations.
 */
export const GIT_ERROR_MESSAGES: Readonly<Record<string, string>> = {
  NOT_A_GIT_REPO: 'That folder is not a git repository.',
  DIRTY_WORKING_TREE:
    'Local changes would be overwritten. Commit or discard them in VS Code, then try again.',
  BRANCH_EXISTS: 'A branch with that name already exists.',
  BRANCH_NOT_FOUND: 'That branch does not exist in this repository.',
  INVALID_BRANCH_NAME: 'That is not a valid branch name.',
  NON_FAST_FORWARD: 'The remote has commits this branch does not. Pull first, then push.',
  CONFLICT:
    'A merge, cherry-pick or revert is in progress and has conflicts. Resolve it in VS Code or in a terminal — this does not resolve conflicts for you.',
  OPERATION_IN_PROGRESS: 'Another git operation is still running on this repository. Wait for it to finish.',
  AUTH_FAILED: 'The remote did not accept these credentials. Configure a git token for the host in the wallet.',
  REMOTE_UNREACHABLE: 'The remote could not be reached.',
  GIT_UNAVAILABLE: 'git is not available on this host, or it could not read the repository.',
  // The client's own transport codes — neither is a git answer, and neither may
  // read as one. `REQUEST_FAILED` is a request that never arrived (server down,
  // gateway timeout, an aborted fetch) and `NO_RESPONSE` a call the server
  // answered with nothing. Reporting either as `GIT_UNAVAILABLE` would blame a
  // missing git binary for a network failure, or for a server that said nothing
  // at all on a call it did answer.
  REQUEST_FAILED: 'The server could not be reached — the git operation was not performed.',
  NO_RESPONSE: 'The server did not answer the git request.',
  // A remote this deployment cannot use: it needs ssh, and a hosted server opens
  // no ssh connection. Not `AUTH_FAILED` — no credential was refused — so the
  // sentence must not send the user to the wallet for a token that cannot help.
  REMOTE_TRANSPORT_UNSUPPORTED:
    "This repository's remote uses ssh. This server only supports https remotes with a token in the wallet — change the remote to https and configure a token.",
  // WP-07 branch-operation codes, so they read as explanations too.
  BRANCH_CHECKED_OUT: 'That branch is checked out. Switch to another branch before deleting it.',
  BRANCH_NOT_MERGED:
    'That branch has commits that are not merged. Delete it with force to discard those commits.',
  NO_UPSTREAM: 'This branch has no upstream branch yet. Publish it to set one.',
  RATE_LIMITED: 'Too many git operations in the last minute. Try again shortly.',
  // WP-11 — the tenant has core.WorkspaceGit@1.0.0 off, so the server refuses
  // the call. Not a git failure and not something to retry: the sentence names
  // the flag an administrator has to turn on.
  FEATURE_DISABLED: FEATURE_DISABLED_MESSAGE,
};

/** The fallback for a code this surface has no sentence for. */
export const GIT_UNKNOWN_ERROR = 'The git operation was refused.';

const ERROR_KEY_PREFIX = 'reactor.client.fileExplorer.git.error.';

/**
 * Map one server code to the sentence the explorer shows.
 *
 * The code is looked up first; anything unknown falls back to a neutral
 * sentence rather than to the server's message, so a refusal can never render
 * git's own output on screen.
 */
export function gitErrorMessage(code: string | null | undefined, il8n?: any): GitErrorMessage {
  const key = String(code ?? '').trim().toUpperCase();
  const known = key && Object.prototype.hasOwnProperty.call(GIT_ERROR_MESSAGES, key);
  const fallback = GIT_UNKNOWN_ERROR;
  const defaultValue = known ? GIT_ERROR_MESSAGES[key] : fallback;
  const translate = (k: string, value: string) =>
    il8n?.t ? il8n.t(k, { defaultValue: value }) : value;

  const message = translate(`${ERROR_KEY_PREFIX}${known ? key : 'GIT_OPERATION_FAILED'}`, defaultValue);

  return {
    code: known ? key : 'GIT_OPERATION_FAILED',
    message,
    needsToken: key === 'AUTH_FAILED',
  };
}

/** The codes this map knows — exported so a test can assert the whole table. */
export const GIT_ERROR_CODES: ReadonlyArray<string> = Object.keys(GIT_ERROR_MESSAGES);

export interface RowGitProgressProps {
  /** What is running, in words (e.g. "Pulling…"). */
  label: string;
  Material: Reactory.Client.Web.IMaterialModule;
  il8n?: any;
}

/**
 * Inline progress on a folder row while a git operation runs. A row that is
 * working says so where the user is looking — and a second action on that row
 * is refused for as long as this is showing.
 */
export const RowGitProgress: React.FC<RowGitProgressProps> = ({ label, Material, il8n }) => {
  const { Box, CircularProgress } = Material.MaterialCore;

  return (
    <Box
      data-testid="git-row-progress"
      aria-label={label}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, ml: 0.5 }}
    >
      <CircularProgress size={12} aria-label={label} />
      <span
        data-testid="git-row-progress-label"
        style={{ fontSize: '0.65rem', whiteSpace: 'nowrap' }}
      >
        {label}
      </span>
    </Box>
  );
};

/** A completion or refusal the explorer reports when an operation settles. */
export interface GitNotice {
  severity: 'success' | 'error';
  /** The sentence to show — already mapped by `gitErrorMessage` for a refusal. */
  message: string;
  /** The server's code, when the notice is a refusal. */
  code?: string;
  /** True for `AUTH_FAILED`: the snackbar then offers the token path. */
  needsToken?: boolean;
}

export interface GitOperationFeedbackProps {
  notice: GitNotice | null;
  il8n?: any;
  Material: Reactory.Client.Web.IMaterialModule;
  /** Dismiss the notice. */
  onClose: () => void;
  /** Open the git token configuration (WP-08). Offered for `AUTH_FAILED` only. */
  onConfigureToken?: () => void;
}

/**
 * The snackbar an operation ends in. `AUTH_FAILED` adds the
 * "Configure git token…" path — the only place a credential is entered is the
 * wallet behind that dialog.
 */
const GitOperationFeedback: React.FC<GitOperationFeedbackProps> = ({
  notice,
  il8n,
  Material,
  onClose,
  onConfigureToken,
}) => {
  if (!notice) return null;

  const { Snackbar, Alert, Button, Box } = Material.MaterialCore;
  const translate = (key: string, defaultValue: string) =>
    il8n?.t ? il8n.t(key, { defaultValue }) : defaultValue;

  const retryLabel = translate(
    'reactor.client.fileExplorer.git.configureToken',
    'Configure git token…',
  );

  const content = (
    <Box
      data-testid="git-operation-feedback"
      data-severity={notice.severity}
      data-code={notice.code ?? ''}
      sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}
    >
      <Alert severity={notice.severity} onClose={onClose} sx={{ flex: 1 }}>
        {notice.message}
      </Alert>
      {notice.needsToken && onConfigureToken && (
        <Button
          size="small"
          data-testid="git-configure-token"
          onClick={() => {
            onClose();
            onConfigureToken();
          }}
        >
          {retryLabel}
        </Button>
      )}
    </Box>
  );

  // MUI's Snackbar is the real thing; when the Material bundle the explorer was
  // handed has none (a reduced bundle), the same notice renders in place.
  if (!Snackbar) return content;

  return (
    <Snackbar
      open
      autoHideDuration={6000}
      onClose={onClose}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
    >
      {content}
    </Snackbar>
  );
};

export default GitOperationFeedback;
