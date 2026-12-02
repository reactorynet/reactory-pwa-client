import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MembershipsSection } from '../MembershipsSection';

const i18n = {
  t: (_key: string, fallback?: string | { defaultValue?: string }) =>
    (typeof fallback === 'string' ? fallback : fallback?.defaultValue ?? _key),
};

describe('MembershipsSection role changes', () => {
  it('shows a role change at once and reloads the profile', async () => {
    const graphqlMutation = jest.fn(async (_doc: string, vars: { roles: string[] }) => ({
      data: { ReactoryCoreSetRolesForMembership: { success: true, message: 'Roles updated', payload: { roles: vars.roles } } },
    }));
    const reactory = {
      i18n,
      graphqlMutation,
      createNotification: jest.fn(),
      getApplicationRoles: () => ['USER', 'ADMIN', 'DEVELOPER'],
      hasRole: () => true,
      getUser: () => ({ id: 'admin' }),
      registerComponent: jest.fn(),
      getComponent: () => null,
      graphqlQuery: jest.fn(async () => ({ data: {} })),
      log: jest.fn(),
    } as unknown as Reactory.Client.ReactorySDK;
    const membership = {
      id: 'm1',
      roles: ['USER'],
      organization: null,
      businessUnit: null,
      client: { id: 'c1', name: 'Reactory Management Client', applicationRoles: ['USER', 'ADMIN', 'DEVELOPER'] },
    } as unknown as Reactory.Models.IMembership;
    const onMembershipChange = jest.fn();
    const onRefetch = jest.fn();

    render(
      <MembershipsSection
        profile={{ id: 'u1', memberships: [membership] } as never}
        mode="admin"
        loading={false}
        reactory={reactory}
        onMembershipChange={onMembershipChange}
        onRefetch={onRefetch}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Edit roles' }));
    fireEvent.click(screen.getByRole('switch', { name: 'DEVELOPER' }));

    await waitFor(() => expect(onRefetch).toHaveBeenCalled());
    expect(graphqlMutation.mock.calls[0][1].roles).toEqual(['USER', 'DEVELOPER']);
    expect(onMembershipChange).toHaveBeenCalledWith(expect.objectContaining({ id: 'm1', roles: ['USER', 'DEVELOPER'] }));
  });
});
