import React from 'react';
import type { GitRemoteRowProps, UserSecret } from './types';
import { createTranslator } from './messages';

/**
 * One remote of the workspace.
 *
 * The row shows the remote's **name**, the **host** derived from `webUrl`, and
 * the wallet entry bound to that host - as a label. It never shows a remote
 * URL: the URL is not selected by the query, and the row has no field to render
 * it from. It never shows a secret value either: the wallet answers metadata
 * only, and there is nothing to display even if the row asked.
 *
 * Three actions, all of them wallet operations:
 *
 *  - "Set token" opens the wallet's `SecretEditorDialog` for this host
 *    (`kind: GIT_HOST_TOKEN`, host prefilled). The value lands in the wallet.
 *  - "Use an existing token" picks one of the entries the wallet already holds
 *    for this host instead of adding another.
 *  - "Remove token" revokes the bound entry (`ReactoryRevokeUserSecret`), which
 *    returns the row to "Set token".
 *
 * Nothing here is stored anywhere else - not in the workspace folder, not in
 * `.git/config`, not in `~/.git-credentials`.
 */
const GitRemoteRow: React.FC<GitRemoteRowProps> = ({
  row,
  il8n,
  Material,
  candidates,
  selectedKey,
  busy = false,
  onSetToken,
  onSelectSecret,
  onRemoveToken,
}) => {
  const { Box, Typography, Button, FormControl, InputLabel, Select, MenuItem } = Material.MaterialCore;

  const t = createTranslator(il8n);

  const bound: UserSecret | null =
    candidates.find((candidate) => candidate.key === selectedKey) ?? candidates[0] ?? null;

  const canBind = Boolean(row.host);
  const hostLabel = row.host
    ? row.host
    : t('reactor.client.gitConfiguration.noHost', 'No web host');

  const selectLabel = t('reactor.client.gitConfiguration.useExisting', 'Use an existing token');

  return (
    <Box
      data-testid={`git-remote-row-${row.id}`}
      data-remote={row.name}
      data-host={row.host ?? ''}
      data-bound-key={bound ? bound.key : ''}
      role="listitem"
      sx={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 1,
        flexWrap: 'wrap',
        p: 1,
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <Typography variant="subtitle2" noWrap>
          {row.name}
        </Typography>
        <Typography variant="caption" color="text.secondary" component="div">
          <span>{hostLabel}</span>
          {row.folder ? <span>{` · ${row.folder}`}</span> : null}
        </Typography>
      </Box>

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
        {bound ? (
          <Typography variant="caption" color="text.secondary" data-testid="git-remote-bound">
            {t('reactor.client.gitConfiguration.boundTo', 'Using {{label}}', { label: bound.label })}
          </Typography>
        ) : null}

        {canBind && candidates.length > 1 ? (
          <FormControl size="small" disabled={busy}>
            <InputLabel id={`git-remote-token-label-${row.id}`}>{selectLabel}</InputLabel>
            <Select
              labelId={`git-remote-token-label-${row.id}`}
              label={selectLabel}
              value={bound ? bound.key : ''}
              onChange={(event) => {
                const next = candidates.find(
                  (candidate) => candidate.key === String((event.target as { value: unknown }).value),
                );
                if (next) onSelectSecret(row, next);
              }}
            >
              {candidates.map((candidate) => (
                <MenuItem key={candidate.key} value={candidate.key}>
                  {candidate.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        ) : null}

        {canBind && bound ? (
          <Button
            size="small"
            color="error"
            onClick={() => onRemoveToken(row, bound)}
            disabled={busy}
          >
            {t('reactor.client.gitConfiguration.removeToken', 'Remove token')}
          </Button>
        ) : null}

        {canBind && !bound ? (
          <Button
            size="small"
            variant="contained"
            onClick={() => onSetToken(row)}
            disabled={busy}
          >
            {t('reactor.client.gitConfiguration.setToken', 'Set token')}
          </Button>
        ) : null}
      </Box>
    </Box>
  );
};

export default GitRemoteRow;
