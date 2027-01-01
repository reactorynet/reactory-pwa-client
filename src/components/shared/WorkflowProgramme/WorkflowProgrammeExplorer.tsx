/**
 * WorkflowProgrammeExplorer - the visual explorer for a workflow programme.
 *
 * A programme is a dependency graph of work packages that the reconciler
 * (`reactor.WorkflowProgrammeReconciler@1.0.0`) advances every minute. Until now
 * its state was only data: two GraphQL queries and the `programme` macro. This
 * is the surface an operator looks at.
 *
 * What it does
 * ------------
 *  1. Lists the programmes the caller may see (`programmes(state, limit)`) and
 *     opens one (`programme(programmeId)`). **The server decides visibility** -
 *     every programme for an administrative role, the caller's own otherwise -
 *     so nothing is filtered here.
 *  2. Renders the packages as a **sequence in programme order**, each state
 *     legible by colour, icon and word, with a dependency edge for every
 *     `dependsOn`.
 *  3. Expands a package to the child **workflow instance** it owns
 *     (`childInstanceId`), or says "starting…" for a `dispatching` package that
 *     has no instance yet.
 *  4. Opens the **read-only designer pane** for that instance by mounting
 *     `core.WorkflowInstanceInspector@1.0.0` - the existing pane, with the
 *     read-only `WorkflowDesigner mode="instance"` canvas and the
 *     Overview / Steps / Data / Logs tabs. No second instance view is written
 *     here.
 *  5. Keeps itself fresh: polls the open programme while the document is visible
 *     and stops once the programme settles, plus a manual Refresh.
 *
 * What it deliberately does not do
 * --------------------------------
 * No programme control. `createProgramme`, `pauseProgramme`, `resumeProgramme`,
 * `abortProgramme` and `rearmProgrammePackage` exist in the schema and are not
 * wired in v1: a rearm in particular must carry the merge evidence the mutation
 * requires, and a half-wired button would be worse than none.
 *
 * Registration pattern
 * --------------------
 * The `GraphExplorer` pattern: the shared component carries its own
 * `IReactoryComponentDefinition` at the tail of this file, listed in
 * `src/components/index.tsx`, so an app route or another shared component can
 * mount it by FQN (`core.WorkflowProgrammeExplorer@1.0.0`) with
 * `{ programmeId }` and no import. It takes `reactory` + an optional `il8n`, so
 * a host that already has a session (the WorkflowCommander, the chat side panel,
 * an app route) mounts the same component.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CloseIcon from '@mui/icons-material/Close';
import { createTranslator, entry, programmeErrorMessage } from './messages';
import { useProgrammes } from './hooks/useProgrammes';
import { useProgramme } from './hooks/useProgramme';
import { usePackageExpand } from './hooks/usePackageExpand';
import ProgrammeList from './components/ProgrammeList';
import ProgrammeHeader from './components/ProgrammeHeader';
import PackageSequence from './components/PackageSequence';
import type { PackageInstanceResource, WorkflowProgrammeExplorerProps } from './types';

/** The read-only instance pane. Mounted by FQN - never re-implemented here. */
export const WORKFLOW_INSTANCE_INSPECTOR_FQN = 'core.WorkflowInstanceInspector@1.0.0';

const TITLE_LABEL = entry('explorer.title', 'Workflow programmes');
const PICK_LABEL = entry('explorer.pick', 'Choose a programme to see its package sequence.');
const LOADING_LABEL = entry('explorer.loading', 'Loading programme…');
const NO_PACKAGES_LABEL = entry('explorer.noPackages', 'This programme has no packages yet.');
const INSPECTOR_MISSING_LABEL = entry(
  'explorer.inspectorMissing',
  'The read-only designer pane (core.WorkflowInstanceInspector@1.0.0) is not available in this build.',
);
const INSPECTOR_TITLE_LABEL = entry('explorer.inspectorTitle', 'Workflow instance');
const CLOSE_LABEL = entry('explorer.close', 'Close');

