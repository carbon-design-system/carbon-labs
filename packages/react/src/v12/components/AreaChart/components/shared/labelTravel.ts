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
// No two labels are drawn over each other on the way, and a new one that takes
// the place of one that goes at once is drawn at once: see `stopLabelClashes`.
// A change that arrives mid-travel starts each label from where it is drawn.

import { useLayoutEffect, useRef, type RefObject } from 'react';
import { chartRevealTokens, type MotionLevel } from '@carbon-labs/v12-motion';
import {
  chartCurve,
  endLabelMoves,
  resolveChartMotion,
  stopLabelClashes,
  type ChartLabelMove,
} from '@carbon-labs/react-charts';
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
  const moving = useRef<ChartLabelMove[]>([]);

  // Every commit: a data change travels from the last places; anything else
  // only records them.
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) {
      return;
    }
    const changed = shown.current !== data;
    shown.current = data;
    // How far the last change's moves still had to go.
    const under = endLabelMoves(changed ? moving.current : []);
    if (changed) {
      // A fade still running from the last change ends with it.
      root.querySelectorAll('[data-leaving]').forEach((gone) => gone.remove());
      moving.current = [];
    }
    const next = new Map<string, Drawn>();
    // The fade-ins of the labels new in this change.
    const arriving = new Map<HTMLElement, Animation>();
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
      const [tx, ty] = under.get(label) ?? [0, 0];
      const moved =
        !was ||
        was.x + tx !== now.x ||
        was.y + ty !== now.y ||
        was.text !== now.text;
      if (!moved) {
        return;
      }
      if (level === 'reduced') {
        const shownIn = label.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: fade.durationMs,
          easing: fade.css,
        });
        if (!was) {
          arriving.set(label, shownIn);
        }
        return;
      }
      const timing = {
        duration: clock.duration,
        delay: clock.delay,
        easing,
        fill: 'backwards' as const,
      };
      if (!was) {
        arriving.set(
          label,
          label.animate([{ opacity: 0 }, { opacity: 1 }], timing)
        );
        return;
      }
      // `translate` leaves the label's own `transform` (its alignment) be.
      const dx = was.x + tx - now.x;
      const dy = was.y + ty - now.y;
      const animation = label.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }],
        timing
      );
      moving.current.push({ el: label, dx, dy, animation });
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
        // Cut short on its way, it fades out where it had got to.
        const [tx, ty] = under.get(ghost) ?? [0, 0];
        if (tx || ty) {
          ghost.style.left = `${was.x + tx}px`;
          ghost.style.top = `${was.y + ty}px`;
        }
        // Out of the label set, so the next change doesn't read it as a label.
        delete ghost.dataset.label;
        ghost.dataset.leaving = '';
        root.append(ghost);
        // It leaves from the opacity it has: a fade-in not yet done holds
        // there, and the fade out, with no first keyframe, starts from it.
        ghost.getAnimations?.().forEach((coming) => coming.pause());
        const out = ghost.animate(
          [{ opacity: 0 }],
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
    stopLabelClashes(root, moving.current, arriving);
  });
}
