/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import * as React from 'react';
import { watchLevel, type MotionLevel } from '@carbon-labs/motion-core';
import {
  useMotionLevel,
  useMotionLevelAt as useLevelUnder,
} from '@carbon-labs/motion-react';

const MARK = '[data-motion-level]';

/**
 * The nearest mark at or above `el` that is not a `MotionProvider`'s own. A
 * provider's level comes from its context, so the attribute on its div says
 * nothing more, and one set by an outer provider must not reach past an inner
 * one that follows the system.
 */
function wrapperMark(el?: Element | null): Element | null | undefined {
  let marked = el?.closest?.(MARK);
  while (marked?.hasAttribute('data-motion-mode')) {
    marked = marked.parentElement?.closest(MARK);
  }
  return marked;
}

/**
 * A reader of the motion level at an element. A `MotionProvider` that sets a
 * level wins; else the system's setting, lowered by the nearest
 * `data-motion-level` above the element that is not a provider's own.
 *
 * @returns The reader. With no element, the page's level.
 */
export function useMotionLevelAt(): (el?: Element | null) => MotionLevel {
  const levelUnder = useLevelUnder();
  return React.useCallback(
    (el?: Element | null) => levelUnder(wrapperMark(el)),
    [levelUnder]
  );
}

/** The element a component's motion level is read at. */
export type MotionLevelTarget =
  | { readonly current: Element | null }
  | (() => Element | null | undefined);

/** The motion level at a component. */
export interface MotionLevelOn {
  /** For rendering: the page's until the element is there, then its own. */
  level: MotionLevel;
  /**
   * The level now, at `el` (else at the target): for a move as it starts,
   * the first commit included. The identity is stable.
   */
  read: (el?: Element | null) => MotionLevel;
}

/**
 * The motion level at a component's element, as `useMotionLevelAt` reads it.
 * It follows the attribute and the setting as they change.
 *
 * The first render has the page's level, as the server's does; the element's
 * follows before paint. An effect of that first commit still sees the page's
 * in `level`, so a move it starts takes `read()`.
 *
 * @param target The element: a ref, or a getter.
 * @param given A level the component already has (a family's). One that
 *   differs from the page's was set on purpose, and wins.
 * @returns The level to render with, and a getter for the level now.
 */
export function useMotionLevelOn(
  target: MotionLevelTarget,
  given?: MotionLevel
): MotionLevelOn {
  const page = useMotionLevel();
  const levelAt = useMotionLevelAt();
  const latest = React.useRef({ target, given, page, levelAt });
  React.useLayoutEffect(() => {
    latest.current = { target, given, page, levelAt };
  });
  const read = React.useCallback((el?: Element | null): MotionLevel => {
    const now = latest.current;
    if (now.given !== undefined && now.given !== now.page) {
      return now.given;
    }
    const at =
      el ??
      (typeof now.target === 'function' ? now.target() : now.target.current);
    return at ? now.levelAt(at) : now.page;
  }, []);

  // The element's level, kept only where it differs from the page's.
  const [own, setOwn] = React.useState<MotionLevel>();
  // What `own` was last set to. It is set only on a change: React can keep a
  // set of the value already held and commit once more for it, on a later
  // keystroke say.
  const asked = React.useRef<MotionLevel | undefined>(undefined);
  const follow = React.useCallback(() => {
    const level = read();
    const { given: from, page: base } = latest.current;
    const next = level === (from ?? base) ? undefined : level;
    if (next !== asked.current) {
      asked.current = next;
      setOwn(next);
    }
  }, [read]);
  // Every render: the element may have mounted or moved.
  React.useLayoutEffect(follow);
  React.useEffect(() => {
    // Once more after the commit: a portal's container takes its opener's
    // level during it.
    follow();
    return watchLevel(follow);
  }, [follow]);

  return { level: own ?? given ?? page, read };
}
