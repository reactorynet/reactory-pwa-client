/**
 * Programme completion notices for the chat transcript.
 *
 * The workflow programme reconciler pushes a `notification` streaming event onto
 * the chat session that launched the programme when a work package reaches
 * `succeeded` (see the server's `ProgrammeNotificationStreamingEvent`). This
 * module holds the pure parts of that feature: the notice shape the UI renders,
 * the dedupe key, and the text mapping.
 *
 * **It is a notice, not a turn.** Nothing here touches the conversation: no
 * message row is created, no model call is made and no tokens are counted. The
 * durable record of a completed package is the Task the server raises in the
 * owner's task list; a notice that is lost on reload is not data loss, which is
 * why this state lives in memory and is never persisted.
 *
 * **Dedupe.** `StreamingTransportManager` buffers events per session and replays
 * them on reconnect, so the same completion can arrive twice. Each notice is
 * keyed per session — a session may have several programmes, and one package
 * completing twice (a re-arm) is a genuinely new notice — and a replayed key is
 * ignored.
 *
 * Every string is an `il8n.t(key, { defaultValue })` under
 * `reactor.client.workflowProgramme.notification.*`, so the notice renders in the
 * user's language and still reads correctly with no translation loaded.
 */

import type { ProgrammeNotificationStreamingEvent } from './hooks/useSSE';
import type { SidePanelActions } from './types';

export const NOTIFICATION_NAMESPACE = 'reactor.client.workflowProgramme.notification';

interface MessageEntry {
  key: string;
  defaultValue: string;
}

export const notificationMessage = (path: string, defaultValue: string): MessageEntry => ({
  key: `${NOTIFICATION_NAMESPACE}.${path}`,
  defaultValue,
});

export const NOTIFICATION_MESSAGES = {
  /** Title of the notice: the package and that it completed. */
  packageCompleted: notificationMessage(
    'packageCompleted',
    'Work package {{pkg}} completed',
  ),
  /** Accessible group label for the notice strip. */
  region: notificationMessage('region', 'Workflow programme notification'),
  /** Link text for the pull request (`#200`). */
  prLink: notificationMessage('prLink', 'PR #{{num}}'),
  /** The merge commit the completion is based on. */
  merged: notificationMessage('merged', 'merged {{sha}}'),
  /** The programme the package belongs to. */
  programme: notificationMessage('programme', 'Programme: {{name}}'),
  /** The control that opens the programme explorer on this programme. */
  openProgramme: notificationMessage('openProgramme', 'Open programme'),
  /** Tab title of the programme explorer panel opened from a notice. */
  explorerTitle: notificationMessage('explorerTitle', 'Workflow programme'),
} as const;

/**
 * A completed-work-package notice as the chat renders it.
 *
 * `id` is the dedupe key (see {@link programmeNotificationDedupeKey}): the event
 * id when the server sets one, otherwise `(programmeId, packageId, at)`.
 */
export interface ProgrammeNotificationNotice {
  /** Dedupe key, unique within the session. */
  id: string;
  programmeId: string;
  programmeName: string;
  packageId: string;
  packageTitle?: string;
  /** The package state this notice is about (`succeeded`). */
  state: string;
  prUrl?: string;
  mergedSha?: string;
  programmeState?: string;
  /** ISO timestamp of the notification, as the server reported it. */
  at: string;
  /** The chat session the notice belongs to, when the event named one. */
  sessionId?: string;
  /** When this client received it (ms since epoch). */
  receivedAt: number;
}

const trimmed = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * The identity of one notification.
 *
 * The server's programme notification carries no dedicated event id — the
 * transport's `messageId` is empty — so the identity is the (programme, package,
 * at) triple: the reconciler stamps `at` once per success transition, and the
 * transition gate makes a second success for the same package a new event with
 * its own `at`. When the server ever does stamp `messageId`, that wins.
 */
export const programmeNotificationEventId = (
  event: Partial<ProgrammeNotificationStreamingEvent> | null | undefined,
): string => {
  const messageId = trimmed(event?.messageId);
  if (messageId) return messageId;

  const data: any = event?.data ?? {};
  const parts = [trimmed(data.programmeId), trimmed(data.packageId), trimmed(data.at)];
  if (!parts[0] || !parts[1]) return '';
  return parts.join(':');
};

/**
 * The per-session dedupe key. Two sessions that both received a notification for
 * the same programme are two notices; the same notification replayed on
 * reconnect into the same session is one.
 */
export const programmeNotificationDedupeKey = (
  sessionId: string | null | undefined,
  event: Partial<ProgrammeNotificationStreamingEvent> | null | undefined,
): string => {
  const eventId = programmeNotificationEventId(event);
  if (!eventId) return '';
  const session = trimmed(sessionId) || trimmed((event as any)?.sessionId) || 'unknown-session';
  return `${session}|${eventId}`;
};

/**
 * Normalise an event into a notice, or `null` when it does not identify a
 * package. An event that cannot be rendered is dropped rather than shown as an
 * empty card.
 */
