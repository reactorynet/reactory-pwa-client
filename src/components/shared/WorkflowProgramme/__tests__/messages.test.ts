import {
  MESSAGE_CODES,
  NAMESPACE,
  PROGRAMME_NOT_FOUND,
  classifyProgrammeError,
  createTranslator,
  entry,
  programmeErrorMessage,
  programmeMissingMessage,
} from '../messages';
import {
  PACKAGE_STATE_ORDER,
  PACKAGE_STATE_STYLES,
  PROGRAMME_STATE_STYLES,
  isTerminalProgrammeState,
  orderStateCounts,
  packageStateStyle,
  programmeStateStyle,
} from '../states';

/**
 * The message mapping and the state palette - the parts that decide what a
 * reader is told and what a state looks like.
 */

describe('the message namespace', () => {
  it('puts every key under reactor.client.workflowProgramme', () => {
    expect(NAMESPACE).toBe('reactor.client.workflowProgramme');
    expect(entry('states.pending', 'Pending').key).toBe('reactor.client.workflowProgramme.states.pending');
  });

  it('falls back to the default text when no translator is loaded', () => {
    const t = createTranslator(undefined);
    expect(t('a.key', 'the default')).toBe('the default');
  });

  it('survives a translator that throws or answers empty', () => {
    const throwing = createTranslator({
      t: () => {
        throw new Error('no i18n');
      },
    });
    expect(throwing('a.key', 'the default')).toBe('the default');

    const empty = createTranslator({ t: () => '' });
    expect(empty('a.key', 'the default')).toBe('the default');
  });

  it('uses the translator when there is one', () => {
    const t = createTranslator({ t: (_key: string, options: any) => `af:${options.defaultValue}` });
    expect(t('a.key', 'Pending')).toBe('af:Pending');
  });
});

describe('classifying a refusal', () => {
  it('reads "belongs to another user" as not authorised', () => {
    expect(classifyProgrammeError('This programme belongs to another user.')).toBe(
      MESSAGE_CODES.NOT_AUTHORISED,
    );
    expect(classifyProgrammeError('Only the programme owner or an administrator may do that.')).toBe(
      MESSAGE_CODES.NOT_AUTHORISED,
    );
  });

  it('reads a missing identity as an expired session, not an ownership refusal', () => {
    expect(classifyProgrammeError('Authentication required to read a programme.')).toBe(
      MESSAGE_CODES.UNAUTHENTICATED,
    );
    expect(classifyProgrammeError('Authentication required to list programmes.')).toBe(
      MESSAGE_CODES.UNAUTHENTICATED,
    );
  });

  it('reads anything else as a load failure - never as an empty list', () => {
    expect(classifyProgrammeError('Network error: Failed to fetch')).toBe(MESSAGE_CODES.LOAD_ERROR);
    expect(classifyProgrammeError('')).toBe(MESSAGE_CODES.LOAD_ERROR);
    expect(classifyProgrammeError(null)).toBe(MESSAGE_CODES.LOAD_ERROR);
  });

  it('never renders the server text - it renders the sentence it mapped to', () => {
    const t = createTranslator(undefined);
    const message = programmeErrorMessage(MESSAGE_CODES.NOT_AUTHORISED, t);
    expect(message).toContain('belongs to another account');
    expect(message).not.toContain('This programme belongs to another user.');
  });

  it('says a missing programme is missing, not refused', () => {
    const t = createTranslator(undefined);
    expect(programmeMissingMessage(t)).toContain('No programme with that id');
    expect(programmeErrorMessage(MESSAGE_CODES.NOT_FOUND, t)).toBe(programmeMissingMessage(t));
    expect(PROGRAMME_NOT_FOUND.key).toBe('reactor.client.workflowProgramme.empty.programmeNotFound');
  });
});

describe('the state palette', () => {
  it('covers the reconciler\'s eight package states', () => {
    expect(Object.keys(PACKAGE_STATE_STYLES).sort()).toEqual(
      ['blocked', 'cancelled', 'dispatching', 'failed', 'pending', 'ready', 'running', 'succeeded'].sort(),
    );
  });

  it('gives every package state a distinct icon, so no state relies on colour alone', () => {
    const icons = PACKAGE_STATE_ORDER.map((state) => packageStateStyle(state).iconName);
    expect(new Set(icons).size).toBe(PACKAGE_STATE_ORDER.length);
  });

  it('renders an unknown state neutrally instead of throwing', () => {
    expect(packageStateStyle('something-new').iconName).toBe('help_outline');
    expect(packageStateStyle(null).defaultValue).toBe('Unknown');
    expect(programmeStateStyle('weird').iconName).toBe('help_outline');
  });

  it('covers the programme lifecycle states', () => {
    ['active', 'paused', 'aborted', 'completed', 'failed'].forEach((state) => {
      expect(PROGRAMME_STATE_STYLES[state]).toBeDefined();
      expect(programmeStateStyle(state).chipColor).toBeTruthy();
    });
  });

  it('orders the header counts the way the sequence reads, not the way the server happened to send them', () => {
    const ordered = orderStateCounts([
      { state: 'pending', count: 6 },
      { state: 'succeeded', count: 2 },
      { state: 'ready', count: 3 },
    ]);
    expect(ordered.map((c) => c.state)).toEqual(['ready', 'pending', 'succeeded']);
  });

  it('knows which programme states have stopped moving', () => {
    ['completed', 'failed', 'aborted'].forEach((state) => {
      expect(isTerminalProgrammeState(state)).toBe(true);
    });
    ['active', 'paused', '', null, undefined].forEach((state) => {
      expect(isTerminalProgrammeState(state as any)).toBe(false);
    });
  });
});
