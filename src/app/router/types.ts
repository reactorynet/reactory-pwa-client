import React from 'react';

export type RouteComponentStatus =
  | 'resolving'
  | 'ready'
  | 'timeout'
  | 'missing'
  | 'error';

export type RouteFailureKind =
  | 'missing'
  | 'timeout'
  | 'error'
  | 'empty-catalog'
  | 'forbidden'
  | 'not-found';

export interface RouteResolutionMeta {
  status: RouteComponentStatus;
  elapsedMs: number;
  nearbyFqns: string[];
  lastPluginEvent: unknown;
  error: Error | null;
}

export interface RouteComponentWrapperProps {
  routeDef: Reactory.Routing.IReactoryRoute;
  componentArgs: Record<string, unknown>;
  defaultHeader?: React.ReactNode;
  defaultFooter?: React.ReactNode;
  /**
   * Increments when the active language changes. The wrapper is memoised on its
   * props, so translated route content only re-renders when a render input that
   * changes with the language is part of the comparison.
   */
  languageVersion?: number;
}

export interface RouteGuardProps {
  routeDef: Reactory.Routing.IReactoryRoute;
  authenticating: boolean;
  authValidated: boolean;
  children: React.ReactNode;
}

/** The screen sizes something applies to. */
export interface ViewportRange {
  /** Theme breakpoint keys (`xs`..`xl`) or device names (`mobile`, `tablet`, `desktop`). */
  sizes?: string[] | null;
  /** Inclusive width in CSS pixels. Combined with `sizes`, both must hold. */
  minWidth?: number | null;
  /** Inclusive width in CSS pixels. Combined with `sizes`, both must hold. */
  maxWidth?: number | null;
}

export interface SlotViewportConfig extends ViewportRange {
  show?: boolean | null;
  componentFqn?: string | null;
  props?: { [key: string]: unknown } | null;
  propsMap?: { [key: string]: unknown } | null;
}

export interface MappedSlotConfig {
  show?: boolean | null;
  title?: string;
  componentFqn?: string;
  props?: { [key: string]: unknown } | null;
  propsMap?: { [key: string]: unknown } | null;
  /**
   * Overrides per viewport size. The first entry that matches is applied on top
   * of the slot; the slot itself covers every other size.
   */
  viewports?: SlotViewportConfig[] | null;
}