export const WorkflowProgrammeExplorer: React.FC<WorkflowProgrammeExplorerProps> = ({
  reactory,
  il8n,
  programmeId: programmeIdProp,
  state: stateProp = null,
  limit,
  pollIntervalMs,
  mode = 'dark',
  height,
  title,
  onProgrammeChange,
  onOpenInstance,
  autoSelectSingle = true,
}) => {
  const { Material } = reactory.getComponents<{ Material: Reactory.Client.Web.IMaterialModule }>([
    'material-ui.Material',
  ]);
  const { Box, Typography, Alert, CircularProgress, Dialog, DialogTitle, DialogContent, IconButton } =
    Material.MaterialCore;

  const t = useMemo(() => createTranslator(il8n), [il8n]);
  const label = useCallback(
    (message: { key: string; defaultValue: string }) => t(message.key, message.defaultValue),
    [t],
  );

  /** The programme on screen. `null` = nothing picked yet. */
  const [selectedId, setSelectedId] = useState<string | null>(programmeIdProp ?? null);
  const [stateFilter, setStateFilter] = useState<string | null>(stateProp ?? null);
  /** The instance whose read-only pane is open. */
  const [inspecting, setInspecting] = useState<{ instanceId: string; packageId: string } | null>(null);

  // A deep link that arrives after mount (or changes) opens the programme.
  useEffect(() => {
    if (programmeIdProp) setSelectedId(programmeIdProp);
  }, [programmeIdProp]);

  const list = useProgrammes(reactory, { state: stateFilter, limit });
  const detail = useProgramme(reactory, selectedId, { pollIntervalMs });
  const expand = usePackageExpand(detail.programme);

  const selectProgramme = useCallback(
    (programmeId: string) => {
      setSelectedId(programmeId);
      onProgrammeChange?.(programmeId);
    },
    [onProgrammeChange],
  );

  const backToList = useCallback(() => {
    setSelectedId(null);
    setInspecting(null);
    onProgrammeChange?.(null);
  }, [onProgrammeChange]);

  /**
   * One programme? Open it. The list still loads, so the reader can go back to
   * it - this only saves the extra click when there is nothing to choose.
   */
  const autoSelectedRef = useRef(false);
  useEffect(() => {
    if (!autoSelectSingle || autoSelectedRef.current) return;
    if (selectedId || list.loading || list.errorCode) return;
    if (list.programmes.length !== 1) return;
    autoSelectedRef.current = true;
    selectProgramme(list.programmes[0].programmeId);
  }, [autoSelectSingle, selectedId, list.loading, list.errorCode, list.programmes, selectProgramme]);

  /**
   * The read-only instance pane, resolved by FQN from the component registry.
   * A build without it renders a plain notice rather than a broken click.
   */
  const Inspector = useMemo<React.ComponentType<any> | null>(() => {
    try {
      const resolved = reactory.getComponents<{ WorkflowInstanceInspector?: React.ComponentType<any> }>([
        WORKFLOW_INSTANCE_INSPECTOR_FQN,
      ]);
      return resolved?.WorkflowInstanceInspector ?? null;
    } catch (error) {
      return null;
    }
  }, [reactory]);

  const handleOpenInstance = useCallback(
    (resource: PackageInstanceResource) => {
      if (!resource.instanceId) return;
      setInspecting({ instanceId: resource.instanceId, packageId: resource.packageId });
      onOpenInstance?.(resource.instanceId, resource.packageId);
    },
    [onOpenInstance],
  );

  const closeInspector = useCallback(() => setInspecting(null), []);

  const programme = detail.programme;
  const showErrorPanel = Boolean(detail.errorCode) && !programme;
  const showLoading = detail.loading && !programme;
  const showPickHint = !selectedId;

  return (
    <Box
      data-testid="workflow-programme-explorer"
      data-mode={mode}
      data-selected-programme={selectedId ?? ''}
      sx={{
        display: 'flex',
        flexDirection: { xs: 'column', md: 'row' },
        gap: 2,
        p: 2,
        height: height ?? '100%',
        minHeight: 320,
        boxSizing: 'border-box',
      }}
    >
      <Box
        data-testid="programme-picker"
        sx={{
          width: { xs: '100%', md: 320 },
          flexShrink: 0,
          minWidth: 0,
          overflow: 'auto',
          maxHeight: height ?? '100%',
        }}
      >
        <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 1 }}>
          {title ?? label(TITLE_LABEL)}
        </Typography>

        <ProgrammeList
          programmes={list.programmes}
          loading={list.loading}
          errorCode={list.errorCode}
          selectedId={selectedId}
          stateFilter={stateFilter}
          onStateFilterChange={setStateFilter}
          onSelect={selectProgramme}
          onRefresh={list.reload}
          Material={Material}
          t={t}
          mode={mode}
        />
      </Box>

      <Box
        data-testid="programme-surface"
        sx={{ flex: 1, minWidth: 0, overflow: 'auto', maxHeight: height ?? '100%' }}
      >
        {showPickHint ? (
          <Typography variant="body2" data-testid="programme-pick-hint" sx={{ opacity: 0.7 }}>
            {label(PICK_LABEL)}
          </Typography>
        ) : null}

        {showLoading ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }} data-testid="programme-loading">
            <CircularProgress size={18} />
            <Typography variant="body2" sx={{ opacity: 0.7 }}>
              {label(LOADING_LABEL)}
            </Typography>
          </Box>
        ) : null}

        {showErrorPanel ? (
          <Alert severity="error" data-testid="programme-load-error">
            {programmeErrorMessage(detail.errorCode, t)}
          </Alert>
        ) : null}

        {programme ? (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <ProgrammeHeader
              programme={programme}
              lastFetchedAt={detail.lastFetchedAt}
              refreshing={detail.refreshing}
              polling={detail.polling}
              errorCode={detail.errorCode}
              onRefresh={detail.reload}
              onBackToList={selectedId ? backToList : undefined}
              Material={Material}
              t={t}
              mode={mode}
            />

            {(programme.packages ?? []).length === 0 ? (
              <Typography
                variant="body2"
                data-testid="programme-no-packages"
                sx={{ opacity: 0.7, fontStyle: 'italic' }}
              >
                {label(NO_PACKAGES_LABEL)}
              </Typography>
            ) : (
              <PackageSequence
                programme={programme}
                expanded={expand.expanded}
                onToggle={expand.toggle}
                onOpenInstance={handleOpenInstance}
                Material={Material}
                t={t}
                mode={mode}
              />
            )}
          </Box>
        ) : null}
      </Box>

      {inspecting ? (
        <Dialog
          open
          onClose={closeInspector}
          maxWidth="xl"
          fullWidth
          data-testid="instance-inspector-dialog"
          slotProps={{
            paper: {
              sx: {
                width: '95vw',
                maxWidth: '95vw',
                height: '88vh',
                bgcolor: mode === 'light' ? '#ffffff' : '#0d1117',
              },
            },
          }}
        >
          <DialogTitle
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              py: 1,
              fontFamily: 'monospace',
              fontSize: 14,
            }}
          >
            <Typography variant="subtitle2" sx={{ fontFamily: 'monospace' }} noWrap>
              {`${label(INSPECTOR_TITLE_LABEL)} ${inspecting.instanceId}`}
            </Typography>
            <IconButton
              size="small"
              aria-label={label(CLOSE_LABEL)}
              data-testid="instance-inspector-close"
              onClick={closeInspector}
              sx={{ ml: 'auto' }}
            >
              <CloseIcon fontSize="small" />
            </IconButton>
          </DialogTitle>

          <DialogContent sx={{ p: 0, height: 'calc(100% - 56px)', overflow: 'hidden' }}>
            {Inspector ? (
              <Inspector instanceId={inspecting.instanceId} onClose={closeInspector} />
            ) : (
              <Box sx={{ p: 2 }}>
                <Alert severity="warning" data-testid="instance-inspector-missing">
                  {label(INSPECTOR_MISSING_LABEL)}
                </Alert>
              </Box>
            )}
          </DialogContent>
        </Dialog>
      ) : null}
    </Box>
  );
};

