import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { UserSecret, UserSecretWalletProps, SecretEditorMode } from './types';
import SecretRow from './SecretRow';
import SecretEditorDialog from './SecretEditorDialog';
import {
  MUTATION_ROOT_FIELDS,
  REVOKE_USER_SECRET_MUTATION,
  USER_SECRETS_QUERY,
  readMutationResult,
} from './documents';
import { LOAD_ERROR, createTranslator, secretErrorMessage } from './messages';

interface EditorState {
  mode: SecretEditorMode;
  secret: UserSecret | null;
}

/**
 * The user's own secret wallet: list, add, rotate, revoke.
 *
 * Metadata only. The list renders label, kind, host, when the secret was last
 * used and whether it is revoked - a value is never displayed, previewed or
 * revealed (the server has no query that returns one; rotate is the only way
 * to change it).
 *
 * Shared component: it resolves Material through `reactory.getComponents` and
 * takes `reactory` plus an optional `il8n`, so it can be mounted standalone, by
 * an app route, from the chat side panel, or by the git configuration screen
 * (WP-08) without any chat coupling.
 */
const UserSecretWallet: React.FC<UserSecretWalletProps> = ({
  reactory,
  il8n,
  title,
  defaultKind,
  onChanged,
}) => {
  const {
    Material,
  } = reactory.getComponents<{ Material: Reactory.Client.Web.IMaterialModule }>(['material-ui.Material']);

  const { Box, Typography, Button, CircularProgress, Alert } = Material.MaterialCore;

  // The translator is rebuilt only when il8n changes, and `load` reads it
  // through a ref: the listing callback stays stable on `reactory` while a
  // language switch still reaches the load-error message.
  const t = useMemo(() => createTranslator(il8n), [il8n]);
  const tRef = useRef(t);
  tRef.current = t;

  const [secrets, setSecrets] = useState<UserSecret[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editor, setEditor] = useState<EditorState | null>(null);

  /**
   * Monotonic id of the most recent listing. A slower earlier response must not
   * overwrite the list a newer one already filled (add, rotate and revoke all
   * refetch).
   */
  const requestIdRef = useRef(0);

  const load = useCallback(async () => {
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setLoading(true);
    setLoadError(null);

    try {
      const result = await reactory.graphqlQuery<
        { ReactoryUserSecrets?: UserSecret[] },
        Record<string, unknown>
      >(USER_SECRETS_QUERY, {});
      if (requestId !== requestIdRef.current) return;

      const rows = result?.data?.ReactoryUserSecrets;
      if (!Array.isArray(rows)) {
        throw new Error('the ReactoryUserSecrets response carried no list');
      }
      setSecrets(rows.map((row) => ({ ...row, revoked: row.revoked === true })));
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setSecrets([]);
      setLoadError(tRef.current(LOAD_ERROR.key, LOAD_ERROR.defaultValue));
    } finally {
      if (requestId === requestIdRef.current) setLoading(false);
    }
  }, [reactory]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleRevoke = useCallback(
    async (secret: UserSecret) => {
      setActionError(null);
      try {
        const result = await reactory.graphqlMutation(REVOKE_USER_SECRET_MUTATION, {
          key: secret.key,
        });
        const outcome = readMutationResult(result, MUTATION_ROOT_FIELDS.revoke);
        if (outcome.code) {
          setActionError(secretErrorMessage(outcome.code, t));
          return;
        }
        await load();
        onChanged?.();
      } catch (error) {
        setActionError(secretErrorMessage(null, t));
      }
    },
    [reactory, load, onChanged, t],
  );

  const handleSaved = useCallback(() => {
    setActionError(null);
    void load();
    onChanged?.();
  }, [load, onChanged]);

  // Active entries first, revoked ones under them; alphabetical inside each
  // group so a refetch does not shuffle the list under the user's cursor.
  const rows = useMemo(
    () =>
      [...secrets].sort((a, b) => {
        if (a.revoked !== b.revoked) return a.revoked ? 1 : -1;
        return a.label.localeCompare(b.label);
      }),
    [secrets],
  );

  const activeCount = rows.filter((row) => !row.revoked).length;

  return (
    <Box data-testid="user-secret-wallet" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography variant="h6" component="h2">
          {title ?? t('reactor.client.userSecretWallet.title', 'My secrets')}
        </Typography>
        <Button
          variant="contained"
          size="small"
          onClick={() => setEditor({ mode: 'create', secret: null })}
          disabled={loading}
        >
          {t('reactor.client.userSecretWallet.add', 'Add secret')}
        </Button>
      </Box>

      {actionError ? (
        <Alert severity="error" onClose={() => setActionError(null)}>
          {actionError}
        </Alert>
      ) : null}

      {loading ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CircularProgress size={18} />
          <Typography variant="body2" color="text.secondary">
            {t('reactor.client.userSecretWallet.loading', 'Loading your secrets...')}
          </Typography>
        </Box>
      ) : null}

      {!loading && loadError ? (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={() => void load()}>
              {t('reactor.client.userSecretWallet.retry', 'Retry')}
            </Button>
          }
        >
          {loadError}
        </Alert>
      ) : null}

      {!loading && !loadError && rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t(
            'reactor.client.userSecretWallet.empty',
            'You have not added any secrets yet. Add one to let tools and git use it without pasting it again.',
          )}
        </Typography>
      ) : null}

      {!loading && !loadError && rows.length > 0 ? (
        <Box role="list" aria-label={t('reactor.client.userSecretWallet.listAria', 'Your secrets')} sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          {rows.map((secret) => (
            <SecretRow
              key={secret.key}
              secret={secret}
              il8n={il8n}
              Material={Material}
              onRotate={(row) => setEditor({ mode: 'rotate', secret: row })}
              onRevoke={handleRevoke}
            />
          ))}
        </Box>
      ) : null}

      {!loading && !loadError && rows.length > 0 && activeCount === 0 ? (
        <Typography variant="caption" color="text.secondary">
          {t(
            'reactor.client.userSecretWallet.allRevoked',
            'Every secret here is revoked. Add a new one to keep going.',
          )}
        </Typography>
      ) : null}

      {editor ? (
        <SecretEditorDialog
          open
          mode={editor.mode}
          secret={editor.secret}
          reactory={reactory}
          il8n={il8n}
          defaultKind={defaultKind}
          Material={Material}
          onClose={() => setEditor(null)}
          onSaved={handleSaved}
        />
      ) : null}
    </Box>
  );
};

