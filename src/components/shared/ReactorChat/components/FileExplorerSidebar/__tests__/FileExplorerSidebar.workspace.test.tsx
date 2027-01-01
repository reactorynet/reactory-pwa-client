import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import FileExplorerSidebar from '../FileExplorerSidebar';
import { summarizeWorkspaceGit } from '../hooks/useWorkspace';
import {
  FakeWorkspaceServer,
  makeReactory,
  mutationsOf,
  operationName,
  il8n,
} from './workspaceTestHarness';
import {
  workspaceErrorMessage,
  WORKSPACE_ERROR_CODES,
  FEATURE_DISABLED_MESSAGE,
  FOLDER_EXISTS_MESSAGE,
  FOLDER_MISSING_MESSAGE,
  INVALID_PATH_MESSAGE,
} from '../parts/workspaceErrors';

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

// WP-11 — `core.WorkspaceGit@1.0.0`, the tenant flag the workspace writes sit
// behind. Mocked the way EngineDispatchedForm.test.tsx does it: no
// ApolloProvider is needed and each test says whether the flag is on. The call
// itself is recorded so the `false` default can be asserted.
let mockWorkspaceGitFlag = true;
let mockWorkspaceGitFlagLoading = false;
const mockFeatureFlagCalls: { fqn: string; defaultValue: unknown }[] = [];

jest.mock(
  '@reactory/client-core/components/reactory/form-engine/hooks/useReactoryFeatureFlag',
  () => ({
    useReactoryFeatureFlag: (fqn: string, defaultValue: unknown) => {
      mockFeatureFlagCalls.push({ fqn, defaultValue });
      return {
        value: mockWorkspaceGitFlag,
        loading: mockWorkspaceGitFlagLoading,
        error: null,
      };
    },
  }),
);

beforeEach(() => {
  mockWorkspaceGitFlag = true;
  mockWorkspaceGitFlagLoading = false;
  mockFeatureFlagCalls.length = 0;
});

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

/**
 * REACTORY-302016408/20270101/3024862358 — the client half of the folder
 * picker and the workspace-folder label rename.
 *
 * Typing a path means knowing it. `FolderPickerDialog` answers that with a
 * browse-only slice of the explorer — folders only, multi-select, everything
 * else absent — reached from the "Browse…" button in `AddFolderDialog`. And a
 * workspace folder's label (`folders[].name` in the `.code-workspace` file) can
 * be renamed from the row menu without touching the directory on disk.
 */
