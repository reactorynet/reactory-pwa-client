import React from 'react';
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import WorkflowProgrammeExplorer from '../WorkflowProgrammeExplorer';
import {
  createProgrammeHarness,
  makePackage,
  makeProgramme,
} from './programmeHarness';

/**
 * The explorer, end to end, against a fake server.
 *
 * The cases follow the acceptance criteria: the list the server returned (never
 * filtered here), the sequence in programme order with edges, expansion to the
 * child instance, the click into the read-only designer pane, polling that stops
 * when the programme settles, and a refusal rendering as an error.
 */

const renderExplorer = (
  harness: ReturnType<typeof createProgrammeHarness>,
  props: Record<string, unknown> = {},
) =>
  render(
    <WorkflowProgrammeExplorer
      reactory={harness.reactory}
      il8n={harness.il8n}
      {...props}
    />,
  );

/** Let the fake server's promise chain settle inside act(). */
const flush = async (): Promise<void> => {
  await act(async () => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  });
};

const packageIdsInOrder = (): string[] =>
  screen
    .getAllByTestId(/^package-node-/)
    .map((node) => node.getAttribute('data-package-id') ?? '');

describe('WorkflowProgrammeExplorer', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  // ── 1. choose a programme ────────────────────────────────────────────────

  describe('the programme list (criterion 1)', () => {
    it('lists the programmes the server returned with name, state, owner and counts', async () => {
      const harness = createProgrammeHarness({
        programmes: [
          makeProgramme({ programmeId: 'programme-one', name: 'Programme One', state: 'active' }),
          makeProgramme({
            programmeId: 'programme-two',
            name: 'Programme Two',
            state: 'paused',
            ownerEmail: 'someone.else@example.com',
          }),
        ],
      });

      renderExplorer(harness);

      const first = await screen.findByTestId('programme-list-item-programme-one');
      expect(first.textContent).toContain('Programme One');
      expect(first.textContent).toContain('owner@example.com');
      expect(first.getAttribute('data-state')).toBe('active');
      // The state word and its count come from the same chip as the nodes.
      expect(first.textContent).toContain('Running');
      expect(first.textContent).toContain('1');

      const second = await screen.findByTestId('programme-list-item-programme-two');
      expect(second.textContent).toContain('Programme Two');
      expect(second.textContent).toContain('someone.else@example.com');
      expect(second.getAttribute('data-state')).toBe('paused');
    });

    it('opens a programme when it is selected, reading `programme(programmeId)`', async () => {
      const harness = createProgrammeHarness({
        programmes: [
          makeProgramme({ programmeId: 'programme-one' }),
          makeProgramme({ programmeId: 'programme-two', name: 'Programme Two' }),
        ],
        programme: makeProgramme({ programmeId: 'programme-two', name: 'Programme Two' }),
      });

      renderExplorer(harness);

      const item = await screen.findByTestId('programme-list-item-programme-two');
      fireEvent.click(item);

      const header = await screen.findByTestId('programme-header');
      expect(header.getAttribute('data-programme-id')).toBe('programme-two');
      expect(within(header).getByTestId('programme-name').textContent).toBe('Programme Two');

      // `programme(programmeId)` was read for the selected id, and the list asked
      // for no state filter.
      expect(harness.detailQueries()[harness.detailQueries().length - 1]).toEqual({
        programmeId: 'programme-two',
      });
      expect(harness.listQueries()[0]).toEqual({});
    });

    it('opens a deep-linked programme without a click', async () => {
      const harness = createProgrammeHarness({
        programmes: [makeProgramme({ programmeId: 'programme-one' })],
        programme: makeProgramme({ programmeId: 'programme-two', name: 'Deep Linked' }),
      });

      renderExplorer(harness, { programmeId: 'programme-two' });

      const header = await screen.findByTestId('programme-header');
      expect(header.getAttribute('data-programme-id')).toBe('programme-two');
      expect(harness.detailQueries()[0]).toEqual({ programmeId: 'programme-two' });
    });

    it('opens the only programme the caller can see without a click', async () => {
      const harness = createProgrammeHarness({
        programmes: [makeProgramme({ programmeId: 'programme-only', name: 'The Only One' })],
        programme: makeProgramme({ programmeId: 'programme-only', name: 'The Only One' }),
      });

      renderExplorer(harness);

      const header = await screen.findByTestId('programme-header');
      expect(header.getAttribute('data-programme-id')).toBe('programme-only');
    });

    it('asks the server for a state instead of filtering the list itself', async () => {
      const harness = createProgrammeHarness({
        programmes: [
          makeProgramme({ programmeId: 'programme-one', state: 'active' }),
          makeProgramme({ programmeId: 'programme-two', state: 'paused' }),
        ],
      });

      renderExplorer(harness);
      await screen.findByTestId('programme-list-item-programme-one');

      fireEvent.click(screen.getByTestId('programme-filter-paused'));
      await flush();

      // The variable went to the server ...
      expect(harness.listQueries()[harness.listQueries().length - 1]).toEqual({ state: 'paused' });
      // ... and both rows are still rendered, because the server sent both: the
      // explorer hides nothing on its own.
      expect(screen.getByTestId('programme-list-item-programme-one')).toBeTruthy();
      expect(screen.getByTestId('programme-list-item-programme-two')).toBeTruthy();
    });
  });

  // ── 2. the sequence ─────────────────────────────────────────────────────

  describe('the package sequence (criterion 2)', () => {
    it('renders the packages in programme order', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: [
            makePackage({ id: 'wp-01', state: 'succeeded' }),
            makePackage({ id: 'wp-02', state: 'running', dependsOn: ['wp-01'] }),
            makePackage({ id: 'wp-03', state: 'pending', dependsOn: ['wp-01', 'wp-02'] }),
          ],
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      expect(packageIdsInOrder()).toEqual(['wp-01', 'wp-02', 'wp-03']);
      expect(screen.getByTestId('package-sequence').getAttribute('data-package-count')).toBe('3');
    });

    it('shows a dependency edge for every dependsOn id, adjacent or not', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: [
            makePackage({ id: 'wp-01', state: 'succeeded' }),
            makePackage({ id: 'wp-02', state: 'ready', dependsOn: ['wp-01'] }),
            makePackage({ id: 'wp-03', state: 'pending', dependsOn: ['wp-01', 'wp-02'] }),
          ],
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      // The adjacent dependency (wp-02 on wp-01) and the non-adjacent one
      // (wp-03 on wp-01) are both drawn.
      expect(screen.getByTestId('dependency-edge-wp-02-wp-01').getAttribute('data-to')).toBe('wp-01');
      expect(screen.getByTestId('dependency-edge-wp-03-wp-01').getAttribute('data-adjacent')).toBe('false');
      expect(screen.getByTestId('dependency-edge-wp-03-wp-02').getAttribute('data-adjacent')).toBe('true');

      // The connector between two neighbours is marked when it is the edge.
      expect(screen.getByTestId('sequence-connector-wp-02').getAttribute('data-adjacent-dependency')).toBe('true');
      expect(screen.getByTestId('sequence-connector-wp-03').getAttribute('data-adjacent-dependency')).toBe('true');
    });

    it('renders all eight reconciler states with a word and an icon, not colour alone', async () => {
      const states = [
        'pending',
        'ready',
        'dispatching',
        'running',
        'succeeded',
        'failed',
        'cancelled',
        'blocked',
      ];
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: states.map((state, index) =>
            makePackage({ id: `wp-0${index + 1}`, state, title: `Package ${state}` }),
          ),
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      const icons = new Set<string>();
      states.forEach((state, index) => {
        const node = screen.getByTestId(`package-node-wp-0${index + 1}`);
        expect(node.getAttribute('data-state')).toBe(state);

        const chip = screen.getByTestId(`package-state-wp-0${index + 1}`);
        // The word ...
        expect(chip.textContent?.toLowerCase()).toContain(state);
        // ... and the icon, both as a data attribute and as a real element.
        const iconName = chip.getAttribute('data-icon');
        expect(iconName).toBeTruthy();
        icons.add(String(iconName));
        expect(chip.querySelector('[aria-label]')).toBeTruthy();
      });

      // Eight states, eight distinct icons: no two states rely on colour alone.
      expect(icons.size).toBe(8);
    });

    it('surfaces the PR link, merge commit, attempts, outcome source, timestamps and error', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: [
            makePackage({
              id: 'wp-01',
              state: 'succeeded',
              attempt: 2,
              childInstanceId: '6b363581792819b8fac06aa7',
              status: 'merged',
              outcomeSource: 'gh',
              prUrl: 'https://github.com/reactorynet/reactory-express-server/pull/295',
              mergedSha: '7f0ad2e5b8d886ba779bfb25f3e30ec6b5030b65',
              completedAt: '2027-01-01T10:29:53.251Z',
            }),
            makePackage({
              id: 'wp-02',
              state: 'blocked',
              attempt: 1,
              dependsOn: ['wp-01'],
              outcomeSource: 'reconciler',
              lastError: 're-opened: package "wp-01" was revived',
            }),
          ],
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      const pr = screen.getByTestId('package-pr-wp-01');
      expect(pr.getAttribute('href')).toBe(
        'https://github.com/reactorynet/reactory-express-server/pull/295',
      );
      expect(pr.getAttribute('target')).toBe('_blank');

      expect(screen.getByTestId('package-merged-wp-01').textContent).toContain('7f0ad2e');
      expect(screen.getByTestId('package-attempt-wp-01').textContent).toContain('2');
      expect(screen.getByTestId('package-outcome-wp-01').textContent).toContain('gh');
      expect(screen.getByTestId('package-completed-wp-01').textContent).toContain('2027-01-01 10:29');
      expect(screen.getByTestId('package-progress-wp-02').textContent).toContain('2027-01-01 10:00');
      expect(screen.getByTestId('package-error-wp-02').textContent).toContain(
        're-opened: package "wp-01" was revived',
      );
    });

    it('says a programme has no packages instead of rendering an empty sequence', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({ packages: [], counts: [] }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });

      const message = await screen.findByTestId('programme-no-packages');
      expect(message.textContent).toContain('no packages');
      expect(screen.queryByTestId('package-sequence')).toBeNull();
    });
  });

  // ── 3. expansion ────────────────────────────────────────────────────────

  describe('expanding a package to its instance (criterion 3)', () => {
    const expandingProgramme = () =>
      makeProgramme({
        packages: [
          makePackage({
            id: 'wp-01',
            state: 'running',
            attempt: 1,
            childInstanceId: '6b363581792819b8fac06aa8',
            status: 'awaiting_merge',
          }),
          makePackage({ id: 'wp-02', state: 'dispatching', attempt: 1 }),
          makePackage({ id: 'wp-03', state: 'pending' }),
        ],
      });

    it('shows the instance node only after the package is expanded', async () => {
      const harness = createProgrammeHarness({ programme: expandingProgramme() });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      expect(screen.queryByTestId('instance-node-wp-01')).toBeNull();

      fireEvent.click(screen.getByTestId('package-expand-wp-01'));

      const node = screen.getByTestId('instance-node-wp-01');
      expect(node.getAttribute('data-instance-id')).toBe('6b363581792819b8fac06aa8');
      // The label carries the shortened instance id and the package status.
      expect(node.textContent).toContain('6b363581');
      expect(node.textContent).toContain('awaiting_merge');
      expect(screen.getByTestId('instance-status-wp-01').textContent).toBe('awaiting_merge');

      // Collapsing hides it again.
      fireEvent.click(screen.getByTestId('package-expand-wp-01'));
      expect(screen.queryByTestId('instance-node-wp-01')).toBeNull();
    });

    it('offers nothing to expand for a package with no instance, and says so', async () => {
      const harness = createProgrammeHarness({ programme: expandingProgramme() });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      expect(screen.queryByTestId('package-expand-wp-03')).toBeNull();
      expect(screen.getByTestId('package-not-dispatched-wp-03').textContent).toContain(
        'Not dispatched yet',
      );
    });

    it('says "starting" for a dispatching package rather than drawing a broken node', async () => {
      const harness = createProgrammeHarness({ programme: expandingProgramme() });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      fireEvent.click(screen.getByTestId('package-expand-wp-02'));

      const starting = screen.getByTestId('instance-starting-wp-02');
      expect(starting.textContent).toContain('Starting');
      // No clickable instance node: there is no instance to open yet.
      expect(screen.queryByTestId('instance-node-wp-02')).toBeNull();
    });
  });

  // ── 4. the read-only designer pane ──────────────────────────────────────

  describe('the read-only designer pane (criterion 4)', () => {
    it('mounts core.WorkflowInstanceInspector@1.0.0 for the child instance id', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: [
            makePackage({
              id: 'wp-01',
              state: 'succeeded',
              attempt: 1,
              childInstanceId: '6b363581792819b8fac06aa7',
              status: 'merged',
            }),
          ],
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      fireEvent.click(screen.getByTestId('package-expand-wp-01'));
      fireEvent.click(screen.getByTestId('instance-open-wp-01'));

      // The pane is the platform's own, resolved by FQN ...
      expect(harness.inspectorFqns()).toContain('core.WorkflowInstanceInspector@1.0.0');
      // ... mounted with the package's childInstanceId, not a bare one ...
      const calls = harness.inspectorCalls();
      expect(calls.length).toBeGreaterThan(0);
      expect(calls[calls.length - 1].instanceId).toBe('6b363581792819b8fac06aa7');
      // ... and it carries the close callback back to the sequence.
      expect(typeof calls[calls.length - 1].onClose).toBe('function');

      expect(screen.getByTestId('workflow-instance-inspector').getAttribute('data-instance-id')).toBe(
        '6b363581792819b8fac06aa7',
      );
    });

    it('closes back to the sequence', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: [
            makePackage({ id: 'wp-01', state: 'running', attempt: 1, childInstanceId: 'instance-abc-123' }),
          ],
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      fireEvent.click(screen.getByTestId('package-expand-wp-01'));
      fireEvent.click(screen.getByTestId('instance-open-wp-01'));
      expect(screen.getByTestId('workflow-instance-inspector')).toBeTruthy();

      fireEvent.click(screen.getByTestId('instance-inspector-close'));

      expect(screen.queryByTestId('workflow-instance-inspector')).toBeNull();
      // The sequence is still there, still expanded.
      expect(screen.getByTestId('package-sequence')).toBeTruthy();
      expect(screen.getByTestId('instance-node-wp-01')).toBeTruthy();
    });

    it('notices a build without the inspector instead of failing on the click', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          packages: [
            makePackage({ id: 'wp-01', state: 'running', attempt: 1, childInstanceId: 'instance-abc-123' }),
          ],
        }),
      });
      // A build where core.WorkflowInstanceInspector@1.0.0 is not registered.
      const original = harness.reactory.getComponents;
      harness.reactory.getComponents = jest.fn((fqns: string[] = []) => {
        const resolved = original(fqns);
        if (resolved.WorkflowInstanceInspector) delete resolved.WorkflowInstanceInspector;
        return resolved;
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      await screen.findByTestId('package-sequence');

      fireEvent.click(screen.getByTestId('package-expand-wp-01'));
      fireEvent.click(screen.getByTestId('instance-open-wp-01'));

      expect(screen.getByTestId('instance-inspector-missing').textContent).toContain(
        'core.WorkflowInstanceInspector@1.0.0',
      );
    });
  });

  // ── 5. refresh ──────────────────────────────────────────────────────────

  describe('keeping the open programme fresh (criterion 5)', () => {
    it('polls the programme on an interval', async () => {
      jest.useFakeTimers();
      const harness = createProgrammeHarness({
        programme: makeProgramme({ programmeId: 'programme-one', state: 'active' }),
      });

      renderExplorer(harness, { programmeId: 'programme-one', pollIntervalMs: 10000 });
      await flush();
      expect(harness.detailQueries().length).toBe(1);

      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
      await flush();
      expect(harness.detailQueries().length).toBe(2);

      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
      await flush();
      expect(harness.detailQueries().length).toBe(3);

      // Every poll asked for the same programme.
      expect(harness.detailQueries().every((v) => v.programmeId === 'programme-one')).toBe(true);
    });

    it('stops polling once the programme is terminal', async () => {
      jest.useFakeTimers();
      const harness = createProgrammeHarness({
        programme: makeProgramme({ programmeId: 'programme-one', state: 'completed' }),
      });

      renderExplorer(harness, { programmeId: 'programme-one', pollIntervalMs: 10000 });
      await flush();
      expect(harness.detailQueries().length).toBe(1);

      await act(async () => {
        jest.advanceTimersByTime(30000);
      });
      await flush();

      // A settled programme is not read again: the reconciler has stopped.
      expect(harness.detailQueries().length).toBe(1);
    });

    it('stops polling on the answer that settles the programme', async () => {
      jest.useFakeTimers();
      const harness = createProgrammeHarness({
        programme: makeProgramme({ programmeId: 'programme-one', state: 'running' }),
      });

      renderExplorer(harness, { programmeId: 'programme-one', pollIntervalMs: 10000 });
      await flush();
      expect(harness.detailQueries().length).toBe(1);

      // The programme settles between two ticks.
      harness.setProgramme(makeProgramme({ programmeId: 'programme-one', state: 'failed' }));
      await act(async () => {
        jest.advanceTimersByTime(10000);
      });
      await flush();
      expect(harness.detailQueries().length).toBe(2);

      await act(async () => {
        jest.advanceTimersByTime(40000);
      });
      await flush();
      expect(harness.detailQueries().length).toBe(2);
    });

    it('reads again on the manual refresh', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({ programmeId: 'programme-one' }),
      });

      renderExplorer(harness, { programmeId: 'programme-one', pollIntervalMs: 0 });
      await screen.findByTestId('programme-header');
      expect(harness.detailQueries().length).toBe(1);

      fireEvent.click(screen.getByTestId('programme-refresh'));
      await flush();

      expect(harness.detailQueries().length).toBe(2);
    });
  });

  // ── 6. the header ───────────────────────────────────────────────────────

  describe('the programme header (criterion 6)', () => {
    it('shows the name, state, owner, counts, sla, attempts, child workflow and times', async () => {
      const harness = createProgrammeHarness({
        programme: makeProgramme({
          name: 'Workspace + Git feature',
          state: 'paused',
          ownerEmail: 'werner.weber@gmail.com',
          slaMinutes: 240,
          maxAttempts: 2,
          childWorkflowId: 'core.ProcessAITicket@1.4.10',
          pausedAt: '2027-01-01T10:29:58.247Z',
          completedAt: null,
        }),
      });

      renderExplorer(harness, { programmeId: 'programme-one' });
      const header = await screen.findByTestId('programme-header');

      expect(screen.getByTestId('programme-name').textContent).toBe('Workspace + Git feature');
      expect(screen.getByTestId('programme-state').textContent?.toLowerCase()).toContain('paused');
      expect(screen.getByTestId('programme-owner').textContent).toContain('werner.weber@gmail.com');
      expect(screen.getByTestId('programme-sla').textContent).toContain('240');
      expect(screen.getByTestId('programme-max-attempts').textContent).toContain('2');
      expect(screen.getByTestId('programme-child-workflow').textContent).toContain(
        'core.ProcessAITicket@1.4.10',
      );
      expect(screen.getByTestId('programme-paused').textContent).toContain('2027-01-01 10:29');
      expect(screen.queryByTestId('programme-settled')).toBeNull();

      // The counts are the server's, rendered with the same state chips.
      expect(header.querySelector('[data-testid="programme-count-running"]')?.textContent).toContain('Running');
      expect(header.querySelector('[data-testid="programme-count-succeeded"]')?.textContent).toContain('Succeeded');
    });
  });

  // ── 7. visibility and refusals ──────────────────────────────────────────

  describe('ownership is the server\'s answer (criterion 7)', () => {
    it('renders a mixed-owner list exactly as the server returned it, with no client filter', async () => {
      const harness = createProgrammeHarness({
        programmes: [
          makeProgramme({ programmeId: 'mine', name: 'Mine', ownerEmail: 'me@example.com' }),
          makeProgramme({ programmeId: 'theirs', name: 'Theirs', ownerEmail: 'someone.else@example.com' }),
          makeProgramme({ programmeId: 'admins', name: 'Another Owner', ownerEmail: 'admin@example.com' }),
        ],
      });

      renderExplorer(harness);

      await screen.findByTestId('programme-list-item-admins');
      const list = screen.getByTestId('programme-list');
      expect(list.getAttribute('data-programme-count')).toBe('3');

      const rendered = Array.from(list.querySelectorAll('[data-programme-id]')).map((row) =>
        row.getAttribute('data-programme-id'),
      );
      expect(rendered).toEqual(['mine', 'theirs', 'admins']);

      // Another owner's programme is rendered, with its owner shown.
      expect(screen.getByTestId('programme-list-item-theirs').textContent).toContain(
        'someone.else@example.com',
      );
    });

    it('renders a refusal from programme() as an error, not an empty page', async () => {
      const harness = createProgrammeHarness({
        programmes: [
          makeProgramme({ programmeId: 'mine', name: 'Mine' }),
          makeProgramme({ programmeId: 'theirs', name: 'Theirs' }),
        ],
      });
      harness.refuseNextDetail('This programme belongs to another user.');

      renderExplorer(harness, { programmeId: 'theirs' });

      const error = await screen.findByTestId('programme-load-error');
      expect(error.textContent).toContain('belongs to another account');
      // The refusal is not "nothing here".
      expect(screen.queryByTestId('programme-no-packages')).toBeNull();
      expect(screen.queryByTestId('programme-header')).toBeNull();
    });

    it('distinguishes a programme that does not exist from one it may not read', async () => {
      const harness = createProgrammeHarness({ programme: null });

      renderExplorer(harness, { programmeId: 'no-such-programme' });

      const error = await screen.findByTestId('programme-load-error');
      expect(error.textContent).toContain('No programme with that id');
      expect(error.textContent).not.toContain('belongs to another account');
    });

    it('shows a list that could not be read without hiding the open programme', async () => {
      const harness = createProgrammeHarness({
        programmes: [makeProgramme({ programmeId: 'programme-one' })],
        programme: makeProgramme({ programmeId: 'programme-one', name: 'Still Here' }),
      });
      harness.breakNextList();

      renderExplorer(harness, { programmeId: 'programme-one' });

      expect((await screen.findByTestId('programme-list-error')).textContent).toContain(
        'could not be loaded',
      );
      expect(screen.getByTestId('programme-name').textContent).toBe('Still Here');
    });
  });
});
