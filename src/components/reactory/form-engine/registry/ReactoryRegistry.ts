/**
 * Proxy-backed fields/widgets registry that resolves FQN strings via the
 * Reactory SDK lazily. See ADR-0003.
 *
 * From rjsf's perspective, `registry.fields` and `registry.widgets` are
 * plain objects whose keys map to React components. This implementation
 * makes them Proxies whose `get` trap consults a static map first, then
 * the FQN resolver, caching the result per-mount. The cache is cleared
 * when the SDK fires a `componentRegistered` event so that runtime
 * plugin registration takes effect on the next render.
 */

import * as React from 'react';
import { resolveFqn, type FqnKind } from './resolveFqn';

/**
 * Minimal shape of the Reactory SDK that the registry consumes. Keeping
 * the surface narrow lets us mock it cleanly in tests.
 */
export interface ReactoryRegistrySdk {
  getComponent<T = unknown>(fqn: string): T | undefined;
  debug?: (message: string, params?: unknown) => void;
  error?: (message: string, params?: unknown) => void;
  on?: (event: string | symbol, listener: (...args: unknown[]) => void) => unknown;
  off?: (event: string | symbol, listener: (...args: unknown[]) => void) => unknown;
}

export interface ReactoryRegistryOptions {
  reactory: ReactoryRegistrySdk;
  staticFields?: Record<string, React.ComponentType<any>>;
  staticWidgets?: Record<string, React.ComponentType<any>>;
  /** Called when a name resolves to nothing. Useful for telemetry. */
  onMiss?: (kind: FqnKind, name: string) => void;
  /** Event name fired by the SDK when a new component is registered. */
  registeredEvent?: string;
}

export interface ReactoryRegistry {
  fields: Record<string, React.ComponentType<any>>;
  widgets: Record<string, React.ComponentType<any>>;
  registerField(name: string, component: React.ComponentType<any>): void;
  registerWidget(name: string, component: React.ComponentType<any>): void;
  resolveFqn(name: string, kind: FqnKind): React.ComponentType<any> | null;
  clearCache(): void;
  /**
   * Subscribe to "a component registered" notifications. Returns an unsubscribe.
   *
   * Clearing the resolution caches is not enough on its own: the FQN lookups
   * happen during render, so a consumer must re-render for a newly registered
   * component to take effect. `useReactoryForm` subscribes and bumps a version
   * so the form re-resolves.
   */
  subscribe(listener: () => void): () => void;
  /** Detach the SDK event listener. Call in cleanup paths. */
  dispose(): void;
}

/**
 * The SDK fires `ReactoryApiEventNames.onComponentRegistered` (whose value is the
 * string `'onComponentRegistered'`) from `ReactoryApi.registerComponent`. The
 * plain `'componentRegistered'` name assumed here originally therefore never
 * fired — the cache was never invalidated and no re-render was ever triggered,
 * so an FQN widget delivered asynchronously (a form MODULE / plugin) could stay
 * unbound until an unrelated re-render. Listen to both names so an explicit
 * `registeredEvent` override and older emitters keep working.
 */
const DEFAULT_REGISTERED_EVENTS = ['onComponentRegistered', 'componentRegistered'];

const MEMO_TYPE = Symbol.for('react.memo');
const FORWARD_REF_TYPE = Symbol.for('react.forward_ref');

/**
 * rjsf v5 accepts a registry entry as a component only when
 * `typeof value === 'function'` or `react-is` reports memo/forwardRef.
 *
 * With React 17 plus `react-is@18` (a transitive dependency of `@rjsf/utils`)
 * those `react-is` checks return **false** for genuine `React.memo` /
 * `React.forwardRef` objects — see
 * `__tests__/widgets/widgetValidity.test.tsx`, which exercises rjsf's own
 * `getWidget`. Any such value coming back from the SDK's component registry
 * would make rjsf throw "Unsupported widget definition: object".
 *
 * Normalise those to a plain function wrapper so the `typeof` branch succeeds.
 * Detection uses the well-known `$typeof` symbols rather than `react-is`,
 * because `react-is` is precisely what is unreliable in this dependency set.
 */
export function toPlainComponent(
  value: unknown,
): React.ComponentType<any> | undefined {
  if (typeof value === 'function') return value as React.ComponentType<any>;

  if (value && typeof value === 'object') {
    const tag = (value as { $typeof?: unknown }).$typeof;
    if (tag === MEMO_TYPE || tag === FORWARD_REF_TYPE) {
      const Inner = value as React.ComponentType<any>;
      const Wrapped: React.FC<any> = (props) => React.createElement(Inner, props);
      const innerName =
        (value as any).displayName ??
        (value as any).type?.displayName ??
        (value as any).type?.name ??
        (value as any).render?.name ??
        'Component';
      Wrapped.displayName = `ReactoryResolved(${innerName})`;
      return Wrapped;
    }
  }

  return undefined;
}

/**
 * Construct a fresh registry. Each form mount should create its own to avoid
 * stale cache bleed across forms with different SDK contexts.
 */