describe('folder picker — browse only, folders only, multi-select', () => {
  const openAddFolderDialog = () => {
    fireEvent.contextMenu(screen.getByText('Home'));
    fireEvent.click(screen.getByText('Add folder to workspace…'));
  };

  const openPicker = async () => {
    openAddFolderDialog();
    fireEvent.click(await screen.findByLabelText('Browse…'));
    const tree = await screen.findByTestId('folder-picker-tree');
    return within(tree);
  };

  const userFilesCalls = (reactory: { graphqlQuery: jest.Mock }) =>
    reactory.graphqlQuery.mock.calls
      .filter(([document]: any[]) => operationName(document) === 'ReactoryUserFiles')
      .map(([, variables]: any[]) => variables);

  it('opens from "Browse…" and lists folders only, expanding lazily through ReactoryUserFiles (AC 1, 2)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects')
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addFile('/projects/notes.md')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    const picker = await openPicker();

    // The home root is listed as folders; a file is not shown at all, because
    // nothing could be selected from it here.
    await waitFor(() => expect(picker.getByTestId('picker-name-/projects')).toBeTruthy());
    expect(picker.queryByText('notes.md')).toBeNull();

    // A folder is listed only when it is expanded — the same lazy listing the
    // explorer does, on the same query.
    expect(picker.queryByTestId('picker-name-/projects/beta')).toBeNull();
    fireEvent.click(picker.getByLabelText('Expand projects'));
    await waitFor(() => expect(picker.getByTestId('picker-name-/projects/beta')).toBeTruthy());
    expect(picker.getByTestId('picker-name-/projects/alpha')).toBeTruthy();

    // The listing is the explorer's own query, scoped to the user's folders and
    // never to the workspace: the picker is choosing folders the workspace does
    // not hold yet.
    expect(userFilesCalls(reactory)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/', workspace: undefined }),
        expect.objectContaining({ path: '/projects', workspace: undefined }),
      ]),
    );

    // None of the explorer's other features is offered inside the picker: no
    // pin, no preview, no create / rename / delete, no git item, no workspace
    // switching, no hidden-files toggle.
    expect(picker.queryByText(/New file|New folder|Delete|Remove from workspace|Pull|Push/)).toBeNull();
    expect(screen.queryByTestId('remove-folder-action')).toBeNull();
    expect(screen.queryByTestId('rename-folder-action')).toBeNull();
    expect(picker.queryByLabelText(/Show hidden files|Hide hidden files/)).toBeNull();
    expect(picker.queryByLabelText('Refresh')).toBeNull();
  });

  it('ticks several folders, keeps the ticks across collapse/expand, and adds one per folder (AC 3)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects')
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addFolder('/projects/gamma')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    const picker = await openPicker();
    await waitFor(() => expect(picker.getByTestId('picker-name-/projects')).toBeTruthy());
    fireEvent.click(picker.getByLabelText('Expand projects'));
    await waitFor(() => expect(picker.getByLabelText('beta')).toBeTruthy());

    // Two folders ticked in one pass, and the dialog says which.
    fireEvent.click(picker.getByLabelText('beta'));
    fireEvent.click(picker.getByLabelText('gamma'));
    await waitFor(() =>
      expect(screen.getByTestId('picker-selection-summary').textContent).toBe('2 folders selected'),
    );
    // The dialog summarises what is about to be added, path by path.
    expect(screen.getByTestId('picker-selection-list').textContent).toContain('/projects/beta');
    expect(screen.getByTestId('picker-selection-list').textContent).toContain('/projects/gamma');

    // The selection survives collapsing and expanding again.
    fireEvent.click(picker.getByLabelText('Collapse projects'));
    await waitFor(() => expect(picker.queryByLabelText('beta')).toBeNull());
    fireEvent.click(picker.getByLabelText('Expand projects'));
    await waitFor(() =>
      expect((picker.getByLabelText('beta') as HTMLInputElement).checked).toBe(true),
    );
    expect((picker.getByLabelText('gamma') as HTMLInputElement).checked).toBe(true);

    fireEvent.click(screen.getByLabelText('Add selected'));

    // One call per folder — the server takes a single folder per call.
    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryAddWorkspaceFolder')).toHaveLength(2),
    );
    expect(mutationsOf(reactory, 'ReactoryAddWorkspaceFolder')).toEqual([
      { workspace: WS, folder: { path: '/projects/beta', name: null } },
      { workspace: WS, folder: { path: '/projects/gamma', name: null } },
    ]);

    // The tree is refreshed once, in the order the workspace file lists them,
    // and the picker closes on a clean batch.
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'beta', 'gamma']));
    await waitFor(() => expect(screen.queryByTestId('folder-picker-tree')).toBeNull());
  });

  it('reports a folder the workspace already lists and still adds the rest (AC 3, 7)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects')
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    const picker = await openPicker();
    await waitFor(() => expect(picker.getByTestId('picker-name-/projects')).toBeTruthy());
    fireEvent.click(picker.getByLabelText('Expand projects'));
    await waitFor(() => expect(picker.getByLabelText('alpha')).toBeTruthy());

    fireEvent.click(picker.getByLabelText('alpha'));
    fireEvent.click(picker.getByLabelText('beta'));
    fireEvent.click(screen.getByLabelText('Add selected'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryAddWorkspaceFolder')).toHaveLength(2),
    );

    // The refused folder is named, with the mapped FOLDER_EXISTS sentence, and
    // it does not stop the folder after it.
    await waitFor(() =>
      expect(screen.getByTestId('picker-errors').textContent).toContain(
        'alpha: That folder is already part of this workspace.',
      ),
    );
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'beta']));

    // The picker stays open on a refusal; what went in is out of the selection,
    // what was refused is still ticked so a second press retries only that one.
    expect(screen.getByTestId('folder-picker-tree')).toBeTruthy();
    expect((picker.getByLabelText('alpha') as HTMLInputElement).checked).toBe(true);
    expect((picker.getByLabelText('beta') as HTMLInputElement).checked).toBe(false);
  });

  it('shows the mapped FEATURE_DISABLED sentence when the tenant flag is off (AC 7)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects')
      .addFolder('/projects/beta')
      .addWorkspace(WS, { folders: [] });
    server.mutationFailures.ReactoryAddWorkspaceFolder = {
      code: 'FEATURE_DISABLED',
      message: 'The workspace and git feature is not enabled for this tenant',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(screen.getByTestId('workspace-tree')).toBeTruthy());

    const picker = await openPicker();
    await waitFor(() => expect(picker.getByTestId('picker-name-/projects')).toBeTruthy());
    fireEvent.click(picker.getByLabelText('Expand projects'));
    await waitFor(() => expect(picker.getByLabelText('beta')).toBeTruthy());
    fireEvent.click(picker.getByLabelText('beta'));
    fireEvent.click(screen.getByLabelText('Add selected'));

    await waitFor(() =>
      expect(screen.getByTestId('picker-errors').textContent).toContain(FEATURE_DISABLED_MESSAGE),
    );
    // Nothing was written: the folder is not in the tree.
    expect(renderedNames()).toEqual([]);
  });
});

