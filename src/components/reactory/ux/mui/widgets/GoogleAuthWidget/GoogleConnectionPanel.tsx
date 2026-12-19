/**
 * GoogleConnectionPanel (`google.GoogleConnectionPanel@1.0.0`)
 * -----------------------------------------------------------
 * Lets the signed-in user manage their Google Workspace connection:
 *
 *   - see whether it works, and why not when Google stopped accepting it
 *     (`needsReconnect`);
 *   - pick the services to grant and go through Google's consent screen to
 *     connect, reconnect or add access;
 *   - disconnect, which revokes the grant at Google and deletes the stored
 *     credentials on the server.
 *
 * The consent screen opens in the same tab. The server's OAuth callback brings
 * the user back to this page (`returnTo`) with `google=connected` or
 * `google=error&reason=...`, which the panel reads once, shows, and removes
 * from the address bar. In a profile section, `returnSection` makes the
 * profile reopen on that section.
 *
 * The connection is always the signed-in user's own: the server reads the user
 * from the session, so the panel takes no user id.
 *
 * When the server has no Google module (its schema lacks the fields), the panel
 * says so, or renders nothing with `hideWhenUnavailable`.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { gql } from '@apollo/client';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  FormControlLabel,
  FormGroup,
  IconButton,
  Link,
  Paper,
  Stack,
  Tooltip,
  Typography,
} from '@mui/material';
import GoogleIcon from '@mui/icons-material/Google';
import RefreshIcon from '@mui/icons-material/Refresh';
import { useReactory } from '@reactory/client-core/api';
import {
  ConsentReturn,
  GOOGLE_ACCOUNT_PERMISSIONS_URL,
  GOOGLE_AUTH_URL_QUERY,
  GOOGLE_CONNECTION_STATUS_QUERY,
  GOOGLE_DISCONNECT_MUTATION,
  GOOGLE_SERVICE_OPTIONS,
  GoogleConnection,
  GoogleDisconnectResult,
  buildReturnTo,
  describeConsentError,
  describeReconnect,
  errorMessage,
  grantedServiceKeys,
  isGoogleUnavailableError,
  readConsentReturn,
  withoutConsentReturn,
} from './googleConnection';

export interface GoogleConnectionPanelProps {
  /** The Reactory SDK; read from context when not given. */
  reactory?: any;
  /** Service keys to offer, from gmail, calendar, drive, docs, sheets, contacts, tasks. Default: all. */
  services?: string[];
  /** The page Google returns to, as a path on this application. Default: the current page. */
  returnTo?: string;
  /** Profile section to reopen when Google returns to the page. */
  returnSection?: string;
  /** Render nothing when the server has no Google module. Default: show a note. */
  hideWhenUnavailable?: boolean;
  /** Heading. Default: 'Google Workspace'. */
  title?: string;
  /** Opens the Google sign-in URL. Default: in this tab, so Google returns here. */
  onNavigate?: (url: string) => void;
}

type Phase = 'loading' | 'ready' | 'unavailable' | 'failed';

const STATUS_LABELS: Record<string, string> = {
  CONNECTED: 'Connected',
  PARTIAL_ACCESS: 'Connected',
  TOKEN_EXPIRED: 'Needs reconnecting',
  REVOKED: 'Needs reconnecting',
  AUTHORIZING: 'Connecting',
  DISCONNECTED: 'Not connected',
};

const formatDate = (value?: string | null): string | null => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { dateStyle: 'medium' } as any);
};

