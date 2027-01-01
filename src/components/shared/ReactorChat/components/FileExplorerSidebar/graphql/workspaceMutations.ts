import { gql } from '@apollo/client';
import { WORKSPACE_RESULT_SELECTION } from './workspaceQueries';
import type { Workspace, WorkspaceError } from '../hooks/useWorkspace';
import { isWorkspaceError } from '../hooks/useWorkspace';

/**
 * GraphQL writes for workspace management.
 *
 * Workspace definition (WP-01):
 *   `ReactoryCreateWorkspace`, `ReactoryAddWorkspaceFolder`,
 *   `ReactoryRemoveWorkspaceFolder`, `ReactoryRenameWorkspaceFolder`,
 *   `ReactoryDeleteWorkspace`.
 * Item CRUD inside a workspace folder (WP-03, decision D5):
 *   `ReactoryWorkspaceCreateFolder` / `CreateFile` / `RenameItem` / `DeleteItem`.
 *
 * D5 is the reason both families exist: removing a folder from the workspace is
 * metadata only, and deleting a folder on disk is a separate, explicit action
 * through the `ReactoryWorkspace*` mutations — the legacy `ReactoryCreateFolder`
 * / `ReactoryDeleteFolder` stubs are never wired to this surface.
 */

export const REACTORY_CREATE_WORKSPACE = gql`
  mutation ReactoryCreateWorkspace($name: String!, $path: String, $folders: [WorkspaceFolderInput!]) {
    ReactoryCreateWorkspace(name: $name, path: $path, folders: $folders) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

export const REACTORY_ADD_WORKSPACE_FOLDER = gql`
  mutation ReactoryAddWorkspaceFolder($workspace: String!, $folder: WorkspaceFolderInput!) {
    ReactoryAddWorkspaceFolder(workspace: $workspace, folder: $folder) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

export const REACTORY_REMOVE_WORKSPACE_FOLDER = gql`
  mutation ReactoryRemoveWorkspaceFolder($workspace: String!, $folderPath: String!) {
    ReactoryRemoveWorkspaceFolder(workspace: $workspace, folderPath: $folderPath) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

/**
 * Rename one workspace folder's **label** — the `name` its entry carries in the
 * `.code-workspace` file. The directory on disk is not touched (D5: workspace
 * writes are metadata).
 *
 * `name` is nullable on purpose: an empty name clears the alias, and the label
 * falls back to the folder's own basename. The mutation answers the same
 * `ReactoryWorkspaceResult` union as every other workspace write, so the caller
 * gets the refreshed workspace back and does not have to read it again.
 */
export const REACTORY_RENAME_WORKSPACE_FOLDER = gql`
  mutation ReactoryRenameWorkspaceFolder($workspace: String!, $folderPath: String!, $name: String) {
    ReactoryRenameWorkspaceFolder(workspace: $workspace, folderPath: $folderPath, name: $name) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

export const REACTORY_DELETE_WORKSPACE = gql`
  mutation ReactoryDeleteWorkspace($workspace: String!) {
    ReactoryDeleteWorkspace(workspace: $workspace) {
      __typename
      ... on ReactoryWorkspaceDeleteSuccess {
        path
        name
      }
      ... on ReactoryWorkspaceError {
        code
        message
        details
      }
    }
  }
`;

export const REACTORY_WORKSPACE_CREATE_FOLDER = gql`
  mutation ReactoryWorkspaceCreateFolder($workspace: String!, $folder: String!, $path: String!, $name: String!) {
    ReactoryWorkspaceCreateFolder(workspace: $workspace, folder: $folder, path: $path, name: $name) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_CREATE_FILE = gql`
  mutation ReactoryWorkspaceCreateFile($workspace: String!, $folder: String!, $path: String!, $name: String!, $content: String) {
    ReactoryWorkspaceCreateFile(workspace: $workspace, folder: $folder, path: $path, name: $name, content: $content) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_RENAME_ITEM = gql`
  mutation ReactoryWorkspaceRenameItem($workspace: String!, $folder: String!, $path: String!, $name: String!) {
    ReactoryWorkspaceRenameItem(workspace: $workspace, folder: $folder, path: $path, name: $name) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

export const REACTORY_WORKSPACE_DELETE_ITEM = gql`
  mutation ReactoryWorkspaceDeleteItem($workspace: String!, $folder: String!, $path: String!, $recursive: Boolean) {
    ReactoryWorkspaceDeleteItem(workspace: $workspace, folder: $folder, path: $path, recursive: $recursive) {
      ${WORKSPACE_RESULT_SELECTION}
    }
  }
`;

/** A folder to add to a workspace (`WorkspaceFolderInput`). */
export interface WorkspaceFolderInput {
  /** Label to show; the server defaults it to the folder's own name. */
  name?: string | null;
  /** Absolute, or relative to the workspace file's own folder. */
  path: string;
}

/** The outcome of a workspace mutation: the read model back, or a typed error. */
export type WorkspaceMutationOutcome =
  | { ok: true; workspace: Workspace; error: null }
  | { ok: false; workspace: null; error: WorkspaceError };

const failed = (code: string, message: string, details?: string): WorkspaceMutationOutcome => ({
  ok: false,
  workspace: null,
  error: { code, message, details },
});

/**
 * Run one `ReactoryWorkspaceResult` mutation and normalise its union answer.
 *
 * A transport failure or a missing payload becomes a `WorkspaceError` too, so
 * every caller renders a message instead of throwing into the tree.
 */
async function runWorkspaceMutation(
  reactory: Reactory.Client.ReactorySDK,
  document: any,
  variables: Record<string, unknown>,
): Promise<WorkspaceMutationOutcome> {
  try {
    const response = await reactory.graphqlMutation<
      { result: Workspace | WorkspaceError },
      Record<string, unknown>
    >(document, variables);

    const data = (response as any)?.data;
    const firstKey = data ? Object.keys(data)[0] : undefined;
    const result = firstKey ? data[firstKey] : undefined;

    if (!result) {
      return failed('NO_RESPONSE', 'The server did not answer the workspace request.');
    }
    if (isWorkspaceError(result)) {
      // Strip the union's `__typename` so callers get a plain WorkspaceError.
      return {
        ok: false,
        workspace: null,
        error: { code: result.code, message: result.message, details: result.details },
      };
    }
    return { ok: true, workspace: result as Workspace, error: null };
  } catch (err: any) {
    return failed('WORKSPACE_MUTATION_FAILED', err?.message ?? String(err));
  }
}

export const createWorkspace = (
  reactory: Reactory.Client.ReactorySDK,
  input: { name: string; path?: string | null; folders?: WorkspaceFolderInput[] },
) =>
  runWorkspaceMutation(reactory, REACTORY_CREATE_WORKSPACE, {
    name: input.name,
    path: input.path || null,
    folders: input.folders && input.folders.length ? input.folders : null,
  });

export const addWorkspaceFolder = (
  reactory: Reactory.Client.ReactorySDK,
  workspace: string,
  folder: WorkspaceFolderInput,
) => runWorkspaceMutation(reactory, REACTORY_ADD_WORKSPACE_FOLDER, { workspace, folder });

export const removeWorkspaceFolder = (
  reactory: Reactory.Client.ReactorySDK,
  workspace: string,
  folderPath: string,
) => runWorkspaceMutation(reactory, REACTORY_REMOVE_WORKSPACE_FOLDER, { workspace, folderPath });
/**
 * Rename a workspace folder's label (`ReactoryRenameWorkspaceFolder`).
 *
 * `name` is trimmed, and a blank name is sent as `null`: that is how an alias is
 * cleared, so the label falls back to the folder's own name. Nothing on disk is
 * renamed, and the folder keeps its place in the workspace's `folders` array.
 */
export const renameWorkspaceFolder = (
  reactory: Reactory.Client.ReactorySDK,
  workspace: string,
  folderPath: string,
  name?: string | null,
) =>
  runWorkspaceMutation(reactory, REACTORY_RENAME_WORKSPACE_FOLDER, {
    workspace,
    folderPath,
    name: String(name ?? '').trim() || null,
  });

export const createWorkspaceFolder = (
  reactory: Reactory.Client.ReactorySDK,
  input: { workspace: string; folder: string; path: string; name: string },
) => runWorkspaceMutation(reactory, REACTORY_WORKSPACE_CREATE_FOLDER, { ...input });

export const createWorkspaceFile = (
  reactory: Reactory.Client.ReactorySDK,
  input: { workspace: string; folder: string; path: string; name: string; content?: string },
) =>
  runWorkspaceMutation(reactory, REACTORY_WORKSPACE_CREATE_FILE, {
    content: null,
    ...input,
  });

export const renameWorkspaceItem = (
  reactory: Reactory.Client.ReactorySDK,
  input: { workspace: string; folder: string; path: string; name: string },
) => runWorkspaceMutation(reactory, REACTORY_WORKSPACE_RENAME_ITEM, { ...input });

export const deleteWorkspaceItem = (
  reactory: Reactory.Client.ReactorySDK,
  input: { workspace: string; folder: string; path: string; recursive?: boolean },
) =>
  runWorkspaceMutation(reactory, REACTORY_WORKSPACE_DELETE_ITEM, {
    ...input,
    recursive: input.recursive === true,
  });