describe('workspace folder label rename', () => {
  const workspaceReads = (reactory: { graphqlQuery: jest.Mock }) =>
    reactory.graphqlQuery.mock.calls.filter(
      ([document]: any[]) => operationName(document) === 'ReactoryWorkspace',
    ).length;

  const openRenameDialog = async (label: string) => {
    fireEvent.contextMenu(screen.getByText(label));
    fireEvent.click(screen.getByTestId('rename-folder-action'));
    return (await screen.findByLabelText('Label')) as HTMLInputElement;
  };

  it('offers the label rename on a workspace folder row, prefilled, and shows the new label from the returned workspace (AC 4, 6)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addWorkspace(WS, {
        folders: ['/projects/alpha', '/projects/beta'],
        names: { '/projects/alpha': 'Alpha App' },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['Alpha App', 'beta']));

    const readsBefore = workspaceReads(reactory);

    fireEvent.contextMenu(screen.getByText('Alpha App'));
    const action = screen.getByTestId('rename-folder-action');
    expect(action.textContent).toContain('Rename label…');
    // The copy says what is and is not renamed, before the dialog is even open.
    expect(action.textContent).toMatch(/workspace file only/i);
    expect(action.textContent).toMatch(/folder on disk is not renamed/i);
    fireEvent.click(action);

    // Prefilled with the label the workspace file gives the folder.
    const field = (await screen.findByLabelText('Label')) as HTMLInputElement;
    expect(field.value).toBe('Alpha App');
    expect(
      screen.getByText(/This changes the label in the workspace file only/i).textContent,
    ).toMatch(/the folder on disk is not renamed/i);

    fireEvent.change(field, { target: { value: '  Alpha Service  ' } });
    fireEvent.click(screen.getByLabelText('Rename folder label'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryRenameWorkspaceFolder')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryRenameWorkspaceFolder')[0]).toEqual({
      workspace: WS,
      folderPath: '/projects/alpha',
      name: 'Alpha Service',
    });

    // The tree shows the label the mutation answered …
    await waitFor(() => expect(renderedNames()).toEqual(['Alpha Service', 'beta']));
    // … and the order the workspace file lists the folders is untouched.
    expect(server.workspaces[WS].folders).toEqual(['/projects/alpha', '/projects/beta']);
    // The answer was used: the workspace model was not read again.
    expect(workspaceReads(reactory)).toBe(readsBefore);
    // No item CRUD was involved — nothing on disk is renamed (D5).
    expect(mutationsOf(reactory, 'ReactoryWorkspaceRenameItem')).toHaveLength(0);
  });

  it('clears the alias when the label is emptied and falls back to the folder name (AC 5)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/beta')
      .addWorkspace(WS, {
        folders: ['/projects/alpha', '/projects/beta'],
        names: { '/projects/beta': 'Beta Service' },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'Beta Service']));

    const field = await openRenameDialog('Beta Service');
    fireEvent.change(field, { target: { value: '   ' } });
    fireEvent.click(screen.getByLabelText('Rename folder label'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryRenameWorkspaceFolder')).toHaveLength(1),
    );
    // A blank label is sent as null — that is how the alias is cleared.
    expect(mutationsOf(reactory, 'ReactoryRenameWorkspaceFolder')[0]).toEqual({
      workspace: WS,
      folderPath: '/projects/beta',
      name: null,
    });

    await waitFor(() => expect(renderedNames()).toEqual(['alpha', 'beta']));
  });

  it('maps FEATURE_DISABLED and FOLDER_MISSING on the rename path and keeps the folder as it was (AC 7)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    server.mutationFailures.ReactoryRenameWorkspaceFolder = {
      code: 'FEATURE_DISABLED',
      message: 'The workspace and git feature is not enabled for this tenant',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    const field = await openRenameDialog('alpha');
    fireEvent.change(field, { target: { value: 'Alpha Service' } });
    fireEvent.click(screen.getByLabelText('Rename folder label'));

    expect(await screen.findByText(FEATURE_DISABLED_MESSAGE)).toBeTruthy();
    expect(renderedNames()).toEqual(['alpha']);

    // A folder that is no longer part of the workspace answers FOLDER_MISSING,
    // and that has a sentence of its own too.
    server.mutationFailures.ReactoryRenameWorkspaceFolder = {
      code: 'FOLDER_MISSING',
      message: 'That folder is not part of this workspace.',
    };
    fireEvent.click(screen.getByLabelText('Rename folder label'));

    expect(await screen.findByText(FOLDER_MISSING_MESSAGE)).toBeTruthy();
    expect(renderedNames()).toEqual(['alpha']);
  });

  it('offers no label rename while the tenant flag is off (WP-11)', async () => {
    mockWorkspaceGitFlag = false;
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    fireEvent.contextMenu(screen.getByText('alpha'));
    expect(screen.queryByTestId('rename-folder-action')).toBeNull();
    expect(screen.queryByText('Rename label…')).toBeNull();
  });
});

