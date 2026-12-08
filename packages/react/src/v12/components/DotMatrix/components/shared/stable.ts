/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A value that keeps its identity while its content doesn't, so a parent
// that builds the same data again each render doesn't read as a data change.

import { useRef } from 'react';

/**
 * Whether two values hold the same data.
 *
 * @param a One value.
 * @param b The other.
 * @returns True when they are equal, arrays and plain objects by content.
 */
export function sameData(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((v, i) => sameData(v, b[i]));
  }
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const x = a as Record<string, unknown>;
    const y = b as Record<string, unknown>;
    const keys = Object.keys(x);
    return (
      keys.length === Object.keys(y).length &&
      keys.every((k) => k in y && sameData(x[k], y[k]))
    );
  }
  return false;
}

/**
 * The first value that holds this content: the same object back until the
 * content changes.
 *
 * @param value The value this render.
 * @returns The value to use.
 */
export function useSameData<T>(value: T): T {
  const kept = useRef(value);
  if (!sameData(kept.current, value)) {
    kept.current = value;
  }
  return kept.current;
}
