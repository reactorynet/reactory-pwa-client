import React from 'react';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { GoogleConnectionPanel } from '../GoogleConnectionPanel';
import {
  buildReturnTo,
  describeConsentError,
  isGoogleUnavailableError,
  offeredServiceOptions,
  readConsentReturn,
  withoutConsentReturn,
} from '../googleConnection';

jest.mock('@reactory/client-core/api', () => ({ useReactory: () => null }));

const SERVICES = ['gmail', 'calendar', 'drive', 'docs', 'sheets', 'slides', 'contacts', 'tasks'];
// What a server from before Slides support reports.
const SERVICES_WITHOUT_SLIDES = SERVICES.filter((service) => service !== 'slides');

const connection = (overrides: Record<string, unknown> = {}, grantedServices: string[] = ['drive', 'docs']) => ({
  status: 'CONNECTED',
  email: 'user@example.com',
  connectedAt: '2026-12-01T10:00:00.000Z',
  lastRefreshedAt: '2026-12-19T10:00:00.000Z',
  needsReconnect: false,
  reconnectReason: null,
  refreshFailedAt: null,
  grantedScopes: [],
  missingScopes: [],
  services: SERVICES.map((service) => ({ service, granted: grantedServices.includes(service), missingScopes: [] })),
  ...overrides,
});

const disconnectedStatus = () =>
  connection({ status: 'DISCONNECTED', email: null, connectedAt: null }, []);

const makeReactory = (status: any) => {
  const reactory: any = {
    client: { query: jest.fn().mockResolvedValue({ data: { googleConnectionStatus: status } }) },
    graphqlQuery: jest.fn().mockResolvedValue({ data: { googleAuthUrl: { url: 'https://accounts.google.com/o/oauth2/v2/auth?x=1' } } }),
    graphqlMutation: jest.fn().mockResolvedValue({
      data: { googleDisconnectAccount: { removed: true, revokedAtGoogle: true, googleEmail: 'user@example.com' } },
    }),
    log: jest.fn(),
  };
  return reactory;
};

const checkbox = (label: string) => screen.getByRole('checkbox', { name: new RegExp(`^${label}`) });

describe('googleConnection helpers', () => {
  it('reads the consent outcome the callback adds to the URL', () => {
    expect(readConsentReturn('?section=connections&google=connected')).toEqual({ outcome: 'connected' });
    expect(readConsentReturn('?google=error&reason=access_denied')).toEqual({ outcome: 'error', reason: 'access_denied' });
    expect(readConsentReturn('?google=maybe')).toBeNull();
    expect(readConsentReturn('')).toBeNull();
  });

  it('removes the outcome from the URL and keeps everything else', () => {
    expect(withoutConsentReturn('/profile', '?section=connections&google=error&reason=x', '#top')).toBe(
      '/profile?section=connections#top',
    );
    expect(withoutConsentReturn('/profile', '?google=connected')).toBe('/profile');
  });

  it('returns to the current page and profile section, without an old outcome', () => {
    expect(buildReturnTo({ pathname: '/profile', search: '?google=error&reason=x' }, 'connections')).toBe(
      '/profile?section=connections',
    );
    expect(buildReturnTo({ pathname: '/settings', search: '?a=1', hash: '#g' })).toBe('/settings?a=1#g');
  });

  it('never shows a failure reason taken from the URL', () => {
    expect(describeConsentError('access_denied')).toMatch(/cancelled/);
    expect(describeConsentError('Call 555-0100 for help')).not.toContain('555');
  });

  it('recognises a server without the Google module', () => {
    const validation = {
      networkError: { statusCode: 400, result: { errors: [{ message: 'Cannot query field "googleConnectionStatus" on type "Query".' }] } },
    };
    expect(isGoogleUnavailableError(validation)).toBe(true);
    expect(isGoogleUnavailableError({ errors: [{ message: 'Cannot query field "googleAuthUrl" on type "Query".' }] })).toBe(true);
    expect(isGoogleUnavailableError(new Error('Network request failed'))).toBe(false);
  });

  it('offers only the services the server reports, narrowed to the ones asked for', () => {
    const keys = (options: { key: string }[]) => options.map((option) => option.key);
    expect(keys(offeredServiceOptions(null))).toEqual(SERVICES);
    expect(keys(offeredServiceOptions(connection()))).toEqual(SERVICES);
    const olderServer = connection({
      services: SERVICES_WITHOUT_SLIDES.map((service) => ({ service, granted: false, missingScopes: [] })),
    });
    expect(keys(offeredServiceOptions(olderServer as any))).toEqual(SERVICES_WITHOUT_SLIDES);
    expect(keys(offeredServiceOptions(connection(), ['slides', 'docs']))).toEqual(['docs', 'slides']);
    expect(keys(offeredServiceOptions(olderServer as any, ['slides']))).toEqual([]);
  });
});

