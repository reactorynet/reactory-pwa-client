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
