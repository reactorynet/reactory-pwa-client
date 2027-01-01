import React from 'react';
import type { Workspace, WorkspaceGitSummary } from '../hooks/useWorkspace';

/** Which side of the chat the explorer is docked on. */
export type DockSide = 'left' | 'right';

export interface WorkspaceHeaderProps {
  reactory: Reactory.Client.ReactorySDK;
  il8n: any;
  isDesktop: boolean;
  isNarrowScreen: boolean;
  /** The `.code-workspace` file that is open, or null for the plain home view. */
  activeWorkspace: string | null;
  /** The workspace's name (its file name without `.code-workspace`). */
  workspaceName: string | null;
  /** The workspace read model, when it has loaded. */
  workspace: Workspace | null;
  /** How many folders the workspace lists. */
  folderCount: number;
  /** How many files the tree has listed — the home view's counter. */
  fileCount: number;
  summary: WorkspaceGitSummary;
  showHidden: boolean;
  onToggleHidden: () => void;
  onRefresh: () => void;
  /**
   * Open the create-workspace dialog. Absent while the tenant's
   * `core.WorkspaceGit@1.0.0` is off (WP-11) — the header then offers no
   * "New workspace" button at all, because the server would refuse it.
   */
  onNewWorkspace?: () => void;
  onCloseWorkspace: () => void;
  dock: DockSide;
  onDockChange: (dock: DockSide) => void;
  onClose: () => void;
}

/**
 * The explorer's header: which workspace is open, how many folders it lists,
 * the aggregate git state, and the workspace actions.
 *
 * The git summary is the workspace-level half of the visual queue (WP-10 draws
 * the per-folder badge). A workspace with no repository shows no summary at all
 * — absence is the signal.
 */
