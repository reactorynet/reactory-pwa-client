/**
 * The state vocabulary, in one place.
 *
 * A package state must be legible **three ways** - colour, icon and the word -
 * because an operator reading a sequence on a bad monitor, or a colour-blind
 * operator reading it on a good one, has to be able to tell `running` from
 * `blocked`. `StateChip` renders all three from the entry below, and the header's
 * count chips are rendered by the same component, so the palette cannot drift
 * between the node and the count.
 *
 * The eight package states are the reconciler's (`WorkflowProgrammeService`):
 * `pending | ready | dispatching | running | succeeded | failed | cancelled |
 * blocked`. A state the server adds later renders in the neutral `unknown`
 * entry rather than crashing - the raw word is still shown.
 */

import { NAMESPACE } from './messages';

/** MUI's palette names, which is what a `Chip` colour prop accepts. */
export type StateColour = 'default' | 'primary' | 'secondary' | 'success' | 'error' | 'warning' | 'info';

export interface StateStyle {
  /** The word that is always shown next to the icon. */
  labelKey: string;
  defaultValue: string;
  /** Chip colour: the second, colour-blind-safe signal, paired with the icon. */
  chipColor: StateColour;
  /** An explicit hex, used for accents (borders, the sequence rail). */
  hex: string;
  /** The Material icon name - also written to the DOM as `data-icon` for tests. */
  iconName: string;
}

const style = (
  path: string,
  defaultValue: string,
  chipColor: StateColour,
  hex: string,
  iconName: string,
): StateStyle => ({
  labelKey: `${NAMESPACE}.${path}`,
  defaultValue,
  chipColor,
  hex,
  iconName,
});

/** Package states - the reconciler's vocabulary. */
export const PACKAGE_STATE_STYLES: Record<string, StateStyle> = {
  pending: style('states.pending', 'Pending', 'default', '#78909c', 'radio_button_unchecked'),
  ready: style('states.ready', 'Ready', 'info', '#0288d1', 'play_circle_outline'),
  dispatching: style('states.dispatching', 'Dispatching', 'info', '#0097a7', 'bolt'),
  running: style('states.running', 'Running', 'primary', '#1565c0', 'autorenew'),
  succeeded: style('states.succeeded', 'Succeeded', 'success', '#2e7d32', 'check_circle'),
  failed: style('states.failed', 'Failed', 'error', '#c62828', 'error'),
  cancelled: style('states.cancelled', 'Cancelled', 'warning', '#6d4c41', 'cancel'),
  blocked: style('states.blocked', 'Blocked', 'warning', '#ed6c02', 'block'),
};

/** Programme lifecycle states. */
export const PROGRAMME_STATE_STYLES: Record<string, StateStyle> = {
  active: style('programmeStates.active', 'Active', 'primary', '#1565c0', 'autorenew'),
  paused: style('programmeStates.paused', 'Paused', 'warning', '#ed6c02', 'pause_circle_outline'),
  aborted: style('programmeStates.aborted', 'Aborted', 'error', '#c62828', 'stop_circle'),
  completed: style('programmeStates.completed', 'Completed', 'success', '#2e7d32', 'task_alt'),
  failed: style('programmeStates.failed', 'Failed', 'error', '#c62828', 'error'),
};

/** Rendered for a state this build has never heard of. */
export const UNKNOWN_STATE_STYLE: StateStyle = style(
  'states.unknown',
  'Unknown',
  'default',
  '#9e9e9e',
  'help_outline',
);

/** The states in the order the header counts them. */
export const PACKAGE_STATE_ORDER: string[] = [
  'running',
  'dispatching',
  'ready',
  'pending',
  'succeeded',
  'failed',
  'cancelled',
  'blocked',
];

/** The order the header counts them in - server order is not guaranteed. */
export const orderStateCounts = (
  counts: Array<{ state: string; count: number }>,
): Array<{ state: string; count: number }> => {
  const rank = (state: string): number => {
    const index = PACKAGE_STATE_ORDER.indexOf(state);
    return index === -1 ? PACKAGE_STATE_ORDER.length : index;
  };
  return [...counts].sort((a, b) => rank(a.state) - rank(b.state));
};

export const packageStateStyle = (state?: string | null): StateStyle =>
  (state && PACKAGE_STATE_STYLES[state]) || UNKNOWN_STATE_STYLE;

export const programmeStateStyle = (state?: string | null): StateStyle =>
  (state && PROGRAMME_STATE_STYLES[state]) || UNKNOWN_STATE_STYLE;

/**
 * A programme stops moving once it settles (`completed | failed | aborted`) -
 * the reconciler stops dispatching, so polling it is wasted.
 */
export const TERMINAL_PROGRAMME_STATES = ['completed', 'failed', 'aborted'];

export const isTerminalProgrammeState = (state?: string | null): boolean =>
  TERMINAL_PROGRAMME_STATES.includes(String(state ?? '').toLowerCase());

/** The states the list may filter by; the value goes to the server as `state`. */
export const PROGRAMME_STATE_FILTERS: Array<string | null> = [
  null,
  'active',
  'paused',
  'completed',
  'aborted',
  'failed',
];
