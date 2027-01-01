/**
 * The WP-04 GraphQL contract the git configuration screen reads, transcribed
 * for validation.
 *
 * Source of truth, read directly from the WP-04 branch as merged to the server
 * (feature/REACTORY-302016408-20261231-369191951):
 *   src/modules/reactory-core/graph/types/System/Workspace.graphql
 *   src/modules/reactory-core/graph/types/System/Directives.graphql  (@auth)
 *
 * The screen's query is validated against this schema in the tests, and
 * `gitConfigHarness.tsx` validates every document the component sends before the
 * fake server answers - a request graphql-http would reject at runtime fails in
 * the suite instead. If WP-04 changes the read model, this transcription changes
 * with it; `documents.contract.test.ts` is what fails when the client drifts.
 *
 * Only the read model is transcribed: the screen sends no workspace mutation.
 */

import { buildSchema, parse, validate, type GraphQLSchema } from 'graphql';

export const WP04_SDL = `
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
  _wp04Placeholder: String
}

type Mutation {
  _wp04Placeholder: String
}

type ReactoryGitRemote {
  name: String!
  webUrl: String
  url: String
}

type ReactoryWorkspaceGitInfo {
  repositoryRoot: String
  isGitRepo: Boolean!
  branch: String
  detached: Boolean!
  ahead: Int
  behind: Int
  head: String
  dirty: Boolean!
  changedCount: Int!
  remotes: [ReactoryGitRemote!]!
}

type ReactoryWorkspaceFolder {
  name: String!
  path: String!
  relativePath: String!
  exists: Boolean!
  git: ReactoryWorkspaceGitInfo
}

type ReactoryWorkspace {
  id: String!
  name: String!
  path: String!
  folders: [ReactoryWorkspaceFolder!]!
  git: ReactoryWorkspaceGitInfo
}

type ReactoryWorkspaceError {
  code: String!
  message: String!
  details: String
}

union ReactoryWorkspaceResult = ReactoryWorkspace | ReactoryWorkspaceError

extend type Query {
  ReactoryWorkspace(workspace: String!, refresh: Boolean): ReactoryWorkspaceResult @auth(roles: ["USER", "ADMIN"])
}
`;

let cached: GraphQLSchema | null = null;

export const wp04Schema = (): GraphQLSchema => {
  if (!cached) cached = buildSchema(WP04_SDL);
  return cached;
};

/** GraphQL validation errors for one document against the WP-04 schema. */
export const validateWorkspaceDocument = (document: string): ReadonlyArray<string> => {
  const errors = validate(wp04Schema(), parse(document));
  return errors.map((error) => error.message);
};

/** The codes the WP-01/04 workspace read model can put in `ReactoryWorkspaceError.code`. */
export const WP04_ERROR_CODES: ReadonlyArray<string> = [
  'WORKSPACE_NOT_FOUND',
  'WORKSPACE_INVALID',
  'INVALID_PATH',
  'PATH_OUTSIDE_WORKSPACE',
  'FOLDER_MISSING',
  'NOT_A_GIT_REPO',
  'GIT_UNAVAILABLE',
];
