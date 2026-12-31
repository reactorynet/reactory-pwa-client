/**
 * GraphQL documents and wire helpers for the user secret wallet.
 *
 * The contract is WP-05's, read from the WP-05 branch
 * (feature/REACTORY-302016408-20261231-3066467597):
 * `src/modules/reactory-core/graph/types/System/UserSecret.graphql`:
 *
 *   Query   ReactoryUserSecrets: [ReactoryUserSecret!]!          # own secrets, metadata only
 *   Mutation ReactorySaveUserSecret(key: String!, label: String!, kind: ReactorySecretKind!,
 *                                   secret: String!, host: String): ReactoryUserSecretResult
 *   Mutation ReactoryRotateUserSecret(key: String!, secret: String!): ReactoryUserSecretResult
 *   Mutation ReactoryRevokeUserSecret(key: String!): ReactoryUserSecretResult
 *
 *   union ReactoryUserSecretResult = ReactoryUserSecret | ReactoryUserSecretError
 *
 * Two properties of that contract decide the shape of the UI, so they are
 * stated here rather than discovered at runtime:
 *
 *  - `secret` is **non-null** on both save and rotate. A blank field cannot be
 *    sent and cannot mean "keep the stored value": the field is required.
 *  - save is **create only**. An existing key - even a revoked one - answers
 *    KEY_TAKEN, so it is not a way to edit a label or a host. There is no
 *    metadata update in WP-05.
 *
 * No document here selects a secret value, because no query returns one: the
 * only direction a credential travels is client -> server.
 *
 * `__tests__/documents.contract.test.ts` validates all four documents against
 * the schema, and `__tests__/walletHarness.tsx` validates every document the
 * component sends, so drift from the server schema fails the suite.
 */

import type { UserSecret, UserSecretResultPayload } from './types';

/** Fields of `ReactoryUserSecret`. Metadata only - keep it that way. */
const USER_SECRET_FIELDS = `
  key
  label
  kind
  host
  createdAt
  rotatedAt
  lastUsedAt
  revoked
`;

export const USER_SECRETS_QUERY = `
  query ReactoryUserSecrets {
    ReactoryUserSecrets {
      ${USER_SECRET_FIELDS}
    }
  }
`;

/**
 * Create a new entry. WP-05 refuses an existing key with KEY_TAKEN, so this is
 * only ever called for a key the user does not have yet, with a value.
 */
export const SAVE_USER_SECRET_MUTATION = `
  mutation ReactorySaveUserSecret(
    $key: String!
    $label: String!
    $kind: ReactorySecretKind!
    $secret: String!
    $host: String
  ) {
    ReactorySaveUserSecret(key: $key, label: $label, kind: $kind, secret: $secret, host: $host) {
      ... on ReactoryUserSecret {
        ${USER_SECRET_FIELDS}
      }
      ... on ReactoryUserSecretError {
        code
        message
      }
    }
  }
`;

/**
 * Replace the stored value of an existing, active entry. The value is
 * required; this mutation changes nothing but the ciphertext and `rotatedAt`.
 */
export const ROTATE_USER_SECRET_MUTATION = `
  mutation ReactoryRotateUserSecret($key: String!, $secret: String!) {
    ReactoryRotateUserSecret(key: $key, secret: $secret) {
      ... on ReactoryUserSecret {
        ${USER_SECRET_FIELDS}
      }
      ... on ReactoryUserSecretError {
        code
        message
      }
    }
  }
`;

export const REVOKE_USER_SECRET_MUTATION = `
  mutation ReactoryRevokeUserSecret($key: String!) {
    ReactoryRevokeUserSecret(key: $key) {
      ... on ReactoryUserSecret {
        ${USER_SECRET_FIELDS}
      }
      ... on ReactoryUserSecretError {
        code
        message
      }
    }
  }
`;

/** Root field of each mutation, used to read the union out of `data`. */
export const MUTATION_ROOT_FIELDS = {
  save: 'ReactorySaveUserSecret',
  rotate: 'ReactoryRotateUserSecret',
  revoke: 'ReactoryRevokeUserSecret',
} as const;

export interface SecretResultOutcome {
  /** Present when the server accepted the call. Metadata only. */
  secret?: UserSecret;
  /** Present when the server refused: the machine-readable error code. */
  code?: string;
}

/**
 * Narrow one arm of the `ReactoryUserSecretResult` union.
 *
 * The raw `message` is captured for logging only - it is never rendered, the
 * UI shows a message mapped from `code`. An unreadable payload falls back to
 * UNKNOWN, which maps to the generic sentence, so nothing from the server is
 * ever shown verbatim.
 */
export const readSecretResult = (payload: UserSecretResultPayload): SecretResultOutcome => {
  if (!payload || typeof payload !== 'object') {
    return { code: 'UNKNOWN' };
  }
  const typename = (payload as { __typename?: string | null }).__typename ?? null;
  const code = (payload as { code?: string | null }).code ?? null;

  if (typename === 'ReactoryUserSecretError' || (typename !== 'ReactoryUserSecret' && code)) {
    return { code: code ?? 'UNKNOWN' };
  }
  if (!(payload as Partial<UserSecret>).key) {
    return { code: 'UNKNOWN' };
  }
  return { secret: payload as UserSecret };
};

/** Read a mutation's union result out of an Apollo-style `{ data }` response. */
export const readMutationResult = (
  result: any,
  rootField: string,
): SecretResultOutcome => readSecretResult(result?.data?.[rootField]);