/**
 * WP-11 — the client half of the feature flag the documentation advertises.
 *
 * `core.WorkspaceGit@1.0.0` off means the server refuses every workspace write
 * and every git call with `FEATURE_DISABLED`, so the explorer must not offer
 * those controls. Opening and browsing a `.code-workspace` stays exactly as it
 * was: reads are deliberately outside the flag.
 */
describe('FileExplorerSidebar — the core.WorkspaceGit@1.0.0 gate (WP-11)', () => {
  const workspaceWithFolders = () =>
    new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/alpha/docs')
      .addFile('/projects/alpha/readme.md')
      .addWorkspace(WS, { folders: ['/projects/alpha'] });

  it('asks for the flag with a default of false (AC 4)', async () => {
    const reactory = makeReactory(workspaceWithFolders());

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    expect(mockFeatureFlagCalls).toContainEqual({
      fqn: 'core.WorkspaceGit@1.0.0',
      defaultValue: false,
    });
  });

  it('hides every write control while the flag is off, and still opens and browses the workspace (AC 1)', async () => {
    mockWorkspaceGitFlag = false;
    const reactory = makeReactory(workspaceWithFolders());

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });

    // Reading is unaffected by the flag: the workspace lists its folders …
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    // … and a folder still expands into what it holds.
    fireEvent.click(screen.getByText('alpha'));
    await waitFor(() => expect(renderedNames()).toEqual(expect.arrayContaining(['docs', 'readme.md'])));

    // No "New workspace" in the header.
    expect(screen.queryByLabelText('New workspace')).toBeNull();
    // No row "actions" button — it would open an empty menu …
    expect(screen.queryByLabelText('Folder actions alpha')).toBeNull();
    expect(screen.queryByLabelText('File actions readme.md')).toBeNull();
    // … and the row's context menu offers none of the writes either.
    fireEvent.contextMenu(screen.getByText('alpha'));
    expect(screen.queryByText('Add folder to workspace…')).toBeNull();
    expect(screen.queryByText('Remove from workspace')).toBeNull();
    expect(screen.queryByText('New file…')).toBeNull();
    expect(screen.queryByText('New folder…')).toBeNull();
    expect(screen.queryByText('Rename…')).toBeNull();
    expect(screen.queryByText('Delete…')).toBeNull();
    // None of the write dialogs can be reached.
    expect(screen.queryByLabelText('Workspace name')).toBeNull();
    expect(screen.queryByLabelText('Folder path')).toBeNull();
  });

  it('leaves the workspace UI exactly as it was while the flag is on (AC 2)', async () => {
    const reactory = makeReactory(workspaceWithFolders());

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    expect(screen.getByLabelText('New workspace')).toBeTruthy();
    expect(screen.getByLabelText('Folder actions alpha')).toBeTruthy();

    fireEvent.contextMenu(screen.getByText('Home'));
    expect(screen.getByText('Add folder to workspace…')).toBeTruthy();

    fireEvent.click(screen.getByText('alpha'));
    await waitFor(() =>
      expect(renderedNames()).toEqual(expect.arrayContaining(['docs', 'readme.md'])),
    );

    fireEvent.contextMenu(screen.getByText('alpha'));
    expect(screen.getByText('Remove from workspace')).toBeTruthy();
    expect(screen.getByText('New file…')).toBeTruthy();
    expect(screen.getByTestId('menu-new-folder')).toBeTruthy();

    fireEvent.contextMenu(screen.getByText('docs'));
    expect(screen.getByTestId('menu-rename')).toBeTruthy();
    expect(screen.getByTestId('menu-delete')).toBeTruthy();
  });

  it('treats a flag that has not answered yet as off, without closing the open workspace (AC 4)', async () => {
    // The hook answers its `false` default while the query is in flight — the
    // explorer shows the folders and offers no writes for that window.
    mockWorkspaceGitFlag = false;
    mockWorkspaceGitFlagLoading = true;
    const reactory = makeReactory(workspaceWithFolders());

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    expect(screen.queryByLabelText('New workspace')).toBeNull();
    expect(screen.queryByLabelText('Folder actions alpha')).toBeNull();
    // The workspace is still open: the header still names it.
    expect(screen.getByTestId('file-explorer-header').textContent).toContain('demo');
  });

  it('shows the mapped FEATURE_DISABLED sentence when a workspace write is refused (AC 3)', async () => {
    const server = workspaceWithFolders();
    server.mutationFailures.ReactoryAddWorkspaceFolder = {
      code: 'FEATURE_DISABLED',
      message: 'The workspace and git feature is not enabled for this tenant',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    fireEvent.contextMenu(screen.getByText('Home'));
    fireEvent.click(screen.getByText('Add folder to workspace…'));
    fireEvent.change(await screen.findByLabelText('Folder path'), {
      target: { value: '/projects/alpha/docs' },
    });
    fireEvent.click(screen.getByLabelText('Add folder to workspace'));

    // The code is mapped to the sentence that names the flag; the server's own
    // wording — which names no flag — is not what the user reads.
    expect(await screen.findByText(FEATURE_DISABLED_MESSAGE)).toBeTruthy();
    expect(screen.queryByText(/not enabled for this tenant/)).toBeNull();
  });

  it('says why the chat toolbar asked for a dialog the flag will not open (AC 1, AC 3)', async () => {
    mockWorkspaceGitFlag = false;
    const reactory = makeReactory(workspaceWithFolders());

    // The toolbar's "New workspace" entry is outside the explorer, so it can
    // still be pressed. The dialog does not open; the mapped sentence says why.
    renderSidebar(reactory, { createWorkspaceOpen: true });

    const alert = await screen.findByTestId('action-error');
    expect(alert.textContent).toContain(FEATURE_DISABLED_MESSAGE);
    expect(screen.queryByLabelText('Workspace name')).toBeNull();
  });

  it('maps FEATURE_DISABLED on the remove-folder path as well (AC 3)', async () => {
    const server = workspaceWithFolders();
    server.mutationFailures.ReactoryRemoveWorkspaceFolder = {
      code: 'FEATURE_DISABLED',
      message: 'The workspace and git feature is not enabled for this tenant',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory, { activeWorkspace: WS, activeWorkspaceName: 'demo' });
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    fireEvent.contextMenu(screen.getByText('alpha'));
    fireEvent.click(screen.getByText('Remove from workspace'));

    const alert = await screen.findByTestId('action-error');
    expect(alert.textContent).toContain(FEATURE_DISABLED_MESSAGE);
    // The folder is still there: the write was refused, nothing was torn down.
    expect(renderedNames()).toEqual(['alpha']);
  });
});