export const GoogleConnectionPanel: React.FC<GoogleConnectionPanelProps> = (props) => {
  const contextReactory = useReactory() as any;
  const reactory = props.reactory || contextReactory;
  const {
    services,
    returnTo,
    returnSection,
    hideWhenUnavailable = false,
    title = 'Google Workspace',
    onNavigate,
  } = props;

  const offered = useMemo(
    () =>
      services && services.length > 0
        ? GOOGLE_SERVICE_OPTIONS.filter((option) => services.includes(option.key))
        : GOOGLE_SERVICE_OPTIONS,
    [services],
  );

  const [phase, setPhase] = useState<Phase>('loading');
  const [connection, setConnection] = useState<GoogleConnection | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [busy, setBusy] = useState<'consent' | 'disconnect' | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [consentReturn, setConsentReturn] = useState<ConsentReturn | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [disconnected, setDisconnected] = useState<GoogleDisconnectResult | null>(null);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Read the consent outcome the callback put on the URL once, then take it off.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const outcome = readConsentReturn(window.location.search);
    if (!outcome) return;
    setConsentReturn(outcome);
    if (outcome.outcome === 'error') {
      reactory?.log?.('Google consent did not complete', { reason: outcome.reason }, 'warning');
    }
    const { pathname, search, hash } = window.location;
    window.history.replaceState(window.history.state, '', withoutConsentReturn(pathname, search, hash));
  }, [reactory]);

  const loadStatus = useCallback(async () => {
    setPhase((current) => (current === 'ready' ? current : 'loading'));
    setLoadError(null);
    try {
      // The Apollo client directly, not reactory.graphqlQuery: on a server
      // without the Google module the query fails validation, and the SDK
      // would show that as a network error notification.
      const result: any = reactory?.client?.query
        ? await reactory.client.query({ query: gql(GOOGLE_CONNECTION_STATUS_QUERY), fetchPolicy: 'network-only' })
        : await reactory.graphqlQuery(GOOGLE_CONNECTION_STATUS_QUERY, {}, { fetchPolicy: 'network-only' });
      if (!mountedRef.current) return;
      if (isGoogleUnavailableError(result)) {
        setPhase('unavailable');
        return;
      }
      const status: GoogleConnection | null = result?.data?.googleConnectionStatus ?? null;
      if (!status) {
        throw new Error(errorMessage(result, 'The server did not return the Google connection.'));
      }
      setConnection(status);
      setSelected(status.needsReconnect || status.status === 'DISCONNECTED' ? grantedServiceKeys(status) : []);
      setPhase('ready');
    } catch (error) {
      if (!mountedRef.current) return;
      if (isGoogleUnavailableError(error)) {
        setPhase('unavailable');
        return;
      }
      setLoadError(errorMessage(error, 'Could not load the Google connection.'));
      setPhase('failed');
    }
  }, [reactory]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus]);

  const granted = useMemo(() => grantedServiceKeys(connection), [connection]);
  const isDisconnected = !connection || connection.status === 'DISCONNECTED';
  const needsReconnect = Boolean(connection?.needsReconnect);
  // Granted services stay granted on a working connection; Google adds new
  // ones to them. On a new or broken connection every service is a choice.
  const lockGranted = !isDisconnected && !needsReconnect;
  const newSelections = selected.filter((key) => !lockGranted || !granted.includes(key));

  const toggle = (key: string) => {
    setSelected((current) => (current.includes(key) ? current.filter((k) => k !== key) : [...current, key]));
  };

  const startConsent = useCallback(async () => {
    if (busy) return;
    setBusy('consent');
    setActionError(null);
    try {
      const scopes = Array.from(new Set(lockGranted ? [...granted, ...selected] : selected));
      const target =
        returnTo ||
        buildReturnTo(
          { pathname: window.location.pathname, search: window.location.search, hash: window.location.hash },
          returnSection,
        );
      const result: any = await reactory.graphqlQuery(
        GOOGLE_AUTH_URL_QUERY,
        { scopes, returnTo: target },
        { fetchPolicy: 'network-only' },
      );
      const url: string | undefined = result?.data?.googleAuthUrl?.url;
      if (!url) throw new Error(errorMessage(result, 'The server did not return a Google sign-in link.'));
      if (onNavigate) onNavigate(url);
      else window.location.assign(url);
    } catch (error) {
      if (mountedRef.current) setActionError(errorMessage(error, 'Could not start the Google sign-in.'));
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  }, [busy, lockGranted, granted, selected, returnTo, returnSection, reactory, onNavigate]);

  const disconnect = useCallback(async () => {
    setConfirmOpen(false);
    setBusy('disconnect');
    setActionError(null);
    setConsentReturn(null);
    try {
      const result: any = await reactory.graphqlMutation(GOOGLE_DISCONNECT_MUTATION, {});
      const outcome: GoogleDisconnectResult | undefined = result?.data?.googleDisconnectAccount;
      if (!outcome) throw new Error(errorMessage(result, 'The server did not confirm the disconnect.'));
      if (!mountedRef.current) return;
      setDisconnected(outcome);
      await loadStatus();
    } catch (error) {
      if (mountedRef.current) setActionError(errorMessage(error, 'Could not disconnect Google.'));
    } finally {
      if (mountedRef.current) setBusy(null);
    }
  }, [reactory, loadStatus]);

  if (phase === 'unavailable' && hideWhenUnavailable) return null;

  const statusLabel = needsReconnect
    ? 'Needs reconnecting'
    : STATUS_LABELS[connection?.status || 'DISCONNECTED'] || connection?.status || 'Unknown';
  const statusColor: 'success' | 'warning' | 'default' = needsReconnect
    ? 'warning'
    : isDisconnected
      ? 'default'
      : 'success';

  const primaryLabel = isDisconnected ? 'Connect Google' : needsReconnect ? 'Reconnect Google' : 'Grant access';
  const primaryDisabled = Boolean(busy) || newSelections.length === 0;
  const connectedSince = formatDate(connection?.connectedAt);
  const offeredLabels = offered
    .filter((option) => granted.includes(option.key))
    .map((option) => option.label);

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }} data-testid="google-connection-panel">
      <Stack direction="row" spacing={1.5} sx={{ alignItems: 'center', mb: 2 }}>
        <GoogleIcon color="action" />
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h6" component="h2">
            {title}
          </Typography>
          {phase === 'ready' && connection?.email && (
            <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
              {connection.email}
              {connectedSince && !isDisconnected ? ` · connected ${connectedSince}` : ''}
            </Typography>
          )}
        </Box>
        {phase === 'ready' && (
          <Chip label={statusLabel} color={statusColor} variant={statusColor === 'default' ? 'outlined' : 'filled'} />
        )}
        {(phase === 'ready' || phase === 'failed') && (
          <Tooltip title="Check again">
            <span>
              <IconButton aria-label="Check the Google connection again" onClick={() => void loadStatus()} disabled={Boolean(busy)}>
                <RefreshIcon />
              </IconButton>
            </span>
          </Tooltip>
        )}
      </Stack>

      {consentReturn?.outcome === 'error' && (
        <Alert severity="error" onClose={() => setConsentReturn(null)} sx={{ mb: 2 }}>
          {describeConsentError(consentReturn.reason)}
        </Alert>
      )}

      {/* Anyone can write google=connected into a link, so success is shown
          only once the status confirms a working connection. */}
      {consentReturn?.outcome === 'connected' && phase === 'ready' && (
        <Alert
          severity={!isDisconnected && !needsReconnect ? 'success' : 'warning'}
          onClose={() => setConsentReturn(null)}
          sx={{ mb: 2 }}
        >
          {!isDisconnected && !needsReconnect
            ? 'Google is connected. The services you approved are ready to use.'
            : 'Google sent you back, but this app has no working connection. Try connecting again.'}
        </Alert>
      )}

      {disconnected && (
        <Alert severity={disconnected.revokedAtGoogle ? 'success' : 'warning'} onClose={() => setDisconnected(null)} sx={{ mb: 2 }}>
          {disconnected.revokedAtGoogle ? (
            'Google is disconnected and access was removed from your Google Account.'
          ) : (
            <>
              Google is disconnected here, but Google did not confirm that access was removed. To be sure, remove
              this app in your{' '}
              <Link href={GOOGLE_ACCOUNT_PERMISSIONS_URL} target="_blank" rel="noopener noreferrer">
                Google Account permissions
              </Link>
              .
            </>
          )}
        </Alert>
      )}

      {phase === 'loading' && (
        <Stack direction="row" spacing={1} sx={{ alignItems: 'center', py: 2 }}>
          <CircularProgress size={18} />
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            Checking the Google connection…
          </Typography>
        </Stack>
      )}

      {phase === 'unavailable' && (
        <Alert severity="info">Google Workspace is not set up on this server.</Alert>
      )}

      {phase === 'failed' && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void loadStatus()}>
              Try again
            </Button>
          }
        >
          {loadError}
        </Alert>
      )}

      {phase === 'ready' && connection && (
        <>
          {needsReconnect && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {describeReconnect(connection)}
            </Alert>
          )}

          <Typography variant="subtitle2" component="h3" sx={{ mb: 0.5 }}>
            Services
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mb: 1 }}>
            {isDisconnected
              ? 'Choose what this app may use in your Google account. You can add more later.'
              : needsReconnect
                ? 'Choose the services to reconnect.'
                : 'Ticked services are granted. Tick more to ask Google for access to them.'}
          </Typography>

          <FormGroup sx={{ mb: 2 }}>
            {offered.map((option) => {
              const isGranted = granted.includes(option.key);
              const locked = lockGranted && isGranted;
              return (
                <FormControlLabel
                  key={option.key}
                  sx={{ alignItems: 'flex-start', mb: 0.5 }}
                  control={
                    <Checkbox
                      checked={locked || selected.includes(option.key)}
                      disabled={locked || Boolean(busy)}
                      onChange={() => toggle(option.key)}
                      sx={{ pt: 0.5 }}
                    />
                  }
                  label={
                    <Box sx={{ pt: 0.75 }}>
                      <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography variant="body2" component="span" sx={{ fontWeight: 500 }}>
                          {option.label}
                        </Typography>
                        {locked && <Chip label="Granted" size="small" color="success" variant="outlined" />}
                      </Stack>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {option.description}
                      </Typography>
                    </Box>
                  }
                />
              );
            })}
          </FormGroup>

          {actionError && (
            <Alert severity="error" onClose={() => setActionError(null)} sx={{ mb: 2 }}>
              {actionError}
            </Alert>
          )}

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ alignItems: { sm: 'center' } }}>
            <Button
              variant="contained"
              onClick={() => void startConsent()}
              disabled={primaryDisabled}
              startIcon={busy === 'consent' ? <CircularProgress size={16} color="inherit" /> : <GoogleIcon />}
            >
              {primaryLabel}
            </Button>
            {!isDisconnected && (
              <Button
                variant="outlined"
                color="error"
                onClick={() => setConfirmOpen(true)}
                disabled={Boolean(busy)}
                startIcon={busy === 'disconnect' ? <CircularProgress size={16} color="inherit" /> : undefined}
              >
                Disconnect
              </Button>
            )}
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              {newSelections.length === 0 && !isDisconnected && !needsReconnect
                ? 'Every service offered here is granted.'
                : 'Google asks you to approve, then brings you back here.'}
            </Typography>
          </Stack>
        </>
      )}

      <Dialog open={confirmOpen} onClose={() => setConfirmOpen(false)} aria-labelledby="google-disconnect-title">
        <DialogTitle id="google-disconnect-title">Disconnect Google?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            This app will stop using {connection?.email || 'your Google account'}
            {offeredLabels.length > 0 ? ` (${offeredLabels.join(', ')})` : ''}, and Google is asked to remove its
            access. Nothing in your Google account is deleted. You can connect again at any time.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setConfirmOpen(false)}>Cancel</Button>
          <Button color="error" variant="contained" onClick={() => void disconnect()}>
            Disconnect
          </Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
};

export default GoogleConnectionPanel;
