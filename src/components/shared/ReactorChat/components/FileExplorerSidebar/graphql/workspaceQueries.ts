import { gql } from '@apollo/client';

/**
 * GraphQL reads for the workspace-aware file explorer.
 *
 * `ReactoryWorkspace` is the workspace read model (WP-01, `Workspace.graphql`):
 * the `.code-workspace` file plus its resolved folders, each carrying its git
 * state where the folder is a repository (`null` — the "not git controlled"
 * signal). `ReactoryWorkspaceDefaultRoot` is only the *suggested* save location
 * for a new workspace (D4); there is no discovery / recent list (Q2).
 */

/** The git state of a repository, or of a workspace rolled up. */
export const GIT_INFO_SELECTION = `
  repositoryRoot
  isGitRepo
  branch
  detached
  ahead
  behind
  head
  dirty
  changedCount
  sshAllowed
  remotes {
    name
    webUrl
    url
    protocol
  }
`;

/**
 * Selection for every mutation that answers `ReactoryWorkspaceResult`: the
 * workspace read model, or a typed `ReactoryWorkspaceError` carrying a
 * machine-readable `code` the UI keys its messages on.
 */
export const WORKSPACE_RESULT_SELECTION = `
  __typename
  ... on ReactoryWorkspace {
    id
    name
    path
    folders {
      name
      path
      relativePath
      exists
      git {
        ${GIT_INFO_SELECTION}
      }
    }
    git {
      ${GIT_INFO_SELECTION}
    }
  }
  ... on ReactoryWorkspaceError {
    code
    message
    details
  }
`;

/**
 * Directory listing for the explorer tree. When `workspace` is given the server
 * resolves paths inside that workspace's folders, and a request for `/` answers
 * the workspace's own folders in the order its file lists them.
 */
export const REACTORY_USER_FILES = gql`
  query ReactoryUserFiles($path: String, $workspace: String, $loadOptions: ReactoryUserFilesLoadOptionsInput) {
    ReactoryUserFiles(path: $path, workspace: $workspace, loadOptions: $loadOptions) {
      ... on ReactoryUserFiles {
        path
        workspace
        folders {
          name
          path
        }
        files {
          id
          filename
          mimetype
          size
          path
          created
          link
          alias
        }
      }
      ... on ReactoryUserFilesErrorResponse {
        error
        message
      }
    }
  }
`;

/**
 * One workspace file and its resolved folders. `refresh` asks the server to
 * re-read the git state rather than answer from its short-lived cache.
 */
export const REACTORY_WORKSPACE = gql`
  query ReactoryWorkspace($workspace: String!, $refresh: Boolean) {
    ReactoryWorkspace(workspace: $workspace, refresh: $refresh) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

/**
 * The folder a new workspace file is suggested in (D4). Never inside
 * `APP_DATA_ROOT`, which the CDN publishes anonymously — the dialog shows this
 * as an editable default, not a fixed location.
 */
export const REACTORY_WORKSPACE_DEFAULT_ROOT = gql`
  query ReactoryWorkspaceDefaultRoot {
    ReactoryWorkspaceDefaultRoot {
      __typename
      ... on ReactoryWorkspaceDefaultRoot {
        path
        root
        source
        writable
      }
      ... on ReactoryWorkspaceError {
        code
        message
        details
      }
    }
  }
`;

/** Tree listing response shape (`ReactoryUserFiles`). */
export interface UserFilesListing {
  path?: string | null;
  workspace?: string | null;
  folders?: { name: string; path: string }[] | null;
  files?:
    | {
        id: string;
        filename: string;
        mimetype: string;
        size: number;
        path: string;
        created: string;
        link: string;
        alias: string;
      }[]
    | null;
}

export interface UserFilesError {
  error: string;
  message: string;
}

export type UserFilesResult = UserFilesListing | UserFilesError;

/** The suggested save location for a new workspace (D4). */
export interface WorkspaceDefaultRoot {
  path: string;
  root: string;
  source: string;
  writable: boolean;
}
