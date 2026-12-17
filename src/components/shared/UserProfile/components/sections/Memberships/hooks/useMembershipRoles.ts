import { useState, useCallback } from 'react';
import Reactory from '@reactorynet/reactory-core';
import { useAccessRoles } from './useAccessRoles';

/**
 * Hook for managing membership roles
 */
export const useMembershipRoles = (
  userId: string | undefined,
  membership: Reactory.Models.IMembership | null,
  reactory: Reactory.Client.ReactorySDK | Reactory.Client.IReactoryApi
) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accessRoles = useAccessRoles(reactory);

  // Update roles for a membership
  const updateRoles = useCallback(async (
    membershipId: string,
    roles: string[]
  ): Promise<boolean> => {
    if (!userId || !reactory) {
      setError('User ID or reactory instance not available');
      return false;
    }

    try {
      setLoading(true);
      setError(null);

      const mutation = `
        mutation SetMembershipRoles($userId: String!, $membershipId: String!, $roles: [String]!){
          ReactoryCoreSetRolesForMembership(user_id: $userId, id: $membershipId, roles: $roles) {
            success
            message
            payload
          }
        }
      `;

      const result = await reactory.graphqlMutation<
        {
          ReactoryCoreSetRolesForMembership: {
            success: boolean;
            message: string;
            payload: any;
          }
        },
        { userId: string; membershipId: string; roles: string[] }
      >(mutation, { userId, membershipId, roles });

      if (result.data?.ReactoryCoreSetRolesForMembership?.success) {
        reactory.createNotification(
          result.data.ReactoryCoreSetRolesForMembership.message,
          { type: 'success' }
        );
        return true;
      }
      // The server explains a refusal (no authority over the membership's
      // partner, a platform role, an empty role list); show that, not a
      // generic failure.
      const graphErrors = (result as { errors?: ReadonlyArray<{ message?: string }> }).errors;
      throw new Error(
        result.data?.ReactoryCoreSetRolesForMembership?.message ||
        graphErrors?.[0]?.message ||
        'Failed to update membership roles'
      );
    } catch (err) {
      const errorMessage = err instanceof Error && err.message ? err.message : 'Failed to update membership roles';
      setError(errorMessage);
      reactory?.createNotification(errorMessage, { type: 'error' });
      return false;
    } finally {
      setLoading(false);
    }
  }, [userId, reactory]);

  // Toggle a specific role
  const toggleRole = useCallback(async (
    role: string,
    enabled: boolean
  ): Promise<boolean> => {
    if (!membership) {
      setError('No membership selected');
      return false;
    }

    const currentRoles = membership.roles || [];
    let newRoles: string[];

    if (enabled) {
      newRoles = [...currentRoles, role];
    } else {
      newRoles = currentRoles.filter(r => r !== role);
    }

    return updateRoles(membership.id as string, newRoles);
  }, [membership, updateRoles]);

  // Roles that can be toggled on this membership: the roles of the
  // application the membership belongs to (falling back to the current
  // application's when they are not known), roles named in the server's data
  // (an AI provider's access role), plus every role the membership already
  // holds, so a held role can always be switched off. Using only the
  // current application's roles hid the roles of a membership on another
  // application, and any held role outside that list.
  const getAvailableRoles = useCallback((): string[] => {
    const client = membership?.client as { applicationRoles?: string[] | null } | null | undefined;
    const applicationRoles = Array.isArray(client?.applicationRoles) && client.applicationRoles.length > 0
      ? client.applicationRoles
      : reactory.getApplicationRoles?.() || [];
    const roles = [...applicationRoles, ...accessRoles, ...(membership?.roles || [])]
      .filter((role): role is string => typeof role === 'string' && role.length > 0 && role !== 'ANON');
    return Array.from(new Set(roles));
  }, [reactory, membership, accessRoles]);

  // Check if a role is enabled
  const hasRole = useCallback((role: string) => {
    return membership?.roles?.includes(role) || false;
  }, [membership]);

  return {
    updateRoles,
    toggleRole,
    getAvailableRoles,
    hasRole,
    loading,
    error
  };
};
