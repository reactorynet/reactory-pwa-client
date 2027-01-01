import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import GitConfigDialog from '../GitConfigDialog';
import {
  createGitConfigHarness,
  makeFolder,
  makeGitInfo,
  makeRemote,
  makeWorkspace,
  rowId,
  WORKSPACE_PATH,
} from './gitConfigHarness';

const TOKEN = 'ghp_supersecrettokenvalue0123456789';

const workspace = makeWorkspace({
  folders: [
    makeFolder({
      name: 'Demo',
      git: makeGitInfo([
        makeRemote({
          name: 'origin',
          webUrl: 'https://github.com/acme/secret-repo',
          url: `https://${TOKEN}@github.com/acme/secret-repo.git`,
        }),
      ]),
    }),
  ],
});

describe('GitConfigDialog', () => {
  it('is the dialog the chat opens: a title, the remotes, and a close button', async () => {
    const onClose = jest.fn();
    const harness = createGitConfigHarness({ workspace });

    render(
      <GitConfigDialog
        open
        workspacePath={WORKSPACE_PATH}
        reactory={harness.reactory}
        il8n={harness.il8n}
        onClose={onClose}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Git configuration');

    const row = await within(dialog).findByTestId(
      `git-remote-row-${rowId('Demo', 'origin', 'github.com')}`,
    );
    expect(row.textContent).toContain('github.com');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Close' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('reads the workspace the chat holds as its path, and shows nothing else', async () => {
    const harness = createGitConfigHarness({ workspace });
    render(
      <GitConfigDialog
        open
        workspacePath={WORKSPACE_PATH}
        reactory={harness.reactory}
        il8n={harness.il8n}
        onClose={jest.fn()}
      />,
    );

    await screen.findByTestId(`git-remote-row-${rowId('Demo', 'origin', 'github.com')}`);
    expect(harness.workspaceQueries()).toEqual([{ workspace: WORKSPACE_PATH }]);

    const text = document.body.textContent ?? '';
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain('acme/secret-repo');
  });

  it('says to open a workspace first when it is opened without one', async () => {
    const harness = createGitConfigHarness({ workspace });

    render(
      <GitConfigDialog
        open
        workspacePath=""
        reactory={harness.reactory}
        il8n={harness.il8n}
        onClose={jest.fn()}
      />,
    );

    await waitFor(() =>
      expect(screen.getByRole('dialog').textContent).toContain('Open a workspace first'),
    );
    expect(harness.workspaceQueries()).toHaveLength(0);
  });

  it('renders nothing at all while it is closed', () => {
    const harness = createGitConfigHarness({ workspace });

    render(
      <GitConfigDialog
        open={false}
        workspacePath={WORKSPACE_PATH}
        reactory={harness.reactory}
        il8n={harness.il8n}
        onClose={jest.fn()}
      />,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(harness.workspaceQueries()).toHaveLength(0);
  });

  it('forwards the credentialRef choice to its consumer', async () => {
    const onCredentialChange = jest.fn();
    const harness = createGitConfigHarness({ workspace });

    render(
      <GitConfigDialog
        open
        workspacePath={WORKSPACE_PATH}
        reactory={harness.reactory}
        il8n={harness.il8n}
        onCredentialChange={onCredentialChange}
        onClose={jest.fn()}
      />,
    );

    const row = await screen.findByTestId(
      `git-remote-row-${rowId('Demo', 'origin', 'github.com')}`,
    );
    fireEvent.click(within(row).getByRole('button', { name: 'Set token' }));

    // The dialog wraps the screen, so the editor is a second dialog inside it.
    const editor = screen.getAllByRole('dialog').slice(-1)[0];
    fireEvent.change(within(editor).getByLabelText('Label'), { target: { value: 'GitHub token' } });
    fireEvent.change(within(editor).getByLabelText('Secret'), { target: { value: TOKEN } });
    fireEvent.click(within(editor).getByRole('button', { name: 'Save secret' }));

    await waitFor(() =>
      expect(onCredentialChange).toHaveBeenCalledWith('github.com', 'github-token'),
    );
  });
});
