import {
  addWorkspaceFolder,
  createWorkspace,
  createWorkspaceFile,
  createWorkspaceFolder,
  deleteWorkspaceItem,
  removeWorkspaceFolder,
  renameWorkspaceFolder,
  renameWorkspaceItem,
} from '../graphql/workspaceMutations';
import { createMockReactorySDK } from '@reactory/client-core/components/reactory/form-engine/testing/mockReactorySDK';

/**
 * `runWorkspaceMutation` is the single place every workspace dialog gets its
 * answer from, and its contract is: always resolve to `{ ok, workspace }` or
 * `{ ok: false, error }` — never throw into the tree. These tests pin all four
 * arms: success, the union's ReactoryWorkspaceError, an empty payload and a
 * rejected transport call.
 */

const sdkWithMutation = (impl: (...args: any[]) => unknown) =>
  Object.assign(createMockReactorySDK(), {
    graphqlMutation: jest.fn(impl),
  }) as unknown as Reactory.Client.ReactorySDK & { graphqlMutation: jest.Mock };

const workspaceModel = {
  __typename: 'ReactoryWorkspace',
  id: '/ws/demo.code-workspace',
  name: 'demo',
  path: '/ws/demo.code-workspace',
  folders: [],
  git: null,
};

describe('workspaceMutations — the mutation runner contract', () => {
  it('returns the workspace the server answered', async () => {
    const reactory = sdkWithMutation(async () => ({
      data: { ReactoryAddWorkspaceFolder: workspaceModel },
    }));

    const outcome = await addWorkspaceFolder(reactory, '/ws/demo.code-workspace', {
      path: '/projects/alpha',
    });

    expect(outcome).toEqual({ ok: true, workspace: workspaceModel, error: null });
    expect(reactory.graphqlMutation).toHaveBeenCalledWith(expect.anything(), {
      workspace: '/ws/demo.code-workspace',
      folder: { path: '/projects/alpha' },
    });
  });

  it('returns the server error instead of throwing when the union carries one', async () => {
    const reactory = sdkWithMutation(async () => ({
      data: {
        ReactoryAddWorkspaceFolder: {
          __typename: 'ReactoryWorkspaceError',
          code: 'FOLDER_EXISTS',
          message: 'That folder is already part of this workspace.',
        },
      },
    }));

    const outcome = await addWorkspaceFolder(reactory, '/ws/demo.code-workspace', {
      path: '/projects/alpha',
    });

    expect(outcome.ok).toBe(false);
    expect(outcome.workspace).toBeNull();
    expect(outcome.error).toEqual({
      code: 'FOLDER_EXISTS',
      message: 'That folder is already part of this workspace.',
      details: undefined,
    });
  });

  it('reports NO_RESPONSE when the server answers nothing', async () => {
    const reactory = sdkWithMutation(async () => ({ data: null }));

    const outcome = await createWorkspace(reactory, { name: 'demo' });

    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe('NO_RESPONSE');
    expect(outcome.error?.message).toMatch(/did not answer/i);
  });

  it('reports NO_RESPONSE when the payload has the key but no value', async () => {
    const reactory = sdkWithMutation(async () => ({
      data: { ReactoryRemoveWorkspaceFolder: null },
    }));

    const outcome = await removeWorkspaceFolder(reactory, '/ws/demo.code-workspace', '/projects/alpha');

    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe('NO_RESPONSE');
  });

  it('reports NO_RESPONSE when the transport resolves with nothing at all', async () => {
    const reactory = sdkWithMutation(async () => undefined);

    const outcome = await createWorkspace(reactory, { name: 'demo' });

    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe('NO_RESPONSE');
  });

  it('still reports a WorkspaceError when what was thrown is not an Error', async () => {
    const reactory = sdkWithMutation(async () => {
      // eslint-disable-next-line no-throw-literal
      throw 'boom';
    });

    const outcome = await createWorkspace(reactory, { name: 'demo' });

    expect(outcome.ok).toBe(false);
    expect(outcome.error).toEqual({
      code: 'WORKSPACE_MUTATION_FAILED',
      message: 'boom',
      details: undefined,
    });
  });

  it('handles a rejection that carries no value at all', async () => {
    const reactory = sdkWithMutation(() => Promise.reject(undefined));

    const outcome = await createWorkspace(reactory, { name: 'demo' });

    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe('WORKSPACE_MUTATION_FAILED');
    expect(outcome.error?.message).toBe('undefined');
  });

  it('turns a rejected transport call into a WorkspaceError, never a thrown exception', async () => {
    const reactory = sdkWithMutation(async () => {
      throw new Error('network down');
    });

    const outcome = await addWorkspaceFolder(reactory, '/ws/demo.code-workspace', {
      path: '/projects/alpha',
    });

    expect(outcome.ok).toBe(false);
    expect(outcome.workspace).toBeNull();
    expect(outcome.error).toEqual({
      code: 'WORKSPACE_MUTATION_FAILED',
      message: 'network down',
      details: undefined,
    });
  });

  it('sends the documented variables for every item CRUD mutation', async () => {
    const reactory = sdkWithMutation(async (document: any) => {
      const definition = document?.definitions?.find?.(
        (entry: any) => entry?.kind === 'OperationDefinition',
      );
      return { data: { [definition?.name?.value]: workspaceModel } };
    });

    const base = { workspace: '/ws/demo.code-workspace', folder: '/projects/alpha' };

    await createWorkspaceFolder(reactory, { ...base, path: '/projects/alpha', name: 'docs' });
    await createWorkspaceFile(reactory, { ...base, path: '/projects/alpha', name: 'notes.md' });
    await renameWorkspaceItem(reactory, { ...base, path: '/projects/alpha/notes.md', name: 'n.md' });
    await deleteWorkspaceItem(reactory, { ...base, path: '/projects/alpha/docs' });

    const sent = reactory.graphqlMutation.mock.calls.map(([, variables]: any[]) => variables);
    expect(sent).toEqual([
      { ...base, path: '/projects/alpha', name: 'docs' },
      { ...base, path: '/projects/alpha', name: 'notes.md', content: null },
      { ...base, path: '/projects/alpha/notes.md', name: 'n.md' },
      // A folder delete is never recursive unless it was asked for.
      { ...base, path: '/projects/alpha/docs', recursive: false },
    ]);
  });

  it('renames a workspace folder label: trimmed, and blank sent as null to clear the alias', async () => {
    const reactory = sdkWithMutation(async () => ({
      data: { ReactoryRenameWorkspaceFolder: workspaceModel },
    }));

    const named = await renameWorkspaceFolder(
      reactory,
      '/ws/demo.code-workspace',
      '/projects/alpha',
      '  Alpha Service  ',
    );
    expect(named).toEqual({ ok: true, workspace: workspaceModel, error: null });

    await renameWorkspaceFolder(reactory, '/ws/demo.code-workspace', '/projects/alpha', '   ');
    await renameWorkspaceFolder(reactory, '/ws/demo.code-workspace', '/projects/alpha', null);

    expect(reactory.graphqlMutation.mock.calls.map(([, variables]: any[]) => variables)).toEqual([
      { workspace: '/ws/demo.code-workspace', folderPath: '/projects/alpha', name: 'Alpha Service' },
      // An empty label clears the alias; the tree falls back to the folder's name.
      { workspace: '/ws/demo.code-workspace', folderPath: '/projects/alpha', name: null },
      { workspace: '/ws/demo.code-workspace', folderPath: '/projects/alpha', name: null },
    ]);
  });

  it('reports the server refusal of a label rename as a WorkspaceError', async () => {
    const reactory = sdkWithMutation(async () => ({
      data: {
        ReactoryRenameWorkspaceFolder: {
          __typename: 'ReactoryWorkspaceError',
          code: 'FOLDER_MISSING',
          message: 'That folder is not part of this workspace.',
        },
      },
    }));

    const outcome = await renameWorkspaceFolder(
      reactory,
      '/ws/demo.code-workspace',
      '/projects/gone',
      'Gone',
    );

    expect(outcome.ok).toBe(false);
    expect(outcome.workspace).toBeNull();
    expect(outcome.error?.code).toBe('FOLDER_MISSING');
  });

  it('passes recursive: true when the delete asked for it', async () => {
    const reactory = sdkWithMutation(async () => ({
      data: { ReactoryWorkspaceDeleteItem: workspaceModel },
    }));

    await deleteWorkspaceItem(reactory, {
      workspace: '/ws/demo.code-workspace',
      folder: '/projects/alpha',
      path: '/projects/alpha/docs',
      recursive: true,
    });

    expect(reactory.graphqlMutation.mock.calls[0][1]).toMatchObject({ recursive: true });
  });
});
