import { translateMenuTitle } from '../header/menuTitle';
import { menuEntrySx, safeImageSource } from './appearance';
import {
  MenuDefinition,
  MenuEntry,
  NavigationItem,
  NavigationLink,
  NavigationReactory,
} from './types';

const EVENT_LINK = /^event:\/\/([^/?]+)\/?(?:\?(.*))?$/i;
const WEB_LINK = /^(https?:)?\/\//i;
const CONTACT_LINK = /^(mailto|tel|sms):/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;

const toParams = (query: string): Record<string, string> => {
  const params: Record<string, string> = {};
  new URLSearchParams(query).forEach((value, key) => { params[key] = value; });
  return params;
};

/**
 * Classifies a stored menu link. Schemes other than the ones listed, such as
 * `javascript:`, are not links: menu data must not be able to run code.
 */
export const parseLink = (link?: string | null, external?: boolean | null): NavigationLink => {
  const value = (link || '').trim();
  if (value.length === 0) return { kind: 'none' };

  const event = EVENT_LINK.exec(value);
  if (event) {
    return {
      kind: 'event',
      event: event[1],
      params: toParams(event[2] || ''),
    };
  }

  if (WEB_LINK.test(value)) return { kind: 'external', href: value, newWindow: true };
  if (CONTACT_LINK.test(value)) return { kind: 'external', href: value, newWindow: false };
  if (ANY_SCHEME.test(value)) return { kind: 'none' };
  if (external === true) return { kind: 'external', href: value, newWindow: true };
  return { kind: 'internal', to: value };
};

const isPermitted = (
  node: { roles?: string[] | null; enabled?: boolean | null },
  reactory: NavigationReactory,
): boolean => {
  if (node.enabled === false) return false;
  if (!Array.isArray(node.roles) || node.roles.length === 0) return true;
  return reactory.hasRole?.(node.roles, reactory.$user?.loggedIn?.roles || []) === true;
};

const pathOf = (link: string): string => link.split(/[?#]/)[0];

/**
 * How specifically a link covers a location: the length of the matched path, or
 * `-1`. The root only covers itself, otherwise "Home" is active everywhere.
 */
export const matchLength = (link: NavigationLink, pathname: string): number => {
  if (link.kind !== 'internal') return -1;
  const path = pathOf(link.to);
  if (path.length === 0) return -1;
  if (path === pathname) return path.length;
  const prefix = path.endsWith('/') ? path : `${path}/`;
  return path !== '/' && pathname.startsWith(prefix) ? path.length : -1;
};

const byOrdinal = (left: MenuEntry, right: MenuEntry): number => (
  (left.ordinal ?? Number.MAX_SAFE_INTEGER) - (right.ordinal ?? Number.MAX_SAFE_INTEGER)
);

const bestMatch = (item: NavigationItem, pathname: string): number => Math.max(
  matchLength(item.link, pathname),
  ...item.items.map((child) => bestMatch(child, pathname)),
);

/** Marks the one branch that covers the location most specifically. */
const markActive = (items: NavigationItem[], pathname: string): NavigationItem[] => {
  const scores = items.map((item) => bestMatch(item, pathname));
  const best = Math.max(-1, ...scores);
  const activeIndex = best < 0 ? -1 : scores.indexOf(best);
  return items.map((item, index) => ({
    ...item,
    isActive: index === activeIndex,
    items: index === activeIndex ? markActive(item.items, pathname) : item.items,
  }));
};

const toItems = (
  entries: MenuEntry[] | null | undefined,
  reactory: NavigationReactory,
  keyPrefix: string,
): NavigationItem[] => [...(entries || [])]
  .filter((entry) => entry && isPermitted(entry, reactory))
  .sort(byOrdinal)
  .map((entry, index) => {
    const id = entry.id ? String(entry.id) : `${keyPrefix}-${index}`;
    return {
      id,
      title: translateMenuTitle(reactory, entry.title || ''),
      icon: entry.icon || null,
      image: safeImageSource(entry.image),
      sx: menuEntrySx(entry),
      link: parseLink(entry.link, entry.external),
      path: (entry.link || '').trim(),
      isActive: false,
      items: toItems(entry.items, reactory, id),
    };
  });

/**
 * Entries of every menu bound to `target` that the user may see. Several menus
 * may share a target; their entries follow each other in menu order.
 */
const itemsForTarget = (reactory: NavigationReactory, target: string): NavigationItem[] => {
  const menus: MenuDefinition[] = reactory.$user?.menus || [];
  return menus
    .filter((menu) => menu?.target === target && isPermitted(menu, reactory))
    .flatMap((menu, index) => toItems(menu.entries, reactory, `${menu.id || target}-${index}`));
};

/** Items of the first target that has any, resolved for the user and location. */
export const resolveNavigation = (
  reactory: NavigationReactory,
  targets: string[],
  pathname: string,
): NavigationItem[] => {
  for (const target of targets) {
    const items = itemsForTarget(reactory, target);
    if (items.length > 0) return markActive(items, pathname);
  }
  return [];
};
