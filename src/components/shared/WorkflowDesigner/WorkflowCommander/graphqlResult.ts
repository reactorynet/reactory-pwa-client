/**
 * Helpers the Workflow Commander uses to read what the server answered.
 *
 * The client's Apollo defaults use `errorPolicy: 'all'`, so a refused query or
 * mutation resolves (it does not throw) with `errors` set and the field null.
 * A screen that only looks at `data` would show an empty list or report
 * success; these helpers let it show the server's own message instead.
 */

/** The server's message for a result that carries GraphQL errors, or null. */
export const graphqlErrorMessage = (result: any): string | null => {
  const errors = result?.errors;
  if (!Array.isArray(errors) || errors.length === 0) return null;
  const messages = errors
    .map((error: any) => (typeof error?.message === 'string' ? error.message.trim() : ''))
    .filter((message: string) => message.length > 0);
  return messages.length > 0 ? Array.from(new Set(messages)).join('; ') : 'The server refused the request.';
};

/** The message of a thrown error (a network failure or an Apollo error). */
export const thrownErrorMessage = (error: any, fallback: string): string => {
  const graphQLMessage = error?.graphQLErrors?.[0]?.message;
  if (typeof graphQLMessage === 'string' && graphQLMessage.trim()) return graphQLMessage;
  if (typeof error?.message === 'string' && error.message.trim()) return error.message;
  return fallback;
};

/** Roles the server requires to pause, resume, cancel or signal a run. */
export const WORKFLOW_RUN_CONTROL_ROLES = ['WORKFLOW_ADMIN', 'WORKFLOW_OPERATOR'];

/** Roles the server requires to list every schedule of the client (`workflowSchedules`). */
export const WORKFLOW_SCHEDULE_LIST_ROLES = ['ADMIN', 'WORKFLOW_ADMIN', 'WORKFLOW_OPERATOR'];

/** Whether the signed-in user holds one of `roles` in the client they act from. */
export const callerHasRole = (reactory: any, roles: string[]): boolean => {
  if (!reactory || typeof reactory.hasRole !== 'function') return false;
  try {
    return reactory.hasRole(roles) === true;
  } catch {
    return false;
  }
};

/** The full id the server starts a workflow by: `nameSpace.name@version`. */
export const fullWorkflowId = (workflow: { nameSpace: string; name: string; version: string }): string =>
  `${workflow.nameSpace}.${workflow.name}@${workflow.version}`;

/** Result of a run or schedule action, as the panels show it. */
export interface CommanderActionResult {
  success: boolean;
  message: string | null;
}
