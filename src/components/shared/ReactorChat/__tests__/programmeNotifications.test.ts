import {
  NOTIFICATION_MESSAGES,
  NOTIFICATION_NAMESPACE,
  PROGRAMME_EXPLORER_FQN,
  appendProgrammeNotification,
  createNotificationTranslator,
  programmeNotificationDedupeKey,
  programmeNotificationEventId,
  programmePackageLabel,
  programmePrNumber,
  shortMergeSha,
  openProgrammePanel,
  programmeExplorerPanelId,
  toProgrammeNotificationNotice,
} from '../programmeNotifications';

const event = (overrides: Record<string, any> = {}, top: Record<string, any> = {}) => ({
  type: 'notification',
  sessionId: 'sess-1',
  conversationId: '',
  messageId: '',
  timestamp: new Date(),
  data: {
    programmeId: 'prog-1',
    programmeName: 'Git UI programme',
    packageId: 'WP-10',
    packageTitle: 'Client git UI',
    state: 'succeeded',
    prUrl: 'https://github.com/reactorynet/reactory-pwa-client/pull/200',
    mergedSha: 'a1b2c3d4e5f6',
    programmeState: 'active',
    at: '2027-01-02T04:00:00.000Z',
    ...overrides,
  },
  ...top,
}) as any;

