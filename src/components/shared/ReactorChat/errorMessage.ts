const FALLBACK_MESSAGE = 'An unexpected error occurred';

const textOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value : null;

const fieldOf = (value: unknown, key: string): unknown =>
  value !== null && typeof value === 'object'
    ? (value as Record<string, unknown>)[key]
    : undefined;

/**
 * The text a chat error card shows for whatever reached the error sink.
 *
 * The sink receives more than `Error` instances: provider failures arrive as
 * plain objects (`{ message, code, meta, extensions }`), and the server's SSE
 * `error` event carries its text one level down (`{ type: 'error', data: {
 * code, message } }`). `String()` renders every one of those as
 * "[object Object]".
 */
export const chatErrorMessage = (error: unknown): string => {
  const data = fieldOf(error, 'data');
  const nested = fieldOf(error, 'error');

  const message = textOf(error)
    ?? textOf(fieldOf(error, 'message'))
    ?? textOf(fieldOf(data, 'message'))
    ?? textOf(nested)
    ?? textOf(fieldOf(nested, 'message'));
  if (message) return message;

  const code = textOf(fieldOf(error, 'code')) ?? textOf(fieldOf(data, 'code'));
  return code ? `${FALLBACK_MESSAGE} (${code})` : FALLBACK_MESSAGE;
};

/** A provider the user can sign in to from the error card, because that fixes the failure. */
export interface ChatErrorSignIn {
  providerId: string;
  method?: string;
}

const signInOf = (value: unknown): ChatErrorSignIn | null => {
  const providerId = textOf(fieldOf(value, 'providerId'));
  if (!providerId) return null;
  const method = textOf(fieldOf(value, 'method'));
  return method ? { providerId, method } : { providerId };
};

/**
 * The sign-in a failed chat turn offers, if any: the server names the provider when signing
 * in again fixes the failure (an expired AWS SSO session). It arrives in the SSE `error`
 * event's `data.details.signIn`, or with the send request's error response, whose
 * `details` is the provider error (`meta.signIn`).
 */
export const chatErrorSignIn = (error: unknown): ChatErrorSignIn | null => {
  const data = fieldOf(error, 'data');
  const details = fieldOf(error, 'details');
  const candidates = [
    fieldOf(fieldOf(data, 'details'), 'signIn'),
    fieldOf(details, 'signIn'),
    fieldOf(fieldOf(details, 'meta'), 'signIn'),
    fieldOf(fieldOf(error, 'meta'), 'signIn'),
    fieldOf(error, 'signIn'),
  ];
  for (const candidate of candidates) {
    const signIn = signInOf(candidate);
    if (signIn) return signIn;
  }
  return null;
};
