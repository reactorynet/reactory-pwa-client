import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import GitConfiguration from '../GitConfiguration';
import GitConfigDialog from '../GitConfigDialog';
import {
  createGitConfigHarness,
  makeFolder,
  makeGitInfo,
  makeRemote,
  makeUserSecret,
  makeWorkspace,
  rowId,
  WORKSPACE_PATH,
} from './gitConfigHarness';

const TOKEN = 'ghp_supersecrettokenvalue0123456789';
const OTHER_TOKEN = 'ghp_secondtokenvalue0123456789';
/** A remote URL the way a careless payload could carry it: with the token in it. */
const RAW_REMOTE_URL = `https://${TOKEN}@github.com/acme/secret-repo.git`;

const ORIGIN_ROW = rowId('Demo', 'origin', 'github.com');

/** A workspace whose one folder is a repository with a `github.com` remote. */
const workspaceWithOrigin = (options: { rawUrl?: string } = {}) =>
  makeWorkspace({
    folders: [
      makeFolder({
        name: 'Demo',
        git: makeGitInfo([
          makeRemote({
            name: 'origin',
            webUrl: 'https://github.com/acme/secret-repo',
            ...(options.rawUrl ? { url: options.rawUrl } : {}),
          }),
        ]),
      }),
    ],
  });

const renderScreen = (harness: ReturnType<typeof createGitConfigHarness>, props: Record<string, unknown> = {}) =>
  render(
    <GitConfiguration
      reactory={harness.reactory}
      il8n={harness.il8n}
      workspacePath={WORKSPACE_PATH}
      {...props}
    />,
  );

const findRow = async (id: string = ORIGIN_ROW) => screen.findByTestId(`git-remote-row-${id}`);

