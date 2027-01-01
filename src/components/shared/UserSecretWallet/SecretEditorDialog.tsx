import React, { useEffect, useMemo, useState } from 'react';
import type { ReactorySecretKind, SecretEditorDialogProps } from './types';
import { SECRET_KINDS } from './types';
import {
  MUTATION_ROOT_FIELDS,
  ROTATE_USER_SECRET_MUTATION,
  SAVE_USER_SECRET_MUTATION,
  readMutationResult,
} from './documents';
import { createTranslator, secretErrorMessage, secretKindLabel } from './messages';

/**
 * Derive a wallet key from a label ("GitHub PAT" -> "github-pat"). The key is
 * what git credentials and chat tools reference, so it stays readable and
 * stable; the user can edit it before the entry is created.
 */
export const deriveSecretKey = (label: string): string =>
  String(label ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);

/** Kinds that belong to a host and therefore show the host field. */
const HOST_KINDS: ReadonlyArray<ReactorySecretKind> = ['PAT', 'GIT_HOST_TOKEN'];

/**
 * Create a wallet entry, or replace the value of an existing one.
 *
 * Both modes send exactly one mutation, and the value is always part of it -
 * WP-05 declares `secret: String!` on save and on rotate, so a blank field is
 * not a request the server can accept:
 *
 *  - `create` -> `ReactorySaveUserSecret` (key, label, kind, host, secret).
 *    WP-05 save is create-only: an existing key answers KEY_TAKEN, so a
 *    duplicate is a mapped message, not a silent overwrite.
 *  - `rotate` -> `ReactoryRotateUserSecret` (key, secret) and nothing else.
 *    WP-05 rotate changes only the ciphertext and `rotatedAt`; there is no
 *    mutation that edits a label, kind or host, so those are shown read-only
 *    here rather than offered and then refused.
 *
 * The field always opens empty: the server never sends a stored value back, so
 * there is nothing to prefill and no reveal to offer.
 *
 * Used by the wallet and, from WP-08 on, by the git configuration screen. It
 * takes `reactory` and an optional `Material` module and has no chat coupling.
 *
 * `defaultHost` prefills the host of a host-scoped entry, which is how the git
 * configuration screen (WP-08) opens the editor for one remote's host. In
 * `rotate` mode the host is the entry's own, so the prop is ignored there.
 */
