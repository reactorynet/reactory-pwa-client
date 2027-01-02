import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import ProgrammeNotificationNotice from '../components/ProgrammeNotificationNotice';
import {
  ProgrammeNotificationNotice as ProgrammeNotice,
  appendProgrammeNotification,
  toProgrammeNotificationNotice,
} from '../programmeNotifications';
import { mockMaterial } from './mockMaterial';

/**
 * The programme completion notice is a SYSTEM notice, not a message: it has no
 * bubble, no role and no model turn behind it. This suite pins what the reader
 * sees — the package and that it completed, the pull request link, the programme
 * and the control that opens the explorer — and that a replayed event does not
 * put a second notice on screen.
 */

/** A translator that interpolates like i18next does, so the test reads the real sentence. */
const il8n = {
  t: (key: string, options: Record<string, any> = {}) =>
    String(options.defaultValue ?? key).replace(/\{\{(\w+)\}\}/g, (_match, name) =>
      options[name] !== undefined ? String(options[name]) : ''),
};

const event = (overrides: Record<string, any> = {}) => ({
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
    mergedSha: 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678',
    programmeState: 'active',
    at: '2027-01-02T04:00:00.000Z',
    ...overrides,
  },
}) as any;

const noticeOf = (eventOverrides: Record<string, any> = {}): ProgrammeNotice =>
  toProgrammeNotificationNotice(event(eventOverrides), 'sess-1') as ProgrammeNotice;

describe('ProgrammeNotificationNotice', () => {
  it('names the package, says it completed, links the PR and opens the programme', () => {
    const onOpenProgramme = jest.fn();
    render(
      <ProgrammeNotificationNotice
        notice={noticeOf()}
        onOpenProgramme={onOpenProgramme}
        Material={mockMaterial}
        il8n={il8n}
      />,
    );

    // The package (id + title) and the word "completed".
    expect(screen.getByText('Work package WP-10 Client git UI completed')).toBeTruthy();

    // The pull request link, labelled with its number.
    const link = screen.getByRole('link', { name: 'PR #200' }) as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe(
      'https://github.com/reactorynet/reactory-pwa-client/pull/200',
    );

    // The short merge commit and the programme it belongs to.
    expect(screen.getByText(/merged a1b2c3d/)).toBeTruthy();
    expect(screen.getByText(/Programme: Git UI programme/)).toBeTruthy();

    // The control opens the explorer on this programme.
    fireEvent.click(screen.getByRole('button', { name: /Open programme/ }));
    expect(onOpenProgramme).toHaveBeenCalledTimes(1);
    expect(onOpenProgramme).toHaveBeenCalledWith('prog-1');
  });

  it('renders without a pull request or merge commit — a package with no PR still completed', () => {
    render(
      <ProgrammeNotificationNotice
        notice={noticeOf({ prUrl: undefined, mergedSha: undefined })}
        onOpenProgramme={jest.fn()}
        Material={mockMaterial}
        il8n={il8n}
      />,
    );

    expect(screen.getByText('Work package WP-10 Client git UI completed')).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.getByText(/Programme: Git UI programme/)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Open programme/ })).toBeTruthy();
  });

  it('ignores a repeated event with the same id — a reconnect replay adds no second notice', () => {
    const seen = new Set<string>();
    let notices: ProgrammeNotice[] = [];

    const Notices: React.FC<{ event: any }> = ({ event: incoming }) => {
      const notice = toProgrammeNotificationNotice(incoming, 'sess-1');
      if (notice) notices = appendProgrammeNotification(notices, seen, notice);
      return (
        <>
          {notices.map((item) => (
            <ProgrammeNotificationNotice
              key={item.id}
              notice={item}
              onOpenProgramme={jest.fn()}
              Material={mockMaterial}
              il8n={il8n}
            />
          ))}
        </>
      );
    };

    // The transport replays the buffered frame on reconnect: identical payload.
    const { rerender } = render(<Notices event={event()} />);
    rerender(<Notices event={event()} />);

    expect(screen.getAllByTestId('programme-notification')).toHaveLength(1);

    // A second package completing IS a second notice.
    rerender(<Notices event={event({ packageId: 'WP-11', packageTitle: 'Chat notice', at: '2027-01-02T05:00:00.000Z' })} />);
    expect(screen.getAllByTestId('programme-notification')).toHaveLength(2);
    expect(screen.getByText('Work package WP-11 Chat notice completed')).toBeTruthy();
  });
});