export const toProgrammeNotificationNotice = (
  event: Partial<ProgrammeNotificationStreamingEvent> | null | undefined,
  sessionId?: string | null,
): ProgrammeNotificationNotice | null => {
  const data: any = event?.data ?? {};
  const programmeId = trimmed(data.programmeId);
  const packageId = trimmed(data.packageId);
  if (!programmeId || !packageId) return null;

  const id = programmeNotificationDedupeKey(sessionId ?? trimmed(event?.sessionId), event);
  if (!id) return null;

  const packageTitle = trimmed(data.packageTitle);
  const prUrl = trimmed(data.prUrl);
  const mergedSha = trimmed(data.mergedSha);

  return {
    id,
    programmeId,
    programmeName: trimmed(data.programmeName) || programmeId,
    packageId,
    packageTitle: packageTitle || undefined,
    state: trimmed(data.state) || 'succeeded',
    prUrl: prUrl || undefined,
    mergedSha: mergedSha || undefined,
    programmeState: trimmed(data.programmeState) || undefined,
    at: trimmed(data.at) || new Date().toISOString(),
    sessionId: trimmed(sessionId) || trimmed(event?.sessionId) || undefined,
    receivedAt: Date.now(),
  };
};

/** The package as the notice names it: `id` and, when known, its title. */
export const programmePackageLabel = (
  notice: Pick<ProgrammeNotificationNotice, 'packageId' | 'packageTitle'>,
): string => [notice.packageId, notice.packageTitle].filter(Boolean).join(' ');

/**
 * The pull request number for the link text (`#200`), read from the url. Empty
 * when the url carries no number, in which case the url itself is the label.
 */
export const programmePrNumber = (prUrl?: string | null): string => {
  const url = trimmed(prUrl);
  if (!url) return '';
  const match = url.match(/\/pull\/(\d+)/);
  if (match) return match[1];
  const trailing = url.match(/(\d+)\/?$/);
  return trailing ? trailing[1] : '';
};

/** The merge commit, shortened for display (`a1b2c3d`). */
export const shortMergeSha = (sha?: string | null): string => trimmed(sha).slice(0, 7);

/**
 * The explorer the "Open programme" control mounts. Registered by
 * `WorkflowProgrammeExplorerComponentDefinition` and takes `{ programmeId }`.
 */
export const PROGRAMME_EXPLORER_FQN = 'core.WorkflowProgrammeExplorer@1.0.0';

/** The side-panel id of one programme's explorer. */
export const programmeExplorerPanelId = (programmeId: string): string =>
  `workflow-programme-${trimmed(programmeId)}`;

/**
 * Mount (or re-focus) the programme explorer in the chat side panel.
 *
 * The chat mounts its side panels by FQN — the same mechanism the shell console
 * and the neural graph use — so no route has to exist for the explorer. One
 * panel per programme: a second notice for the same programme activates the
 * panel that is already there instead of stacking another copy.
 */
export const openProgrammePanel = (
  sidePanel: Pick<SidePanelActions, 'getState' | 'addItem' | 'setActiveItem' | 'togglePanel'>,
  programmeId: string,
  title: string,
): void => {
  const id = trimmed(programmeId);
  if (!id || !sidePanel) return;

  const panelId = programmeExplorerPanelId(id);
  const state = sidePanel.getState();
  if ((state?.items || []).some((item) => item.id === panelId)) {
    sidePanel.setActiveItem(panelId);
    if (!state.isOpen) sidePanel.togglePanel();
    return;
  }

  sidePanel.addItem({
    id: panelId,
    componentFqn: PROGRAMME_EXPLORER_FQN,
    title: title || NOTIFICATION_MESSAGES.explorerTitle.defaultValue,
    type: 'component',
    props: { programmeId: id },
    addedAt: new Date(),
    addedBy: 'programme-notification',
  });
};
/** A translator: `il8n.t(key, { defaultValue, ...params })`, defensively wrapped. */
export type NotificationTranslate = (
  key: string,
  defaultValue: string,
  params?: Record<string, unknown>,
) => string;

/**
 * `il8n.t(key, { defaultValue })`, defensively wrapped: a missing translator, a
 * throwing one, or a translator answering an empty string all fall back to the
 * English default, so no key ever reaches the screen.
 */
export const createNotificationTranslator = (il8n?: any): NotificationTranslate =>
  (key, defaultValue, params) => {
    const options = { defaultValue, ...(params ?? {}) };
    try {
      const value = il8n && typeof il8n.t === 'function' ? il8n.t(key, options) : defaultValue;
      return typeof value === 'string' && value.length > 0 ? value : defaultValue;
    } catch (error) {
      return defaultValue;
    }
  };

/**
 * Append a notice to the list, refusing one whose key has already been seen.
 *
 * Pure so the dedupe can be tested (and reasoned about) away from React; the
 * hook keeps the returned list and the seen-key set.
 */
export const appendProgrammeNotification = (
  existing: ProgrammeNotificationNotice[],
  seen: Set<string>,
  notice: ProgrammeNotificationNotice,
): ProgrammeNotificationNotice[] => {
  if (!notice?.id || seen.has(notice.id)) return existing;
  seen.add(notice.id);
  return [...existing, notice];
};