describe('workspaceErrorMessage', () => {
  it('maps FEATURE_DISABLED to a sentence naming the flag, and keeps every other refusal as the server wrote it', () => {
    expect(WORKSPACE_ERROR_CODES).toContain('FEATURE_DISABLED');
    expect(FEATURE_DISABLED_MESSAGE).toContain('core.WorkspaceGit@1.0.0');

    expect(
      workspaceErrorMessage(
        'FEATURE_DISABLED',
        'The workspace and git feature is not enabled for this tenant',
      ),
    ).toBe(FEATURE_DISABLED_MESSAGE);
    // Lower case / padded codes are the same code.
    expect(workspaceErrorMessage('  feature_disabled ', 'raw')).toBe(FEATURE_DISABLED_MESSAGE);

    // The codes the picker and the label rename add copy for, so a batch says
    // the same thing whichever folder was refused.
    expect(workspaceErrorMessage('FOLDER_EXISTS', 'raw')).toBe(FOLDER_EXISTS_MESSAGE);
    expect(workspaceErrorMessage('FOLDER_MISSING', 'raw')).toBe(FOLDER_MISSING_MESSAGE);
    expect(workspaceErrorMessage('INVALID_PATH', 'raw')).toBe(INVALID_PATH_MESSAGE);
    expect(WORKSPACE_ERROR_CODES).toEqual(
      expect.arrayContaining([
        'FEATURE_DISABLED',
        'FOLDER_EXISTS',
        'FOLDER_MISSING',
        'INVALID_PATH',
      ]),
    );

    // A code with no copy of its own keeps the server's own sentence (F1).
    expect(workspaceErrorMessage('WORKSPACE_NOT_FOUND', 'No workspace at /ws/x')).toBe(
      'No workspace at /ws/x',
    );
    expect(workspaceErrorMessage(null, 'fallback')).toBe('fallback');
  });
});