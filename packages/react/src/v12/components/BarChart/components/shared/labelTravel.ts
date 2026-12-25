/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A plot's DOM labels on a data change: each label with a `data-label` key
// moves from where it was drawn to its new place on the marks' own travel
// clock and easing, so a label at a mark's end rides with the mark. A label new to the
// data fades in on that clock. Reduced: a label that moved or changed fades
// in place on the reduced clock. `none`: it lands at once. A resize moves
// nothing: only a data change travels. A label that changes side (`data-side`)
// fades in at its new place as a new one does, on a data change or a resize.
// No two labels are drawn over each other on the way: see `stopLabelClashes`.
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
  /** The y of the line it rides (`data-line`), px. */
  line?: number;
  text: string;
  /** The side it is placed from (`data-side`). */
  side?: string;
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
      moving.current = [];
    }
    const next = new Map<string, Drawn>();
    const clock = travel();
    const { fade } = resolveChartMotion('reduced');
    const easing = chartCurve(chartRevealTokens.move.easing).css;
    root.querySelectorAll<HTMLElement>('[data-label]').forEach((label) => {
      const key = label.dataset.label ?? '';
      const { line } = label.dataset;
      const now: Drawn = {
        x: label.offsetLeft,
        y: label.offsetTop,
        line: line === undefined ? undefined : Number(line),
        text: label.textContent ?? '',
        side: label.dataset.side,
      };
      next.set(key, now);
      const was = drawn.current.get(key);
      const swapped = !!was && was.side !== now.side;
      if (
        !(changed || swapped) ||
        level === 'none' ||
        typeof label.animate !== 'function'
      ) {
        return;
      }
      const [tx, ty] = under.get(label) ?? [0, 0];
      const moved =
        !was ||
        swapped ||
        was.x + tx !== now.x ||
        was.y + ty !== now.y ||
        was.text !== now.text;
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
      if (!was || swapped) {
        label.animate([{ opacity: 0 }, { opacity: 1 }], timing);
        return;
      }
      // A label on a line travels only as its line does: it changes ends and
      // sides at once, so it never leaves the line.
      const [dx, dy] =
        now.line === undefined
          ? [was.x + tx - now.x, was.y + ty - now.y]
          : [0, (was.line ?? now.line) + ty - now.line];
      // `translate` leaves the label's own `transform` (its alignment) be.
      const animation = label.animate(
        [{ translate: `${dx}px ${dy}px` }, { translate: '0 0' }],
        timing
      );
      moving.current.push({ el: label, dx, dy, animation });
    });
    drawn.current = next;
    stopLabelClashes(root, moving.current);
  });
}