/**
 * FQN: core.UserSecretWallet@1.0.0
 *
 * Registered so the wallet can be mounted by FQN - from an app route, from the
 * chat side panel, or by another shared component - without importing it.
 * `wrapWithApi: true` injects the `reactory` prop, so a consumer only supplies
 * `il8n` (and any of `title` / `defaultKind`).
 *
 * Roles mirror the resolvers: every secret call is scoped to `context.user._id`
 * and requires USER or ADMIN.
 */
export const UserSecretWalletComponentDefinition: Reactory.IReactoryComponentDefinition<typeof UserSecretWallet> & { wrapWithApi?: boolean } = {
  nameSpace: 'core',
  name: 'UserSecretWallet',
  version: '1.0.0',
  component: UserSecretWallet,
  description:
    'The signed-in user\'s secret wallet: lists their stored credentials (label, kind, host, last used, revoked) ' +
    'and adds, rotates and revokes them. Never displays a secret value - rotate is the only path. ' +
    'Shared and self-sufficient, so it mounts standalone, from an app route or inside the chat side panel.',
  tags: ['secret', 'wallet', 'credentials', 'pat', 'git', 'user', 'shared'],
  roles: ['USER', 'ADMIN'],
  wrapWithApi: true,
};

export default UserSecretWallet;
