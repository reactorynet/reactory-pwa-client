import { renderHook, act, waitFor } from '@testing-library/react';
import { useMembershipRoles } from '../useMembershipRoles';

const membership = { id: 'membership-1', roles: ['USER'] } as never;

const reactoryWith = (result: unknown) => ({
  graphqlMutation: jest.fn(async () => result),
  createNotification: jest.fn(),
  getApplicationRoles: jest.fn(() => ['USER', 'ADMIN', 'ANON', 'DEVELOPER']),
});

describe('useMembershipRoles', () => {
  it('sends the toggled role list and reports success', async () => {
    const reactory = reactoryWith({ data: { ReactoryCoreSetRolesForMembership: { success: true, message: 'Roles updated' } } });
    const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));

    let ok = false;
    await act(async () => { ok = await result.current.toggleRole('DEVELOPER', true); });

    expect(ok).toBe(true);
    expect(reactory.graphqlMutation).toHaveBeenCalledWith(expect.any(String), {
      userId: 'user-1', membershipId: 'membership-1', roles: ['USER', 'DEVELOPER'],
    });
    expect(reactory.createNotification).toHaveBeenCalledWith('Roles updated', { type: 'success' });
  });

  it('shows the server message when the server refuses the change', async () => {
    const reactory = reactoryWith({ data: { ReactoryCoreSetRolesForMembership: { success: false, message: 'A membership needs at least one role.' } } });
    const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));

    await act(async () => { await result.current.toggleRole('USER', false); });

    expect(result.current.error).toBe('A membership needs at least one role.');
    expect(reactory.createNotification).toHaveBeenCalledWith('A membership needs at least one role.', { type: 'error' });
  });

  it('shows the GraphQL error message when the mutation is rejected', async () => {
    const reactory = reactoryWith({ data: { ReactoryCoreSetRolesForMembership: null }, errors: [{ message: 'User [u] is not an administrator of partner [p]' }] });
    const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));

    await act(async () => { await result.current.toggleRole('ADMIN', true); });

    expect(reactory.createNotification).toHaveBeenCalledWith('User [u] is not an administrator of partner [p]', { type: 'error' });
  });

  it('lists the application roles except ANON', () => {
    const reactory = reactoryWith({});
    const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));
    expect(result.current.getAvailableRoles()).toEqual(['USER', 'ADMIN', 'DEVELOPER']);
  });

  it("offers the membership application's roles and every role it already holds", () => {
    const reactory = reactoryWith({});
    const reports = {
      id: 'membership-2',
      roles: ['USER', 'REPORTS_ADMIN', 'LEGACY_ROLE'],
      client: { id: 'reports', name: 'Reports Portal', applicationRoles: ['USER', 'ADMIN', 'REPORTS_ADMIN', 'REPORTS_VIEWER', 'ANON'] },
    } as never;
    const { result } = renderHook(() => useMembershipRoles('user-1', reports, reactory as never));
    expect(result.current.getAvailableRoles()).toEqual(['USER', 'ADMIN', 'REPORTS_ADMIN', 'REPORTS_VIEWER', 'LEGACY_ROLE']);
  });

  it("keeps held roles when the membership application's roles are unknown", () => {
    const reactory = reactoryWith({});
    const held = { id: 'membership-3', roles: ['USER', 'STUDENT'], client: { id: 'x', name: 'X' } } as never;
    const { result } = renderHook(() => useMembershipRoles('user-1', held, reactory as never));
    expect(result.current.getAvailableRoles()).toEqual(['USER', 'ADMIN', 'DEVELOPER', 'STUDENT']);
  });

  describe('roles named in the server data', () => {
    const withCatalogue = (isAdmin: boolean, graphqlQuery: jest.Mock) => ({
      ...reactoryWith({}),
      hasRole: jest.fn((roles: string[]) => isAdmin && roles.includes('ADMIN')),
      graphqlQuery,
    });

    it('offers an administrator the roles that limit AI providers, beside the application roles', async () => {
      const reactory = withCatalogue(true, jest.fn(async () => ({
        data: { ReactoryRoleCatalogue: { accessRoles: ['GOOGLE_GEMINI', 'GOOGLE_GEMINI_NEON'] } },
      })));
      const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));
      await waitFor(() => expect(result.current.getAvailableRoles()).toEqual([
        'USER', 'ADMIN', 'DEVELOPER', 'GOOGLE_GEMINI', 'GOOGLE_GEMINI_NEON',
      ]));
      expect(reactory.graphqlQuery).toHaveBeenCalledTimes(1);
    });

    it('does not ask for anyone else: the catalogue is for administrators', () => {
      const reactory = withCatalogue(false, jest.fn());
      const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));
      expect(reactory.graphqlQuery).not.toHaveBeenCalled();
      expect(result.current.getAvailableRoles()).toEqual(['USER', 'ADMIN', 'DEVELOPER']);
    });

    it('keeps the application roles on a server that does not know the field', async () => {
      const reactory = withCatalogue(true, jest.fn(async () => { throw new Error('Cannot query field "accessRoles"'); }));
      const { result } = renderHook(() => useMembershipRoles('user-1', membership, reactory as never));
      await act(async () => { await Promise.resolve(); });
      expect(result.current.getAvailableRoles()).toEqual(['USER', 'ADMIN', 'DEVELOPER']);
    });
  });
});