const WorkspaceHeader: React.FC<WorkspaceHeaderProps> = ({
  reactory,
  il8n,
  isDesktop,
  isNarrowScreen,
  activeWorkspace,
  workspaceName,
  workspace,
  folderCount,
  fileCount,
  summary,
  showHidden,
  onToggleHidden,
  onRefresh,
  onNewWorkspace,
  onCloseWorkspace,
  dock,
  onDockChange,
  onClose,
}) => {
  const { Material } = reactory.getComponents<{
    Material: Reactory.Client.Web.IMaterialModule;
  }>(['material-ui.Material']);

  const { Box, Typography, IconButton, Tooltip, Chip } = Material.MaterialCore;

  const {
    Close,
    ChevronLeft,
    ChevronRight,
    FolderOpen,
    Refresh,
    Visibility,
    VisibilityOff,
    Workspaces,
    HighlightOff,
    CreateNewFolder,
  } = Material.MaterialIcons;

  const t = (key: string, defaultValue: string) =>
    il8n?.t(`reactor.client.fileExplorer.${key}`, { defaultValue }) ?? defaultValue;

  const title = workspaceName || t('title', 'My Files');
  const locationLabel = isDesktop ? '(Local)' : '(Cloud)';

  const dockToggleIcon = dock === 'right'
    ? <ChevronLeft fontSize="small" />
    : <ChevronRight fontSize="small" />;
  const dockToggleTitle = dock === 'right'
    ? t('dockLeft', 'Dock to left')
    : t('dockRight', 'Dock to right');

  const gitLabel = React.useMemo(() => {
    if (summary.repos === 0) return null;
    const parts: string[] = [];
    if (summary.branch) parts.push(summary.branch);
    const repoLabel = `${summary.repos} ${summary.repos === 1 ? 'repo' : 'repos'}`;
    if (summary.repos > 1 || !summary.branch) parts.push(repoLabel);
    parts.push(summary.dirty > 0 ? `${summary.dirty} dirty` : 'clean');
    if (summary.ahead > 0) parts.push(`↑${summary.ahead}`);
    if (summary.behind > 0) parts.push(`↓${summary.behind}`);
    return parts.join(' · ');
  }, [summary]);

  return (
    <Box
      data-testid="file-explorer-header"
      sx={{
        display: 'flex',
        alignItems: 'center',
        px: 1.5,
        py: 0.75,
        borderBottom: '1px solid',
        borderColor: 'divider',
        flexShrink: 0,
        gap: 0.5,
      }}
    >
      {activeWorkspace ? (
        <Workspaces sx={{ fontSize: 18 }} color="primary" />
      ) : (
        <FolderOpen sx={{ fontSize: 18 }} color="primary" />
      )}
      <Typography variant="subtitle2" sx={{ flex: 1, fontWeight: 600, fontSize: '0.85rem' }} noWrap>
        {title} {locationLabel}
      </Typography>

      {activeWorkspace ? (
        <>
          {folderCount > 0 && (
            <Chip
              data-testid="workspace-folder-count"
              label={`${folderCount} ${folderCount === 1 ? 'folder' : 'folders'}`}
              size="small"
              color="default"
              sx={{ height: 20, fontSize: '0.7rem' }}
            />
          )}
          {gitLabel && (
            <Tooltip
              title={t(
                'workspaceGitSummary',
                'Git state of the repositories this workspace lists',
              )}
            >
              <span>
                <Chip
                  data-testid="workspace-git-summary"
                  label={gitLabel}
                  size="small"
                  color={summary.dirty > 0 ? 'warning' : 'default'}
                  sx={{ height: 20, fontSize: '0.7rem' }}
                />
              </span>
            </Tooltip>
          )}
        </>
      ) : (
        fileCount > 0 && (
          <Chip
            data-testid="workspace-file-count"
            label={fileCount}
            size="small"
            color="default"
            sx={{ height: 20, fontSize: '0.7rem' }}
          />
        )
      )}

      {onNewWorkspace && (
        <Tooltip title={t('newWorkspace', 'New workspace')}>
          <span>
            <IconButton
              size="small"
              onClick={onNewWorkspace}
              aria-label={t('newWorkspace', 'New workspace')}
            >
              <CreateNewFolder sx={{ fontSize: 16 }} />
            </IconButton>
          </span>
        </Tooltip>
      )}

      {activeWorkspace && (
        <Tooltip title={t('closeWorkspace', 'Close workspace')}>
          <span>
            <IconButton
              size="small"
              onClick={onCloseWorkspace}
              color="secondary"
              aria-label={t('closeWorkspace', 'Close workspace')}
            >
              <HighlightOff sx={{ fontSize: 16 }} />
            </IconButton>
          </span>
        </Tooltip>
      )}

      <Tooltip
        title={
          showHidden
            ? t('hideHidden', 'Hide hidden files')
            : t('showHidden', 'Show hidden files')
        }
      >
        <span>
          <IconButton
            size="small"
            onClick={onToggleHidden}
            aria-label={
              showHidden
                ? t('hideHidden', 'Hide hidden files')
                : t('showHidden', 'Show hidden files')
            }
          >
            {showHidden ? <Visibility sx={{ fontSize: 16 }} /> : <VisibilityOff sx={{ fontSize: 16 }} />}
          </IconButton>
        </span>
      </Tooltip>

      <Tooltip title={t('refresh', 'Refresh')}>
        <span>
          <IconButton size="small" onClick={onRefresh} aria-label={t('refresh', 'Refresh')}>
            <Refresh sx={{ fontSize: 16 }} />
          </IconButton>
        </span>
      </Tooltip>

      {!isNarrowScreen && (
        <Tooltip title={dockToggleTitle}>
          <span>
            <IconButton
              size="small"
              onClick={() => onDockChange(dock === 'right' ? 'left' : 'right')}
              aria-label={dockToggleTitle}
            >
              {dockToggleIcon}
            </IconButton>
          </span>
        </Tooltip>
      )}

      <Tooltip title={t('close', 'Close')}>
        <span>
          <IconButton size="small" onClick={onClose} aria-label={t('close', 'Close')}>
            <Close sx={{ fontSize: 16 }} />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
};

export default WorkspaceHeader;
