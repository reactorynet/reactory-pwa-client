import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GitConfigurationProps, GitRemoteRowModel, UserSecret, WorkspaceInfo } from './types';
import GitRemoteRow from './GitRemoteRow';
import SecretEditorDialog from '../UserSecretWallet/SecretEditorDialog';
import {
  MUTATION_ROOT_FIELDS,
  REVOKE_USER_SECRET_MUTATION,
  USER_SECRETS_QUERY,
  readMutationResult,
} from '../UserSecretWallet/documents';
import { secretErrorMessage } from '../UserSecretWallet/messages';
import { WORKSPACE_QUERY, readWorkspaceResult } from './documents';
import { LOAD_ERROR, WALLET_ERROR, createTranslator, workspaceErrorMessage } from './messages';
import { buildRemoteRows, normalizeHost, resolveSelectedKey, secretsForHost } from './remotes';

/**
 * The git configuration screen: the remotes of the open workspace, the host
 * derived from each remote's `webUrl`, and the wallet credential bound to that
 * host.
 *
 * It is a **pure consumer** of the user secret wallet (WP-06). Every write goes
 * through the wallet's own mutations - `ReactorySaveUserSecret` from the
 * editor, `ReactoryRevokeUserSecret` from "Remove token" - and every read is
 * the wallet's metadata list. There is no store of its own: nothing is written
 * to the workspace folder, `.git/config`, `~/.git-credentials` or an `.env`, and
 * no secret value is ever rendered (the server never sends one back).
 *
 * The credential bound to a host is *derived*: the active wallet entries whose
 * `host` is that host, most recently used first. That is also how WP-07's
 * runner resolves a credential when the caller sends no `credentialRef`, so the
 * screen and the git operations agree without either of them storing a binding.
 * The choice the user makes here is reported to the parent through
 * `onCredentialChange`, which is what WP-10 passes on as `credentialRef`.
 *
 * Shared component: it resolves Material through `reactory.getComponents` and
 * takes `reactory` plus an optional `il8n`, so the chat can mount it (through
 * `GitConfigDialog`) without any chat coupling.
 */
