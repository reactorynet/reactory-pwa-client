import { deepEquals } from '@reactory/client-core/components/util';

/**
 * What the form engine hands every nested widget. It is rebuilt on each render
 * of the parent form, and no query is mapped from it.
 */
const PLUMBING = new Set([
  'formContext', 'registry', 'schema', 'uiSchema', 'idSchema', 'options', 'errorSchema', 'rawErrors', 'reactory', 'children',
]);

const VALUE = new Set(['formData', 'value']);

/**
 * Whether new props only hand a nested form its own edit back.
 *
 * A form used as a widget reports each edit to its parent, which renders it
 * again with that edit as `formData`. Treated as new input, that would load the
 * form's data again and put the stored values over what the user is typing.
 *
 * @param reported the value this form last reported; undefined when it has not.
 */
export function isOwnChange(
  previous: Record<string, unknown> | null | undefined,
  next: Record<string, unknown> | null | undefined,
  reported: unknown,
): boolean {
  if (!previous || !next || reported === undefined) return false;
  const keys = new Set([...Object.keys(previous), ...Object.keys(next)]);
  for (const key of keys) {
    const before = previous[key];
    const after = next[key];
    if (before === after || PLUMBING.has(key)) continue;
    if (typeof before === 'function' && typeof after === 'function') continue;
    if (VALUE.has(key) ? deepEquals(after, reported) : deepEquals(before, after)) continue;
    return false;
  }
  return true;
}
