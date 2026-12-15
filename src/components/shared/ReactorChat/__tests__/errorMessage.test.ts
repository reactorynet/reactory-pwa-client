import { chatErrorMessage } from '../errorMessage';

const FALLBACK = 'An unexpected error occurred';

describe('chatErrorMessage', () => {
  it('reads an Error', () => {
    expect(chatErrorMessage(new Error('quota exceeded'))).toBe('quota exceeded');
  });

  it('reads a provider error object, as the server logs it', () => {
    const providerError = {
      message: 'Error sending message after 3 attempts',
      meta: {},
      extensions: {},
      code: 'AI-PROVIDER-500',
    };

    expect(chatErrorMessage(providerError)).toBe('Error sending message after 3 attempts');
  });

  it('reads an SSE `error` event, whose text sits under `data`', () => {
    const sseErrorEvent = {
      type: 'error',
      sessionId: 'sse-1',
      conversationId: 'sess-1',
      data: { code: 'MESSAGE_ERROR', message: 'Model access is denied', details: { recoverable: true } },
    };

    expect(chatErrorMessage(sseErrorEvent)).toBe('Model access is denied');
  });

  it('reads a bare string', () => {
    expect(chatErrorMessage('Message cannot be empty')).toBe('Message cannot be empty');
  });

  it('reads a nested `error`, as a string or an object', () => {
    expect(chatErrorMessage({ error: 'tool timed out' })).toBe('tool timed out');
    expect(chatErrorMessage({ error: { message: 'tool crashed' } })).toBe('tool crashed');
  });

  it('prefers the top-level message over nested ones', () => {
    expect(chatErrorMessage({ message: 'outer', data: { message: 'inner' } })).toBe('outer');
  });

  it('names the code when there is no message', () => {
    expect(chatErrorMessage({ code: 'AI-PROVIDER-500', meta: {} })).toBe(`${FALLBACK} (AI-PROVIDER-500)`);
    expect(chatErrorMessage({ type: 'error', data: { code: 'MESSAGE_ERROR' } })).toBe(`${FALLBACK} (MESSAGE_ERROR)`);
  });

  it.each([
    ['an empty object', {}],
    ['an Error with no message', new Error('')],
    ['a blank string', '   '],
    ['null', null],
    ['undefined', undefined],
    ['a number', 42],
    ['a non-string message', { message: { text: 'x' } }],
  ])('falls back to readable text for %s', (_label, value) => {
    const text = chatErrorMessage(value);
    expect(text).toBe(FALLBACK);
    expect(text).not.toContain('[object Object]');
  });
});