describe('GitConfiguration', () => {
  describe('the remotes it shows (criterion 1)', () => {
    it('renders a workspace\'s remotes with the host only - no raw URL and no token', async () => {
      const harness = createGitConfigHarness({
        workspace: workspaceWithOrigin({ rawUrl: RAW_REMOTE_URL }),
      });

      render(
        <GitConfigDialog
          open
          workspacePath={WORKSPACE_PATH}
          reactory={harness.reactory}
          il8n={harness.il8n}
          onClose={jest.fn()}
        />,
      );

      const row = await findRow();
      // The remote name and the host derived from webUrl.
      expect(row.textContent).toContain('origin');
      expect(row.textContent).toContain('github.com');
      expect(row.textContent).not.toContain('acme/secret-repo');

      // Nothing that came from the remote URL, and no credential, is in the DOM.
      const text = document.body.textContent ?? '';
      expect(text).not.toContain(RAW_REMOTE_URL);
      expect(text).not.toContain(TOKEN);
      expect(text).not.toContain('https://');
      expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0);
    });

    it('does not even ask the server for a remote\'s raw url', async () => {
      const harness = createGitConfigHarness({
        workspace: workspaceWithOrigin({ rawUrl: RAW_REMOTE_URL }),
      });
      renderScreen(harness);
      await findRow();

      const [document] = harness.graphqlQuery.mock.calls.find(([sent]) =>
        String(sent).includes('ReactoryWorkspace'),
      ) as [string];
      // `webUrl` is the credential-free page; `url` may hold a token.
      expect(document).toContain('webUrl');
      expect(document).not.toMatch(/\burl\b/);
      expect(document).not.toMatch(/\bsecret\b/);
      expect(harness.workspaceQueries()[0]).toEqual({ workspace: WORKSPACE_PATH });
    });

    it('shows a remote with no web page without offering a token for it', async () => {
      const harness = createGitConfigHarness({
        workspace: makeWorkspace({
          folders: [
            makeFolder({
              git: makeGitInfo([makeRemote({ name: 'backup', webUrl: null })]),
            }),
          ],
        }),
      });
      renderScreen(harness);

      const row = await screen.findByTestId(`git-remote-row-${rowId('Demo', 'backup', 'no-host')}`);
      expect(row.textContent).toContain('backup');
      expect(row.textContent).toContain('No web host');
      expect(within(row).queryByRole('button', { name: 'Set token' })).toBeNull();
    });

    it('says so when the workspace holds no git remote at all', async () => {
      const harness = createGitConfigHarness({
        workspace: makeWorkspace({ folders: [makeFolder({ git: null })] }),
      });
      renderScreen(harness);

      await waitFor(() =>
        expect(screen.getByTestId('git-configuration').textContent).toContain(
          'This workspace has no git remotes',
        ),
      );
    });
  });

  describe('setting a token (criterion 2)', () => {
    it('opens the wallet editor prefilled with the host and kind, then shows the bound label', async () => {
      const harness = createGitConfigHarness({ workspace: workspaceWithOrigin() });
      renderScreen(harness);

      const row = await findRow();
      fireEvent.click(within(row).getByRole('button', { name: 'Set token' }));

      const editor = screen.getByRole('dialog');
      expect((within(editor).getByLabelText('Host') as HTMLInputElement).value).toBe('github.com');
      expect((within(editor).getByLabelText('Kind') as HTMLSelectElement).value).toBe('GIT_HOST_TOKEN');

      fireEvent.change(within(editor).getByLabelText('Label'), {
        target: { value: 'GitHub token' },
      });
      fireEvent.change(within(editor).getByLabelText('Secret'), { target: { value: TOKEN } });
      fireEvent.click(within(editor).getByRole('button', { name: 'Save secret' }));

      await waitFor(() => expect(harness.mutationCount('ReactorySaveUserSecret')).toBe(1));
      expect(harness.mutationVariables('ReactorySaveUserSecret')[0]).toMatchObject({
        key: 'github-token',
        label: 'GitHub token',
        kind: 'GIT_HOST_TOKEN',
        host: 'github.com',
        secret: TOKEN,
      });

      // The wallet entry exists now, and the row shows it by label.
      await waitFor(() => expect(harness.rows()).toHaveLength(1));
      expect(harness.rows()[0]).toMatchObject({
        key: 'github-token',
        kind: 'GIT_HOST_TOKEN',
        host: 'github.com',
        revoked: false,
      });

      await waitFor(() =>
        expect(within(row).getByTestId('git-remote-bound').textContent).toContain('Using GitHub token'),
      );
      expect(within(row).queryByRole('button', { name: 'Set token' })).toBeNull();
      expect(within(row).getByRole('button', { name: 'Remove token' })).toBeTruthy();

      // The value is stored once and never rendered.
      expect(document.body.textContent).not.toContain(TOKEN);
    });

    it('reports the chosen credentialRef to the parent, so WP-10 can send it with git mutations', async () => {
      const onCredentialChange = jest.fn();
      const harness = createGitConfigHarness({ workspace: workspaceWithOrigin() });
      renderScreen(harness, { onCredentialChange });

      const row = await findRow();
      fireEvent.click(within(row).getByRole('button', { name: 'Set token' }));
      const editor = screen.getByRole('dialog');
      fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'GitHub token' } });
      fireEvent.change(within(editor).getByLabelText('Secret'), { target: { value: TOKEN } });
      fireEvent.click(within(editor).getByRole('button', { name: 'Save secret' }));

      await waitFor(() =>
        expect(onCredentialChange).toHaveBeenCalledWith('github.com', 'github-token'),
      );
    });
  });

  describe('removing a token (criterion 3)', () => {
    it('revokes the wallet entry and the row returns to "Set token"', async () => {
      const harness = createGitConfigHarness({
        secrets: [makeUserSecret({ key: 'github-pat', label: 'GitHub token', host: 'github.com' })],
        workspace: workspaceWithOrigin(),
      });
      renderScreen(harness);

      const row = await findRow();
      await waitFor(() =>
        expect(within(row).getByTestId('git-remote-bound').textContent).toContain('Using GitHub token'),
      );

      fireEvent.click(within(row).getByRole('button', { name: 'Remove token' }));

      await waitFor(() => expect(harness.mutationCount('ReactoryRevokeUserSecret')).toBe(1));
      expect(harness.mutationVariables('ReactoryRevokeUserSecret')[0]).toEqual({
        key: 'github-pat',
      });

      // The entry stays in the wallet, marked revoked; the row is unbound again.
      await waitFor(() => expect(harness.rows()[0].revoked).toBe(true));
      await waitFor(() => expect(within(row).getByRole('button', { name: 'Set token' })).toBeTruthy());
      expect(within(row).queryByTestId('git-remote-bound')).toBeNull();
      expect(within(row).queryByRole('button', { name: 'Remove token' })).toBeNull();
    });
  });

  describe('an existing wallet entry for the host (criterion 4)', () => {
    it('binds the entry the wallet already holds instead of creating a new one', async () => {
      const harness = createGitConfigHarness({
        secrets: [
          makeUserSecret({
            key: 'github-pat',
            label: 'GitHub token',
            host: 'github.com',
            lastUsedAt: '2026-12-30T12:00:00.000Z',
          }),
          makeUserSecret({
            key: 'github-work',
            label: 'Work token',
            host: 'github.com',
            lastUsedAt: '2026-12-01T08:00:00.000Z',
          }),
        ],
        workspace: workspaceWithOrigin(),
      });
      renderScreen(harness);

      const row = await findRow();
      // The most recently used entry is bound by default - no "Set token".
      await waitFor(() =>
        expect(within(row).getByTestId('git-remote-bound').textContent).toContain('Using GitHub token'),
      );
      expect(within(row).queryByRole('button', { name: 'Set token' })).toBeNull();

      // Both entries of this host are offered, and picking another rebinds the host.
      const select = within(row).getByLabelText('Use an existing token') as HTMLSelectElement;
      expect(Array.from(select.options).map((option) => option.value)).toEqual([
        'github-pat',
        'github-work',
      ]);
      fireEvent.change(select, { target: { value: 'github-work' } });

      await waitFor(() =>
        expect(within(row).getByTestId('git-remote-bound').textContent).toContain('Using Work token'),
      );
      // Selecting an existing entry writes nothing to the wallet.
      expect(harness.mutationCount('ReactorySaveUserSecret')).toBe(0);
      expect(harness.mutationCount('ReactoryRotateUserSecret')).toBe(0);
    });

    it('reports the selected wallet key to the parent', async () => {
      const onCredentialChange = jest.fn();
      const harness = createGitConfigHarness({
        secrets: [
          makeUserSecret({
            key: 'github-pat',
            label: 'GitHub token',
            host: 'github.com',
            lastUsedAt: '2026-12-30T12:00:00.000Z',
          }),
          makeUserSecret({
            key: 'github-work',
            label: 'Work token',
            host: 'github.com',
            lastUsedAt: '2026-12-01T08:00:00.000Z',
          }),
        ],
        workspace: workspaceWithOrigin(),
      });
      renderScreen(harness, { onCredentialChange });

      const row = await findRow();
      const select = (await within(row).findByLabelText(
        'Use an existing token',
      )) as HTMLSelectElement;
      fireEvent.change(select, { target: { value: 'github-work' } });

      await waitFor(() =>
        expect(onCredentialChange).toHaveBeenCalledWith('github.com', 'github-work'),
      );
    });

    it('ignores a wallet entry for a different host, and a revoked one', async () => {
      const harness = createGitConfigHarness({
        secrets: [
          makeUserSecret({ key: 'gitlab-pat', label: 'GitLab token', host: 'gitlab.com' }),
          makeUserSecret({
            key: 'github-old',
            label: 'Old GitHub token',
            host: 'github.com',
            revoked: true,
          }),
        ],
        workspace: workspaceWithOrigin(),
      });
      renderScreen(harness);

      const row = await findRow();
      // Nothing usable for github.com: the row offers to set one.
      await waitFor(() => expect(within(row).getByRole('button', { name: 'Set token' })).toBeTruthy());
      expect(within(row).queryByTestId('git-remote-bound')).toBeNull();
      expect(row.textContent).not.toContain('GitLab token');
      expect(row.textContent).not.toContain('Old GitHub token');
    });
  });

  describe('when the workspace cannot be read', () => {
    it('maps the server code to a sentence and never shows the server message', async () => {
      const harness = createGitConfigHarness({ workspace: workspaceWithOrigin() });
      harness.failNextWorkspaceQuery('WORKSPACE_NOT_FOUND', 'ENOENT: raw server text');
      renderScreen(harness);

      await waitFor(() =>
        expect(screen.getByTestId('git-configuration').textContent).toContain(
          'That workspace could not be found.',
        ),
      );
      expect(document.body.textContent).not.toContain('ENOENT');
      expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy();
    });

    it('maps a transport failure and retries', async () => {
      const harness = createGitConfigHarness({ workspace: workspaceWithOrigin() });
      harness.breakNextWorkspaceQuery();
      renderScreen(harness);

      await waitFor(() =>
        expect(screen.getByTestId('git-configuration').textContent).toContain(
          'The workspace could not be loaded.',
        ),
      );

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      await findRow();
    });

    it('still shows the remotes when the wallet list cannot be read', async () => {
      const harness = createGitConfigHarness({ workspace: workspaceWithOrigin() });
      harness.breakNextWalletQuery();
      renderScreen(harness);

      const row = await findRow();
      expect(within(row).getByRole('button', { name: 'Set token' })).toBeTruthy();
      expect(screen.getByTestId('git-configuration').textContent).toContain(
        'Your saved tokens could not be loaded.',
      );
    });
  });

  describe('the workspace it reads', () => {
    it('reads each folder\'s remotes, so two repositories give two rows', async () => {
      const harness = createGitConfigHarness({
        workspace: makeWorkspace({
          folders: [
            makeFolder({
              name: 'Server',
              git: makeGitInfo([makeRemote({ name: 'origin', webUrl: 'https://github.com/acme/server' })]),
            }),
            makeFolder({
              name: 'Client',
              git: makeGitInfo([makeRemote({ name: 'origin', webUrl: 'https://gitlab.com/acme/client' })]),
            }),
          ],
        }),
      });
      renderScreen(harness);

      expect(await findRow(rowId('Server', 'origin', 'github.com'))).toBeTruthy();
      expect(await findRow(rowId('Client', 'origin', 'gitlab.com'))).toBeTruthy();
    });

    it('falls back to the workspace roll-up when no folder carries a repository', async () => {
      const harness = createGitConfigHarness({
        workspace: makeWorkspace({
          folders: [makeFolder({ git: null })],
          git: makeGitInfo([makeRemote({ name: 'upstream', webUrl: 'https://gitlab.com/acme/rollup' })]),
        }),
      });
      renderScreen(harness);

      const row = await findRow(rowId('workspace', 'upstream', 'gitlab.com'));
      expect(row.textContent).toContain('upstream');
      expect(row.textContent).toContain('gitlab.com');
    });

    it('takes the wallet key the parent already holds as the binding', async () => {
      const harness = createGitConfigHarness({
        secrets: [
          makeUserSecret({
            key: 'github-pat',
            label: 'GitHub token',
            host: 'github.com',
            lastUsedAt: '2026-12-30T12:00:00.000Z',
          }),
          makeUserSecret({
            key: 'github-work',
            label: 'Work token',
            host: 'github.com',
            lastUsedAt: '2026-12-01T08:00:00.000Z',
          }),
        ],
        workspace: workspaceWithOrigin(),
      });
      renderScreen(harness, { credentialRefs: { 'github.com': 'github-work' } });

      const row = await findRow();
      await waitFor(() =>
        expect(within(row).getByTestId('git-remote-bound').textContent).toContain('Using Work token'),
      );
    });
  });
});
