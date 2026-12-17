import { useRef } from 'react';
import { isEqual } from 'lodash';

/**
 * Returns the previous object while the new one is deeply equal to it. Resolved
 * props are new objects on every render, and passing those on would make each
 * chart redraw whenever any value on the page changes.
 */
export const useStable = <T,>(value: T): T => {
  const ref = useRef(value);
  if (!isEqual(ref.current, value)) ref.current = value;
  return ref.current;
};

export default useStable;
