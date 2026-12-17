import { useEffect, useState } from 'react';
import Reactory from '@reactorynet/reactory-core';

const ACCESS_ROLES_QUERY = `
  query ReactoryAccessRoles {
    ReactoryRoleCatalogue {
      accessRoles
    }
  }
`;

const NONE: string[] = [];

/**
 * Roles an administrator named in the server's data, such as one that limits who may use an
 * AI provider. No application declares them, so they are offered beside its roles when
 * giving roles to a user.
 *
 * The catalogue is for administrators. Anyone else, and a server that predates the field,
 * gets an empty list: the application's own roles are still offered.
 */
export const useAccessRoles = (
  reactory: Reactory.Client.ReactorySDK | Reactory.Client.IReactoryApi | null | undefined
): string[] => {
  const [roles, setRoles] = useState<string[]>(NONE);
  const isAdmin = (reactory as { hasRole?: (roles: string[]) => boolean } | null | undefined)?.hasRole?.(['ADMIN']) === true;

  useEffect(() => {
    if (!isAdmin || !reactory?.graphqlQuery) return undefined;
    let active = true;
    const load = async () => {
      try {
        const result = await reactory.graphqlQuery<
          { ReactoryRoleCatalogue?: { accessRoles?: string[] | null } | null },
          Record<string, never>
        >(ACCESS_ROLES_QUERY, {});
        const found = result?.data?.ReactoryRoleCatalogue?.accessRoles;
        if (active && Array.isArray(found) && found.length > 0) setRoles(found);
      } catch {
        // Nothing to add; the application's roles are offered as before.
      }
    };
    void load();
    return () => { active = false; };
  }, [isAdmin, reactory]);

  return roles;
};
