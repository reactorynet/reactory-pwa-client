import { useReactoryFeatureFlag } from '@reactory/client-core/components/reactory/form-engine/hooks/useReactoryFeatureFlag';
import { WORKSPACE_GIT_FEATURE_FQN } from '../parts/workspaceErrors';

/**
 * WP-11 — does this tenant have the workspace-and-git feature?
 *
 * The server is the authority: every workspace write and every git call goes
 * through `assertWorkspaceGitEnabled` and is refused with `FEATURE_DISABLED`
 * while `core.WorkspaceGit@1.0.0` is off. That makes hiding the controls a
 * convenience, not the control — but a convenience the explorer owes the user,
 * because otherwise every button on screen fails the moment it is pressed.
 *
 * Reading is deliberately outside the flag: a `.code-workspace` file can be
 * opened and browsed whether the flag is on or off, and with the flag off the
 * server reports no git state for any folder, so no badge is drawn.
 *
 * `useReactoryFeatureFlag` answers the supplied default while the query is in
 * flight and when the flag is absent, so a default of `false` fails closed: an
 * unknown flag is treated as off while the controls are being decided. Nothing
 * here closes an open workspace — the gate only decides what is *offered*.
 */

export interface WorkspaceGitGate {
  /** True only when the tenant has `core.WorkspaceGit@1.0.0` on. */
  writesEnabled: boolean;
  /** True until the flag query answers; the gate is shut for that window. */
  loading: boolean;
}

export function useWorkspaceGitEnabled(): WorkspaceGitGate {
  const { value, loading } = useReactoryFeatureFlag<boolean>(WORKSPACE_GIT_FEATURE_FQN, false);

  // Only a literal `true` opens the gate: absent, still loading (the hook
  // answers its `false` default), `enabled: false` or an untruthy value are all
  // "off" — the same rule `isWorkspaceGitEnabled` applies on the server.
  return { writesEnabled: value === true && !loading, loading };
}

export default useWorkspaceGitEnabled;
