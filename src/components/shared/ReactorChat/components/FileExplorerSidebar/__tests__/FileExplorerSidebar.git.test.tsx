import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import FileExplorerSidebar from '../FileExplorerSidebar';
import FolderGitBadge, {
  gitBadgeState,
  gitBadgeTooltip,
  gitBadgeBranchLabel,
  GIT_BADGE_COLORS,
} from '../parts/FolderGitBadge';
import {
  GIT_ERROR_MESSAGES,
  GIT_ERROR_CODES,
  gitErrorMessage,
} from '../parts/GitOperationFeedback';
import { FEATURE_DISABLED_MESSAGE } from '../parts/workspaceErrors';
import {
  FakeWorkspaceServer,
  makeReactory,
  mutationsOf,
  il8n,
  operationName,
} from './workspaceTestHarness';

/**
 * WP-10 — the client git UI on top of the WP-09 explorer.
 *
 * Acceptance criteria 1-7 of the ticket:
 *   1 a repository folder shows the branch chip and a cleanliness dot, and the
 *     tooltip repeats it in words with the ahead/behind counts,
 *   2 a folder that is not a repository shows nothing,
 *   3 expanding a directory that holds two repositories badges both (Q1),
 *   4 pull / push / new branch / delete branch (local and remote) call the
 *     WP-07 mutations and the badge follows the answer,
 *   5 each of the eleven error codes renders its own message,
 *   6 a running operation shows progress on its row and blocks a second action,
 *   7 AUTH_FAILED offers the "Configure git token…" path.
 */

jest.mock('../../../hooks/useDesktopEnvironment', () => ({
  __esModule: true,
  default: () => ({ isDesktop: false }),
}));

jest.mock('@reactory/client-core/components/shared/File', () => ({
  __esModule: true,
  default: () => null,
}));

// WP-11 — `core.WorkspaceGit@1.0.0`, the tenant flag the git surface sits
// behind. Mocked the way EngineDispatchedForm.test.tsx does it: no
// ApolloProvider is needed and each test says whether the flag is on.
let mockWorkspaceGitFlag = true;

jest.mock(
  '@reactory/client-core/components/reactory/form-engine/hooks/useReactoryFeatureFlag',
  () => ({
    useReactoryFeatureFlag: () => ({
      value: mockWorkspaceGitFlag,
      loading: false,
      error: null,
    }),
  }),
);

