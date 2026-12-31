import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FileExplorerSidebar from '../FileExplorerSidebar';
import { summarizeWorkspaceGit } from '../hooks/useWorkspace';
import { FakeWorkspaceServer, makeReactory, mutationsOf, il8n } from './workspaceTestHarness';

jest.mock('../../../hooks/useDesktopEnvironment', () => ({
  __esModule: true,
  default: () => ({ isDesktop: false }),
}));

// The preview is the <File /> live editor; record the props the explorer hands
// it so the workspace scope can be asserted without mounting the editor.
jest.mock('@reactory/client-core/components/shared/File', () => ({
  __esModule: true,
  default: (props: any) => (
    <div
      data-testid="file-preview"
      data-scope={props.scope ?? ''}
      data-workspace={props.workspace ?? ''}
      data-path={props.path ?? ''}
    />
  ),
}));

const WS = '/ws/demo.code-workspace';

const renderedNames = () =>
  screen
    .queryAllByTestId('entry-name')
    .map((node) => node.textContent)
    .filter((name) => name !== 'Home');

const renderSidebar = (
  reactory: Reactory.Client.ReactorySDK,
  props: Partial<React.ComponentProps<typeof FileExplorerSidebar>> = {},
) =>
  render(
    <FileExplorerSidebar
      open
      dock="left"
      onDockChange={jest.fn()}
      onClose={jest.fn()}
      reactory={reactory}
      il8n={il8n}
      {...props}
    />,
  );

