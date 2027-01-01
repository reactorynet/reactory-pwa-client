/**
 * The GraphQL documents the git configuration screen sends.
 *
 * One read of the WP-04 read model
 * (`src/modules/reactory-core/graph/types/System/Workspace.graphql` on the
 * server):
 *
 *   Query ReactoryWorkspace(workspace: String!, refresh: Boolean): ReactoryWorkspaceResult
 *   union ReactoryWorkspaceResult = ReactoryWorkspace | ReactoryWorkspaceError
 *
 * Two properties of that contract shape this document:
 *
 *  - A remote carries `webUrl` (the browsable https page, credentials stripped)
 *    and `url` **only when the configured address has no userinfo**. This query
 *    selects `webUrl` and never `url`: a raw remote URL is the one thing that
 *    could still hold a credential, and a field that is not selected cannot be
 *    rendered by mistake. `__tests__/documents.contract.test.ts` pins that.
 *  - The wallet is read with WP-06's own `USER_SECRETS_QUERY` and written with
 *    its `REVOKE_USER_SECRET_MUTATION`; the screen speaks the wallet's contract
 *    by importing its documents rather than restating them.
 *
 * `__tests__/gitConfigHarness.tsx` validates every document the component sends
 * against the transcribed schemas before the fake server answers, so drift from
 * the server schema fails the suite.
 */

import type { WorkspaceInfo, WorkspaceErrorPayload } from './types';

/** Fields of `ReactoryGitRemote`. `url` is deliberately absent - see above. */
const GIT_REMOTE_FIELDS = `
  name
  webUrl
`;

/** Fields of `ReactoryWorkspaceGitInfo` the screen needs. */
const GIT_INFO_FIELDS = `
  isGitRepo
  branch
  detached
  ahead
  behind
  head
  dirty
  changedCount
  remotes {
    ${GIT_REMOTE_FIELDS}
  }
`;

export const WORKSPACE_QUERY = `
  query ReactoryWorkspace($workspace: String!) {
    ReactoryWorkspace(workspace: $workspace) {
      ... on ReactoryWorkspace {
        id
        name
        path
        git {
          ${GIT_INFO_FIELDS}
        }
        folders {
          name
          path
          exists
          git {
            ${GIT_INFO_FIELDS}
          }
        }
      }
      ... on ReactoryWorkspaceError {
        code
        message
      }
    }
  }
`;

export const WORKSPACE_ROOT_FIELD = 'ReactoryWorkspace';

export interface WorkspaceReadOutcome {
  /** Present when the server answered with a workspace. */
  workspace?: WorkspaceInfo;
  /** Present when the server refused: the machine-readable error code. */
  code?: string;
}

/**
 * Narrow one arm of the `ReactoryWorkspaceResult` union.
 *
 * The raw `message` is never rendered - the UI shows a sentence mapped from
 * `code` - and an unreadable payload falls back to UNKNOWN, which maps to the
 * generic sentence.
 */
export const readWorkspaceResult = (result: any): WorkspaceReadOutcome => {
  const payload =
    (result?.data?.[WORKSPACE_ROOT_FIELD] as
      | (Partial<WorkspaceInfo> & WorkspaceErrorPayload)
      | null
      | undefined) ?? null;

  if (!payload || typeof payload !== 'object') return { code: 'UNKNOWN' };

  const typename = payload.__typename ?? null;
  const code = payload.code ?? null;

  if (typename === 'ReactoryWorkspaceError' || (typename !== 'ReactoryWorkspace' && code)) {
    return { code: code ?? 'UNKNOWN' };
  }
  if (!payload.id) return { code: 'UNKNOWN' };

  return { workspace: payload as WorkspaceInfo };
};
