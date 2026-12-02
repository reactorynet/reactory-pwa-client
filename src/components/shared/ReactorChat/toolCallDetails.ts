/** Render arguments as text, never HTML. Partial streamed JSON remains inspectable. */
export const formatToolCallParameters = (args: unknown): string => {
  if (args === undefined || args === null || args === '') return 'Parameters not available yet.';
  if (typeof args === 'string') {
    try {
      return JSON.stringify(JSON.parse(args), null, 2);
    } catch {
      return args;
    }
  }
  return JSON.stringify(args, null, 2);
};

export const formatToolCallDetails = (args: unknown, output?: string): string =>
  `Parameters:\n${formatToolCallParameters(args)}\n\n${output === undefined ? 'Waiting for result…' : `Result:\n${output}`}`;
