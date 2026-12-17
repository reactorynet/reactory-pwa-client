import { get, isEqual } from 'lodash';
import { ArtifactBlock, ArtifactCondition, ArtifactScope } from './types';

/**
 * Binding between a page's data and its blocks.
 *
 * A template may only name a value, as in `${data.orders.total}`. It is looked
 * up, never evaluated, because the text comes from whoever wrote the page.
 */

const TEMPLATE = /\$\{\s*([^}]+?)\s*\}/g;
const WHOLE_TEMPLATE = /^\$\{\s*([^}]+?)\s*\}$/;

const asText = (value: unknown): string => {
  if (value === null || value === undefined) return '';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
};

/**
 * Fills in the templates of a JSON value. A string that is one template takes
 * the value itself, so a list stays a list. Templates inside longer text become
 * text, and a value that is missing becomes an empty string.
 */
export const resolveTemplates = (
  value: unknown,
  scope: ArtifactScope,
  format: (value: unknown) => string = asText,
): any => {
  if (typeof value === 'string') {
    if (!value.includes('${')) return value;
    const whole = WHOLE_TEMPLATE.exec(value);
    if (whole && format === asText) return get(scope, whole[1]);
    return value.replace(TEMPLATE, (_match, path) => format(get(scope, path)));
  }
  if (Array.isArray(value)) return value.map((item) => resolveTemplates(item, scope, format));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, resolveTemplates(item, scope, format)]),
    );
  }
  return value;
};

/** Fills in the templates of plain text, which stays text even for one template. */
export const resolveCaption = (text: string, scope: ArtifactScope): string =>
  resolveTemplates(text, scope, (value) => asText(value));

/**
 * Fills in the templates of markdown. Inserted values are escaped: they are
 * data, and must not add markup or mount components through a `<reactory>` tag.
 */
export const resolveText = (text: string, scope: ArtifactScope): string =>
  resolveTemplates(text, scope, (value) =>
    asText(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));

/** Whether a block's `when` condition holds. A block without one always shows. */
export const conditionHolds = (condition: ArtifactCondition | undefined, scope: ArtifactScope): boolean => {
  if (!condition) return true;
  const value = get(scope, condition.path);
  if (condition.exists !== undefined && (value !== undefined && value !== null && value !== '') !== condition.exists) {
    return false;
  }
  if ('equals' in condition && !isEqual(value, condition.equals)) return false;
  if ('notEquals' in condition && isEqual(value, condition.notEquals)) return false;
  if (condition.in && !condition.in.some((candidate) => isEqual(candidate, value))) return false;
  return true;
};

/** The first-level `data` keys that the templates of a JSON value read. */
export const dataKeysIn = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return Array.from(value.matchAll(TEMPLATE))
      .map((match) => /^data\.(\w+)/.exec(match[1])?.[1])
      .filter(Boolean);
  }
  return value && typeof value === 'object' ? Object.values(value).flatMap(dataKeysIn) : [];
};

/** The first-level `data` keys that a block itself reads, leaving out its children. */
export const dataKeysOf = ({ blocks: _blocks, panels: _panels, ...own }: ArtifactBlock): string[] => dataKeysIn(own);