describe('programmeNotifications', () => {
  it('keeps every message under reactor.client.workflowProgramme.notification', () => {
    expect(NOTIFICATION_NAMESPACE).toBe('reactor.client.workflowProgramme.notification');
    Object.values(NOTIFICATION_MESSAGES).forEach((message) => {
      expect(message.key.startsWith(`${NOTIFICATION_NAMESPACE}.`)).toBe(true);
      expect(message.defaultValue.length).toBeGreaterThan(0);
    });
  });

  it('identifies an event by the (programme, package, at) triple when there is no id', () => {
    expect(programmeNotificationEventId(event())).toBe('prog-1:WP-10:2027-01-02T04:00:00.000Z');
    // A server-stamped messageId wins when it exists.
    expect(programmeNotificationEventId(event({}, { messageId: 'evt-9' }))).toBe('evt-9');
  });

  it('keys the dedupe per session, so two sessions are two notices', () => {
    const a = programmeNotificationDedupeKey('sess-1', event());
    const b = programmeNotificationDedupeKey('sess-2', event());
    const again = programmeNotificationDedupeKey('sess-1', event());
    expect(a).toBe(again);
    expect(a).not.toBe(b);
    expect(a).toBe('sess-1|prog-1:WP-10:2027-01-02T04:00:00.000Z');
  });

  it('treats a re-arm (same package, new timestamp) as a new notice', () => {
    const first = programmeNotificationDedupeKey('sess-1', event());
    const rearmed = programmeNotificationDedupeKey(
      'sess-1',
      event({ at: '2027-01-02T06:00:00.000Z' }),
    );
    expect(rearmed).not.toBe(first);
  });

  it('drops an event that identifies no package or no identity', () => {
    expect(toProgrammeNotificationNotice(event({ packageId: '' }), 'sess-1')).toBeNull();
    expect(toProgrammeNotificationNotice(event({ programmeId: '' }), 'sess-1')).toBeNull();
    expect(toProgrammeNotificationNotice(null, 'sess-1')).toBeNull();
    expect(programmeNotificationEventId({ data: { programmeId: 'p' } } as any)).toBe('');
  });

  it('normalises a notice, falling back to the programme id for a missing name', () => {
    const notice = toProgrammeNotificationNotice(event({ programmeName: '' }), 'sess-1') as any;
    expect(notice.programmeName).toBe('prog-1');
    expect(notice.state).toBe('succeeded');
    expect(notice.sessionId).toBe('sess-1');
    expect(typeof notice.receivedAt).toBe('number');
  });

  it('reads the PR number and shortens the merge sha', () => {
    expect(programmePrNumber('https://github.com/o/r/pull/200')).toBe('200');
    expect(programmePrNumber('https://github.com/o/r/pull/200/files')).toBe('200');
    expect(programmePrNumber('')).toBe('');
    expect(programmePrNumber(undefined)).toBe('');
    expect(shortMergeSha('a1b2c3d4e5f60718293a4b5c6d7e8f9012345678')).toBe('a1b2c3d');
    expect(shortMergeSha(undefined)).toBe('');
  });

  it('names the package as id plus title, or the id alone', () => {
    expect(programmePackageLabel({ packageId: 'WP-10', packageTitle: 'Client git UI' }))
      .toBe('WP-10 Client git UI');
    expect(programmePackageLabel({ packageId: 'WP-10' })).toBe('WP-10');
  });

  it('appends once per id and never twice', () => {
    const seen = new Set<string>();
    const notice = toProgrammeNotificationNotice(event(), 'sess-1') as any;

    let list = appendProgrammeNotification([], seen, notice);
    expect(list).toHaveLength(1);

    // The transport replayed the same frame on reconnect.
    const replayed = appendProgrammeNotification(list, seen, { ...notice });
    expect(replayed).toBe(list);

    // A different package is a new notice.
    const second = toProgrammeNotificationNotice(event({ packageId: 'WP-11' }), 'sess-1') as any;
    list = appendProgrammeNotification(list, seen, second);
    expect(list).toHaveLength(2);
  });

  it('falls back to the default when the translator is missing, throws or answers empty', () => {
    const notice = createNotificationTranslator();
    expect(notice('k', 'Default')).toBe('Default');
    expect(createNotificationTranslator({ t: () => { throw new Error('boom'); } })('k', 'Default'))
      .toBe('Default');
    expect(createNotificationTranslator({ t: () => '' })('k', 'Default')).toBe('Default');
    expect(createNotificationTranslator({ t: (_k: string, o: any) => `translated:${o.name}` })(
      'k',
      'Default',
      { name: 'x' },
    )).toBe('translated:x');
  });

  it('mounts the programme explorer by FQN with the deep-link programmeId', () => {
    const addItem = jest.fn();
    const setActiveItem = jest.fn();
    const togglePanel = jest.fn();
    const sidePanel = {
      getState: () => ({ items: [], isOpen: true }),
      addItem,
      setActiveItem,
      togglePanel,
    };

    openProgrammePanel(sidePanel as any, 'prog-1', 'Workflow programme');

    expect(addItem).toHaveBeenCalledTimes(1);
    expect(addItem.mock.calls[0][0]).toMatchObject({
      id: programmeExplorerPanelId('prog-1'),
      componentFqn: PROGRAMME_EXPLORER_FQN,
      type: 'component',
      props: { programmeId: 'prog-1' },
    });
  });

  it('re-focuses an explorer that is already mounted instead of stacking a second copy', () => {
    const addItem = jest.fn();
    const setActiveItem = jest.fn();
    const togglePanel = jest.fn();
    const sidePanel = {
      getState: () => ({ items: [{ id: programmeExplorerPanelId('prog-1') }], isOpen: false }),
      addItem,
      setActiveItem,
      togglePanel,
    };

    openProgrammePanel(sidePanel as any, 'prog-1', 'Workflow programme');

    expect(addItem).not.toHaveBeenCalled();
    expect(setActiveItem).toHaveBeenCalledWith(programmeExplorerPanelId('prog-1'));
    expect(togglePanel).toHaveBeenCalled();
  });

  it('does nothing without a programmeId', () => {
    const addItem = jest.fn();
    const sidePanel = {
      getState: () => ({ items: [], isOpen: true }),
      addItem,
      setActiveItem: jest.fn(),
      togglePanel: jest.fn(),
    };

    openProgrammePanel(sidePanel as any, '  ', 'Workflow programme');
    expect(addItem).not.toHaveBeenCalled();
  });
});