beforeEach(() => {
  mockWorkspaceGitFlag = true;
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
      activeWorkspace={WS}
      activeWorkspaceName="demo"
      {...props}
    />,
  );

/** Open the row menu of a folder and click one of its git items. */
const chooseGitAction = async (folderName: string, item: string) => {
  fireEvent.contextMenu(screen.getByText(folderName));
  fireEvent.click(await screen.findByTestId(`menu-git-${item}`));
};

const badgeStates = () =>
  screen.queryAllByTestId('folder-git-badge').map((node) => node.getAttribute('data-git-state'));

describe('FolderGitBadge — the visual queue', () => {
  it('draws green for clean, amber for dirty, blue for ahead or behind and red for a failure', () => {
    expect(GIT_BADGE_COLORS.clean).toBe('#2e7d32');
    expect(GIT_BADGE_COLORS.dirty).toBe('#f9a825');
    expect(GIT_BADGE_COLORS['ahead-behind']).toBe('#1565c0');
    expect(GIT_BADGE_COLORS.error).toBe('#c62828');

    const base = { isGitRepo: true, branch: 'main', head: 'abc1234' };
    expect(gitBadgeState({ ...base, dirty: false, ahead: 0, behind: 0 })).toBe('clean');
    expect(gitBadgeState({ ...base, dirty: true })).toBe('dirty');
    expect(gitBadgeState({ ...base, ahead: 2 })).toBe('ahead-behind');
    expect(gitBadgeState({ ...base, behind: 1 })).toBe('ahead-behind');
    // A dirty tree outranks the counts; a failure outranks both — conflict lands here.
    expect(gitBadgeState({ ...base, dirty: true, ahead: 2 })).toBe('dirty');
    expect(gitBadgeState({ ...base, dirty: true }, true)).toBe('error');
  });

  it('has no state — and renders nothing — for a folder that is not a repository', () => {
    expect(gitBadgeState(null)).toBeNull();
    expect(gitBadgeState({ isGitRepo: false })).toBeNull();
    expect(gitBadgeTooltip(null, il8n)).toBe('');

    const { container } = render(
      <FolderGitBadge
        git={null}
        il8n={il8n}
        Material={makeReactory(new FakeWorkspaceServer()).getComponents<any>(['material-ui.Material']).Material}
      />,
    );
    expect(container.textContent).toBe('');
    expect(screen.queryByTestId('folder-git-badge')).toBeNull();
  });

  it('shows the short sha instead of a branch when HEAD is detached', () => {
    const detached = {
      isGitRepo: true,
      branch: null,
      detached: true,
      head: 'deadbeefcafe',
      dirty: false,
      ahead: 0,
      behind: 0,
    };
    expect(gitBadgeBranchLabel(detached)).toBe('deadbee');
    expect(gitBadgeTooltip(detached, il8n)).toContain('detached HEAD');
    expect(gitBadgeTooltip(detached, il8n)).toContain('deadbee');
  });
});

describe('FileExplorerSidebar — git badges (AC 1, 2)', () => {
  it('shows the branch chip and a cleanliness dot for a repository folder, and no badge for a plain one', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addFolder('/projects/clean')
      .addFolder('/projects/plain')
      .addWorkspace(WS, {
        folders: ['/projects/alpha', '/projects/clean', '/projects/plain'],
        git: {
          '/projects/alpha': {
            branch: 'release/2.1',
            dirty: true,
            ahead: 2,
            behind: 3,
            changedCount: 4,
            remotes: [{ name: 'origin', webUrl: 'https://github.com/acme/alpha' }],
          },
          '/projects/clean': { branch: 'main', dirty: false, ahead: 0, behind: 0 },
        },
      });

    renderSidebar(makeReactory(server));

    await waitFor(() =>
      expect(renderedNames()).toEqual(['alpha', 'clean', 'plain']),
    );

    // AC 2 — a folder that is not a repository has no badge at all.
    expect(screen.getAllByTestId('folder-git-badge')).toHaveLength(2);
    expect(badgeStates()).toEqual(['dirty', 'clean']);

    // AC 1 — the chip names the branch, the tooltip repeats it in words and
    // spells out how far ahead and behind the branch is.
    const chip = screen.getAllByTestId('folder-git-branch')[0];
    expect(chip.textContent).toContain('release/2.1');

    const badge = screen.getAllByTestId('folder-git-badge')[0];
    const tooltip = badge.getAttribute('aria-label') ?? badge.getAttribute('title') ?? '';
    expect(tooltip).toContain('release/2.1');
    expect(tooltip).toContain('dirty');
    expect(tooltip).toContain('ahead 2');
    expect(tooltip).toContain('behind 3');

    // The dot is on the row, coloured by state.
    expect(screen.getAllByTestId('folder-git-dot')[0].getAttribute('data-git-state')).toBe('dirty');
  });

  it('turns the dot blue when the branch is only ahead or behind', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', dirty: false, ahead: 2, behind: 0 } },
      });

    renderSidebar(makeReactory(server));

    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));
    const badge = screen.getByTestId('folder-git-badge');
    expect(badge.getAttribute('aria-label')).toContain('ahead 2');
    expect(badge.getAttribute('aria-label')).toContain('behind 0');
  });
});

