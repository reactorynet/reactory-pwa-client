import React, { useState } from 'react';
import type { SecretRowProps, UserSecret } from './types';
import { createTranslator, formatSecretDate, secretKindLabel } from './messages';

/**
 * One wallet entry.
 *
 * The row shows metadata only: label, kind, host, when it was last used and
 * whether it is revoked. There is no value, no preview and no reveal - the
 * server never sends the secret back, and this component has nothing to show
 * even if it did.
 *
 * Revoke is a confirm: the button opens a dialog, and only the dialog's own
 * confirm calls the mutation. A revoked row stays in the list, greyed, so the
 * user can still see what was there and add a replacement.
 */
const SecretRow: React.FC<SecretRowProps> = ({ secret, il8n, Material, onRotate, onRevoke }) => {
  const {
    Box,
    Typography,
    Button,
    Dialog,
    DialogTitle,
    DialogContent,
    DialogContentText,
    DialogActions,
  } = Material.MaterialCore;

  const t = createTranslator(il8n);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const lastUsed = formatSecretDate(secret.lastUsedAt);
  const kindLabel = secretKindLabel(secret.kind, t);

  const handleRevoke = async () => {
    setBusy(true);
    try {
      await onRevoke(secret);
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  };

  return (
    <Box
      data-testid={`secret-row-${secret.key}`}
      data-secret-key={secret.key}
      data-revoked={secret.revoked ? 'true' : 'false'}
      role="listitem"
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        p: 1,
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        opacity: secret.revoked ? 0.55 : 1,
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="subtitle2" noWrap>
          {secret.label}
        </Typography>
        <Typography variant="caption" color="text.secondary" component="div">
          <span>{kindLabel}</span>
          {secret.host ? <span>{` · ${secret.host}`}</span> : null}
          <span>
            {lastUsed
              ? ` · ${t('reactor.client.userSecretWallet.lastUsed', 'Last used {{date}}', { date: lastUsed })}`
              : ` · ${t('reactor.client.userSecretWallet.neverUsed', 'Never used')}`}
          </span>
          {secret.revoked ? (
            <span>{` · ${t('reactor.client.userSecretWallet.revoked', 'Revoked')}`}</span>
          ) : null}
        </Typography>
      </Box>

      {secret.revoked ? null : (
        <>
          <Button
            size="small"
            variant="outlined"
            onClick={() => onRotate(secret)}
            disabled={busy}
            aria-label={t('reactor.client.userSecretWallet.rotateAria', 'Rotate {{label}}', {
              label: secret.label,
            })}
          >
            {t('reactor.client.userSecretWallet.rotate', 'Rotate')}
          </Button>
          <Button
            size="small"
            color="error"
            onClick={() => setConfirming(true)}
            disabled={busy}
            aria-label={t('reactor.client.userSecretWallet.revokeAria', 'Revoke {{label}}', {
              label: secret.label,
            })}
          >
            {t('reactor.client.userSecretWallet.revoke', 'Revoke')}
          </Button>
        </>
      )}

      <Dialog open={confirming} onClose={() => (busy ? undefined : setConfirming(false))}>
        <DialogTitle>{t('reactor.client.userSecretWallet.revokeConfirm.title', 'Revoke this secret?')}</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {t(
              'reactor.client.userSecretWallet.revokeConfirm.body',
              '{{label}} will stop working for anything that uses it. The value is deleted and cannot be recovered. The entry stays in the list, marked revoked.',
              { label: secret.label },
            )}
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirming(false)} disabled={busy}>
            {t('common.cancel', 'Cancel')}
          </Button>
          <Button color="error" variant="contained" onClick={() => void handleRevoke()} disabled={busy}>
            {t('reactor.client.userSecretWallet.revokeConfirm.confirm', 'Revoke secret')}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default SecretRow;
