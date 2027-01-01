import React from 'react';
import type { WorkspaceGitInfo } from '../hooks/useWorkspace';

/**
 * The visual queue: is this folder git controlled, on which branch, and is
 * anything outstanding (WP-10).
 *
 * Three signals on one row, no text of its own:
 *
 *  - a compact **branch chip** — `⎇ main` when HEAD is on a branch, and the
 *    short sha in a distinct style when HEAD is detached;
 *  - a **colour dot** — green clean, amber dirty, blue ahead or behind, red
 *    when the last operation on that row failed or reported a conflict;
 *  - a **tooltip** that repeats all of it in words, ahead/behind included.
 *
 * A folder that is not a repository renders **nothing**: `git: null` is the
 * "not git controlled" signal (WP-04), and absence is how it reads on screen.
 *
 * Nothing here is a remote, and no remote address can reach this component —
 * the selection it reads has no remote in it.
 */

/** The state the dot shows. Precedence: error, dirty, ahead/behind, clean. */
export type GitBadgeState = 'clean' | 'dirty' | 'ahead-behind' | 'error';

/**
 * The colour the dot is painted. Inline, because the dot is 8px of border-radius
 * and carries no theme context of its own: green clean, amber dirty, blue ahead
 * or behind, red for a failed operation or a conflict.
 */
export const GIT_BADGE_COLORS: Readonly<Record<GitBadgeState, string>> = {
  clean: '#2e7d32',
  dirty: '#f9a825',
  'ahead-behind': '#1565c0',
  error: '#c62828',
};

/** Is this git info a repository worth a badge? */
export const isRepository = (git?: WorkspaceGitInfo | null): boolean =>
  !!git && git.isGitRepo === true;

/**
 * The state the dot shows for a repository.
 *
 * `failed` is the row's own last outcome (a refusal from the server, or a
 * `CONFLICT`): the read model has no conflict flag, so that is where the red
 * dot comes from. A null/non-repo folder has no state at all.
 */
export function gitBadgeState(
  git?: WorkspaceGitInfo | null,
  failed?: boolean,
): GitBadgeState | null {
  if (!isRepository(git)) return null;
  if (failed) return 'error';
  if (git?.dirty === true) return 'dirty';
  if ((git?.ahead ?? 0) > 0 || (git?.behind ?? 0) > 0) return 'ahead-behind';
  return 'clean';
}

/** The chip's text without the branch glyph: the branch name, or the short sha. */
export function gitBadgeBranchLabel(git?: WorkspaceGitInfo | null): string {
  if (!isRepository(git)) return '';
  if (git?.detached === true || !git?.branch) {
    const sha = String(git?.head ?? '');
    return sha ? sha.slice(0, 7) : 'HEAD';
  }
  return String(git?.branch);
}

/** True when HEAD is detached — the badge then draws the sha, not a branch. */
export const isDetachedHead = (git?: WorkspaceGitInfo | null): boolean =>
  isRepository(git) && (git?.detached === true || !git?.branch);

/**
 * The tooltip: the branch, the cleanliness in words, and the ahead/behind
 * counts. The counts are always spelled out — a badge that is blue has to say
 * how far ahead and behind it is.
 */
export function gitBadgeTooltip(git?: WorkspaceGitInfo | null, il8n?: any): string {
  if (!isRepository(git)) return '';

  const translate = (key: string, defaultValue: string) =>
    il8n?.t ? il8n.t(key, { defaultValue }) : defaultValue;

  const branchLabel = gitBadgeBranchLabel(git);
  const branchPart = isDetachedHead(git)
    ? translate('reactor.client.fileExplorer.git.tooltipDetached', 'detached HEAD') +
      ` ${branchLabel}`
    : translate('reactor.client.fileExplorer.git.tooltipBranch', 'branch') + ` ${branchLabel}`;

  const statePart =
    git?.dirty === true
      ? translate('reactor.client.fileExplorer.git.tooltipDirty', 'dirty') +
        ` (${git?.changedCount ?? 0})`
      : translate('reactor.client.fileExplorer.git.tooltipClean', 'clean');

  const ahead = Number(git?.ahead ?? 0);
  const behind = Number(git?.behind ?? 0);

  return [
    branchPart,
    statePart,
    `${translate('reactor.client.fileExplorer.git.tooltipAhead', 'ahead')} ${ahead}`,
    `${translate('reactor.client.fileExplorer.git.tooltipBehind', 'behind')} ${behind}`,
  ].join(' · ');
}

export interface FolderGitBadgeProps {
  /** The folder's git state. `null` / absent draws nothing. */
  git?: WorkspaceGitInfo | null;
  il8n?: any;
  Material: Reactory.Client.Web.IMaterialModule;
  /** The row's last operation failed (or reported a conflict) — red dot. */
  failed?: boolean;
}

const FolderGitBadge: React.FC<FolderGitBadgeProps> = ({ git, il8n, Material, failed }) => {
  if (!isRepository(git)) return null;

  const { Box, Chip, Tooltip } = Material.MaterialCore;
  const state = gitBadgeState(git, failed) as GitBadgeState;
  const branchLabel = gitBadgeBranchLabel(git);
  const detached = isDetachedHead(git);
  const tooltip = gitBadgeTooltip(git, il8n);
  const color = GIT_BADGE_COLORS[state];

  const badge = (
    <Box
      data-testid="folder-git-badge"
      data-git-state={state}
      data-detached={detached ? 'true' : 'false'}
      title={tooltip}
      aria-label={tooltip}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5, ml: 0.5, flexShrink: 0 }}
    >
      <span
        data-testid="folder-git-dot"
        data-git-state={state}
        aria-hidden="true"
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          flexShrink: 0,
          backgroundColor: color,
        }}
        data-color={color}
      />
      <Chip
        data-testid="folder-git-branch"
        data-detached={detached ? 'true' : 'false'}
        size="small"
        variant="outlined"
        label={`⎇ ${branchLabel}`}
        sx={{
          height: 18,
          fontSize: '0.65rem',
          fontStyle: detached ? 'italic' : 'normal',
          color: detached ? 'warning.main' : 'text.secondary',
          borderColor: detached ? 'warning.main' : 'divider',
          '& .MuiChip-label': { px: 0.75, py: 0 },
        }}
      />
    </Box>
  );

  if (!Tooltip) return badge;

  return (
    <Tooltip title={tooltip}>
      <span>{badge}</span>
    </Tooltip>
  );
};

export default FolderGitBadge;