describe('GoogleConnectionPanel', () => {
  const assign = jest.fn();

  beforeEach(() => {
    assign.mockReset();
    window.history.replaceState(null, '', '/profile?section=connections');
  });

  it('connects a new account with the services the user picks, returning to the profile section', async () => {
    const reactory = makeReactory(disconnectedStatus());
    render(<GoogleConnectionPanel reactory={reactory} returnSection="connections" onNavigate={assign} />);

    await screen.findByText('Not connected');
    const connect = screen.getByRole('button', { name: /Connect Google/ });
    expect(connect).toBeDisabled();

    fireEvent.click(checkbox('Gmail'));
    fireEvent.click(checkbox('Calendar'));
    fireEvent.click(connect);

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://accounts.google.com/o/oauth2/v2/auth?x=1'));
    const [, variables] = reactory.graphqlQuery.mock.calls[0];
    expect(variables).toEqual({ scopes: ['gmail', 'calendar'], returnTo: '/profile?section=connections' });
    // The status is verified against Google, through the Apollo client.
    expect(reactory.client.query.mock.calls[0][0].query.loc.source.body).toContain('googleConnectionStatus(verify: true)');
  });

  it('shows granted services as granted and asks Google only for more on a working connection', async () => {
    const reactory = makeReactory(connection());
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    await screen.findByText('Connected');
    expect(screen.getByText(/user@example.com/)).toBeInTheDocument();
    expect(checkbox('Drive')).toBeChecked();
    expect(checkbox('Drive')).toBeDisabled();
    const grant = screen.getByRole('button', { name: /Grant access/ });
    expect(grant).toBeDisabled();

    fireEvent.click(checkbox('Sheets'));
    fireEvent.click(grant);

    await waitFor(() => expect(reactory.graphqlQuery).toHaveBeenCalled());
    expect(reactory.graphqlQuery.mock.calls[0][1].scopes).toEqual(['drive', 'docs', 'sheets']);
  });

  it('explains a connection Google rejected and offers to reconnect with the same services', async () => {
    const reactory = makeReactory(
      connection({ status: 'TOKEN_EXPIRED', needsReconnect: true, reconnectReason: 'invalid_grant' }),
    );
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    await screen.findByText('Needs reconnecting');
    expect(screen.getByText(/Google no longer accepts this connection/)).toBeInTheDocument();
    expect(checkbox('Drive')).toBeChecked();
    expect(checkbox('Drive')).not.toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: /Reconnect Google/ }));
    await waitFor(() => expect(reactory.graphqlQuery).toHaveBeenCalled());
    expect(reactory.graphqlQuery.mock.calls[0][1].scopes).toEqual(['drive', 'docs']);
  });

  it('disconnects only after confirmation and says when Google did not confirm', async () => {
    const reactory = makeReactory(connection());
    reactory.graphqlMutation.mockResolvedValue({
      data: { googleDisconnectAccount: { removed: true, revokedAtGoogle: false, googleEmail: 'user@example.com' } },
    });
    reactory.client.query
      .mockResolvedValueOnce({ data: { googleConnectionStatus: connection() } })
      .mockResolvedValueOnce({ data: { googleConnectionStatus: disconnectedStatus() } });
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    await screen.findByText('Connected');
    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Drive, Docs/)).toBeInTheDocument();

    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(reactory.graphqlMutation).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Disconnect' }));

    await screen.findByText('Not connected');
    // The closing dialog hides the rest of the page from role queries.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(reactory.graphqlMutation.mock.calls[0][0]).toContain('googleDisconnectAccount');
    expect(screen.getByText(/Google did not confirm that access was removed/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Google Account permissions' })).toHaveAttribute(
      'href',
      'https://myaccount.google.com/permissions',
    );
  });

  it('shows the consent outcome from the URL once and takes it off the address bar', async () => {
    window.history.replaceState(null, '', '/profile?section=connections&google=error&reason=access_denied');
    const replaceState = jest.spyOn(window.history, 'replaceState');
    const reactory = makeReactory(disconnectedStatus());
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    expect(await screen.findByText(/You cancelled the Google sign-in/)).toBeInTheDocument();
    expect(replaceState.mock.calls[0].slice(1)).toEqual(['', '/profile?section=connections']);
    replaceState.mockRestore();
  });

  it('confirms a returned connection only when the status shows it', async () => {
    window.history.replaceState(null, '', '/profile?section=connections&google=connected');
    const { unmount } = render(<GoogleConnectionPanel reactory={makeReactory(connection())} onNavigate={assign} />);
    expect(await screen.findByText(/Google is connected/)).toBeInTheDocument();
    unmount();

    window.history.replaceState(null, '', '/profile?section=connections&google=connected');
    render(<GoogleConnectionPanel reactory={makeReactory(disconnectedStatus())} onNavigate={assign} />);
    expect(await screen.findByText(/no working connection/)).toBeInTheDocument();
    expect(screen.queryByText(/Google is connected/)).not.toBeInTheDocument();
  });

  it('says so when the server has no Google module, or renders nothing when asked to', async () => {
    const unavailable = {
      networkError: { statusCode: 400, result: { errors: [{ message: 'Cannot query field "googleConnectionStatus" on type "Query".' }] } },
    };
    const reactory = makeReactory(null);
    reactory.client.query.mockRejectedValue(unavailable);

    const { unmount } = render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);
    expect(await screen.findByText(/not set up on this server/)).toBeInTheDocument();
    unmount();

    const { container } = render(<GoogleConnectionPanel reactory={reactory} hideWhenUnavailable />);
    await waitFor(() => expect(reactory.client.query).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });

  it('offers Slides and asks Google for it by its service key', async () => {
    const reactory = makeReactory(disconnectedStatus());
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    fireEvent.click(await screen.findByRole('checkbox', { name: /^Slides/ }));
    fireEvent.click(screen.getByRole('button', { name: /^Connect/ }));

    await waitFor(() => expect(reactory.graphqlQuery).toHaveBeenCalled());
    expect(reactory.graphqlQuery.mock.calls[0][1].scopes).toEqual(['slides']);
  });

  it('does not offer Slides on a server that cannot grant it', async () => {
    const reactory = makeReactory(
      connection({ services: SERVICES_WITHOUT_SLIDES.map((service) => ({ service, granted: false, missingScopes: [] })) }),
    );
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    await screen.findByText('Connected');
    expect(checkbox('Sheets')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: /^Slides/ })).toBeNull();
  });

  it('offers a retry when the status cannot be loaded', async () => {
    const reactory = makeReactory(null);
    reactory.client.query
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ data: { googleConnectionStatus: connection() } });
    render(<GoogleConnectionPanel reactory={reactory} onNavigate={assign} />);

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('Connected')).toBeInTheDocument();
  });
});
