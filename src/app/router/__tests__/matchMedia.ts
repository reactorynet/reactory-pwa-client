/**
 * A `matchMedia` for jsdom that answers from a settable window width.
 * Understands the `min-width` / `max-width` queries MUI breakpoints produce.
 */
export const installMatchMedia = (initialWidth: number) => {
  const original = window.matchMedia;
  let width = initialWidth;
  const listeners = new Set<() => void>();

  const matches = (query: string): boolean => query.split(',').some((alternative) => {
    if (alternative.includes('not all')) return false;
    const limits = [...alternative.matchAll(/\((min|max)-width:\s*([\d.]+)px\)/g)];
    if (limits.length === 0) return false;
    return limits.every(([, bound, value]) => (
      bound === 'min' ? width >= Number(value) : width <= Number(value)
    ));
  });

  window.matchMedia = ((query: string) => ({
    media: query,
    get matches() { return matches(query.replace(/^@media\s*/, '')); },
    onchange: null,
    addEventListener: (_: string, listener: () => void) => { listeners.add(listener); },
    removeEventListener: (_: string, listener: () => void) => { listeners.delete(listener); },
    addListener: (listener: () => void) => { listeners.add(listener); },
    removeListener: (listener: () => void) => { listeners.delete(listener); },
    dispatchEvent: () => true,
  })) as unknown as typeof window.matchMedia;

  return {
    setWidth: (next: number) => {
      width = next;
      [...listeners].forEach((listener) => listener());
    },
    listenerCount: () => listeners.size,
    restore: () => { window.matchMedia = original; },
  };
};
