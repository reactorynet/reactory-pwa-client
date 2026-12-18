import { NavigationArea, NavigationTargetMap, NavigationTargetOverrides } from './types';

/**
 * Menu `target` values the built-in headers and footers look for, in order of
 * preference. A later target is used only when the earlier ones have nothing to
 * show, so an application that defines just a `left-nav` menu still gets working
 * navigation from every variant.
 */
export const DEFAULT_NAVIGATION_TARGETS: NavigationTargetMap = {
  // Headers that stand in for the default one open the same side menu it does.
  menu: ['left-nav', 'top-center'],
  primary: ['top-center', 'left-nav'],
  utility: ['top-utility'],
  actions: ['top-actions'],
  account: ['top-right'],
  bottom: ['bottom-nav', 'left-nav'],
  footer: ['footer'],
  highlights: ['footer-highlights'],
  social: ['footer-social'],
  legal: ['footer-legal'],
};

export const resolveTargets = (
  area: NavigationArea,
  overrides?: NavigationTargetOverrides,
): string[] => {
  const override = overrides?.[area];
  if (override === undefined || override === null) return DEFAULT_NAVIGATION_TARGETS[area];
  return Array.isArray(override) ? override : [override];
};

/** Every target the built-in headers and footers read, for pickers. */
export const NAVIGATION_TARGET_NAMES: string[] = [
  ...new Set(Object.values(DEFAULT_NAVIGATION_TARGETS).flat()),
];
