/**
 * Queries and helpers for the Google connection panel.
 *
 * Kept apart from the component so the rules (which services exist, how the
 * consent return is read, when the server has no Google module) are tested on
 * their own.
 */

/** One Google service the user can grant, as the server's `services` list names it. */
export interface GoogleServiceOption {
  key: string;
  label: string;
  description: string;
}

/**
 * The services the server reports in `GoogleConnection.services`, in its order.
 * Keys are the server's service keys; each asks for the full (read and write)
 * scope set of that service.
 */
export const GOOGLE_SERVICE_OPTIONS: GoogleServiceOption[] = [
  { key: 'gmail', label: 'Gmail', description: 'Read, organise and send email' },
  { key: 'calendar', label: 'Calendar', description: 'See and change events on your calendars' },
  { key: 'drive', label: 'Drive', description: 'See, create and change files in Drive' },
  { key: 'docs', label: 'Docs', description: 'Read and edit documents' },
  { key: 'sheets', label: 'Sheets', description: 'Read and edit spreadsheets' },
  { key: 'slides', label: 'Slides', description: 'Read and edit presentations' },
  { key: 'contacts', label: 'Contacts', description: 'See and change contacts' },
  { key: 'tasks', label: 'Tasks', description: 'See and change task lists and tasks' },
];

export interface GoogleServiceAccess {
  service: string;
  granted: boolean;
  missingScopes: string[];
}

export interface GoogleConnection {
  status: string;
  email?: string | null;
  connectedAt?: string | null;
  lastRefreshedAt?: string | null;
  needsReconnect: boolean;
  reconnectReason?: string | null;
  refreshFailedAt?: string | null;
  grantedScopes: string[];
  missingScopes: string[];
  services: GoogleServiceAccess[];
}

export interface GoogleDisconnectResult {
  removed: boolean;
  revokedAtGoogle: boolean;
  googleEmail?: string | null;
}

/** `verify` refreshes a due token first, so a grant Google rejected shows up here. */
export const GOOGLE_CONNECTION_STATUS_QUERY = `
  query GoogleConnectionPanelStatus {
    googleConnectionStatus(verify: true) {
      status
      email
      connectedAt
      lastRefreshedAt
      needsReconnect
      reconnectReason
      refreshFailedAt
      grantedScopes
      missingScopes
      services {
        service
        granted
        missingScopes
      }
    }
  }
`;

export const GOOGLE_AUTH_URL_QUERY = `
  query GoogleConnectionPanelAuthUrl($scopes: [String!], $returnTo: String) {
    googleAuthUrl(scopes: $scopes, returnTo: $returnTo) {
      url
    }
  }
`;

export const GOOGLE_DISCONNECT_MUTATION = `
  mutation GoogleConnectionPanelDisconnect {
    googleDisconnectAccount {
      removed
      revokedAtGoogle
      googleEmail
    }
  }
`;

/** Where a user removes an app's access to their Google Account themselves. */
export const GOOGLE_ACCOUNT_PERMISSIONS_URL = 'https://myaccount.google.com/permissions';

/** The query parameters the server's OAuth callback adds to the return page. */
export const RETURN_STATUS_PARAMS = ['google', 'reason'];

export interface ConsentReturn {
  outcome: 'connected' | 'error';
  reason?: string;
}

/** Read the outcome the OAuth callback put on the page URL, if any. */
export const readConsentReturn = (search: string): ConsentReturn | null => {
  const params = new URLSearchParams(search);
  const outcome = params.get('google');
  if (outcome !== 'connected' && outcome !== 'error') return null;
  const reason = params.get('reason') || undefined;
  return outcome === 'error' ? { outcome, reason } : { outcome };
};

/** The page URL without the callback's status parameters. */
export const withoutConsentReturn = (pathname: string, search: string, hash = ''): string => {
  const params = new URLSearchParams(search);
  RETURN_STATUS_PARAMS.forEach((name) => params.delete(name));
  const query = params.toString();
  return `${pathname}${query ? `?${query}` : ''}${hash}`;
};

/**
 * The page Google should send the user back to: the current page, with
 * `section` set when the panel sits in a profile section, so the profile opens
 * on it again. The server only accepts a path on the client application.
 */
export const buildReturnTo = (
  location: { pathname: string; search: string; hash?: string },
  section?: string,
): string => {
  const params = new URLSearchParams(location.search);
  RETURN_STATUS_PARAMS.forEach((name) => params.delete(name));
  if (section) params.set('section', section);
  const query = params.toString();
  return `${location.pathname}${query ? `?${query}` : ''}${location.hash || ''}`;
};

/** A plain-language explanation of a consent failure reason. */
export const describeConsentError = (reason?: string): string => {
  switch (reason) {
    case 'access_denied':
      return 'You cancelled the Google sign-in, so nothing changed.';
    case 'missing_params':
      return 'Google did not send back the details needed to finish connecting. Try again.';
    case 'Invalid or expired OAuth state parameter':
      return 'The Google sign-in took too long or was already used. Start again.';
    default:
      // The reason comes from the page URL, so anyone can write it: it is not
      // shown, only a fixed message.
      return 'Google could not be connected. Try again.';
  }
};

/** Why the connection needs the user to sign in again, in plain language. */
export const describeReconnect = (connection: GoogleConnection): string => {
  if (connection.reconnectReason === 'revoked' || connection.status === 'REVOKED') {
    return 'This connection was ended. Connect again to use your Google services here.';
  }
  return 'Google no longer accepts this connection, for example because access was removed in your Google Account or the sign-in expired. Reconnect to keep using your Google services here.';
};

/** Services whose scopes are all granted. */
export const grantedServiceKeys = (connection: GoogleConnection | null): string[] =>
  (connection?.services || []).filter((s) => s.granted).map((s) => s.service);

/**
 * The services to offer: the ones the server reports in `services` (an older
 * server reports fewer, and refuses a service it does not know), narrowed to
 * `only` when it is given. Before the status has loaded, every service.
 */
export const offeredServiceOptions = (
  connection: GoogleConnection | null,
  only?: string[],
): GoogleServiceOption[] => {
  const reported = (connection?.services || []).map((s) => s.service);
  return GOOGLE_SERVICE_OPTIONS.filter(
    (option) =>
      (reported.length === 0 || reported.includes(option.key)) &&
      (!only || only.length === 0 || only.includes(option.key)),
  );
};

/**
 * True when the error says the server has no Google module (its schema lacks
 * the field), as opposed to a failure the user can retry.
 */
export const isGoogleUnavailableError = (error: unknown): boolean => {
  const messages: string[] = [];
  const collect = (value: any) => {
    if (!value) return;
    if (typeof value.message === 'string') messages.push(value.message);
    (value.graphQLErrors || []).forEach(collect);
    (value.errors || []).forEach(collect);
    collect(value.networkError?.result);
    (value.networkError?.result?.errors || []).forEach(collect);
  };
  collect(error);
  return messages.some((m) => /Cannot query field "google[A-Za-z]+"/.test(m));
};

/** The first error message in a GraphQL result or thrown error. */
export const errorMessage = (error: unknown, fallback: string): string => {
  const anyError = error as any;
  return (
    anyError?.graphQLErrors?.[0]?.message ||
    anyError?.networkError?.result?.errors?.[0]?.message ||
    anyError?.errors?.[0]?.message ||
    anyError?.message ||
    fallback
  );
};