export function createReactoryRegistry(options: ReactoryRegistryOptions): ReactoryRegistry {
  const fieldStatic: Record<string, React.ComponentType<any>> = { ...(options.staticFields ?? {}) };
  const widgetStatic: Record<string, React.ComponentType<any>> = { ...(options.staticWidgets ?? {}) };

  const fieldCache = new Map<string, React.ComponentType<any> | null>();
  const widgetCache = new Map<string, React.ComponentType<any> | null>();

  const eventNames = options.registeredEvent
    ? [options.registeredEvent]
    : DEFAULT_REGISTERED_EVENTS;

  const listeners = new Set<() => void>();
  const notifySubscribers = (): void => {
    listeners.forEach((listener) => {
      try {
        listener();
      } catch (listenerError) {
        options.reactory.error?.('[form-engine] registry subscriber threw', listenerError);
      }
    });
  };

  /** "$GLOBAL$core.Thing@1.0.0" -> "core.Thing", for matching cache keys to a registration. */
  const baseName = (name: string): string => name.replace(/^\$GLOBAL\$/, '').split('@')[0];

  /**
   * Evict what a registration can change: names that failed to resolve before
   * (they may resolve now) and the name that was just registered. Keep every
   * other resolved entry. The SDK's getComponent wraps useReactory components
   * in a new HOC on each call, so re-resolving a name hands React a new
   * component type and remounts that subtree, losing its state (e.g. an open
   * dialog). Any registration, such as a section registering a helper
   * component on mount, used to remount every SDK-resolved widget on the page.
   */
  const evictForRegistration = (
    cache: Map<string, React.ComponentType<any> | null>,
    registered: string | undefined,
  ): void => {
    const registeredBase = registered ? baseName(registered) : undefined;
    Array.from(cache.entries()).forEach(([name, value]) => {
      if (value === null || (registeredBase !== undefined && baseName(name) === registeredBase)) {
        cache.delete(name);
      }
    });
  };

  const onRegistered = (payload?: unknown) => {
    const registered = typeof payload === 'string'
      ? payload
      : (payload as { fqn?: string; componentFqn?: string } | undefined)?.fqn
        ?? (payload as { componentFqn?: string } | undefined)?.componentFqn;
    evictForRegistration(fieldCache, registered);
    evictForRegistration(widgetCache, registered);
    // Clearing caches alone changes nothing visible: the form must re-render for
    // the now-registered component to be picked up.
    notifySubscribers();
  };
  eventNames.forEach((eventName) => options.reactory.on?.(eventName, onRegistered));

  const lookup = (
    target: Record<string, React.ComponentType<any>>,
    cache: Map<string, React.ComponentType<any> | null>,
    name: string,
    kind: FqnKind,
  ): React.ComponentType<any> | undefined => {
    if (typeof name !== 'string') return undefined;
    if (Object.prototype.hasOwnProperty.call(target, name)) {
      return target[name];
    }
    if (cache.has(name)) {
      const cached = cache.get(name);
      return cached ?? undefined;
    }
    const resolved = toPlainComponent(
      resolveFqn({ reactory: options.reactory, onMiss: options.onMiss }, name, kind),
    );
    cache.set(name, resolved ?? null);
    return resolved;
  };

  const fieldsProxy = new Proxy(fieldStatic, {
    get(target, prop) {
      if (typeof prop === 'symbol') return (target as any)[prop];
      return lookup(target, fieldCache, prop, 'field');
    },
    has(target, prop) {
      if (typeof prop === 'symbol') return prop in target;
      if (Object.prototype.hasOwnProperty.call(target, prop)) return true;
      const cached = fieldCache.get(prop as string);
      if (cached !== undefined && cached !== null) return true;
      return lookup(target, fieldCache, prop as string, 'field') !== undefined;
    },
    ownKeys(target) {
      // Static keys only; FQN resolution is open-ended and we don't want
      // rjsf's introspection to drive eager resolution.
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(target, prop) {
      if (Object.prototype.hasOwnProperty.call(target, prop)) {
        return Object.getOwnPropertyDescriptor(target, prop);
      }
      return undefined;
    },
  });

  const widgetsProxy = new Proxy(widgetStatic, {
    get(target, prop) {
      if (typeof prop === 'symbol') return (target as any)[prop];
      return lookup(target, widgetCache, prop, 'widget');
    },
    has(target, prop) {
      if (typeof prop === 'symbol') return prop in target;
      if (Object.prototype.hasOwnProperty.call(target, prop)) return true;
      const cached = widgetCache.get(prop as string);
      if (cached !== undefined && cached !== null) return true;
      return lookup(target, widgetCache, prop as string, 'widget') !== undefined;
    },
    ownKeys(target) {
      return Reflect.ownKeys(target);
    },
    getOwnPropertyDescriptor(target, prop) {
      if (Object.prototype.hasOwnProperty.call(target, prop)) {
        return Object.getOwnPropertyDescriptor(target, prop);
      }
      return undefined;
    },
  });

  return {
    fields: fieldsProxy,
    widgets: widgetsProxy,
    registerField(name, component) {
      fieldStatic[name] = component;
      fieldCache.delete(name);
    },
    registerWidget(name, component) {
      widgetStatic[name] = component;
      widgetCache.delete(name);
    },
    resolveFqn(name, kind) {
      return toPlainComponent(
        resolveFqn({ reactory: options.reactory, onMiss: options.onMiss }, name, kind),
      ) ?? null;
    },
    clearCache() {
      fieldCache.clear();
      widgetCache.clear();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      eventNames.forEach((eventName) => options.reactory.off?.(eventName, onRegistered));
      listeners.clear();
    },
  };
}