describe('FileExplorerSidebar — workspace management (WP-09)', () => {
  it('creates a workspace from the "New workspace" dialog and opens it with its folders (AC 1, 2)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta');
    server.defaultRoot = '/srv/reactor/workspaces/u1';
    const reactory = makeReactory(server);
    const onWorkspaceChange = jest.fn();

    renderSidebar(reactory, { onWorkspaceChange });

    fireEvent.click(screen.getByLabelText('New workspace'));

    const nameField = await screen.findByLabelText('Workspace name');
    const locationField = (await screen.findByLabelText('Save location')) as HTMLInputElement;

    // AC 2 — the save location is the server's suggestion and stays editable.
    await waitFor(() => expect(locationField.value).toBe('/srv/reactor/workspaces/u1'));
    fireEvent.change(locationField, { target: { value: '/home/me/ws' } });

    fireEvent.change(nameField, { target: { value: 'demo' } });

    // folder picker: list a folder in the new workspace
    fireEvent.click(screen.getByLabelText('Add folder'));
    fireEvent.change(await screen.findByLabelText('Folder path'), {
      target: { value: '/projects/alpha' },
    });

    fireEvent.click(screen.getByLabelText('Create workspace'));

    // AC 1 — saving calls ReactoryCreateWorkspace with the edited location.
    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryCreateWorkspace')).toHaveLength(1));
    expect(mutationsOf(reactory, 'ReactoryCreateWorkspace')[0]).toEqual({
      name: 'demo',
      path: '/home/me/ws',
      folders: [{ path: '/projects/alpha' }],
    });

    // …and the new workspace opens, with the folders it lists.
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    expect(onWorkspaceChange).toHaveBeenCalledWith('/home/me/ws/demo.code-workspace', 'demo');
    expect(
      reactory.graphqlQuery.mock.calls.some(
        ([, variables]: any[]) => variables?.workspace === '/home/me/ws/demo.code-workspace',
      ),
    ).toBe(true);
  });

  it('adds a folder to the workspace and removes it from the list without touching disk (AC 3)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    await waitFor(() =>
      expect(screen.getByTestId('workspace-folder-count').textContent).toBe('1 folder'),
    );

    // Add folder, from the workspace root's context menu.
    fireEvent.contextMenu(screen.getByText('Home'));
    fireEvent.click(screen.getByText('Add folder to workspace…'));

    fireEvent.change(await screen.findByLabelText('Folder path'), {
      target: { value: '/projects/beta' },
    });
    fireEvent.click(screen.getByLabelText('Add folder to workspace'));

    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryAddWorkspaceFolder')).toHaveLength(1));
    expect(mutationsOf(reactory, 'ReactoryAddWorkspaceFolder')[0]).toEqual({
      workspace: WS,
      folder: { path: '/projects/beta', name: null },
    });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'beta']));

    // Remove from workspace — the label must read as a list edit, not a delete.
    fireEvent.contextMenu(screen.getByText('beta'));
    const removeItem = screen.getByTestId('remove-folder-action');
    expect(removeItem.textContent).toContain('Remove from workspace');
    expect(removeItem.textContent).toMatch(/stay on disk/i);
    expect(removeItem.textContent).not.toMatch(/delete/i);

    fireEvent.click(removeItem);

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryRemoveWorkspaceFolder')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryRemoveWorkspaceFolder')[0]).toEqual({
      workspace: WS,
      folderPath: '/projects/beta',
    });

    // The folder is out of the workspace list …
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    // … and still on disk: removing it is metadata only (D5), so no item
    // delete happened either.
    expect(server.exists('/projects/beta')).toBe(true);
    expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')).toHaveLength(0);
  });

  it('creates files and folders, renames and deletes through the WP-03 mutations (AC 4)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/alpha/docs')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    fireEvent.click(screen.getByText('alpha'));
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'docs']));
    fireEvent.click(screen.getByText('docs'));
    await waitFor(() => expect(screen.getByText('Empty folder')).toBeTruthy());

    // ── create file ────────────────────────────────────────────────────────
    fireEvent.contextMenu(screen.getByText('docs'));
    fireEvent.click(screen.getByText('New file…'));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'notes.md' } });
    fireEvent.click(screen.getByLabelText('Create'));

    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryWorkspaceCreateFile')).toHaveLength(1));
    expect(mutationsOf(reactory, 'ReactoryWorkspaceCreateFile')[0]).toMatchObject({
      workspace: WS,
      folder: '/projects/alpha',
      path: '/projects/alpha/docs',
      name: 'notes.md',
    });
    await waitFor(() => expect(renderedNames()).toContain('notes.md'));

    // ── create folder ──────────────────────────────────────────────────────
    fireEvent.contextMenu(screen.getByText('docs'));
    fireEvent.click(screen.getByText('New folder…'));
    fireEvent.change(await screen.findByLabelText('Name'), { target: { value: 'sub' } });
    fireEvent.click(screen.getByLabelText('Create'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceCreateFolder')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceCreateFolder')[0]).toMatchObject({
      folder: '/projects/alpha',
      path: '/projects/alpha/docs',
      name: 'sub',
    });
    await waitFor(() => expect(renderedNames()).toContain('sub'));

    // ── rename ─────────────────────────────────────────────────────────────
    // Reached through the row's own actions button, not right-click (F3): a
    // keyboard or touch user has no context menu.
    fireEvent.click(screen.getByLabelText('File actions notes.md'));
    fireEvent.click(screen.getByText('Rename…'));
    const renameField = (await screen.findByLabelText('Name')) as HTMLInputElement;
    expect(renameField.value).toBe('notes.md');
    fireEvent.change(renameField, { target: { value: 'renamed.md' } });
    fireEvent.click(screen.getByLabelText('Rename'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceRenameItem')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceRenameItem')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      path: '/projects/alpha/docs/notes.md',
      name: 'renamed.md',
    });
    await waitFor(() => expect(renderedNames()).toContain('renamed.md'));
    expect(renderedNames()).not.toContain('notes.md');

    // ── delete ─────────────────────────────────────────────────────────────
    fireEvent.click(screen.getByLabelText('File actions renamed.md'));
    fireEvent.click(screen.getByText('Delete…'));
    fireEvent.click(await screen.findByLabelText('Delete'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      path: '/projects/alpha/docs/renamed.md',
      recursive: false,
    });
    await waitFor(() => expect(renderedNames()).not.toContain('renamed.md'));
  });

  it('requires confirmation for a non-empty folder delete and passes recursive: true (AC 5)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/alpha/docs')
      .addFile('/projects/alpha/docs/keep.md')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    fireEvent.click(screen.getByText('alpha'));
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'docs']));
    // Expand so the client knows the folder still holds something.
    fireEvent.click(screen.getByText('docs'));
    await waitFor(() => expect(renderedNames()).toContain('keep.md'));

    fireEvent.contextMenu(screen.getByText('docs'));
    fireEvent.click(screen.getByText('Delete…'));

    const deleteButton = await screen.findByLabelText('Delete');
    expect(deleteButton).toBeDisabled();

    // The recursive flag has to be asked for explicitly.
    fireEvent.click(screen.getByLabelText('Delete contents too'));
    expect(deleteButton).not.toBeDisabled();

    fireEvent.click(deleteButton);

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      path: '/projects/alpha/docs',
      recursive: true,
    });
    expect(server.exists('/projects/alpha/docs')).toBe(false);
  });

  it('opens a workspace from a .code-workspace row and previews its files in the workspace scope (AC 7)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/opt')
      .addFolder('/opt/work')
      .addFolder('/opt/work/client')
      .addFile('/opt/work/client/main.ts')
      .addWorkspace('/reactor.code-workspace', { folders: ['/opt/work/client'] });
    const reactory = makeReactory(server);
    const onWorkspaceChange = jest.fn();

    renderSidebar(reactory, { onWorkspaceChange });

    // The .code-workspace row carries the Workspaces icon (Q2: no discovery list).
    await waitFor(() => expect(renderedNames()).toContain('reactor.code-workspace'));
    fireEvent.click(screen.getByLabelText('Open workspace'));

    await waitFor(() =>
      expect(onWorkspaceChange).toHaveBeenCalledWith('/reactor.code-workspace', 'reactor'),
    );
    expect(
      reactory.graphqlQuery.mock.calls.some(
        ([, variables]: any[]) => variables?.workspace === '/reactor.code-workspace',
      ),
    ).toBe(true);

    await waitFor(() => expect(renderedNames()).toEqual(['client']));

    // A workspace folder outside the user's home previews through the workspace
    // scope, with the absolute path the workspace file lists (WP-02).
    fireEvent.click(screen.getByText('client'));
    await waitFor(() => expect(renderedNames()).toContain('main.ts'));
    fireEvent.click(screen.getByText('main.ts'));

    const preview = await screen.findByTestId('file-preview');
    expect(preview.getAttribute('data-scope')).toBe('workspace');
    expect(preview.getAttribute('data-workspace')).toBe('/reactor.code-workspace');
    expect(preview.getAttribute('data-path')).toBe('/opt/work/client/main.ts');
  });

  it('shows the folder count and the aggregate git summary in the header', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addWorkspace(WS, {
        folders: ['/projects/alpha', '/projects/beta'],
        git: {
          '/projects/alpha': { branch: 'main', dirty: true, ahead: 2 },
          '/projects/beta': { branch: 'dev', dirty: false },
        },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    await waitFor(() =>
      expect(screen.getByTestId('workspace-folder-count').textContent).toBe('2 folders'),
    );
    await waitFor(() =>
      expect(screen.getByTestId('workspace-git-summary').textContent).toBe('2 repos · 1 dirty · ↑2'),
    );
  });
});

