import { get } from 'lodash';

const PREFIX = 'formContext.formData.';

/**
 * The form values a table's query is mapped from, as one comparable string.
 * A filter field changes the form, not the table's own query, so this is how
 * the table knows to ask again.
 */
export function formFilterKey(variables: unknown, formContext: unknown): string {
  if (!variables || typeof variables !== 'object') return '';
  const paths = Object.keys(variables).filter((path) => path.startsWith(PREFIX)).sort();
  if (paths.length === 0) return '';
  return JSON.stringify(paths.map((path) => get({ formContext }, path) ?? null));
}
