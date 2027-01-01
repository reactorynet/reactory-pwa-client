/**
 * Text and error mapping for the user secret wallet.
 *
 * Every string is an `il8n.t(key, { defaultValue })` under the
 * `reactor.client.userSecretWallet.*` namespace, so the wallet renders in the
 * user's language and still reads correctly without translations loaded.
 *
 * Server errors arrive as a machine-readable `code`. The raw `message` is never
 * rendered: an unknown code falls back to a neutral sentence, so a server string
 * can never leak into the UI.
 *
 * The vocabulary below is WP-05's `ReactoryUserSecretErrorCode`
 * (src/modules/reactory-core/types/UserSecret.ts on the WP-05 branch), plus the
 * resolver's `UNKNOWN` fallback:
 *
 *   FORBIDDEN  KEY_TAKEN  NOT_FOUND  REVOKED  INVALID_KEY  INVALID_LABEL
 *   INVALID_KIND  INVALID_SECRET  ENCRYPTION_NOT_CONFIGURED  UNKNOWN
 *
 * A few aliases for codes the server does not emit are kept as a fallback net
 * (a future code should still land near the right sentence rather than on the
 * generic one). `documents.contract.test.ts` pins the list above, and the tests
 * drive the real codes.
 */

import type { ReactorySecretKind, Translate } from './types';

export const NAMESPACE = 'reactor.client.userSecretWallet';

interface MessageEntry {
  key: string;
  defaultValue: string;
}

const entry = (path: string, defaultValue: string): MessageEntry => ({
  key: `${NAMESPACE}.${path}`,
  defaultValue,
});

/** Shown when the entry the user is acting on is no longer there. */
const NOT_FOUND_ENTRY = entry('errors.notFound', 'That secret no longer exists.');

/**
 * `code` -> plain message.
 */
const CODE_MESSAGES: Record<string, MessageEntry> = {
  // --- the codes WP-05 actually emits -------------------------------------
  FORBIDDEN: entry('errors.forbidden', 'You are not allowed to change this secret.'),
  KEY_TAKEN: entry(
    'errors.keyTaken',
    'You already have a secret with this key. Choose another key, or rotate the existing one.',
  ),
  NOT_FOUND: NOT_FOUND_ENTRY,
  REVOKED: entry(
    'errors.revoked',
    'This secret was revoked. Add a new secret instead of rotating it.',
  ),
  INVALID_KEY: entry(
    'errors.invalidKey',
    'That key is not valid. Use lower case letters, digits and dashes, and start with a letter.',
  ),
  INVALID_LABEL: entry('errors.invalidLabel', 'Give the secret a label so you can recognise it.'),
  INVALID_KIND: entry('errors.invalidKind', 'Choose one of the credential kinds.'),
  INVALID_SECRET: entry('errors.invalidSecret', 'Enter the value of the secret.'),
  ENCRYPTION_NOT_CONFIGURED: entry(
    'errors.encryptionNotConfigured',
    'This server cannot store secrets yet. Ask an administrator to configure secret storage.',
  ),
  UNKNOWN: entry('errors.generic', 'Something went wrong with your secrets. Try again.'),

  // --- fallback net: codes the server does not send today ------------------
  ACCESS_DENIED: entry('errors.forbidden', 'You are not allowed to change this secret.'),
  NOT_FOUND_KEY: NOT_FOUND_ENTRY,
  KEY_NOT_FOUND: NOT_FOUND_ENTRY,
  SECRET_NOT_FOUND: NOT_FOUND_ENTRY,
  SECRET_REVOKED: entry(
    'errors.revoked',
    'This secret was revoked. Add a new secret instead of rotating it.',
  ),
  ALREADY_EXISTS: entry(
    'errors.keyTaken',
    'You already have a secret with this key. Choose another key, or rotate the existing one.',
  ),
  KEY_EXISTS: entry(
    'errors.keyTaken',
    'You already have a secret with this key. Choose another key, or rotate the existing one.',
  ),
  DUPLICATE_KEY: entry(
    'errors.keyTaken',
    'You already have a secret with this key. Choose another key, or rotate the existing one.',
  ),
  VALIDATION_ERROR: entry('errors.invalid', 'Check the details you entered and try again.'),
  INVALID_INPUT: entry('errors.invalid', 'Check the details you entered and try again.'),
  BAD_REQUEST: entry('errors.invalid', 'Check the details you entered and try again.'),
  UNAUTHENTICATED: entry(
    'errors.unauthenticated',
    'Your session has expired. Sign in again to manage your secrets.',
  ),
  UNAUTHORIZED: entry(
    'errors.unauthenticated',
    'Your session has expired. Sign in again to manage your secrets.',
  ),
  RATE_LIMITED: entry('errors.rateLimited', 'Too many attempts. Wait a moment and try again.'),
  TOO_MANY_REQUESTS: entry('errors.rateLimited', 'Too many attempts. Wait a moment and try again.'),
  ENCRYPTION_FAILED: entry(
    'errors.encryption',
    'The server could not store the secret. Try again.',
  ),
  INTERNAL_ERROR: entry('errors.server', 'The server could not complete that. Try again.'),
  SERVER_ERROR: entry('errors.server', 'The server could not complete that. Try again.'),
};

const GENERIC_ERROR = entry('errors.generic', 'Something went wrong with your secrets. Try again.');

/** Transport/query failure (nothing reached the resolver). */
export const LOAD_ERROR = entry(
  'errors.load',
  'Your secrets could not be loaded. Check your connection and try again.',
);

/** `il8n.t(key, { defaultValue })`, defensively wrapped. */
export const createTranslator = (il8n?: any): Translate => (key, defaultValue, params) => {
  const options = { defaultValue, ...(params ?? {}) };
  try {
    const value = il8n && typeof il8n.t === 'function' ? il8n.t(key, options) : defaultValue;
    return typeof value === 'string' && value.length > 0 ? value : defaultValue;
  } catch (error) {
    return defaultValue;
  }
};

export const normalizeSecretErrorCode = (code?: string | null): string =>
  String(code ?? '').trim().toUpperCase();

/**
 * Map a server error code to a sentence the user can act on. An unknown or
 * missing code yields the generic message - never the server's own text.
 */
export const secretErrorMessage = (code: string | null | undefined, t: Translate): string => {
  const message = CODE_MESSAGES[normalizeSecretErrorCode(code)];
  return message ? t(message.key, message.defaultValue) : t(GENERIC_ERROR.key, GENERIC_ERROR.defaultValue);
};

const KIND_DEFAULTS: Record<string, string> = {
  PAT: 'Personal access token',
  GIT_HOST_TOKEN: 'Git host token',
  API_KEY: 'API key',
  WEBHOOK_CUSTOM: 'Webhook secret',
  OTHER: 'Other',
};

/** Human label for a `ReactorySecretKind`. */
export const secretKindLabel = (kind: ReactorySecretKind, t: Translate): string =>
  t(`${NAMESPACE}.kind.${kind}`, KIND_DEFAULTS[kind] ?? String(kind));

/**
 * Day-precision label for a wallet timestamp. The wallet speaks about days, and
 * reading the ISO string keeps the rendering independent of the UI locale.
 */
export const formatSecretDate = (value?: string | null): string | null => {
  if (!value) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value));
  if (match) return `${match[1]}-${match[2]}-${match[3]}`;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
};
