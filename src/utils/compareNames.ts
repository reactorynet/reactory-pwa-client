// One shared collator: `localeCompare` with an options object builds a new
// collator on every comparison, which is ~30x slower for large folder trees.
const NAME_COLLATOR = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/**
 * Natural, case-insensitive name order, so `folder-2` sorts before `folder-10`.
 * The code-unit tie-break gives names the collator treats as equal
 * (`README.md` / `readme.md`) a fixed order instead of their input order.
 */
export const compareNames = (a: string = '', b: string = ''): number =>
  NAME_COLLATOR.compare(a, b) || (a < b ? -1 : a > b ? 1 : 0);

export const sortByName = <T extends { name?: string }>(items: T[]): T[] =>
  [...items].sort((a, b) => compareNames(a.name, b.name));
