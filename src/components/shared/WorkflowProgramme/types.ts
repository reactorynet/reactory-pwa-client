/**
 * Shared types for the workflow programme explorer
 * (`core.WorkflowProgrammeExplorer@1.0.0`).
 *
 * The shapes mirror the server contract exactly
 * (`reactory-express-server/src/modules/reactory-reactor/graphql/schema/ReactorProgramme.graphql`):
 *
 *   programme(programmeId: String!): ReactorWorkflowProgramme
 *   programmes(state: String, limit: Int): [ReactorWorkflowProgramme!]!
 *
 * Two contract facts shape the UI:
 *
 *  - A package's `state` is the reconciler's own vocabulary
 *    (`pending | ready | dispatching | running | succeeded | failed | cancelled |
 *    blocked`). Nothing is derived from `attempt` or `status`.
 *  - `childInstanceId` is the join to the read-only designer: it is an engine
 *    instance id, and it does not exist yet for a package in `pending`, `ready`
 *    or (for a moment) `dispatching`.
 *
 * Ownership is **per programme** (`ownerEmail`), filtered by the server: the
 * explorer renders whatever `programmes()` returns and never filters by owner
 * itself. A refusal from `programme()` is an error, never an empty page.
 */

/** The reconciler's package vocabulary. */
export type ProgrammePackageState =
  | 'pending'
  | 'ready'
  | 'dispatching'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'cancelled'
  | 'blocked';

/** The programme's own lifecycle: `active | paused | aborted | completed | failed`. */
export type ProgrammeLifecycleState = 'active' | 'paused' | 'aborted' | 'completed' | 'failed';

/** `ReactorProgrammeStateCount` - one package count for one state. */
export interface ProgrammeStateCount {
  state: string;
  count: number;
}

/**
 * `ReactorWorkflowProgrammePackage` - one work package.
 *
 * `status` is the last status recorded on the package (`awaiting_merge`,
 * `child_running`, `child_completed_unreported`, `child_terminated`, `merged`,
 * `closed`); `outcomeSource` says who decided the current state
 * (`push | gh | reconciler | operator`); `lastError` says why it is stuck.
 */
export interface ProgrammePackage {
  /** Stable id within the programme - also what `dependsOn` names. */
  id: string;
  title?: string | null;
  /** Package ids that must reach `succeeded` before this package is dispatched. */
  dependsOn?: string[] | null;
  state: string;
  attempt?: number | null;
  dispatchId?: string | null;
  /** The adopted child workflow instance. The join to the designer's instance view. */
  childInstanceId?: string | null;
  dispatchedAt?: string | null;
  lastProgressAt?: string | null;
  completedAt?: string | null;
  prUrl?: string | null;
  mergedSha?: string | null;
  status?: string | null;
  outcomeSource?: string | null;
  lastError?: string | null;
}

/** `ReactorWorkflowProgramme`. */
export interface Programme {
  programmeId: string;
  name: string;
  description?: string | null;
  state: string;
  ownerEmail?: string | null;
  childWorkflowId?: string | null;
  slaMinutes?: number | null;
  maxAttempts?: number | null;
  /** Package counts by state, derived from `packages` by the server. */
  counts?: ProgrammeStateCount[] | null;
  /** The packages, in programme order. */
  packages?: ProgrammePackage[] | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  completedAt?: string | null;
  pausedAt?: string | null;
  abortedAt?: string | null;
  notificationChannel?: string | null;
  notifiedEvent?: string | null;
}

/**
 * What an expanded package shows under itself.
 *
 *  - `instance`: the package has a `childInstanceId` - render a clickable node
 *    that opens the read-only designer pane.
 *  - `starting`: the package is `dispatching` but the reconciler has not adopted
 *    a child yet - say so instead of drawing a broken node.
 *  - `none`: nothing to expand.
 */
export type PackageInstanceKind = 'instance' | 'starting' | 'none';