const SecretEditorDialog: React.FC<SecretEditorDialogProps> = ({
  open,
  mode,
  secret,
  reactory,
  il8n,
  Material: materialProp,
  defaultKind = 'GIT_HOST_TOKEN',
  defaultHost,
  onClose,
  onSaved,
}) => {
  const Material = useMemo(
    () =>
      materialProp ??
      reactory.getComponents<{ Material: Reactory.Client.Web.IMaterialModule }>(['material-ui.Material'])
        .Material,
    [materialProp, reactory],
  );

  const {
    Dialog,
    DialogTitle,
    DialogContent,
    DialogActions,
    Box,
    Typography,
    Button,
    TextField,
    Alert,
    FormControl,
    InputLabel,
    Select,
    MenuItem,
  } = Material.MaterialCore;

  const t = createTranslator(il8n);
  const editing = mode === 'rotate' && Boolean(secret);

  const editingKey = secret?.key ?? '';
  const editingLabel = secret?.label ?? '';
  const editingKind = secret?.kind ?? null;
  const editingHost = secret?.host ?? '';

  const [label, setLabel] = useState('');
  const [key, setKey] = useState('');
  const [keyEdited, setKeyEdited] = useState(false);
  const [kind, setKind] = useState<ReactorySecretKind>(defaultKind);
  const [host, setHost] = useState('');
  const [secretValue, setSecretValue] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset on every open, and drop anything typed when the dialog closes so a
  // secret never lingers in component state (or in the DOM) after the fact.
  useEffect(() => {
    if (!open) {
      setSecretValue('');
      setSubmitting(false);
      setErrorMessage(null);
      return;
    }
    setLabel(editingLabel);
    setKey(editingKey);
    setKeyEdited(editing);
    setKind(editingKind ?? defaultKind);
    setHost(editing ? editingHost : defaultHost ?? '');
    setSecretValue('');
    setSubmitting(false);
    setErrorMessage(null);
  }, [open, mode, editingKey, editingLabel, editingKind, editingHost, editing, defaultKind, defaultHost]);

  const showHost = HOST_KINDS.includes(kind);

  const handleLabelChange = (value: string) => {
    setLabel(value);
    if (!editing && !keyEdited) setKey(deriveSecretKey(value));
  };

  const submit = async () => {
    const trimmedLabel = label.trim();
    const trimmedKey = editing ? editingKey : key.trim();
    const trimmedHost = host.trim();
    const newSecret = secretValue.trim();

    if (!editing && !trimmedLabel) {
      setErrorMessage(
        t('reactor.client.userSecretWallet.validation.labelRequired', 'Enter a name for this secret.'),
      );
      return;
    }
    if (!trimmedKey) {
      setErrorMessage(
        t('reactor.client.userSecretWallet.validation.keyRequired', 'Enter a key for this secret.'),
      );
      return;
    }
    // Required in both modes: WP-05 declares `secret: String!`, so there is no
    // "keep the stored value" request to send.
    if (!newSecret) {
      setErrorMessage(
        editing
          ? t(
              'reactor.client.userSecretWallet.validation.newSecretRequired',
              'Enter the new value of the secret.',
            )
          : t(
              'reactor.client.userSecretWallet.validation.secretRequired',
              'Enter the value of the secret.',
            ),
      );
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);
    try {
      const result = editing
        ? await reactory.graphqlMutation(ROTATE_USER_SECRET_MUTATION, {
            key: trimmedKey,
            secret: newSecret,
          })
        : await reactory.graphqlMutation(SAVE_USER_SECRET_MUTATION, {
            key: trimmedKey,
            label: trimmedLabel,
            kind,
            secret: newSecret,
            ...(trimmedHost ? { host: trimmedHost } : {}),
          });

      const outcome = readMutationResult(
        result,
        editing ? MUTATION_ROOT_FIELDS.rotate : MUTATION_ROOT_FIELDS.save,
      );
      if (outcome.code) {
        setErrorMessage(secretErrorMessage(outcome.code, t));
        return;
      }

      setSecretValue('');
      onSaved?.(trimmedKey);
      onClose();
    } catch (error) {
      setErrorMessage(secretErrorMessage(null, t));
    } finally {
      setSubmitting(false);
    }
  };

  const title = editing
    ? t('reactor.client.userSecretWallet.editor.rotateTitle', 'Rotate {{label}}', {
        label: editingLabel,
      })
    : t('reactor.client.userSecretWallet.editor.createTitle', 'Add a secret');

  const secretHelper = editing
    ? t(
        'reactor.client.userSecretWallet.editor.rotateSecretHint',
        'Enter the new value. The stored value cannot be read back.',
      )
    : t(
        'reactor.client.userSecretWallet.editor.secretHint',
        'Stored encrypted. It is never shown again, so copy it before you save.',
      );

  return (
    <Dialog open={open} onClose={submitting ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, pt: 1 }}>
          {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}

          {editing ? (
            <>
              {/* WP-05 has no metadata update: rotate replaces the value only,
                  so the entry's identity is shown, not offered for editing. */}
              <Box data-testid="secret-editor-identity">
                <Typography variant="subtitle2">{editingLabel}</Typography>
                <Typography variant="caption" color="text.secondary" component="div">
                  <span>{secretKindLabel(editingKind ?? kind, t)}</span>
                  <span>{` · ${editingKey}`}</span>
                  {editingHost ? <span>{` · ${editingHost}`}</span> : null}
                </Typography>
              </Box>
              <Typography variant="caption" color="text.secondary">
                {t(
                  'reactor.client.userSecretWallet.editor.rotateOnlyValue',
                  'Only the value can be changed here. To change the label, key or host, add a new secret and revoke this one.',
                )}
              </Typography>
            </>
          ) : (
            <>
              <TextField
                label={t('reactor.client.userSecretWallet.editor.label', 'Label')}
                value={label}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
                  handleLabelChange(event.target.value)
                }
                placeholder={t('reactor.client.userSecretWallet.editor.labelPlaceholder', 'GitHub token')}
                disabled={submitting}
                fullWidth
              />

              <TextField
                label={t('reactor.client.userSecretWallet.editor.key', 'Key')}
                value={key}
                onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
                  setKeyEdited(true);
                  setKey(event.target.value);
                }}
                helperText={t(
                  'reactor.client.userSecretWallet.editor.keyHint',
                  'Tools and git credentials refer to this name.',
                )}
                disabled={submitting}
                fullWidth
              />

              <FormControl size="small" fullWidth disabled={submitting}>
                <InputLabel id="user-secret-kind-label">
                  {t('reactor.client.userSecretWallet.editor.kind', 'Kind')}
                </InputLabel>
                <Select
                  labelId="user-secret-kind-label"
                  label={t('reactor.client.userSecretWallet.editor.kind', 'Kind')}
                  value={kind}
                  onChange={(event) =>
                    setKind(String((event.target as { value: unknown }).value) as ReactorySecretKind)
                  }
                >
                  {SECRET_KINDS.map((option) => (
                    <MenuItem key={option} value={option}>
                      {secretKindLabel(option, t)}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              {showHost ? (
                <TextField
                  label={t('reactor.client.userSecretWallet.editor.host', 'Host')}
                  value={host}
                  onChange={(event: React.ChangeEvent<HTMLInputElement>) => setHost(event.target.value)}
                  placeholder={t('reactor.client.userSecretWallet.editor.hostPlaceholder', 'github.com')}
                  helperText={t(
                    'reactor.client.userSecretWallet.editor.hostHint',
                    'The host this credential belongs to.',
                  )}
                  disabled={submitting}
                  fullWidth
                />
              ) : null}
            </>
          )}

          <TextField
            label={t('reactor.client.userSecretWallet.editor.secret', 'Secret')}
            type="password"
            autoComplete="new-password"
            value={secretValue}
            onChange={(event: React.ChangeEvent<HTMLInputElement>) => setSecretValue(event.target.value)}
            helperText={secretHelper}
            disabled={submitting}
            fullWidth
          />

          {editing ? (
            <Typography variant="caption" color="text.secondary">
              {t(
                'reactor.client.userSecretWallet.editor.noReveal',
                'A stored secret cannot be read back. Rotating replaces it.',
              )}
            </Typography>
          ) : null}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          {t('common.cancel', 'Cancel')}
        </Button>
        <Button variant="contained" onClick={() => void submit()} disabled={submitting}>
          {editing
            ? t('reactor.client.userSecretWallet.editor.rotate', 'Replace value')
            : t('reactor.client.userSecretWallet.editor.create', 'Save secret')}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default SecretEditorDialog;
