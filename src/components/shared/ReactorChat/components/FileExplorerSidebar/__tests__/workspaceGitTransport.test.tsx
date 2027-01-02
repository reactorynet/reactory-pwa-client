import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import FileExplorerSidebar from '../FileExplorerSidebar';
import {
  GIT_ERROR_MESSAGES,
  gitErrorMessage,
} from '../parts/GitOperationFeedback';
import { gitRemoteLabel, gitRemoteTransport } from '../parts/remoteTransport';
import { gitBranches, gitPull, gitPush } from '../graphql/workspaceGit';
import {
  FakeWorkspaceServer,
  makeReactory,
  il8n,
  mutationsOf,
} from './workspaceTestHarness';

/**
 * REACTORY-302016408/20270101/2552218304 — a Pull that cannot reach the server
 * said "git is not available on this host", and an ssh remote on a hosted
 * server sent the user to configure a token that cannot help.
 *
 * The five things this suite pins:
 *
 *  1. a thrown request is `REQUEST_FAILED` — the server could not be reached —
 *     and **never** `GIT_UNAVAILABLE`, which is the server's answer for a host
 *     with no git binary or a repository git cannot read;
 *  2. a genuine `GIT_UNAVAILABLE` from the server still reads as it did;
 *  3. `REMOTE_TRANSPORT_UNSUPPORTED` tells the user the remote is ssh and that
 *     https + a wallet token is what this server supports;
 *  4. Pull / Push are disabled for an ssh remote **only** when the server says
 *     `sshAllowed === false` — a desktop install answers `true` and the action
 *     stays enabled; and the protocol is on the remote label either way;
 *  5. `NO_RESPONSE` has a sentence of its own.
 */

jest.mock('../../../hooks/useDesktopEnvironment', () => ({
  __esModule: true,
  default: () => ({ isDesktop: false }),
}));

jest.mock('@reactory/client-core/components/shared/File', () => ({
  __esModule: true,
  default: () => null,
}));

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

afterEach(() => {
  cleanup();
});

const WS = '/ws/demo.code-workspace';
const FOLDER = '/projects/alpha';

const renderSidebar = (reactory: Reactory.Client.ReactorySDK) =>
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
    />,
  );

const openRowMenu = async (folderName = 'alpha') => {
  fireEvent.contextMenu(screen.getByText(folderName));
  return screen.findByTestId('menu-git-pull');
};

const badgeStates = () =>
  screen.queryAllByTestId('folder-git-badge').map((node) => node.getAttribute('data-git-state'));

/** A repository with one ssh remote, as the server reports it. */
const sshServer = (sshAllowed?: boolean) => {
  const server = new FakeWorkspaceServer()
    .addFolder(FOLDER)
    .addWorkspace(WS, {
      folders: [FOLDER],
      git: {
        [FOLDER]: {
          branch: 'main',
          behind: 1,
          remotes: [
            { name: 'origin', webUrl: 'https://github.com/reactorynet/alpha', protocol: 'ssh' },
          ],
          ...(sshAllowed === undefined ? {} : { sshAllowed }),
        },
      },
    });
  return server;
};

