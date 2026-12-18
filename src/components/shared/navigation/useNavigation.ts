import React from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';
import { useReactory } from '@reactory/client-core/api/ApiProvider';
import { ReactoryApiEventNames } from '@reactory/client-core/api/ApiEventNames';
import { parseLink, resolveNavigation } from './menuEngine';
import { resolveTargets } from './targets';
import {
  NavigationArea,
  NavigationItem,
  NavigationLink,
  NavigationReactory,
  NavigationTargetOverrides,
} from './types';

const REFRESH_EVENTS = [
  ReactoryApiEventNames.onLanguageChanged,
  ReactoryApiEventNames.onLogin,
  ReactoryApiEventNames.onLogout,
  ReactoryApiEventNames.onApiStatusUpdate,
];

const useReactoryEvents = (
  reactory: NavigationReactory,
  events: string[],
  listener: (payload?: unknown) => void,
): void => {
  const latest = React.useRef(listener);
  latest.current = listener;

  React.useEffect(() => {
    const onEvent = (payload?: unknown) => latest.current(payload);
    events.forEach((event) => reactory.on?.(event, onEvent));
    return () => events.forEach((event) => reactory.removeListener?.(event, onEvent));
  }, [reactory, events]);
};

/** The API instance: the injected one, or the one from context. */
export const useNavigationReactory = (injected?: NavigationReactory): NavigationReactory => {
  const fromContext = useReactory();
  return injected || (fromContext as unknown as NavigationReactory);
};

/**
 * Menus for the areas of a header or footer.
 *
 * Headers sit in a memoised route tree and read mutable state from the API, so
 * this hook re-renders them when the language, session or application status
 * changes.
 */
export const useNavigationMenus = (
  reactory: NavigationReactory,
  targets?: NavigationTargetOverrides,
): ((area: NavigationArea) => NavigationItem[]) => {
  const { pathname } = useLocation();
  const [, refresh] = React.useReducer((count: number) => count + 1, 0);
  useReactoryEvents(reactory, REFRESH_EVENTS, refresh);

  return (area) => resolveNavigation(reactory, resolveTargets(area, targets), pathname);
};

/** Follows a link from code, for callers that cannot render an anchor. */
export const useFollowLink = (reactory: NavigationReactory): ((link: NavigationLink) => void) => {
  const navigate = useNavigate();
  return React.useCallback((link: NavigationLink) => {
    if (link.kind === 'internal') navigate(link.to);
    if (link.kind === 'external') window.open(link.href, link.newWindow ? '_blank' : '_self', 'noopener');
    if (link.kind === 'event') reactory.emit?.(link.event, link.params);
  }, [navigate, reactory]);
};

/**
 * Props that make a MUI component behave as the item's link. Real anchors are
 * used wherever there is a URL, so links can be opened in a new tab and are
 * announced as links. An event has no URL; pass `button` when the component is
 * not a button of its own, so that the keyboard can still reach it.
 */
export const useItemProps = (
  reactory: NavigationReactory,
  eventElement?: 'button',
): ((item: NavigationItem, onFollow?: () => void) => Record<string, unknown>) => (
  (item, onFollow) => {
    const current = item.isActive ? { 'aria-current': 'page' } : {};
    switch (item.link.kind) {
      case 'internal':
        return { component: RouterLink, to: item.link.to, onClick: onFollow, ...current };
      case 'external':
        return {
          component: 'a',
          href: item.link.href,
          onClick: onFollow,
          ...(item.link.newWindow ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
        };
      case 'event': {
        const { event, params } = item.link;
        return {
          ...(eventElement ? { component: eventElement, type: 'button' } : {}),
          onClick: () => {
            onFollow?.();
            reactory.emit?.(event, params);
          },
        };
      }
      default:
        return {};
    }
  }
);

const isEmbedded = (): boolean => window !== window.top;

const SHOW_EVENTS = [ReactoryApiEventNames.onShowMenu];
const HIDE_EVENTS = [ReactoryApiEventNames.onHideMenu];
const ROUTE_EVENTS = [ReactoryApiEventNames.onRouteChanged];

/**
 * What the application expects of whichever header is mounted: show and hide on
 * request, and follow `onRouteChanged`, which list widgets emit to navigate.
 * Returns whether the header should be visible.
 */
export const useHeaderShell = (
  reactory: NavigationReactory,
  showWhenEmbedded: boolean = false,
): boolean => {
  const [visible, setVisible] = React.useState(() => showWhenEmbedded || !isEmbedded());
  const follow = useFollowLink(reactory);

  useReactoryEvents(reactory, SHOW_EVENTS, () => setVisible(true));
  useReactoryEvents(reactory, HIDE_EVENTS, () => setVisible(false));
  useReactoryEvents(reactory, ROUTE_EVENTS, (payload) => {
    const path = typeof payload === 'string' ? payload : (payload as { path?: string } | undefined)?.path;
    if (path) follow(parseLink(path));
  });

  return visible;
};