describe('FileExplorerSidebar — workspace failures and recovery (review F1, F2, F4)', () => {
  it('says so when the workspace file can no longer be read (F2)', async () => {
    // The workspace path is persisted in localStorage, so a file that was
    // moved or deleted must not leave a blank tree with no explanation.
    const server = new FakeWorkspaceServer();
    server.readFailures[WS] = {
      code: 'WORKSPACE_NOT_FOUND',
      message: `No workspace file at ${WS}`,
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    const alert = await screen.findByTestId('workspace-error');
    expect(alert.textContent).toContain('demo could not be found');
    expect(alert.textContent).toContain(`No workspace file at ${WS}`);
    // The own-action alert is separate and stays empty here.
    expect(screen.queryByTestId('action-error')).toBeNull();
  });

  it('explains an access refusal as clearly as a missing file (F2)', async () => {
    const server = new FakeWorkspaceServer();
    server.readFailures[WS] = { code: 'ACCESS_DENIED', message: 'Not your workspace.' };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    const alert = await screen.findByTestId('workspace-error');
    expect(alert.textContent).toContain('You do not have access to demo.');
    expect(alert.textContent).toContain('Not your workspace.');
  });

  it('says so when the workspace read itself fails (F2)', async () => {
    const server = new FakeWorkspaceServer();
    const reactory = makeReactory(server);
    reactory.graphqlQuery.mockRejectedValue(new Error('gateway timeout'));

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    const alert = await screen.findByTestId('workspace-error');
    expect(alert.textContent).toContain('demo could not be loaded.');
    expect(alert.textContent).toContain('gateway timeout');
  });

  it('shows the server message and stays open when a workspace mutation is refused (F1)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    server.mutationFailures.ReactoryAddWorkspaceFolder = {
      code: 'FOLDER_EXISTS',
      message: 'That folder is already part of this workspace.',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    fireEvent.contextMenu(screen.getByText('Home'));
    fireEvent.click(screen.getByText('Add folder to workspace…'));
    fireEvent.change(await screen.findByLabelText('Folder path'), {
      target: { value: '/projects/beta' },
    });
    fireEvent.click(screen.getByLabelText('Add folder to workspace'));

    // The dialog stays open with the server's own message — no throw into the
    // tree, no silent navigation.
    expect(await screen.findByText('That folder is already part of this workspace.')).toBeTruthy();
    expect(screen.getByLabelText('Folder path')).toBeTruthy();
    expect(screen.queryByTestId('action-error')).toBeNull();
  });

  it('shows an error instead of throwing when the transport fails (F1)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);
    reactory.graphqlMutation.mockRejectedValueOnce(new Error('network down'));

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    fireEvent.contextMenu(screen.getByText('Home'));
    fireEvent.click(screen.getByText('Add folder to workspace…'));
    fireEvent.change(await screen.findByLabelText('Folder path'), {
      target: { value: '/projects/alpha' },
    });
    fireEvent.click(screen.getByLabelText('Add folder to workspace'));

    expect(await screen.findByText('network down')).toBeTruthy();
    expect(screen.getByLabelText('Folder path')).toBeTruthy();
  });

  it('recovers from DIRECTORY_NOT_EMPTY on a folder the tree never listed (F4)', async () => {
    // 'docs' is NOT expanded, so the client cannot know it holds a file.
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/alpha/docs')
      .addFile('/projects/alpha/docs/keep.md')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    fireEvent.click(screen.getByText('alpha'));
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'docs']));

    fireEvent.click(screen.getByLabelText('Folder actions docs'));
    fireEvent.click(screen.getByText('Delete…'));

    // The first attempt goes out without recursive …
    fireEvent.click(await screen.findByLabelText('Delete'));
    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')[0]).toMatchObject({
      path: '/projects/alpha/docs',
      recursive: false,
    });

    // … the server refuses, and the dialog turns that into the confirmation.
    expect(
      await screen.findByText(/That folder is not empty\. Tick below to delete it/),
    ).toBeTruthy();
    expect(server.exists('/projects/alpha/docs')).toBe(true);

    // The checkbox is already ticked, so one more click finishes the job.
    fireEvent.click(screen.getByLabelText('Delete'));
    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')).toHaveLength(2),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceDeleteItem')[1]).toMatchObject({
      path: '/projects/alpha/docs',
      recursive: true,
    });
    expect(server.exists('/projects/alpha/docs')).toBe(false);
  });
});

describe('summarizeWorkspaceGit', () => {
  it('reports one repository’s own state', () => {
    expect(
      summarizeWorkspaceGit([
        {
          name: 'alpha',
          path: '/projects/alpha',
          git: { isGitRepo: true, branch: 'main', dirty: false, ahead: 1, behind: 2 },
        } as any,
      ]),
    ).toEqual({ repos: 1, dirty: 0, branch: 'main', ahead: 1, behind: 2 });
  });

  it('rolls several repositories up and hides a single branch', () => {
    expect(
      summarizeWorkspaceGit([
        { name: 'a', path: '/a', git: { isGitRepo: true, branch: 'main', dirty: true } } as any,
        { name: 'b', path: '/b', git: { isGitRepo: true, branch: 'dev', dirty: true } } as any,
        { name: 'c', path: '/c', git: null } as any,
      ]),
    ).toEqual({ repos: 2, dirty: 2, branch: null, ahead: 0, behind: 0 });
  });

  it('reports nothing when no folder is a repository', () => {
    expect(summarizeWorkspaceGit([{ name: 'a', path: '/a', git: null } as any])).toEqual({
      repos: 0,
      dirty: 0,
      branch: null,
      ahead: 0,
      behind: 0,
    });
  });
});
