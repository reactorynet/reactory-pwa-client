import { formatToolCallDetails, formatToolCallParameters } from '../toolCallDetails';

describe('tool call details formatting', () => {
  it('pretty prints nested JSON parameters', () => {
    expect(formatToolCallParameters('{"command":"ls","options":{"all":true}}')).toBe(
      JSON.stringify({ command: 'ls', options: { all: true } }, null, 2),
    );
  });
  it.each([undefined, null, ''])('labels arguments that have not arrived (%p)', args => {
    expect(formatToolCallParameters(args)).toBe('Parameters not available yet.');
  });
  it.each(['{"command":', 'not JSON', '<script>alert(1)</script>'])('preserves raw text without evaluating it (%s)', args => {
    expect(formatToolCallParameters(args)).toBe(args);
  });
  it('distinguishes empty parameters from unavailable parameters', () => {
    expect(formatToolCallParameters('{}')).toBe('{}');
    expect(formatToolCallParameters({})).toBe('{}');
  });
  it('includes parameters before and after results are available', () => {
    expect(formatToolCallDetails('{"command":"ls"}')).toContain('Waiting for result…');
    expect(formatToolCallDetails('{"command":"ls"}', '')).toContain('Result:\n');
    expect(formatToolCallDetails('{"command":"ls"}', 'done')).toContain('Result:\ndone');
  });
});
