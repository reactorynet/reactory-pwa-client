import React from 'react';
import { render, screen } from '@testing-library/react';
import { MembershipCard } from '../MembershipCard';

// Behaves like i18next: an unknown key returns the supplied default.
const i18n = {
  t: (_key: string, fallback?: string | { defaultValue?: string }) =>
    (typeof fallback === 'string' ? fallback : fallback?.defaultValue ?? _key),
};

const reactory = {
  i18n,
  hasRole: () => true,
  getUser: () => ({ id: 'admin' }),
  getApplicationRoles: () => ['USER', 'ADMIN'],
  graphqlMutation: jest.fn(),
  createNotification: jest.fn(),
} as unknown as Reactory.Client.ReactorySDK;

const renderCard = (membership: Partial<Reactory.Models.IMembership>) =>
  render(
    <MembershipCard
      membership={{ id: 'm1', roles: ['USER'], organization: null, businessUnit: null, ...membership } as Reactory.Models.IMembership}
      user={{ id: 'u1' } as Reactory.Models.IUser}
      reactory={reactory}
      canEdit={false}
      canDelete={false}
      isSelected={false}
      onSelect={jest.fn()}
      onEdit={jest.fn()}
      onDelete={jest.fn()}
      onRolesChanged={jest.fn()}
    />,
  );

describe('MembershipCard', () => {
  it('shows the application the membership belongs to', () => {
    renderCard({ client: { id: 'c1', name: 'Reactory Management Client' } as Reactory.Models.IReactoryClient });
    expect(screen.getByText('Reactory Management Client')).toBeInTheDocument();
    expect(screen.queryByText('No Tenant')).not.toBeInTheDocument();
  });

  it('says No Tenant only for a membership without an application', () => {
    renderCard({ client: null as unknown as Reactory.Models.IReactoryClient });
    expect(screen.getByText('No Tenant')).toBeInTheDocument();
  });
});