describe('git transport failures are not git failures (AC 1, AC 5)', () => {
  it('maps a thrown Pull to REQUEST_FAILED and never to GIT_UNAVAILABLE', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder(FOLDER)
      .addWorkspace(WS, { folders: [FOLDER], git: { [FOLDER]: { branch: 'main', behind: 1 } } });
    server.throwsOn.ReactoryWorkspaceGitPull = 'Failed to fetch';

    const outcome = await gitPull(makeReactory(server), { workspace: WS, folder: FOLDER });

    expect(outcome.ok).toBe(false);
    expect(outcome.error.code).toBe('REQUEST_FAILED');
    expect(outcome.error.code).not.toBe('GIT_UNAVAILABLE');
    // The raw transport message stays on the error for logging; it never
    // reaches the screen (see the sidebar test below).
    expect(outcome.error.message).toContain('Failed to fetch');
  });

  it('maps a thrown Push and a thrown branch list to REQUEST_FAILED', async () => {
    const server = new FakeWorkspaceServer().addFolder(FOLDER);
    server.throwsOn.ReactoryWorkspaceGitPush = 'socket hang up';
    server.throwsOn.ReactoryWorkspaceGitBranches = 'The operation was aborted';

    const reactory = makeReactory(server);
    const push = await gitPush(reactory, { workspace: WS, folder: FOLDER });
    const branches = await gitBranches(reactory, WS, FOLDER);

    expect(push.ok).toBe(false);
    expect(push.error.code).toBe('REQUEST_FAILED');
    expect(branches.ok).toBe(false);
    expect(branches.error.code).toBe('REQUEST_FAILED');
  });

  it('gives REQUEST_FAILED, NO_RESPONSE and GIT_UNAVAILABLE a sentence each', () => {
    const requestFailed = gitErrorMessage('REQUEST_FAILED', il8n);
    const noResponse = gitErrorMessage('NO_RESPONSE', il8n);
    const unavailable = gitErrorMessage('GIT_UNAVAILABLE', il8n);

    expect(requestFailed.message).toBe(
      'The server could not be reached — the git operation was not performed.',
    );
    expect(noResponse.message).toBe('The server did not answer the git request.');
    // AC 2 — a real GIT_UNAVAILABLE still reads as it always did.
    expect(unavailable.message).toBe(GIT_ERROR_MESSAGES.GIT_UNAVAILABLE);
    expect(unavailable.message).toContain('git is not available on this host');

    // None of the three reads as another, and none falls back to the generic
    // "refused" sentence.
    expect(new Set([requestFailed.message, noResponse.message, unavailable.message]).size).toBe(3);
    expect(requestFailed.code).toBe('REQUEST_FAILED');
    expect(noResponse.code).toBe('NO_RESPONSE');
    expect(unavailable.code).toBe('GIT_UNAVAILABLE');
    // A transport failure is not a credential problem: no token path.
    expect(requestFailed.needsToken).toBe(false);
  });

  it('shows the REQUEST_FAILED sentence in the snackbar when the Pull throws', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder(FOLDER)
      .addWorkspace(WS, { folders: [FOLDER], git: { [FOLDER]: { branch: 'main', behind: 1 } } });
    server.throwsOn.ReactoryWorkspaceGitPull = 'TypeError: Failed to fetch';
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    fireEvent.click(await openRowMenu());

    const feedback = await screen.findByTestId('git-operation-feedback');
    expect(feedback.getAttribute('data-code')).toBe('REQUEST_FAILED');
    expect(feedback.textContent).toContain(
      'The server could not be reached — the git operation was not performed.',
    );
    // The sentence the bug reported must not appear anywhere on the row.
    expect(feedback.textContent).not.toContain('git is not available on this host');
    expect(feedback.textContent).not.toContain('Failed to fetch');
    // The row still shows that it failed.
    await waitFor(() => expect(badgeStates()).toEqual(['error']));
  });

  it('shows the REQUEST_FAILED sentence when the branch list cannot be read', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder(FOLDER)
      .addWorkspace(WS, { folders: [FOLDER], git: { [FOLDER]: { branch: 'main' } } });
    server.throwsOn.ReactoryWorkspaceGitBranches = 'TypeError: Failed to fetch';
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['clean']));

    await openRowMenu();
    fireEvent.click(await screen.findByTestId('menu-git-new-branch'));

    const alert = await screen.findByTestId('branch-load-error');
    expect(alert.textContent).toContain(
      'The server could not be reached — the git operation was not performed.',
    );
    expect(alert.textContent).not.toContain('git is not available on this host');
  });

  it('shows the NO_RESPONSE sentence when the server answers the mutation with nothing', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder(FOLDER)
      .addWorkspace(WS, { folders: [FOLDER], git: { [FOLDER]: { branch: 'main', behind: 1 } } });
    const reactory = makeReactory(server);
    // The mutation resolves with an empty payload — no field at all.
    (reactory.graphqlMutation as jest.Mock).mockResolvedValueOnce({ data: {} });

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    fireEvent.click(await openRowMenu());

    const feedback = await screen.findByTestId('git-operation-feedback');
    expect(feedback.getAttribute('data-code')).toBe('NO_RESPONSE');
    expect(feedback.textContent).toContain('The server did not answer the git request.');
    expect(feedback.textContent).not.toContain('git is not available on this host');
  });

  it('keeps the GIT_UNAVAILABLE sentence when the server itself reports it', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder(FOLDER)
      .addWorkspace(WS, { folders: [FOLDER], git: { [FOLDER]: { branch: 'main', behind: 1 } } });
    server.mutationFailures.ReactoryWorkspaceGitPull = {
      code: 'GIT_UNAVAILABLE',
      message: 'git could not read the repository holding /projects/alpha',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    fireEvent.click(await openRowMenu());

    const feedback = await screen.findByTestId('git-operation-feedback');
    expect(feedback.getAttribute('data-code')).toBe('GIT_UNAVAILABLE');
    expect(feedback.textContent).toContain('git is not available on this host');
  });
});

