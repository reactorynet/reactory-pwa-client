import { Breakpoint, SxProps, Theme } from '@mui/material/styles';
import { ViewportRange } from '../../../app/router/types';

/** What a menu entry does when it is chosen. */
export type NavigationLink =
  | { kind: 'none' }
  | { kind: 'internal'; to: string }
  | { kind: 'external'; href: string; newWindow: boolean }
  | { kind: 'event'; event: string; params: Record<string, string> };

/** One part of an `sx` array: a style object or a function of the theme. */
export type NavigationSxPart = Exclude<SxProps<Theme>, ReadonlyArray<unknown> | boolean | null | undefined>;

/** The style a menu entry adds to whatever draws it, as `sx` parts. */
export type NavigationItemSx = NavigationSxPart[];

/** A menu entry resolved for the current user, language and location. */
export interface NavigationItem {
  id: string;
  title: string;
  icon: string | null;
  /** Picture shown in place of the icon; only addresses that passed `safeImageSource`. */
  image: string | null;
  /** The entry's own style and its screen-size styles; see `withItemSx`. */
  sx: NavigationItemSx;
  link: NavigationLink;
  /** The stored link, which also identifies the item to the badge store. */
  path: string;
  isActive: boolean;
  items: NavigationItem[];
}

/** Areas of a header or footer that a menu can be placed in. */
export type NavigationArea =
  | 'menu'
  | 'primary'
  | 'utility'
  | 'actions'
  | 'account'
  | 'bottom'
  | 'footer'
  | 'highlights'
  | 'social'
  | 'legal';

export type NavigationTargetMap = Record<NavigationArea, string[]>;

/** Replaces the menu target of one or more areas, e.g. `{ primary: 'shop-categories' }`. */
export type NavigationTargetOverrides = Partial<Record<NavigationArea, string | string[]>>;

interface MenuNode {
  id?: string | null;
  roles?: string[] | null;
  enabled?: boolean | null;
}

/** Style of a menu entry at some screen sizes. */
export interface MenuEntryViewport extends ViewportRange {
  sx?: Record<string, unknown> | null;
}

/** How a stored menu entry asks to be drawn. */
export interface MenuEntryAppearance {
  icon?: string | null;
  /** A web address, a path, or a `data:image/...` address. */
  image?: string | null;
  /** MUI `sx` style. */
  sx?: Record<string, unknown> | null;
  viewports?: MenuEntryViewport[] | null;
}

export interface MenuEntry extends MenuNode, MenuEntryAppearance {
  ordinal?: number | null;
  title?: string | null;
  link?: string | null;
  external?: boolean | null;
  items?: MenuEntry[] | null;
}

export interface MenuDefinition extends MenuNode {
  key?: string | null;
  name?: string | null;
  target?: string | null;
  entries?: MenuEntry[] | null;
}

type Listener = (...args: any[]) => void;

/** The part of the Reactory API the navigation components depend on. */
export interface NavigationReactory {
  $user?: any;
  i18n?: any;
  hasRole?: (required: string[], userRoles?: string[]) => boolean;
  on?: (event: string, listener: Listener) => unknown;
  removeListener?: (event: string, listener: Listener) => unknown;
  emit?: (event: string, payload?: unknown) => unknown;
  warning?: (message: string, params?: unknown) => void;
  isAnon?: () => boolean;
  assets?: { logo?: string; avatar?: string };
}

/** Settings shared by every header and footer, passed as slot `props`. */
export interface NavigationLayoutProps {
  reactory?: NavigationReactory;
  /** Image shown instead of the application avatar and name. */
  logo?: string;
  /** Name shown next to the avatar; the application name by default. */
  title?: string;
  homePath?: string;
  targets?: NavigationTargetOverrides;
  /** Widest the content may grow; the bar itself always spans the window. */
  maxWidth?: Breakpoint | false;
  /** Style overrides for the bar, e.g. `{ bgcolor: 'primary.main' }`. */
  sx?: SxProps<Theme>;
}

export interface NavigationHeaderProps extends NavigationLayoutProps {
  /**
   * Route that shows search results. Without it no search box is rendered,
   * because there would be nowhere to send the query.
   */
  searchPath?: string;
  /** Query string parameter that carries the search text. */
  searchParam?: string;
  showLanguageSelector?: boolean;
  showOrganizationSelector?: boolean;
  showThemeToggle?: boolean;
  /** Headers hide themselves inside an iframe unless this is set. */
  showWhenEmbedded?: boolean;
}