const GitConfiguration: React.FC<GitConfigurationProps> = ({
  reactory,
  il8n,
  workspacePath,
  title,
  credentialRefs,
  onCredentialChange,
  onChanged,
}) => {
  const { Material } = reactory.getComponents<{ Material: Reactory.Client.Web.IMaterialModule }>([
    'material-ui.Material',
  ]);
  const { Box, Typography, Button, CircularProgress, Alert } = Material.MaterialCore;

  // `load` reads the translator through a ref, so the listing callbacks stay
  // stable on `reactory` while a language switch still reaches the messages.
  const t = useMemo(() => createTranslator(il8n), [il8n]);
  const tRef = useRef(t);
  tRef.current = t;

  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null);
  const [secrets, setSecrets] = useState<UserSecret[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [secretsError, setSecretsError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  /** The host being revoked, so its row shows it is busy. */
  const [busyHost, setBusyHost] = useState<string | null>(null);
  /** The host whose wallet editor is open. */
  const [editorHost, setEditorHost] = useState<string | null>(null);
  /** The wallet key the user chose per host in this session. */
  const [selectedByHost, setSelectedByHost] = useState<Record<string, string>>({});

  /**
   * Monotonic ids: a slower earlier response must not overwrite the workspace
   * (or the wallet) a newer one already filled.
   */
  const workspaceRequestRef = useRef(0);
  const secretsRequestRef = useRef(0);

  const loadWorkspace = useCallback(async () => {
    const requestId = workspaceRequestRef.current + 1;
    workspaceRequestRef.current = requestId;
    setLoading(true);
    setLoadError(null);

    try {
      const result = await reactory.graphqlQuery<
        { ReactoryWorkspace?: unknown },
        { workspace: string }
      >(WORKSPACE_QUERY, { workspace: workspacePath });
      if (requestId !== workspaceRequestRef.current) return;

      const outcome = readWorkspaceResult(result);
      if (outcome.code) {
        setWorkspace(null);
        setLoadError(workspaceErrorMessage(outcome.code, tRef.current));
        return;
      }
      setWorkspace(outcome.workspace ?? null);
    } catch (error) {
      if (requestId !== workspaceRequestRef.current) return;
      setWorkspace(null);
      setLoadError(tRef.current(LOAD_ERROR.key, LOAD_ERROR.defaultValue));
    } finally {
      if (requestId === workspaceRequestRef.current) setLoading(false);
    }
  }, [reactory, workspacePath]);

  /** Read the wallet's metadata list. Returns the fresh list, or null on failure. */
  const loadSecrets = useCallback(async (): Promise<UserSecret[] | null> => {
    const requestId = secretsRequestRef.current + 1;
    secretsRequestRef.current = requestId;

    try {
      const result = await reactory.graphqlQuery<
        { ReactoryUserSecrets?: UserSecret[] },
        Record<string, unknown>
      >(USER_SECRETS_QUERY, {});
      if (requestId !== secretsRequestRef.current) return null;

      const rows = result?.data?.ReactoryUserSecrets;
      if (!Array.isArray(rows)) {
        setSecrets([]);
        setSecretsError(tRef.current(WALLET_ERROR.key, WALLET_ERROR.defaultValue));
        return null;
      }
      const next = rows.map((row) => ({ ...row, revoked: row.revoked === true }));
      setSecrets(next);
      setSecretsError(null);
      return next;
    } catch (error) {
      if (requestId !== secretsRequestRef.current) return null;
      setSecrets([]);
      setSecretsError(tRef.current(WALLET_ERROR.key, WALLET_ERROR.defaultValue));
      return null;
    }
  }, [reactory]);

  useEffect(() => {
    void loadWorkspace();
    void loadSecrets();
  }, [loadWorkspace, loadSecrets]);

  const rows: GitRemoteRowModel[] = useMemo(() => buildRemoteRows(workspace), [workspace]);

  /** The wallet key a host is bound to: the user's choice here, else the parent's, else the newest entry. */
  const selectedKeyFor = useCallback(
    (host: string | null): string | null => {
      const hostKey = normalizeHost(host);
      if (!hostKey) return null;
      const candidates = secretsForHost(secrets, hostKey);
      const preferred = selectedByHost[hostKey] ?? credentialRefs?.[hostKey];
      return resolveSelectedKey(candidates, preferred);
    },
    [secrets, selectedByHost, credentialRefs],
  );

  const handleSetToken = useCallback((row: GitRemoteRowModel) => {
    setActionError(null);
    setEditorHost(row.host);
  }, []);

  const handleSelectSecret = useCallback(
    (row: GitRemoteRowModel, entry: UserSecret) => {
      const hostKey = normalizeHost(row.host);
      setSelectedByHost((previous) => ({ ...previous, [hostKey]: entry.key }));
      onCredentialChange?.(hostKey, entry.key);
    },
    [onCredentialChange],
  );

  const handleRemoveToken = useCallback(
    async (row: GitRemoteRowModel, entry: UserSecret) => {
      const hostKey = normalizeHost(row.host);
      setActionError(null);
      setBusyHost(hostKey);
      try {
        const result = await reactory.graphqlMutation(REVOKE_USER_SECRET_MUTATION, {
          key: entry.key,
        });
        const outcome = readMutationResult(result, MUTATION_ROOT_FIELDS.revoke);
        if (outcome.code) {
          setActionError(secretErrorMessage(outcome.code, t));
          return;
        }

        // The binding is derived, so revoking is all it takes; the row falls
        // back to the host's next entry, or to "Set token".
        setSelectedByHost((previous) => {
          const next = { ...previous };
          delete next[hostKey];
          return next;
        });
        const fresh = await loadSecrets();
        onCredentialChange?.(hostKey, fresh ? resolveSelectedKey(secretsForHost(fresh, hostKey)) : null);
        onChanged?.();
      } catch (error) {
        setActionError(secretErrorMessage(null, t));
      } finally {
        setBusyHost(null);
      }
    },
    [reactory, loadSecrets, onCredentialChange, onChanged, t],
  );

  const handleSaved = useCallback(
    async (key: string) => {
      const hostKey = normalizeHost(editorHost);
      setActionError(null);
      if (hostKey) {
        setSelectedByHost((previous) => ({ ...previous, [hostKey]: key }));
      }
      await loadSecrets();
      if (hostKey) onCredentialChange?.(hostKey, key);
      onChanged?.();
    },
    [editorHost, loadSecrets, onCredentialChange, onChanged],
  );

  const heading = title ?? t('reactor.client.gitConfiguration.title', 'Git configuration');

  return (
    <Box data-testid="git-configuration" sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
      <Box>
        <Typography variant="h6" component="h2">
          {heading}
        </Typography>
        {workspace ? (
          <Typography variant="caption" color="text.secondary" component="div" data-testid="git-configuration-workspace">
            {workspace.name}
          </Typography>
        ) : null}
        <Typography variant="caption" color="text.secondary" component="div">
          {t(
            'reactor.client.gitConfiguration.hint',
            'Tokens are stored in your secret wallet. Nothing is written to the workspace folder or to ~/.git-credentials.',
          )}
        </Typography>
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
            {t('reactor.client.gitConfiguration.loading', 'Loading the workspace...')}
          </Typography>
        </Box>
      ) : null}

      {!loading && loadError ? (
        <Alert
          severity="error"
          action={
            <Button size="small" onClick={() => void loadWorkspace()}>
              {t('reactor.client.gitConfiguration.retry', 'Retry')}
            </Button>
          }
        >
          {loadError}
        </Alert>
      ) : null}

      {!loading && !loadError && secretsError ? (
        <Alert
          severity="warning"
          action={
            <Button size="small" onClick={() => void loadSecrets()}>
              {t('reactor.client.gitConfiguration.retry', 'Retry')}
            </Button>
          }
        >
          {secretsError}
        </Alert>
      ) : null}

      {!loading && !loadError && rows.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          {t(
            'reactor.client.gitConfiguration.noRemotes',
            'This workspace has no git remotes, so there is no token to set.',
          )}
        </Typography>
      ) : null}

      {!loading && !loadError && rows.length > 0 ? (
        <Box
          role="list"
          aria-label={t('reactor.client.gitConfiguration.listAria', 'Git remotes')}
          sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}
        >
          {rows.map((row) => (
            <GitRemoteRow
              key={row.id}
              row={row}
              il8n={il8n}
              Material={Material}
              candidates={secretsForHost(secrets, row.host)}
              selectedKey={selectedKeyFor(row.host)}
              busy={Boolean(row.host) && busyHost === normalizeHost(row.host)}
              onSetToken={handleSetToken}
              onSelectSecret={handleSelectSecret}
              onRemoveToken={handleRemoveToken}
            />
          ))}
        </Box>
      ) : null}

      {editorHost ? (
        <SecretEditorDialog
          open
          mode="create"
          reactory={reactory}
          il8n={il8n}
          defaultKind="GIT_HOST_TOKEN"
          defaultHost={editorHost}
          Material={Material}
          onClose={() => setEditorHost(null)}
          onSaved={handleSaved}
        />
      ) : null}
    </Box>
  );
};

/**
 * FQN: core.GitConfiguration@1.0.0
 *
 * Registered so the screen can be mounted by FQN - from an app route, from the
 * chat side panel, or by another shared component - without importing it.
 * `wrapWithApi: true` injects the `reactory` prop; a consumer supplies
 * `workspacePath` (and any of `il8n` / `credentialRefs`).
 *
 * Roles mirror the resolvers: `ReactoryWorkspace` and every secret call require
 * USER or ADMIN and are scoped to the signed-in user.
 */
export const GitConfigurationComponentDefinition: Reactory.IReactoryComponentDefinition<
  typeof GitConfiguration
> & { wrapWithApi?: boolean } = {
  nameSpace: 'core',
  name: 'GitConfiguration',
  version: '1.0.0',
  component: GitConfiguration,
  description:
    'The git remotes of the open workspace with the wallet credential bound to each host. ' +
    'Sets a token through the wallet editor, picks an existing wallet entry, or revokes one. ' +
    'Never shows a remote URL or a secret value, and stores nothing of its own.',
  tags: ['git', 'remote', 'credentials', 'pat', 'wallet', 'workspace', 'shared'],
  roles: ['USER', 'ADMIN'],
  wrapWithApi: true,
};

export default GitConfiguration;