describe('FileExplorerSidebar — nested repository badges (AC 3, Q1)', () => {
  it('badges each repository child of an expanded plain directory, through ReactoryWorkspaceGitInfo', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/dir')
      .addFolder('/projects/dir/a-repo')
      .addFolder('/projects/dir/b-repo')
      .addFolder('/projects/dir/plain-sub')
      .addWorkspace(WS, { folders: ['/projects/dir'] })
      .addRepo('/projects/dir/a-repo', { branch: 'main', dirty: true, changedCount: 2 })
      .addRepo('/projects/dir/b-repo', { branch: 'feature/x', ahead: 3 });
    const reactory = makeReactory(server);

    renderSidebar(reactory);

    await waitFor(() => expect(renderedNames()).toEqual(['dir']));
    // The plain directory the workspace lists is not itself a repository.
    expect(screen.queryAllByTestId('folder-git-badge')).toHaveLength(0);

    fireEvent.click(screen.getByText('dir'));

    await waitFor(() =>
      expect(renderedNames()).toEqual(['dir', 'a-repo', 'b-repo', 'plain-sub']),
    );
    await waitFor(() => expect(badgeStates()).toEqual(['dirty', 'ahead-behind']));

    // Each child was resolved through the nested read (Q1), by path.
    const askedPaths = (reactory as any).graphqlQuery.mock.calls
      .filter(([document]: any[]) => operationName(document) === 'ReactoryWorkspaceGitInfo')
      .map(([, variables]: any[]) => variables.path);
    expect(askedPaths).toEqual(
      expect.arrayContaining(['/projects/dir/a-repo', '/projects/dir/b-repo', '/projects/dir/plain-sub']),
    );
    expect(askedPaths.every((path: string) => path.startsWith('/projects/dir/'))).toBe(true);

    const chips = screen.getAllByTestId('folder-git-branch').map((node) => node.textContent);
    expect(chips[0]).toContain('main');
    expect(chips[1]).toContain('feature/x');
  });
});

