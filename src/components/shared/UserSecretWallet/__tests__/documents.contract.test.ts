import {
  REVOKE_USER_SECRET_MUTATION,
  ROTATE_USER_SECRET_MUTATION,
  SAVE_USER_SECRET_MUTATION,
  USER_SECRETS_QUERY,
  readSecretResult,
} from '../documents';
import { makeUserSecret } from './walletHarness';
import { WP05_ERROR_CODES, validateDocument } from './wp05Schema';

/**
 * Contract guard for the wallet's GraphQL documents.
 *
 * `graphql-http` validates every request against the server schema before a
 * resolver runs, so a document that does not validate is not a degraded
 * response - it is a request that can never work. The documents are validated
 * here against the WP-05 SDL (transcribed in `wp05Schema.ts` from
 * src/modules/reactory-core/graph/types/System/UserSecret.graphql on the WP-05
 * branch), and `walletHarness.tsx` validates each document it receives as well,
 * so every wallet test fails on drift, not only this suite.
 */
describe('WP-05 document contract', () => {
  const documents: Array<[string, string]> = [
    ['USER_SECRETS_QUERY', USER_SECRETS_QUERY],
    ['SAVE_USER_SECRET_MUTATION', SAVE_USER_SECRET_MUTATION],
    ['ROTATE_USER_SECRET_MUTATION', ROTATE_USER_SECRET_MUTATION],
    ['REVOKE_USER_SECRET_MUTATION', REVOKE_USER_SECRET_MUTATION],
  ];

  it.each(documents)('%s validates against the WP-05 schema', (_name, document) => {
    expect(validateDocument(document)).toEqual([]);
  });

  it('declares $secret as non-null where WP-05 declares secret: String!', () => {
    // The defect this guards: `$secret: String` passed to a `String!` argument
    // is 'Variable "$secret" of type "String" used in position expecting type
    // "String!"' - the mutation is rejected before the resolver runs.
    expect(SAVE_USER_SECRET_MUTATION).toContain('$secret: String!');
    expect(ROTATE_USER_SECRET_MUTATION).toContain('$secret: String!');
    expect(SAVE_USER_SECRET_MUTATION).not.toMatch(/\$secret: String\b(?!\s*!)/);
    expect(ROTATE_USER_SECRET_MUTATION).not.toMatch(/\$secret: String\b(?!\s*!)/);
  });

  it('selects no secret value on any read path', () => {
    // There is no field for a value on ReactoryUserSecret, and no document may
    // ask for one even if the server were to add it.
    expect(USER_SECRETS_QUERY).not.toMatch(/\b(secret|value|ciphertext|preview)\b/i);
  });

  it('uses only error codes WP-05 can emit', () => {
    // The client may carry aliases, but the codes the server's
    // ReactoryUserSecretErrorCode union defines must be the ones exercised in
    // the tests - test the real vocabulary, not a guess.
    expect(WP05_ERROR_CODES).toEqual([
      'FORBIDDEN',
      'KEY_TAKEN',
      'NOT_FOUND',
      'REVOKED',
      'INVALID_KEY',
      'INVALID_LABEL',
      'INVALID_KIND',
      'INVALID_SECRET',
      'ENCRYPTION_NOT_CONFIGURED',
      'UNKNOWN',
    ]);
  });
});

describe('readSecretResult union narrowing', () => {
  it('reads the success arm', () => {
    const secret = makeUserSecret();
    expect(readSecretResult({ __typename: 'ReactoryUserSecret', ...secret })).toEqual({
      secret: expect.objectContaining({ key: secret.key }),
    });
  });

  it('reads the error arm', () => {
    expect(
      readSecretResult({ __typename: 'ReactoryUserSecretError', code: 'KEY_TAKEN', message: 'x' }),
    ).toEqual({ code: 'KEY_TAKEN' });
  });

  it('narrows on the presence of code when __typename is absent', () => {
    // Some proxies / mocks drop __typename; the code alone must still be
    // enough to pick the error arm.
    expect(readSecretResult({ code: 'NOT_FOUND', message: 'gone' })).toEqual({ code: 'NOT_FOUND' });
  });

  it('falls back to UNKNOWN when the error arm carries no code', () => {
    expect(readSecretResult({ __typename: 'ReactoryUserSecretError' })).toEqual({ code: 'UNKNOWN' });
  });

  it('falls back to UNKNOWN for an empty payload', () => {
    expect(readSecretResult(null)).toEqual({ code: 'UNKNOWN' });
    expect(readSecretResult(undefined)).toEqual({ code: 'UNKNOWN' });
  });

  it('falls back to UNKNOWN for a secret arm with no key', () => {
    expect(readSecretResult({ __typename: 'ReactoryUserSecret', label: 'no key' })).toEqual({
      code: 'UNKNOWN',
    });
  });
});
