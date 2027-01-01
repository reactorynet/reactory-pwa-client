/**
 * The WP-05 GraphQL contract the wallet talks to, transcribed for validation.
 *
 * Source of truth, read directly from the WP-05 branch
 * (feature/REACTORY-302016408-20261231-3066467597):
 *   src/modules/reactory-core/graph/types/System/UserSecret.graphql
 *   src/modules/reactory-core/types/UserSecret.ts  (ReactoryUserSecretErrorCode)
 *   src/modules/reactory-core/graph/types/System/Directives.graphql (@auth)
 *
 * The wallet's documents are validated against this schema in the tests, and
 * every document the component sends is validated by `walletHarness.tsx` before
 * the fake server answers - a request that would be rejected by graphql-http at
 * runtime fails in the suite instead.
 *
 * If WP-05 changes, this transcription changes with it; the contract test
 * (`documents.contract.test.ts`) is what fails when the client drifts.
 */

import { buildSchema, parse, validate, type GraphQLSchema } from 'graphql';

/**
 * `UserSecret.graphql` verbatim, plus the two schema stubs it extends and the
 * `@auth` directive it uses (both from the same WP-05 branch: `Query`/`Mutation`
 * roots come from the rest of graph/types, `@auth` from Directives.graphql).
 */
export const WP05_SDL = `
scalar Date

enum AuthScope {
  TENANT
  ORGANIZATION
  BUSINESS_UNIT
  AUTHENTICATED
}

directive @auth(
  roles: [String] = ["USER"]
  scope: AuthScope = TENANT
  orgArg: String
  buArg: String
) on OBJECT | FIELD_DEFINITION

type Query {
  _wp05Placeholder: String
}

type Mutation {
  _wp05Placeholder: String
}

"""
The kinds of credential the user secret wallet holds (WP-05).
"""
enum ReactorySecretKind {
  PAT
  GIT_HOST_TOKEN
  API_KEY
  WEBHOOK_CUSTOM
  OTHER
}

type ReactoryUserSecret {
  key: String!
  label: String!
  kind: ReactorySecretKind!
  host: String
  createdAt: Date
  rotatedAt: Date
  lastUsedAt: Date
  revoked: Boolean!
}

type ReactoryUserSecretError {
  code: String!
  message: String!
}

union ReactoryUserSecretResult = ReactoryUserSecret | ReactoryUserSecretError

extend type Query {
  ReactoryUserSecrets: [ReactoryUserSecret!]! @auth(roles: ["USER", "ADMIN"])
}

extend type Mutation {
  ReactorySaveUserSecret(key: String!, label: String!, kind: ReactorySecretKind!, secret: String!, host: String): ReactoryUserSecretResult @auth(roles: ["USER", "ADMIN"])

  ReactoryRotateUserSecret(key: String!, secret: String!): ReactoryUserSecretResult @auth(roles: ["USER", "ADMIN"])

  ReactoryRevokeUserSecret(key: String!): ReactoryUserSecretResult @auth(roles: ["USER", "ADMIN"])
}
`;

let cached: GraphQLSchema | null = null;

export const wp05Schema = (): GraphQLSchema => {
  if (!cached) cached = buildSchema(WP05_SDL);
  return cached;
};

/** GraphQL validation errors for one document against the WP-05 schema. */
export const validateDocument = (document: string): ReadonlyArray<string> => {
  const errors = validate(wp05Schema(), parse(document));
  return errors.map((error) => error.message);
};

/**
 * The codes WP-05's `ReactoryUserSecretErrorCode` (types/UserSecret.ts) plus the
 * resolver's `UNKNOWN` fallback can put in `ReactoryUserSecretError.code`.
 */
export const WP05_ERROR_CODES: ReadonlyArray<string> = [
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
];