describe('FileExplorerSidebar — git operations (AC 4)', () => {
  it('pulls from the folder menu and updates the badge from the answer', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', behind: 2 } },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory);

    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'pull');

    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')).toHaveLength(1));
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      remote: null,
      branch: null,
      rebase: false,
      credentialRef: null,
    });

    // The answer is the repository after the pull: behind is 0, so the dot is
    // clean and the snackbar says what happened.
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));
    expect(screen.getByTestId('git-operation-feedback').textContent).toContain(
      'Pulled from the remote.',
    );
  });

  it('pushes from the folder menu and updates the badge from the answer', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', ahead: 2 } },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory);

    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'push');

    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPush')).toHaveLength(1));
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPush')[0]).toMatchObject({
      workspace: WS,
      folder: '/projects/alpha',
      setUpstream: false,
    });

    await waitFor(() => expect(badgeStates()).toEqual(['clean']));
    expect(screen.getByTestId('git-operation-feedback').textContent).toContain(
      'Pushed to the remote.',
    );
  });

  it('never sends a credential, only the wallet key bound to the remote host', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: {
          '/projects/alpha': {
            branch: 'main',
            ahead: 1,
            remotes: [{ name: 'origin', webUrl: 'https://github.com/acme/alpha' }],
          },
        },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'push');
    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPush')).toHaveLength(1));

    // No token in any variable the explorer sent: the mutation has no such
    // field, and the wallet key is only ever a reference.
    const sent = mutationsOf(reactory, 'ReactoryWorkspaceGitPush')[0];
    expect(Object.keys(sent)).not.toContain('token');
    expect(Object.keys(sent)).not.toContain('password');
    expect(sent.credentialRef).toBeNull();
  });

  it('opens the branch dialog from the menu and creates a branch with checkout (AC 4)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main' } },
      });
    server.branches['/projects/alpha'] = {
      current: 'main',
      local: [{ name: 'main' }, { name: 'dev' }],
      remote: [{ name: 'main', remote: 'origin' }],
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));

    await chooseGitAction('alpha', 'new-branch');

    // The list is read for the folder the action came from.
    await waitFor(() => expect(screen.getByTestId('branch-local-list')).toBeTruthy());
    expect(screen.getByTestId('branch-row-main').getAttribute('data-current')).toBe('true');
    expect(screen.getByTestId('branch-row-remote-origin-main')).toBeTruthy();

    fireEvent.change(screen.getByLabelText('New branch name'), {
      target: { value: 'feature/wp-10' },
    });
    fireEvent.click(screen.getByTestId('branch-create'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitCreateBranch')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitCreateBranch')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      name: 'feature/wp-10',
      checkout: true,
      startPoint: null,
    });

    // The badge follows the repository the operation answered with.
    await waitFor(() =>
      expect(screen.getAllByTestId('folder-git-branch')[0].textContent).toContain('feature/wp-10'),
    );
  });

  it('checks out a local branch from the dialog (AC 4)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main' } },
      });
    server.branches['/projects/alpha'] = {
      current: 'main',
      local: [{ name: 'main' }, { name: 'dev' }],
      remote: [],
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));

    await chooseGitAction('alpha', 'delete-branch');
    await waitFor(() => expect(screen.getByTestId('branch-row-dev')).toBeTruthy());

    fireEvent.click(screen.getByTestId('branch-checkout-dev'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitCheckout')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitCheckout')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      name: 'dev',
    });

    await waitFor(() =>
      expect(screen.getAllByTestId('folder-git-branch')[0].textContent).toContain('dev'),
    );
  });

  it('deletes a local branch, mapping the force box onto -d and -D (AC 4)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main' } },
      });
    server.branches['/projects/alpha'] = {
      current: 'main',
      local: [{ name: 'main' }, { name: 'dev' }, { name: 'release' }],
      remote: [],
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));

    await chooseGitAction('alpha', 'delete-branch');
    await waitFor(() => expect(screen.getByTestId('branch-row-dev')).toBeTruthy());

    // ── -d: no force ────────────────────────────────────────────────────────
    fireEvent.click(screen.getByTestId('branch-delete-dev'));
    const confirm = await screen.findByTestId('branch-confirm-text');
    expect(confirm.textContent).toMatch(/not merged/i);
    expect(confirm.textContent).toMatch(/force/i);

    fireEvent.click(screen.getByTestId('branch-confirm-delete'));
    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitDeleteBranch')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitDeleteBranch')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      name: 'dev',
      remote: null,
      deleteRemote: false,
      force: false,
      credentialRef: null,
    });

    // ── -D: force, for the branch that is not merged ───────────────────────
    await waitFor(() => expect(screen.queryByTestId('branch-row-dev')).toBeNull());
    fireEvent.click(screen.getByTestId('branch-delete-release'));
    fireEvent.click(
      await screen.findByLabelText('Force delete (-D) — discards commits that are not merged'),
    );
    fireEvent.click(screen.getByTestId('branch-confirm-delete'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitDeleteBranch')).toHaveLength(2),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitDeleteBranch')[1]).toMatchObject({
      name: 'release',
      deleteRemote: false,
      force: true,
    });
  });

  it('deletes a remote branch after a confirmation that explains the remote side (AC 4)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main' } },
      });
    server.branches['/projects/alpha'] = {
      current: 'main',
      local: [{ name: 'main' }],
      remote: [
        { name: 'main', remote: 'origin' },
        { name: 'old-feature', remote: 'origin' },
      ],
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));

    await chooseGitAction('alpha', 'delete-branch');
    await waitFor(() => expect(screen.getByTestId('branch-row-remote-origin-old-feature')).toBeTruthy());

    fireEvent.click(screen.getByTestId('branch-delete-remote-origin-old-feature'));

    const confirm = await screen.findByTestId('branch-confirm-text');
    expect(confirm.textContent).toMatch(/remote/i);
    expect(confirm.textContent).toMatch(/local branch of the same name/i);

    fireEvent.click(screen.getByTestId('branch-confirm-delete'));

    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitDeleteBranch')).toHaveLength(1),
    );
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitDeleteBranch')[0]).toEqual({
      workspace: WS,
      folder: '/projects/alpha',
      name: 'old-feature',
      remote: 'origin',
      deleteRemote: true,
      force: false,
      credentialRef: null,
    });
  });
});

