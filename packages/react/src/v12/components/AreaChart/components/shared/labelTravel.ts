/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A plot's DOM labels on a data change: each label with a `data-label` key
// moves from where it was drawn to its new place on the marks' own travel
// clock and easing, so a label at a mark's end rides with the mark. A label new to the
// data fades in on that clock, and one the data no longer has fades out in
// its place on it (a copy of it stays until the fade ends). Reduced: a label
// that moved or changed fades in place on the reduced clock, and one that
// left fades out on it. `none`: every label lands at once. A resize moves
// nothing: only a data change travels.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { chartRevealTokens, type MotionLevel } from '@carbon-labs/v12-motion';
import { chartCurve, resolveChartMotion } from '@carbon-labs/react-charts';
import type { RevealClock } from '@carbon-labs/react-charts/plot';

/** Where a label was drawn, and what it said. */
interface Drawn {
  x: number;
  y: number;
  text: string;
  /** The label itself, kept to fade out in its place if the data no longer has it. */
  el: HTMLElement;
}

/**
 * Moves a container's keyed labels on a data change.
 *
 * @param container The labels' container.
 * @param data The data: a new value is a data change.
 * @param level The motion level at the plot.
 * @param travel The marks' travel clock for this change.
 */
export function useLabelTravel(
  container: RefObject<HTMLElement | null>,
  data: unknown,
  level: MotionLevel,
  travel: () => RevealClock
): void {
  const drawn = useRef(new Map<string, Drawn>());
  const shown = useRef(data);

  // Every commit: a data change travels from the last places; anything else
  // only records them.
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) {
      return;
    }
    const changed = shown.current !== data;
    shown.current = data;
    if (changed) {
      // A fade still running from the last change ends with it.
      root.querySelectorAll('[data-leaving]').forEach((gone) => gone.remove());
    }
    const next = new Map<string, Drawn>();
    const clock = travel();
    const { fade } = resolveChartMotion('reduced');
    const easing = chartCurve(chartRevealTokens.move.easing).css;
    root.querySelectorAll<HTMLElement>('[data-label]').forEach((label) => {
      const key = label.dataset.label ?? '';
      const now: Drawn = {
        x: label.offsetLeft,
        y: label.offsetTop,
        text: label.textContent ?? '',
        el: label,
      };
      next.set(key, now);
      const was = drawn.current.get(key);
      if (!changed || level === 'none' || typeof label.animate !== 'function') {
        return;
      }
      const moved =
        !was || was.x !== now.x || was.y !== now.y || was.text !== now.text;
      if (!moved) {
        return;
      }
      if (level === 'reduced') {
        label.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: fade.durationMs,
          easing: fade.css,
        });
        return;
      }
      const timing = {
        duration: clock.duration,
        delay: clock.delay,
        easing,
        fill: 'backwards' as const,
      };
      if (!was) {
        label.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        return;
      }
      // `translate` leaves the label's own `transform` (its alignment) be.
      label.animate(
        [
          { translate: `${was.x - now.x}px ${was.y - now.y}px` },
          { translate: '0 0' },
        ],
        timing
      );
    });
    // A label the data no longer has fades out where it was, on the change's clock.
    if (changed && level !== 'none') {
      for (const [key, was] of drawn.current) {
        const ghost = was.el;
        if (
          next.has(key) ||
          ghost.isConnected ||
          typeof ghost.animate !== 'function'
        ) {
          continue;
        }
        // Out of the label set, so the next change doesn't read it as a label.
        delete ghost.dataset.label;
        ghost.dataset.leaving = '';
        root.append(ghost);
        const out = ghost.animate(
          [{ opacity: 1 }, { opacity: 0 }],
          level === 'reduced'
            ? { duration: fade.durationMs, easing: fade.css, fill: 'forwards' }
            : {
                duration: clock.duration,
                delay: clock.delay,
                easing,
                fill: 'forwards',
              }
        );
        out.onfinish = () => ghost.remove();
        out.oncancel = () => ghost.remove();
      }
    }
    drawn.current = next;
  });
}
