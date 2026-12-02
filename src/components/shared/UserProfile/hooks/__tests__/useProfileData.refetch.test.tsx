import { renderHook, act, waitFor } from '@testing-library/react';
import { useProfileData } from '../useProfileData';

const profile = { id: 'u1', firstName: 'A', lastName: 'B', email: 'a@example.com', memberships: [] };

describe('useProfileData.refetch', () => {
  it('reloads from the server rather than the cache after a change', async () => {
    const graphqlQuery = jest.fn(async () => ({ data: { userWithId: profile } }));
    const reactory = {
      graphqlQuery,
      getUser: () => ({ id: 'admin' }),
      hasRole: () => true,
      log: jest.fn(),
    } as unknown as Reactory.Client.ReactorySDK;

    const { result } = renderHook(() => useProfileData('u1', undefined, reactory, 'admin' as never));
    await waitFor(() => expect(result.current.profile?.id).toBe('u1'));
    // The first load may use the cache.
    expect(graphqlQuery.mock.calls[0][2]).toBeUndefined();

    await act(async () => {
      await result.current.refetch();
    });

    expect(graphqlQuery).toHaveBeenCalledTimes(2);
    expect(graphqlQuery.mock.calls[1][2]).toEqual({ fetchPolicy: 'network-only' });
  });
});