describe('the ssh remote (AC 3, AC 4)', () => {
  it('maps REMOTE_TRANSPORT_UNSUPPORTED to an ssh + https sentence', () => {
    const mapped = gitErrorMessage('REMOTE_TRANSPORT_UNSUPPORTED', il8n);

    expect(mapped.code).toBe('REMOTE_TRANSPORT_UNSUPPORTED');
    expect(mapped.message).toMatch(/ssh/i);
    expect(mapped.message).toMatch(/https/i);
    expect(mapped.message).toMatch(/token/i);
    // Not AUTH_FAILED: nothing was connected to, so no credential was refused
    // and the token path is not the fix.
    expect(mapped.needsToken).toBe(false);
    expect(mapped.message).not.toBe(GIT_ERROR_MESSAGES.AUTH_FAILED);
  });

  it('shows the ssh sentence when the server refuses a Pull with REMOTE_TRANSPORT_UNSUPPORTED', async () => {
    // The item is offered here (the payload answered no sshAllowed, so the
    // remote is treated as usable) and the server refuses the Pull itself: the
    // code the ticket reports is still answered with its own sentence.
    const server = sshServer(undefined);
    server.mutationFailures.ReactoryWorkspaceGitPull = {
      code: 'REMOTE_TRANSPORT_UNSUPPORTED',
      message: 'This server supports https token remotes only — a remote that needs ssh cannot be used',
    };
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    fireEvent.click(await openRowMenu());

    const feedback = await screen.findByTestId('git-operation-feedback');
    expect(feedback.getAttribute('data-code')).toBe('REMOTE_TRANSPORT_UNSUPPORTED');
    expect(feedback.textContent).toContain(GIT_ERROR_MESSAGES.REMOTE_TRANSPORT_UNSUPPORTED);
    expect(screen.queryByTestId('git-configure-token')).toBeNull();
  });

  it('decides on sshAllowed, not on protocol alone', () => {
    const git = (sshAllowed?: boolean, protocol: string | null = 'ssh') =>
      ({
        isGitRepo: true,
        remotes: [{ name: 'origin', webUrl: 'https://github.com/acme/alpha', protocol }],
        ...(sshAllowed === undefined ? {} : { sshAllowed }),
      }) as any;

    // Hosted server: ssh is refused at the transport layer, so the action is off.
    expect(gitRemoteTransport(git(false)).blocked).toBe(true);
    // Desktop install: ssh is the user's own credential — the action stays on.
    expect(gitRemoteTransport(git(true)).blocked).toBe(false);
    // A server that does not send sshAllowed yet: never disabled on protocol alone.
    expect(gitRemoteTransport(git(undefined)).blocked).toBe(false);
    expect(gitRemoteTransport(git(undefined)).sshAllowed).toBeNull();
    // An https remote is usable whatever the deployment says about ssh.
    expect(gitRemoteTransport(git(false, 'https')).blocked).toBe(false);
    expect(gitRemoteTransport(git(false, 'https')).protocol).toBe('https');
    // No remote at all is not a transport problem.
    expect(gitRemoteTransport({ isGitRepo: true } as any).blocked).toBe(false);
  });

  it('labels the remote with its protocol', () => {
    const withProtocol = {
      isGitRepo: true,
      sshAllowed: true,
      remotes: [{ name: 'origin', protocol: 'ssh' }],
    } as any;

    expect(gitRemoteLabel(withProtocol, il8n)).toBe('origin · ssh');
    expect(gitRemoteLabel({ isGitRepo: true } as any, il8n)).toBeNull();
  });

  it('disables Pull and Push for an ssh remote only when sshAllowed is false', async () => {
    const server = sshServer(false);
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    const pull = await openRowMenu();
    const push = await screen.findByTestId('menu-git-push');

    expect(pull.getAttribute('aria-disabled')).toBe('true');
    expect(push.getAttribute('aria-disabled')).toBe('true');

    // The remote and its transport are on the row, before the action.
    const remote = screen.getByTestId('menu-git-remote');
    expect(remote.textContent).toBe('origin · ssh');
    expect(remote.getAttribute('data-protocol')).toBe('ssh');
    expect(remote.getAttribute('data-ssh-allowed')).toBe('false');

    // And the reason is spelled out in the menu.
    expect(screen.getByTestId('menu-git-remote-blocked').textContent).toContain(
      GIT_ERROR_MESSAGES.REMOTE_TRANSPORT_UNSUPPORTED,
    );

    // A disabled item sends nothing — not even under a mock that still clicks.
    fireEvent.click(pull);
    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')).toHaveLength(0),
    );
  });

  it('leaves Pull and Push enabled for an ssh remote on a desktop install (sshAllowed true)', async () => {
    const server = sshServer(true);
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    const pull = await openRowMenu();
    const push = await screen.findByTestId('menu-git-push');

    expect(pull.getAttribute('aria-disabled')).toBe('false');
    expect(push.getAttribute('aria-disabled')).toBe('false');
    expect(screen.queryByTestId('menu-git-remote-blocked')).toBeNull();
    // Still visible: the protocol is a fact about the remote, not about this
    // deployment's policy.
    expect(screen.getByTestId('menu-git-remote').textContent).toBe('origin · ssh');

    fireEvent.click(pull);
    await waitFor(() =>
      expect(mutationsOf(reactory, 'ReactoryWorkspaceGitPull')).toHaveLength(1),
    );
  });

  it('treats an ssh remote as usable while the server sends no sshAllowed', async () => {
    const server = sshServer(undefined);
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    const pull = await openRowMenu();

    expect(pull.getAttribute('aria-disabled')).toBe('false');
    expect(screen.queryByTestId('menu-git-remote-blocked')).toBeNull();
  });

  it('never disables Pull for an https remote, whatever sshAllowed says', async () => {
    const server = new FakeWorkspaceServer()
      .addFolder(FOLDER)
      .addWorkspace(WS, {
        folders: [FOLDER],
        git: {
          [FOLDER]: {
            branch: 'main',
            behind: 1,
            sshAllowed: false,
            remotes: [{ name: 'origin', webUrl: 'https://github.com/acme/alpha', protocol: 'https' }],
          },
        },
      });
    const reactory = makeReactory(server);

    renderSidebar(reactory);
    await waitFor(() => expect(badgeStates()).toEqual(['ahead-behind']));

    const pull = await openRowMenu();
    expect(pull.getAttribute('aria-disabled')).toBe('false');
    expect(screen.getByTestId('menu-git-remote').textContent).toBe('origin · https');
  });
});
