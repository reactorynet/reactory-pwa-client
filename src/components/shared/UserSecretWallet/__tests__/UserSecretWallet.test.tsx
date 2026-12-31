import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import UserSecretWallet from '../UserSecretWallet';
import SecretEditorDialog from '../SecretEditorDialog';
import { SECRET_KINDS } from '../types';
import { createWalletHarness, secret } from './walletHarness';

const TOKEN = 'ghp_supersecrettokenvalue0123456789';
const NEW_TOKEN = 'ghp_rotatedtokenvalue9876543210';

const renderWallet = (harness: ReturnType<typeof createWalletHarness>, props: Record<string, unknown> = {}) =>
  render(<UserSecretWallet reactory={harness.reactory} il8n={harness.il8n} {...props} />);

/** Wait for the first listing to land. */
const waitForList = async (key: string) => {
  const row = await screen.findByTestId(`secret-row-${key}`);
  return row;
};

const openAddDialog = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Add secret' }));
  return screen.getByRole('dialog');
};

const openRotateDialog = (row: HTMLElement, label = 'GitHub token') => {
  fireEvent.click(within(row).getByRole('button', { name: `Rotate ${label}` }));
  return screen.getByRole('dialog');
};

describe('UserSecretWallet', () => {
  describe('the list', () => {
    it('renders the user secrets from ReactoryUserSecrets - metadata only', async () => {
      const harness = createWalletHarness([
        secret(),
        secret({
          key: 'openai-key',
          label: 'OpenAI key',
          kind: 'API_KEY',
          host: null,
          lastUsedAt: null,
        }),
      ]);

      renderWallet(harness);

      const row = await waitForList('github-pat');
      const text = row.textContent ?? '';
      expect(text).toContain('GitHub token');
      expect(text).toContain('Git host token');
      expect(text).toContain('github.com');
      expect(text).toContain('Last used 2026-12-30');
      expect(text).not.toContain('Revoked');

      const apiKeyRow = await waitForList('openai-key');
      expect(apiKeyRow.textContent).toContain('API key');
      expect(apiKeyRow.textContent).toContain('Never used');
    });

    it('never asks the server for a secret value and renders none', async () => {
      const harness = createWalletHarness([secret()]);
      renderWallet(harness);
      await waitForList('github-pat');

      // The listing document selects metadata only - there is no field for a
      // value, a preview or a ciphertext.
      const [query] = harness.graphqlQuery.mock.calls[0];
      expect(query).toContain('ReactoryUserSecrets');
      expect(query).not.toMatch(/\bsecret\b/);
      expect(query).not.toContain('value');
      expect(query).not.toContain('ciphertext');

      // Nothing that looks like a credential is in the DOM, and the list shows
      // no masked preview either: no password inputs outside the editor dialog.
      expect(document.body.textContent).not.toContain(TOKEN);
      expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0);
    });

    it('orders active secrets before revoked ones and greys the revoked rows', async () => {
      const harness = createWalletHarness([
        secret({ key: 'old-token', label: 'Old token', revoked: true }),
        secret({ key: 'github-pat', label: 'GitHub token' }),
      ]);

      renderWallet(harness);

      const active = await waitForList('github-pat');
      const revoked = await waitForList('old-token');

      expect(active.compareDocumentPosition(revoked) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(revoked).toHaveAttribute('data-revoked', 'true');
      expect(revoked.textContent).toContain('Revoked');
      // A revoked entry cannot be rotated or revoked again.
      expect(within(revoked).queryByRole('button')).toBeNull();
    });
  });

  describe('add', () => {
    it('creates through ReactorySaveUserSecret, refetches and shows the new row', async () => {
      const harness = createWalletHarness([]);
      renderWallet(harness);

      await screen.findByText(/You have not added any secrets yet/);

      openAddDialog();

      fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'GitHub PAT' } });

      // The key is derived from the label and stays editable.
      const keyField = screen.getByLabelText('Key') as HTMLInputElement;
      expect(keyField.value).toBe('github-pat');

      fireEvent.change(screen.getByLabelText('Host'), { target: { value: 'github.com' } });

      const secretField = screen.getByLabelText('Secret') as HTMLInputElement;
      expect(secretField.type).toBe('password');
      expect(secretField.value).toBe('');
      fireEvent.change(secretField, { target: { value: TOKEN } });

      fireEvent.click(screen.getByRole('button', { name: 'Save secret' }));

      await waitFor(() => expect(harness.mutationCount('ReactorySaveUserSecret')).toBe(1));
      expect(harness.mutationVariables('ReactorySaveUserSecret')[0]).toEqual({
        key: 'github-pat',
        label: 'GitHub PAT',
        kind: 'GIT_HOST_TOKEN',
        host: 'github.com',
        secret: TOKEN,
      });

      // The list refetches and the new entry is visible - without the value.
      const row = await waitForList('github-pat');
      expect(row.textContent).toContain('GitHub PAT');
      expect(row.textContent).toContain('github.com');
      expect(document.body.textContent).not.toContain(TOKEN);
      // The editor is gone, so the typed value is no longer anywhere in the DOM.
      expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0);
      // The fake server stored the value it was given.
      expect(harness.storedValues()['github-pat']).toBe(TOKEN);
    });

    it('requires a value before it creates anything', async () => {
      const harness = createWalletHarness([]);
      renderWallet(harness);
      await screen.findByText(/You have not added any secrets yet/);

      openAddDialog();
      fireEvent.change(screen.getByLabelText('Label'), { target: { value: 'GitHub PAT' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save secret' }));

      await screen.findByText('Enter the value of the secret.');
      expect(harness.graphqlMutation).not.toHaveBeenCalled();
    });

    it('shows the mapped KEY_TAKEN sentence when the key is already in use', async () => {
      // The most likely failure on add: the key is derived from the label, so a
      // second "GitHub token" collides. WP-05 answers KEY_TAKEN - not an upsert.
      const harness = createWalletHarness([secret({ key: 'github-token' })]);
      renderWallet(harness);
      await waitForList('github-token');

      const dialog = openAddDialog();
      fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'GitHub token' } });
      expect((within(dialog).getByLabelText('Key') as HTMLInputElement).value).toBe('github-token');

      fireEvent.change(within(dialog).getByLabelText('Secret'), { target: { value: TOKEN } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save secret' }));

      await waitFor(() =>
        expect(dialog.textContent).toContain(
          'You already have a secret with this key. Choose another key, or rotate the existing one.',
        ),
      );
      // The server's own wording never reaches the user.
      expect(dialog.textContent).not.toContain('Rotate it instead');
      // The dialog stays open so the key can be corrected; nothing was stored.
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(harness.storedValues()['github-token']).toBeUndefined();
    });

    it('offers every ReactorySecretKind in the kind picker', async () => {
      const harness = createWalletHarness([]);
      renderWallet(harness);
      await screen.findByText(/You have not added any secrets yet/);

      const dialog = openAddDialog();
      const picker = within(dialog).getByLabelText('Kind') as HTMLSelectElement;
      expect(Array.from(picker.options).map((option) => option.value)).toEqual([...SECRET_KINDS]);
    });
  });

  describe('rotate', () => {
    it('opens with a blank masked field and submits ReactoryRotateUserSecret', async () => {
      const harness = createWalletHarness([secret()]);
      renderWallet(harness);
      const row = await waitForList('github-pat');

      const dialog = openRotateDialog(row);

      const secretField = within(dialog).getByLabelText('Secret') as HTMLInputElement;
      expect(secretField.type).toBe('password');
      expect(secretField.value).toBe('');
      expect(dialog.textContent).toContain(
        'Enter the new value. The stored value cannot be read back.',
      );
      // Nothing to reveal before the rotation: the stored token is not in the DOM.
      expect(document.body.textContent).not.toContain(TOKEN);

      fireEvent.change(secretField, { target: { value: NEW_TOKEN } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Replace value' }));

      await waitFor(() => expect(harness.mutationCount('ReactoryRotateUserSecret')).toBe(1));
      expect(harness.mutationVariables('ReactoryRotateUserSecret')[0]).toEqual({
        key: 'github-pat',
        secret: NEW_TOKEN,
      });
      // Exactly one mutation: rotate is the only call, there is no metadata
      // save in front of it (WP-05 has none).
      expect(harness.graphqlMutation).toHaveBeenCalledTimes(1);
      expect(harness.mutationCount('ReactorySaveUserSecret')).toBe(0);
      expect(harness.storedValues()['github-pat']).toBe(NEW_TOKEN);

      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(document.body.textContent).not.toContain(NEW_TOKEN);
      expect(document.body.textContent).not.toContain(TOKEN);
      expect(document.querySelectorAll('input[type="password"]')).toHaveLength(0);
    });

    it('refuses a blank value - WP-05 declares secret: String!, there is no "keep" request', async () => {
      const harness = createWalletHarness([secret()]);
      renderWallet(harness);
      const row = await waitForList('github-pat');

      const dialog = openRotateDialog(row);
      fireEvent.click(within(dialog).getByRole('button', { name: 'Replace value' }));

      await waitFor(() =>
        expect(dialog.textContent).toContain('Enter the new value of the secret.'),
      );
      // Nothing was sent, and the stored value is untouched.
      expect(harness.graphqlMutation).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeInTheDocument();
      expect(harness.storedValues()['github-pat']).toBeUndefined();
    });

    it('shows the entry read-only: WP-05 has no metadata update', async () => {
      const harness = createWalletHarness([secret()]);
      renderWallet(harness);
      const row = await waitForList('github-pat');

      const dialog = openRotateDialog(row);

      // The identity is displayed, not editable: no label / key / kind / host inputs.
      const identity = within(dialog).getByTestId('secret-editor-identity');
      expect(identity.textContent).toContain('GitHub token');
      expect(identity.textContent).toContain('Git host token');
      expect(identity.textContent).toContain('github-pat');
      expect(identity.textContent).toContain('github.com');
      expect(within(dialog).queryByLabelText('Label')).toBeNull();
      expect(within(dialog).queryByLabelText('Key')).toBeNull();
      expect(within(dialog).queryByLabelText('Kind')).toBeNull();
      expect(within(dialog).queryByLabelText('Host')).toBeNull();
      expect(dialog.textContent).toContain('Only the value can be changed here.');
    });

    it('maps REVOKED when the entry was revoked in another tab', async () => {
      const harness = createWalletHarness([secret()]);
      harness.failNextMutation('ReactoryRotateUserSecret', 'REVOKED');

      renderWallet(harness);
      const row = await waitForList('github-pat');

      const dialog = openRotateDialog(row);
      fireEvent.change(within(dialog).getByLabelText('Secret'), { target: { value: NEW_TOKEN } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Replace value' }));

      await waitFor(() =>
        expect(dialog.textContent).toContain(
          'This secret was revoked. Add a new secret instead of rotating it.',
        ),
      );
      expect(dialog.textContent).not.toContain('raw server text');
      // Nothing was stored.
      expect(harness.storedValues()['github-pat']).toBeUndefined();
    });
  });

  describe('revoke', () => {
    it('confirms first, then calls ReactoryRevokeUserSecret and keeps the row greyed', async () => {
      const harness = createWalletHarness([secret()]);
      renderWallet(harness);
      const row = await waitForList('github-pat');

      fireEvent.click(within(row).getByRole('button', { name: 'Revoke GitHub token' }));

      // Nothing is revoked until the confirm inside the dialog is pressed.
      expect(harness.mutationCount('ReactoryRevokeUserSecret')).toBe(0);
      const dialog = screen.getByRole('dialog');
      expect(dialog.textContent).toContain('Revoke this secret?');

      fireEvent.click(within(dialog).getByRole('button', { name: 'Revoke secret' }));

      await waitFor(() => expect(harness.mutationCount('ReactoryRevokeUserSecret')).toBe(1));
      expect(harness.mutationVariables('ReactoryRevokeUserSecret')[0]).toEqual({ key: 'github-pat' });

      // The entry stays listed, greyed, and its actions are gone.
      await waitFor(() =>
        expect(screen.getByTestId('secret-row-github-pat')).toHaveAttribute('data-revoked', 'true'),
      );
      const revokedRow = screen.getByTestId('secret-row-github-pat');
      expect(revokedRow.textContent).toContain('GitHub token');
      expect(revokedRow.textContent).toContain('Revoked');
      expect(within(revokedRow).queryByRole('button')).toBeNull();
    });

    it('leaves the row alone when the confirm is cancelled', async () => {
      const harness = createWalletHarness([secret()]);
      renderWallet(harness);
      const row = await waitForList('github-pat');

      fireEvent.click(within(row).getByRole('button', { name: 'Revoke GitHub token' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));

      expect(harness.mutationCount('ReactoryRevokeUserSecret')).toBe(0);
      expect(screen.getByTestId('secret-row-github-pat')).toHaveAttribute('data-revoked', 'false');
    });
  });

  describe('states and errors', () => {
    it('shows a loading state while the list is in flight', () => {
      const harness = createWalletHarness([secret()]);
      const pending = new Promise(() => undefined);
      harness.graphqlQuery.mockImplementationOnce(() => pending);

      renderWallet(harness);

      expect(screen.getByText('Loading your secrets...')).toBeInTheDocument();
      expect(screen.getByRole('progressbar')).toBeInTheDocument();
      expect(screen.queryByTestId('secret-row-github-pat')).toBeNull();
    });

    it('shows an empty state when the user has no secrets', async () => {
      const harness = createWalletHarness([]);
      renderWallet(harness);

      await screen.findByText(/You have not added any secrets yet/);
      expect(screen.queryByRole('list')).toBeNull();
    });

    it('shows a mapped message when the list cannot be loaded, and retries', async () => {
      const harness = createWalletHarness([secret()]);
      harness.failNextQuery();

      renderWallet(harness);

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('Your secrets could not be loaded.');
      expect(alert.textContent).not.toContain('network unavailable');

      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      await waitForList('github-pat');
    });

    it('maps a server error code from a mutation instead of showing the server text', async () => {
      const harness = createWalletHarness([secret()]);
      harness.failNextMutation('ReactoryRevokeUserSecret', 'FORBIDDEN');

      renderWallet(harness);
      const row = await waitForList('github-pat');

      fireEvent.click(within(row).getByRole('button', { name: 'Revoke GitHub token' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Revoke secret' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('You are not allowed to change this secret.');
      expect(alert.textContent).not.toContain('raw server text');
      // The row is untouched: the revoke did not happen.
      expect(screen.getByTestId('secret-row-github-pat')).toHaveAttribute('data-revoked', 'false');
    });

    it('renders no raw server message when the code is unknown', async () => {
      const harness = createWalletHarness([secret()]);
      harness.failNextMutation('ReactoryRevokeUserSecret', 'SOMETHING_NEW', 'stack trace with internals');

      renderWallet(harness);
      const row = await waitForList('github-pat');

      fireEvent.click(within(row).getByRole('button', { name: 'Revoke GitHub token' }));
      fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Revoke secret' }));

      const alert = await screen.findByRole('alert');
      expect(alert.textContent).toContain('Something went wrong with your secrets.');
      expect(alert.textContent).not.toContain('stack trace with internals');
    });

    it('shows the mapped KEY_TAKEN message inside the editor dialog when the save is refused', async () => {
      const harness = createWalletHarness([]);
      harness.failNextMutation('ReactorySaveUserSecret', 'KEY_TAKEN');

      renderWallet(harness);
      await screen.findByText(/You have not added any secrets yet/);

      const dialog = openAddDialog();
      fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'GitHub token' } });
      fireEvent.change(within(dialog).getByLabelText('Secret'), { target: { value: TOKEN } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save secret' }));

      await waitFor(() =>
        expect(dialog.textContent).toContain('You already have a secret with this key.'),
      );
      expect(dialog.textContent).not.toContain('raw server text');
      // The dialog stays open so the user can fix the key.
      expect(screen.getByRole('dialog')).toBeInTheDocument();
    });

    it('explains an unconfigured encryption key instead of failing opaquely', async () => {
      // WP-05's ENCRYPTION_NOT_CONFIGURED: REACTORY_CREDENTIAL_KEY is not set,
      // so nothing can be encrypted. This must read as an admin problem, not
      // as "something went wrong".
      const harness = createWalletHarness([]);
      harness.encryptionNotConfigured();

      renderWallet(harness);
      await screen.findByText(/You have not added any secrets yet/);

      const dialog = openAddDialog();
      fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'GitHub PAT' } });
      fireEvent.change(within(dialog).getByLabelText('Secret'), { target: { value: TOKEN } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save secret' }));

      await waitFor(() =>
        expect(dialog.textContent).toContain(
          'This server cannot store secrets yet. Ask an administrator to configure secret storage.',
        ),
      );
      expect(dialog.textContent).not.toContain('raw server text');
      expect(harness.storedValues()['github-pat']).toBeUndefined();
    });
  });
});

describe('SecretEditorDialog used on its own (WP-08)', () => {
  it('resolves Material through reactory when no Material prop is given', () => {
    // WP-08 mounts the dialog directly. It must work without the wallet.
    const harness = createWalletHarness([]);
    const getComponents = jest.spyOn(harness.reactory as any, 'getComponents');

    render(
      <SecretEditorDialog
        open
        mode="create"
        reactory={harness.reactory}
        il8n={harness.il8n}
        defaultKind="PAT"
        onClose={() => undefined}
      />,
    );

    expect(getComponents).toHaveBeenCalledWith(['material-ui.Material']);
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).toContain('Add a secret');
    // A PAT preselects the host field.
    expect(within(dialog).getByLabelText('Host')).toBeInTheDocument();
    // The kind picker starts on the kind the caller asked for.
    expect((within(dialog).getByLabelText('Kind') as HTMLSelectElement).value).toBe('PAT');
  });

  it('saves a PAT through ReactorySaveUserSecret and reports the key', async () => {
    const harness = createWalletHarness([]);
    const onSaved = jest.fn();

    render(
      <SecretEditorDialog
        open
        mode="create"
        reactory={harness.reactory}
        il8n={harness.il8n}
        defaultKind="PAT"
        onClose={() => undefined}
        onSaved={onSaved}
      />,
    );

    const dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Label'), { target: { value: 'GitLab PAT' } });
    fireEvent.change(within(dialog).getByLabelText('Host'), { target: { value: 'gitlab.com' } });
    fireEvent.change(within(dialog).getByLabelText('Secret'), { target: { value: TOKEN } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save secret' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith('gitlab-pat'));
    expect(harness.mutationVariables('ReactorySaveUserSecret')[0]).toEqual({
      key: 'gitlab-pat',
      label: 'GitLab PAT',
      kind: 'PAT',
      host: 'gitlab.com',
      secret: TOKEN,
    });
  });
});