export interface PackageInstanceResource {
  packageId: string;
  kind: PackageInstanceKind;
  /** The adopted child instance id, when there is one. */
  instanceId?: string | null;
  /** `instanceId`, shortened for the node label. */
  shortId?: string | null;
  /** The package `status` (`awaiting_merge`, `child_running`, `merged`, ...). */
  status?: string | null;
  /** Dispatch attempts consumed so far - noted on the node when above one. */
  attempt?: number | null;
}

/** A translator: `il8n.t(key, { defaultValue, ...params })`, defensively wrapped. */
export type Translate = (
  key: string,
  defaultValue: string,
  params?: Record<string, unknown>,
) => string;

/** Props of the explorer. Mountable by FQN: `core.WorkflowProgrammeExplorer@1.0.0`. */
export interface WorkflowProgrammeExplorerProps {
  /** Injected by `wrapWithApi: true`. */
  reactory: Reactory.Client.ReactorySDK;
  /** Optional translator; every string falls back to its English default. */
  il8n?: any;
  /**
   * Deep link: open this programme straight away. The list is still loaded so
   * the reader can switch programmes.
   */
  programmeId?: string;
  /** Initial state filter for `programmes(state, limit)`. Applied by the server. */
  state?: string | null;
  /** Page size asked of `programmes(state, limit)`. Server clamps to 1-200. */
  limit?: number;
  /** Poll interval in ms for the open programme. Defaults to 15000. */
  pollIntervalMs?: number;
  /** Colour mode of the host surface. */
  mode?: 'dark' | 'light' | string;
  /** Height of the surface; the sequence scrolls inside it. */
  height?: number | string;
  /** Heading. Defaults to "Workflow programmes". */
  title?: string;
  /** Notified when the reader picks a different programme (or goes back to the list). */
  onProgrammeChange?: (programmeId: string | null) => void;
  /** Called when an instance node is clicked; the inspector opens either way. */
  onOpenInstance?: (instanceId: string, packageId: string) => void;
  /**
   * Open the list's single programme automatically. Only applies when the caller
   * can see exactly one and no `programmeId` was supplied.
   */
  autoSelectSingle?: boolean;
}

/** Props every child of the explorer receives. */
export interface ProgrammeChildProps {
  Material: Reactory.Client.Web.IMaterialModule;
  t: Translate;
  mode?: string;
}

export interface ProgrammeListProps extends ProgrammeChildProps {
  programmes: Programme[];
  loading: boolean;
  /** Machine error code of the last list read, already normalised. */
  errorCode: string | null;
  selectedId: string | null;
  /** The state currently asked of the server (`null` = every state). */
  stateFilter: string | null;
  /** Ask the server for another state. Never filters locally. */
  onStateFilterChange: (state: string | null) => void;
  onSelect: (programmeId: string) => void;
  onRefresh: () => void;
}

export interface ProgrammeHeaderProps extends ProgrammeChildProps {
  programme: Programme;
  /** Epoch ms of the last successful read, or null before the first answer. */
  lastFetchedAt: number | null;
  refreshing: boolean;
  /** True while the explorer is polling this programme. */
  polling: boolean;
  errorCode: string | null;
  onRefresh: () => void;
  onBackToList?: () => void;
}

export interface PackageSequenceProps extends ProgrammeChildProps {
  programme: Programme;
  expanded: ReadonlySet<string>;
  onToggle: (packageId: string) => void;
  onOpenInstance: (resource: PackageInstanceResource) => void;
}

export interface PackageNodeProps extends ProgrammeChildProps {
  pkg: ProgrammePackage;
  /** Position in the programme order, 1-based. */
  order: number;
  /** True when this package depends on the package rendered directly above it. */
  dependsOnPrevious: boolean;
  expandable: boolean;
  expanded: boolean;
  onToggle: (packageId: string) => void;
}

export interface InstanceNodeProps extends ProgrammeChildProps {
  resource: PackageInstanceResource;
  onOpen: (resource: PackageInstanceResource) => void;
}
