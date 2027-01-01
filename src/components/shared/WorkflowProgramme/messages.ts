/**
 * Text and error mapping for the workflow programme explorer.
 *
 * Every string is an `il8n.t(key, { defaultValue })` under the
 * `reactor.client.workflowProgramme.*` namespace, so the surface renders in the
 * user's language and still reads correctly with no translation loaded.
 *
 * **Refusals.** `programme(programmeId)` answers `null` for an id that does not
 * exist, and RAISES for a programme owned by another user
 * (`WorkflowProgrammeService.getProgramme` -> `not_authorised` -> the resolver
 * throws the service's message, because the read contract has no error arm).
 * `programmes()` raises for an anonymous caller rather than answering `[]`.
 * The client therefore sees a message, not a code, and classifies it here:
 * "belongs to another user" must read as *you may not see this*, never as *there
 * is nothing here*. The server's own text is never rendered - only the sentence
 * this module maps it to.
 */

import type { Translate } from './types';

export const NAMESPACE = 'reactor.client.workflowProgramme';

interface MessageEntry {
  key: string;
  defaultValue: string;
}

export const entry = (path: string, defaultValue: string): MessageEntry => ({
  key: `${NAMESPACE}.${path}`,
  defaultValue,
});

/** Normalised codes the explorer's hooks hand to the view. */
export const MESSAGE_CODES = {
  /** The programme belongs to another account (server `not_authorised`). */
  NOT_AUTHORISED: 'NOT_AUTHORISED',
  /** No signed-in identity: the session expired or the caller is anonymous. */
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  /** The read never produced an answer (transport, validation, timeout). */
  LOAD_ERROR: 'LOAD_ERROR',
  /** An answer arrived but the payload could not be read. */
  INVALID_PAYLOAD: 'INVALID_PAYLOAD',
  /** `programme(programmeId)` answered `null`: nothing with that id is visible. */
  NOT_FOUND: 'NOT_FOUND',
} as const;

const CODE_MESSAGES: Record<string, MessageEntry> = {
  [MESSAGE_CODES.NOT_AUTHORISED]: entry(
    'errors.notAuthorised',
    'You may not read this programme: it belongs to another account. Ask its owner or an administrator.',
  ),
  [MESSAGE_CODES.UNAUTHENTICATED]: entry(
    'errors.unauthenticated',
    'Your session has expired. Sign in again to read programmes.',
  ),
  [MESSAGE_CODES.LOAD_ERROR]: entry(
    'errors.load',
    'Programmes could not be loaded. Check your connection and try again.',
  ),
  [MESSAGE_CODES.INVALID_PAYLOAD]: entry(
    'errors.invalidPayload',
    'The programme could not be read: the server answered with something unexpected.',
  ),
  [MESSAGE_CODES.NOT_FOUND]: entry(
    'empty.programmeNotFound',
    'No programme with that id is visible to your account.',
  ),
};

const GENERIC_ERROR = entry('errors.generic', 'Something went wrong reading this programme. Try again.');

/** Transport/query failure - nothing reached the resolver. */
export const LOAD_ERROR = CODE_MESSAGES[MESSAGE_CODES.LOAD_ERROR];
/** The programme was refused - "you may not see this", not "nothing here". */
export const NOT_AUTHORISED = CODE_MESSAGES[MESSAGE_CODES.NOT_AUTHORISED];
/** The list could not be read (an open programme is still shown). */
export const LIST_ERROR = entry(
  'errors.list',
  'Your programmes could not be listed. The open programme is still shown.',
);

/**
 * `il8n.t(key, { defaultValue })`, defensively wrapped: a missing translator, a
 * throwing one, or a translator answering an empty string all fall back to the
 * English default, so no key ever reaches the screen.
 */
export const createTranslator = (il8n?: any): Translate => (key, defaultValue, params) => {
  const options = { defaultValue, ...(params ?? {}) };
  try {
    const value = il8n && typeof il8n.t === 'function' ? il8n.t(key, options) : defaultValue;
    return typeof value === 'string' && value.length > 0 ? value : defaultValue;
  } catch (error) {
    return defaultValue;
  }
};

/**
 * Classify a refusal by the message the resolver raised.
 *
 * The order matters: "Authentication required to read a programme." is a session
 * problem, while "This programme belongs to another user." is an ownership
 * refusal, and the two must produce different sentences.
 */
export const classifyProgrammeError = (message: string | null | undefined): string => {
  const text = String(message ?? '').toLowerCase();
  if (!text) return MESSAGE_CODES.LOAD_ERROR;

  if (
    text.includes('belongs to another user') ||
    text.includes('not authorised') ||
    text.includes('not authorized') ||
    text.includes('forbidden') ||
    text.includes('may not') ||
    text.includes('only the programme owner') ||
    text.includes('owner or an administrator')
  ) {
    return MESSAGE_CODES.NOT_AUTHORISED;
  }

  if (
    text.includes('authentication') ||
    text.includes('unauthenticated') ||
    text.includes('not authenticated') ||
    text.includes('session')
  ) {
    return MESSAGE_CODES.UNAUTHENTICATED;
  }

  return MESSAGE_CODES.LOAD_ERROR;
};

/** Map a normalised code to a sentence the reader can act on. */
export const programmeErrorMessage = (code: string | null | undefined, t: Translate): string => {
  const message = CODE_MESSAGES[String(code ?? '')] ?? GENERIC_ERROR;
  return t(message.key, message.defaultValue);
};

/**
 * `programme(programmeId)` answered `null`: the id does not exist, or it is not
 * visible to the caller. Distinct from a refusal, which raises.
 */
export const PROGRAMME_NOT_FOUND = entry(
  'empty.programmeNotFound',
  'No programme with that id is visible to your account.',
);

/** The message shown when `programme()` answered for an id but with nothing readable. */
export const programmeMissingMessage = (t: Translate): string =>
  t(PROGRAMME_NOT_FOUND.key, PROGRAMME_NOT_FOUND.defaultValue);