/**
 * FQN: core.WorkflowProgrammeExplorer@1.0.0
 *
 * Registered so the explorer can be mounted by FQN - from an app route, from the
 * WorkflowCommander beside the designer, or from another shared component -
 * without importing it. `wrapWithApi: true` injects the `reactory` prop; a
 * consumer supplies `programmeId` (and any of `il8n` / `state` / `limit`).
 *
 * Roles mirror the resolvers: `programme` and `programmes` require a signed-in
 * user and scope the result to the caller unless the caller carries an
 * administrative role (`ADMIN`, `SUPERADMIN`, `DEVELOPER` - the platform's one
 * spelling of administrative, `services/reactor/identity.ts`).
 */
export const WorkflowProgrammeExplorerComponentDefinition: Reactory.IReactoryComponentDefinition<
  typeof WorkflowProgrammeExplorer
> & { wrapWithApi?: boolean } = {
  nameSpace: 'core',
  name: 'WorkflowProgrammeExplorer',
  version: '1.0.0',
  component: WorkflowProgrammeExplorer,
  description:
    'Visual explorer for a workflow programme: the caller\'s programmes, the packages rendered as a ' +
    'dependency sequence with their reconciler state, expanding a package to its child workflow ' +
    'instance, and opening that instance in the read-only designer pane. Read-only.',
  tags: ['workflow', 'programme', 'packages', 'sequence', 'reconciler', 'explorer', 'shared'],
  roles: ['USER', 'ADMIN', 'SUPERADMIN', 'DEVELOPER'],
  wrapWithApi: true,
};

export default WorkflowProgrammeExplorer;