describe('git error codes (AC 5)', () => {
  const REQUIRED_CODES = [
    'NOT_A_GIT_REPO',
    'DIRTY_WORKING_TREE',
    'BRANCH_EXISTS',
    'BRANCH_NOT_FOUND',
    'INVALID_BRANCH_NAME',
    'NON_FAST_FORWARD',
    'CONFLICT',
    'OPERATION_IN_PROGRESS',
    'AUTH_FAILED',
    'REMOTE_UNREACHABLE',
    'GIT_UNAVAILABLE',
  ];

  it('maps each of the eleven codes to its own message', () => {
    expect(GIT_ERROR_CODES).toEqual(expect.arrayContaining(REQUIRED_CODES));

    const messages = REQUIRED_CODES.map((code) => gitErrorMessage(code, il8n));
    messages.forEach((mapped, index) => {
      expect(mapped.code).toBe(REQUIRED_CODES[index]);
      expect(mapped.message.length).toBeGreaterThan(10);
    });

    // Every code reads differently — no fallback masquerading as a message.
    expect(new Set(messages.map((mapped) => mapped.message)).size).toBe(REQUIRED_CODES.length);

    // CONFLICT says a human must resolve it and does not claim to fix it.
    const conflict = gitErrorMessage('CONFLICT', il8n);
    expect(conflict.message).toMatch(/resolve/i);
    expect(conflict.message).toMatch(/VS Code|terminal/i);
    expect(conflict.message).toMatch(/does not resolve conflicts/i);
    expect(conflict.needsToken).toBe(false);

    expect(gitErrorMessage('AUTH_FAILED', il8n).needsToken).toBe(true);
    expect(gitErrorMessage('SOMETHING_NEW', il8n).code).toBe('GIT_OPERATION_FAILED');
  });

  it.each(REQUIRED_CODES)('renders the %s message on the row and in the snackbar', async (code) => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', ahead: 1 } },
      });
    // The server's own sentence must never reach the screen.
    server.mutationFailures['ReactoryWorkspaceGitPull'] = {
      code,
      message: 'RAW-GIT-OUTPUT-should-not-be-rendered',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'pull');

    const feedback = await screen.findByTestId('git-operation-feedback');
    expect(feedback.getAttribute('data-code')).toBe(code);
    expect(feedback.textContent).toContain(GIT_ERROR_MESSAGES[code]);
    expect(feedback.textContent).not.toContain('RAW-GIT-OUTPUT');

    // The row turns red — conflict and failure share the colour.
    await waitFor(() => expect(badgeStates()).toEqual(['error']));

    // AC 7 — only AUTH_FAILED offers the token path.
    const tokenButton = screen.queryByTestId('git-configure-token');
    if (code === 'AUTH_FAILED') {
      expect(tokenButton).toBeTruthy();
    } else {
      expect(tokenButton).toBeNull();
    }

    cleanup();
  });
});

describe('FileExplorerSidebar — a running operation (AC 6)', () => {
  it('shows progress on the row and refuses a second action on the same row', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', behind: 1 } },
      });
    const reactory = makeReactory(server);

    const release: Array<() => void> = [];
    const send = (reactory as any).graphqlMutation;
    (reactory as any).graphqlMutation = jest.fn(async (document: any, variables: any) => {
      if (operationName(document) === 'ReactoryWorkspaceGitPull') {
        await new Promise<void>((resolve) => release.push(resolve));
      }
      return send(document, variables);
    });

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'pull');

    // Progress on the row while the operation runs.
    const progress = await screen.findByTestId('git-row-progress');
    expect(progress.textContent).toContain('Pulling…');

    // The row's git items are disabled while it works …
    fireEvent.contextMenu(screen.getByText('alpha'));
    const pullItem = await screen.findByTestId('menu-git-pull');
    expect(pullItem.hasAttribute('disabled')).toBe(true);
    fireEvent.click(pullItem);

    // … and a second action on the same row sends nothing: the only call is
    // the one still in flight.
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')).toHaveLength(1);

    await act(async () => {
      release.forEach((resolve) => resolve());
    });

    await waitFor(() => expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')).toHaveLength(1));
    await waitFor(() => expect(screen.queryByTestId('git-row-progress')).toBeNull());
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));
  });
});

