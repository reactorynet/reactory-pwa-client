import React from 'react';

export type NavigationBadge = number | string;

type Badges = Readonly<Record<string, NavigationBadge>>;

/**
 * Counters shown next to menu entries, such as the number of items in a cart.
 *
 * Kept outside React because a header is unmounted whenever the route or the
 * viewport size changes, and the count has to survive that. Plugins reach it as
 * `reactory.getComponent('reactory.NavigationBadges')` and address an entry by
 * its link: `badges.set('/cart', 3)`.
 */
class NavigationBadgeStore {
  private badges: Badges = {};

  private listeners = new Set<() => void>();

  set = (link: string, value?: NavigationBadge | null): void => {
    const { [link]: current, ...others } = this.badges;
    const next = value === null || value === undefined || value === 0 || value === '' ? undefined : value;
    if (current === next) return;
    this.badges = next === undefined ? others : { ...others, [link]: next };
    this.listeners.forEach((listener) => listener());
  };

  clear = (link: string): void => this.set(link, null);

  getSnapshot = (): Badges => this.badges;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };
}

export const navigationBadges = new NavigationBadgeStore();

export const useNavigationBadges = (): Badges => React.useSyncExternalStore(
  navigationBadges.subscribe,
  navigationBadges.getSnapshot,
  navigationBadges.getSnapshot,
);
