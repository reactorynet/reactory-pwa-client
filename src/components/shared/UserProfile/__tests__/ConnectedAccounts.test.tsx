import React from 'react';
import { render, renderHook, screen } from '@testing-library/react';
import { useProfileSections } from '../hooks/useProfileSections';
import { DEFAULT_PROFILE_CONFIG } from '../types';
import { ConnectedAccountsSection } from '../components/sections/ConnectedAccounts';

jest.mock('../hooks/useProfileData', () => ({
  useProfileData: jest.fn(),
}));
jest.mock('../hooks/useProfileMutations', () => ({
  useProfileMutations: () => ({ loading: false }),
}));
jest.mock('../components/ProfileHeader', () => ({ ProfileHeader: () => null }));
jest.mock('../components/sections/Account', () => ({ GeneralSection: () => <div>General section</div> }));

// eslint-disable-next-line import/first
import UserProfile from '../UserProfile';
// eslint-disable-next-line import/first
import { useProfileData } from '../hooks/useProfileData';

const ownerReactory = () =>
  ({
    getUser: () => ({ loggedIn: { id: 'u1', roles: ['USER'] } }),
    getComponent: jest.fn((fqn: string) =>
      fqn === 'google.GoogleConnectionPanel@1.0.0'
        ? (props: any) => <div data-testid="google-panel">Google panel, returns to {props.returnSection}</div>
        : undefined,
    ),
    log: jest.fn(),
  }) as any;

describe('Connected Accounts section', () => {
  it('is a default profile section that shows the Google panel', () => {
    const section = DEFAULT_PROFILE_CONFIG.sections.find((s) => s.id === 'connections');
    expect(section).toMatchObject({ ownerOnly: true, enabled: true });
    expect(section?.props?.components).toEqual(['google.GoogleConnectionPanel@1.0.0']);
  });

  it("is shown only on the signed-in user's own profile", () => {
    const reactory = ownerReactory();
    const visibleIds = (isOwner: boolean) =>
      renderHook(() => useProfileSections({}, ['USER'], [], reactory, 'view', isOwner)).result.current.visibleSections.map(
        (s) => s.id,
      );
    expect(visibleIds(true)).toContain('connections');
    expect(visibleIds(false)).not.toContain('connections');
    expect(visibleIds(false)).toContain('general');
  });

  it('renders each registered panel with the section to return to, and skips unknown ones', () => {
    const reactory = ownerReactory();
    render(
      <ConnectedAccountsSection
        profile={{ id: 'u1' } as any}
        mode="view"
        onProfileUpdate={jest.fn()}
        reactory={reactory}
        components={['google.GoogleConnectionPanel@1.0.0', 'other.MissingPanel@1.0.0']}
        sectionId="connections"
      />,
    );
    expect(screen.getByTestId('google-panel')).toHaveTextContent('returns to connections');
    expect(reactory.log).toHaveBeenCalledWith(expect.stringContaining('other.MissingPanel@1.0.0'), {}, 'warning');
  });

  it('says so when no panel is available', () => {
    const reactory = ownerReactory();
    render(
      <ConnectedAccountsSection
        profile={{ id: 'u1' } as any}
        mode="view"
        onProfileUpdate={jest.fn()}
        reactory={reactory}
        components={['other.MissingPanel@1.0.0']}
      />,
    );
    expect(screen.getByText('No connected services are available.')).toBeInTheDocument();
  });

  describe('opening the profile on a section', () => {
    const profileData = (isOwner: boolean) => ({
      profile: { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@example.com', memberships: [] },
      loading: false,
      error: null,
      isOwner,
      isAdmin: false,
      isNew: false,
      refetch: jest.fn(),
      updateProfile: jest.fn(),
    });

    afterEach(() => {
      window.history.replaceState(null, '', '/');
    });

    it('opens the section the page URL names, as Google returns to it', () => {
      (useProfileData as jest.Mock).mockReturnValue(profileData(true));
      window.history.replaceState(null, '', '/profile?section=connections&google=connected');
      render(<UserProfile reactory={ownerReactory()} />);
      expect(screen.getByTestId('google-panel')).toBeInTheDocument();
      expect(screen.queryByText('General section')).not.toBeInTheDocument();
    });

    it("stays on the first section when the named one is not shown, as on another user's profile", () => {
      (useProfileData as jest.Mock).mockReturnValue(profileData(false));
      window.history.replaceState(null, '', '/profile?section=connections');
      render(<UserProfile reactory={ownerReactory()} userId="someone-else" />);
      expect(screen.getByText('General section')).toBeInTheDocument();
      expect(screen.queryByTestId('google-panel')).not.toBeInTheDocument();
    });

    it('takes the initialSection prop before the URL', () => {
      (useProfileData as jest.Mock).mockReturnValue(profileData(true));
      window.history.replaceState(null, '', '/profile?section=general');
      render(<UserProfile reactory={ownerReactory()} initialSection="connections" />);
      expect(screen.getByTestId('google-panel')).toBeInTheDocument();
    });
  });
});
