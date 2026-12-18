import React from 'react';

const NO_MATCH = -1;
const NEVER = 'not all';

const canMatchMedia = (): boolean => (
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
);

/**
 * Index of the first media query that matches, or `-1`.
 *
 * Re-renders only when that index changes, not on every resize, so a header is
 * swapped once per breakpoint crossed. A `null` query keeps its position in the
 * list and never matches.
 */
export const useMatchingQuery = (queries: Array<string | null>): number => {
  const queryKey = JSON.stringify(queries);

  const lists = React.useMemo<MediaQueryList[]>(() => {
    if (!canMatchMedia()) return [];
    return (JSON.parse(queryKey) as Array<string | null>)
      .map((query) => window.matchMedia(query || NEVER));
  }, [queryKey]);

  const subscribe = React.useCallback((onChange: () => void) => {
    lists.forEach((list) => list.addEventListener('change', onChange));
    return () => lists.forEach((list) => list.removeEventListener('change', onChange));
  }, [lists]);

  const getSnapshot = () => lists.findIndex((list) => list.matches);

  return React.useSyncExternalStore(subscribe, getSnapshot, () => NO_MATCH);
};

export default useMatchingQuery;