describe('FileExplorerSidebar — AUTH_FAILED and the token path (AC 7)', () => {
  it('opens the git configuration dialog from the failure, never asking for a credential inline', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', behind: 1 } },
      });
    server.mutationFailures['ReactoryWorkspaceGitPull'] = {
      code: 'AUTH_FAILED',
      message: 'the remote wants a credential',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'pull');

    const tokenButton = await screen.findByTestId('git-configure-token');
    expect(tokenButton.textContent).toContain('Configure git token');
    // Nothing in the explorer asks the user to type a credential.
    expect(document.querySelector('input[type="password"]')).toBeNull();

    fireEvent.click(tokenButton);

    await waitFor(() => expect(screen.getByTestId('git-config-dialog')).toBeTruthy());
  });

  it('offers the token path from the branch dialog as well', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main' } },
      });
    server.branches['/projects/alpha'] = {
      current: 'main',
      local: [{ name: 'main' }, { name: 'dev' }],
      remote: [],
    };
    server.mutationFailures['ReactoryWorkspaceGitCheckout'] = {
      code: 'AUTH_FAILED',
      message: 'the remote wants a credential',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));
    await chooseGitAction('alpha', 'delete-branch');
    await waitFor(() => expect(screen.getByTestId('branch-row-dev')).toBeTruthy());

    fireEvent.click(screen.getByTestId('branch-checkout-dev'));

    const error = await screen.findByTestId('branch-error');
    expect(error.getAttribute('data-code')).toBe('AUTH_FAILED');
    expect(error.textContent).toContain(GIT_ERROR_MESSAGES.AUTH_FAILED);

    fireEvent.click(screen.getByTestId('branch-configure-token'));
    await waitFor(() => expect(screen.getByTestId('git-config-dialog')).toBeTruthy());
  });
});

describe('FileExplorerSidebar — the core.WorkspaceGit@1.0.0 gate on the git surface (WP-11)', () => {
  it('maps FEATURE_DISABLED in the shared error-code table instead of treating it as unknown (AC 3, AC 4)', () => {
    expect(GIT_ERROR_CODES).toContain('FEATURE_DISABLED');

    const mapped = gitErrorMessage('FEATURE_DISABLED', il8n);
    expect(mapped.code).toBe('FEATURE_DISABLED');
    expect(mapped.message).toBe(FEATURE_DISABLED_MESSAGE);
    expect(mapped.message).toContain('core.WorkspaceGit@1.0.0');
    // Not a credential problem: the token path is not the fix.
    expect(mapped.needsToken).toBe(false);
  });

  it('shows the mapped sentence in the snackbar when the server refuses a git call with FEATURE_DISABLED (AC 3)', async () => {
    // The stale-tab case: the UI was opened with the flag on and the flag was
    // switched off behind it. The server refuses; the code must read as a
    // sentence, not as a code.
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', ahead: 1 } },
      });
    server.mutationFailures['ReactoryWorkspaceGitPull'] = {
      code: 'FEATURE_DISABLED',
      message: 'The workspace and git feature is not enabled for this tenant',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    await chooseGitAction('alpha', 'pull');

    const feedback = await screen.findByTestId('git-operation-feedback');
    expect(feedback.getAttribute('data-code')).toBe('FEATURE_DISABLED');
    expect(feedback.textContent).toContain(FEATURE_DISABLED_MESSAGE);
    expect(feedback.textContent).not.toContain('not enabled for this tenant');
  });

  it('offers no git item at all while the flag is off, even for a folder the payload calls a repository (AC 1)', async () => {
    mockWorkspaceGitFlag = false;
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', dirty: true } },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(renderedNames()).toEqual(['alpha']));

    fireEvent.contextMenu(screen.getByText('alpha'));

    // No pull / push / branch / token entry — and so no way to reach the
    // git configuration dialog or a mutation the server would refuse.
    expect(screen.queryByTestId('menu-git-pull')).toBeNull();
    expect(screen.queryByTestId('menu-git-push')).toBeNull();
    expect(screen.queryByTestId('menu-git-new-branch')).toBeNull();
    expect(screen.queryByTestId('menu-git-delete-branch')).toBeNull();
    expect(screen.queryByTestId('menu-git-configure-token')).toBeNull();
    // The row's own actions button is gone with it: there is nothing to open.
    expect(screen.queryByLabelText('Folder actions alpha')).toBeNull();

    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')).toHaveLength(0);
    expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPush')).toHaveLength(0);
  });

  it('keeps the git surface while the flag is on (AC 2)', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder('/projects/alpha')
      .addWorkspace(WS, {
        folders: ['/projects/alpha'],
        git: { '/projects/alpha': { branch: 'main', ahead: 1 } },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    fireEvent.contextMenu(screen.getByText('alpha'));
    expect(await screen.findByTestId('menu-git-pull')).toBeTruthy();
    expect(screen.getByTestId('menu-git-configure-token')).toBeTruthy();
  });
});