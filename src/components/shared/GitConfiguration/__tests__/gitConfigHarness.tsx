/**
 * Test harness for the git configuration screen.
 *
 * It is built on WP-06's wallet harness rather than a second fake wallet: the
 * screen's writes are the wallet's own mutations, so the fake server that backs
 * them has to be the wallet's - create-only save, KEY_TAKEN for a known key,
 * INVALID_SECRET for an empty value, revoke that keeps the row marked revoked.
 * `createWalletHarness` already enforces all of that, validates every wallet
 * document against the WP-05 schema, and never returns a stored value.
 *
 * On top of it this adds the WP-04 read model: a fake `ReactoryWorkspace` whose
 * remotes carry `webUrl` - and, deliberately, a raw `url` holding a token, the
 * way a hostile or careless payload would - validated against the transcribed
 * WP-04 schema before the answer is returned.
 */

import { createWalletHarness, makeUserSecret } from '../../UserSecretWallet/__tests__/walletHarness';
import type { UserSecret } from '../types';
import { validateWorkspaceDocument } from './wp04Schema';

export { makeUserSecret };

const NOW = '2026-12-31T10:00:00.000Z';

export const WORKSPACE_PATH = '/Users/dev/Projects/demo.code-workspace';

/** A remote as the read model answers it, with an optional raw `url` to ignore. */
export const makeRemote = (overrides: Record<string, unknown> = {}) => ({
  __typename: 'ReactoryGitRemote',
  name: 'origin',
  webUrl: 'https://github.com/acme/demo',
  ...overrides,
});

/** `ReactoryWorkspaceGitInfo`, carrying only the fields the screen selects. */
export const makeGitInfo = (remotes: Array<Record<string, unknown>> = [makeRemote()]) => ({
  isGitRepo: true,
  branch: 'master',
  detached: false,
  ahead: 0,
  behind: 0,
  head: 'abc1234',
  dirty: false,
  changedCount: 0,
  remotes,
});

export const makeFolder = (overrides: Record<string, unknown> = {}) => ({
  __typename: 'ReactoryWorkspaceFolder',
  name: 'Demo',
  path: '/Users/dev/Projects/demo',
  exists: true,
  git: makeGitInfo(),
  ...overrides,
});

export const makeWorkspace = (overrides: Record<string, unknown> = {}) => ({
  __typename: 'ReactoryWorkspace',
  id: WORKSPACE_PATH,
  name: 'demo',
  path: WORKSPACE_PATH,
  folders: [makeFolder()],
  git: null,
  ...overrides,
});

export interface GitConfigHarness {
  reactory: Reactory.Client.ReactorySDK;
  il8n: { t: (key: string, options?: Record<string, unknown>) => string };
  graphqlQuery: jest.Mock;
  graphqlMutation: jest.Mock;
  /** The wallet's fake server - entries, stored values, mutation variables. */
  wallet: ReturnType<typeof createWalletHarness>;
  /** Variables the workspace read was called with. */
  workspaceQueries: () => Array<Record<string, any>>;
  /** Replace what the workspace read answers with. */
  setWorkspace: (workspace: Record<string, unknown> | null) => void;
  /** Answer the next workspace read with the error arm. */
  failNextWorkspaceQuery: (code: string, message?: string) => void;
  /** Make the next workspace read throw (transport failure). */
  breakNextWorkspaceQuery: () => void;
  /** Make the next wallet read throw. */
  breakNextWalletQuery: () => void;
  /** Rows the wallet fake server holds. */
  rows: () => UserSecret[];
  /** Values the wallet fake server holds - never returned by any read path. */
  storedValues: () => Record<string, string>;
  /** Variables passed to a mutation root field. */
  mutationVariables: (rootField: string) => Array<Record<string, any>>;
  /** Number of times a mutation root field was sent. */
  mutationCount: (rootField: string) => number;
}

const IS_WORKSPACE_DOCUMENT = /ReactoryWorkspace\s*\(/;

export const createGitConfigHarness = (
  options: { secrets?: UserSecret[]; workspace?: Record<string, unknown> | null } = {},
): GitConfigHarness => {
  const wallet = createWalletHarness(options.secrets ?? []);

  let workspace: Record<string, unknown> | null =
    options.workspace === undefined ? makeWorkspace() : options.workspace;
  let transportFailure: Error | null = null;
  let errorAnswer: { code: string; message: string } | null = null;
  const workspaceCalls: Array<Record<string, any>> = [];

  const graphqlQuery = jest.fn(async (document: string, variables: Record<string, any> = {}) => {
    if (IS_WORKSPACE_DOCUMENT.test(String(document))) {
      // What graphql-http does before a resolver runs.
      const failures = validateWorkspaceDocument(String(document));
      if (failures.length > 0) {
        throw new Error(`GraphQL validation failed: ${failures.join('; ')}`);
      }
      workspaceCalls.push(variables ?? {});

      if (transportFailure) {
        const failure = transportFailure;
        transportFailure = null;
        throw failure;
      }
      if (errorAnswer) {
        const answer = errorAnswer;
        errorAnswer = null;
        return {
          data: {
            ReactoryWorkspace: {
              __typename: 'ReactoryWorkspaceError',
              code: answer.code,
              message: answer.message,
            },
          },
        };
      }
      return { data: { ReactoryWorkspace: workspace } };
    }

    // Everything else is the wallet's own listing, which its harness owns.
    return wallet.graphqlQuery(document, variables);
  });

  return {
    reactory: { ...(wallet.reactory as any), graphqlQuery } as Reactory.Client.ReactorySDK,
    il8n: wallet.il8n,
    graphqlQuery,
    graphqlMutation: wallet.graphqlMutation,
    wallet,
    workspaceQueries: () => workspaceCalls.map((call) => ({ ...call })),
    setWorkspace: (next) => {
      workspace = next;
    },
    failNextWorkspaceQuery: (code, message = 'raw server text that must not reach the user') => {
      errorAnswer = { code, message };
    },
    breakNextWorkspaceQuery: () => {
      transportFailure = new Error('network unavailable');
    },
    breakNextWalletQuery: () => wallet.failNextQuery(),
    rows: () => wallet.rows(),
    storedValues: () => wallet.storedValues(),
    mutationVariables: (rootField) => wallet.mutationVariables(rootField),
    mutationCount: (rootField) => wallet.mutationCount(rootField),
  };
};

/** The row id the component derives for one remote of one folder. */
export const rowId = (folder: string, remote: string, host: string) => `${folder}:${remote}:${host}`;

export const NOW_ISO = NOW;
