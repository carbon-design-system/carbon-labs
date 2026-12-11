/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The seam where a plot's hover plugs in. One hook takes the two ways onto
// a mark (the pointer over the chart's hover columns, and the keyboard
// cursor) and tells the plot's hover layer which column they are on; the
// layer settles which one wins and draws the tooltip. The hook draws the
// column band behind the column the layer shows.
//
//   pointer   the chart's `mouseover` on the hover series' columns (and a
//             tap's `click`, so a tap on the column a dismissed tooltip was
//             on shows it again), and `globalout` when it leaves
//   keyboard  `onCursorMove` from MarkCursor
//   band      fades in where it first lands, fades out one step faster than
//             it came in. Between columns it goes where the tooltip's box goes
//             (the layer's `clock`): from where it is drawn, on the box's one
//             clock and curve, turned mid-move from where it is. Where the
//             layer does not glide, it jumps. Reduced and `none`: it is at
//             the next column at once, as the box, text, pips and rules are

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from 'react';
import {
  motionTokens,
  stepDown,
  useLatest,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import {
  CHART_DESIGN,
  chartCurve,
  type MarkCursorPosition,
} from '@carbon-labs/react-charts';
import type {
  ChartGlideClock,
  ChartHoverSource,
  PlotChart,
} from '@carbon-labs/react-charts/plot';

/** A column's span, as shares of the plot's width from its left. */
export interface BandColumn {
  start: number;
  end: number;
}

/** A share as a percentage, at four places at most. */
const percent = (share: number) => `${+(share * 100).toFixed(4)}%`;

/**
 * Drives a band element.
 *
 * @param band The band's element.
 * @param column The column it is on, or null when it is away.
 * @param level The motion level at the plot.
 * @param axis Which way the columns run.
 * @param clock The hover layer's glide clock, when the layer glides.
 */
function useColumnBand(
  band: RefObject<HTMLElement | null>,
  column: BandColumn | null,
  level: MotionLevel,
  axis: 'x' | 'y',
  clock?: { current: ChartGlideClock | null }
): void {
  const shown = useRef(false);
  const move = useRef<Animation | null>(null);
  const fade = useRef<Animation | null>(null);
  const start = column?.start;
  const end = column?.end;

  useLayoutEffect(() => {
    const el = band.current;
    if (!el) {
      return;
    }
    const full = level === 'full' && typeof el.animate === 'function';
    const { l1q } = CHART_DESIGN.hover;
    // The layer's clock for this reading, taken once: a stale one is never read twice.
    const glide = clock?.current ?? null;
    if (clock) {
      clock.current = null;
    }

    if (start == null || end == null) {
      if (!shown.current) {
        return;
      }
      shown.current = false;
      move.current?.cancel();
      fade.current?.cancel();
      el.style.opacity = '0';
      if (full) {
        fade.current = el.animate([{ opacity: 1 }, { opacity: 0 }], {
          duration: motionTokens.duration[stepDown(l1q.highlight)],
          easing: chartCurve(l1q.highlightEasing).css,
        });
      }
      return;
    }

    const before = shown.current ? el.getBoundingClientRect() : null;
    move.current?.cancel();
    // Across: the column's start and width; down, for rows, its top and height.
    const [at, size] =
      axis === 'x'
        ? (['insetInlineStart', 'inlineSize'] as const)
        : (['insetBlockStart', 'blockSize'] as const);
    el.style[at] = percent(start);
    el.style[size] = percent(end - start);
    if (!shown.current) {
      shown.current = true;
      fade.current?.cancel();
      el.style.opacity = '1';
      if (full) {
        fade.current = el.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: motionTokens.duration[l1q.highlight],
          easing: chartCurve(l1q.highlightEasing).css,
        });
      }
      return;
    }
    if (!before || !full || !glide) {
      return;
    }
    const after = el.getBoundingClientRect();
    const across = axis === 'x';
    const travel = across ? before.left - after.left : before.top - after.top;
    const [from, to] = across
      ? [before.width, after.width]
      : [before.height, after.height];
    if (!travel && from === to) {
      return;
    }
    const translate = across ? 'translateX' : 'translateY';
    const length = across ? 'inlineSize' : 'blockSize';
    const slide = el.animate(
      [
        { transform: `${translate}(${travel}px)`, [length]: `${from}px` },
        { transform: `${translate}(0)`, [length]: `${to}px` },
      ],
      { duration: glide.ms, easing: glide.easing }
    );
    if (glide.lead) {
      slide.currentTime = glide.lead;
    }
    move.current = slide;
    // The layer's clock is not a dependency: it is read when the column changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [band, start, end, level, axis]);
}

/** What the seam needs from a plot. */
export interface MarkHoverOptions {
  /** The mounted chart. */
  chart: PlotChart | null;
  /** The id of the series whose items are the hover columns, one per column. */
  series: string;
  /** The band's element. */
  band: RefObject<HTMLElement | null>;
  /** Which way the columns run: across the plot (`x`, default) or down it, as rows (`y`). */
  axis?: 'x' | 'y';
  /** A column's span as shares of the plot's width, or of its height for rows. */
  columnAt: (index: number) => BandColumn;
  /** The motion level at the plot. */
  level: MotionLevel;
  /**
   * The hover layer's glide clock (`ChartHoverLayer`'s `clock`): the band
   * moves between columns on it. Without one, the band jumps.
   */
  clock?: { current: ChartGlideClock | null };
  /** The column the hover layer shows, or null: the band marks it. */
  shown: number | null;
  /** A column came under the pointer or the cursor, or the hover left (null). */
  onColumn: (index: number | null, source: ChartHoverSource) => void;
}

/** What the seam gives a plot. */
export interface MarkHover {
  /** Give this to MarkCursor's `onMove`. */
  onCursorMove: (position: MarkCursorPosition | null) => void;
}

/**
 * A plot's hover: the column under the pointer or the cursor, and its band.
 *
 * @param options The chart, its hover series, the band, the level and the layer's column.
 * @returns The cursor's handler.
 */
export function useMarkHover({
  chart,
  series,
  band,
  axis = 'x',
  columnAt,
  level,
  clock,
  shown,
  onColumn,
}: MarkHoverOptions): MarkHover {
  const tell = useLatest(onColumn);

  useEffect(() => {
    if (!chart) {
      return;
    }
    type Event = { seriesId?: string; dataIndex?: number };
    const over = (e: Event) => {
      if (e.seriesId === series && e.dataIndex != null) {
        tell.current(e.dataIndex, 'pointer');
      }
    };
    const out = () => tell.current(null, 'pointer');
    chart.on('mouseover', over);
    chart.on('click', over);
    chart.on('globalout', out);
    return () => {
      if (!chart.isDisposed()) {
        chart.off('mouseover', over);
        chart.off('click', over);
        chart.off('globalout', out);
      }
    };
  }, [chart, series, tell]);

  const onCursorMove = useCallback(
    (position: MarkCursorPosition | null) =>
      tell.current(position?.index ?? null, 'keyboard'),
    [tell]
  );

  useColumnBand(
    band,
    shown == null ? null : columnAt(shown),
    level,
    axis,
    clock
  );
  return { onCursorMove };
}
