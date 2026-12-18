/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  usePrefersReducedMotion,
  useMotionPreference,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import { useStableCallback } from './stableCallback';

/** A narrower reduced setting than the motion provider's: a prop, or a family's motion override
 *  (tooltip or feedback). `undefined` defers to the provider. */
export type ReducedOverride = boolean | undefined | (() => boolean | undefined);

/** A stable getter for a driver attached once (a rollover's `reduced`; use `useLevelGetter` for its `level`): the override, else the
 *  MotionProvider, else the OS. A getter override is read on each call. */
export function useReducedGetter(override?: ReducedOverride): () => boolean {
  const reduced = usePrefersReducedMotion();
  return useStableCallback(
    () => (typeof override === 'function' ? override() : override) ?? reduced
  );
}

/** A narrower motion level than the motion provider's: a prop, or a family's motion override
 *  (tooltip or feedback). A boolean is a `reduced` prop: `true` is reduced (or none where the page
 *  is at none), `false` is full. `undefined` defers to the provider. */
export type LevelOverride =
  | MotionLevel
  | boolean
  | undefined
  | (() => MotionLevel | boolean | undefined);

/** A stable getter for a driver attached once (a rollover's `level`): the override, else the
 *  MotionProvider, else the OS. A getter override is read on each call. */
export function useLevelGetter(override?: LevelOverride): () => MotionLevel {
  const { level: page } = useMotionPreference();
  return useStableCallback(() => {
    const given = typeof override === 'function' ? override() : override;
    if (given === undefined) {
      return page;
    }
    if (typeof given === 'boolean') {
      return given ? (page === 'none' ? 'none' : 'reduced') : 'full';
    }
    return given;
  });
}
