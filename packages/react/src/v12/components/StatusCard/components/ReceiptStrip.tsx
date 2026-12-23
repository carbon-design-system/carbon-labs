/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useLayoutEffect, useRef } from 'react';
import {
  CHART_DESIGN,
  chartCurve,
  formatChartNumber,
  type ChartFormat,
} from '@carbon-labs/react-charts';
import { STAGGER, easingCss } from '@carbon-labs/v12-motion';
import { play, travelMs, useStatusMotion } from './motion';
import type { StatusCardReadings } from './types';

/* ============================================================================
 * The receipt strip: one slot per reading, oldest first, left to right in
 * either direction. The slots are kept, so a new reading never moves the
 * others.
 *
 *   received  a solid bar from the floor, in the measured ink; past the
 *             readings' threshold (`threshold`, `thresholdSide`), in the
 *             warning color
 *   threshold a dashed line across the strip at the boundary's height, so
 *             color is never the only signal
 *   overdue   a reading due and not received: a dashed outline at the last
 *             value's height. The value holds; the gap reads as a gap, not
 *             as zero
 *   a11y      an image with a text summary: how many readings, the last
 *             one, how many are overdue
 *   motion    once, as it mounts, the bars rise from the floor one after
 *             another (the chart family's measured reveal). After that a
 *             new reading rises in its slot, and one taken away sinks a
 *             step faster, each from the height on screen and on the clock
 *             of its travel; an overdue outline fades. Reduced: the bars
 *             fade in place on the reduced clock. None: at once
 * ========================================================================== */

/**
 * The strip's summary: "12 readings, the last 71.8; 2 overdue".
 *
 * @param readings The readings.
 * @param format The card's format.
 * @returns The text.
 */
export function readingsText(
  readings: StatusCardReadings,
  format: ChartFormat = {}
): string {
  const { values, overdue = 0 } = readings;
  const pastCount =
    readings.threshold == null
      ? 0
      : values.filter((v) => isPast(readings, v)).length;
  if (values.length === 0) {
    return overdue > 0 ? `No readings; ${overdue} overdue` : 'No readings';
  }
  const last = formatChartNumber(
    values[values.length - 1],
    format.value,
    format.locale
  );
  const count = values.length === 1 ? '1 reading' : `${values.length} readings`;
  return `${count}, the last ${last}${pastCount > 0 ? `; ${pastCount} past the threshold` : ''}${overdue > 0 ? `; ${overdue} overdue` : ''}`;
}

/** Whether a reading is past the readings' threshold, on its side. */
function isPast(readings: StatusCardReadings, v: number): boolean {
  const { threshold } = readings;
  if (threshold == null) {
    return false;
  }
  return readings.thresholdSide === 'below' ? v < threshold : v > threshold;
}

/** The recent readings as bars in kept slots. */
export function ReceiptStrip({
  readings,
  format,
}: {
  readings: StatusCardReadings;
  format?: ChartFormat;
}) {
  const { values, overdue = 0, startLabel, endLabel, threshold } = readings;
  const past = (v: number) => threshold != null && isPast(readings, v);
  const slots = Math.max(readings.slots ?? 0, values.length + overdue);
  const max = readings.max ?? Math.max(0, ...values);
  const slotsRef = useRef<HTMLDivElement>(null);
  const motionAt = useStatusMotion();
  const shown = useRef<number[] | null>(null);
  const frac = (v: number) => (max > 0 ? Math.max(0, Math.min(1, v / max)) : 0);
  const heights = Array.from({ length: slots }, (_, i) =>
    i < values.length ? frac(values[i]) : 0
  );
  const key = heights.join(' ');

  useLayoutEffect(() => {
    const root = slotsRef.current;
    const was = shown.current;
    shown.current = heights;
    if (!root) {
      return;
    }
    const { level, chart, timeScale } = motionAt(root);
    if (level === 'none') {
      return;
    }
    const bars = [
      ...root.querySelectorAll<HTMLElement>('.cds-status-card__strip-bar'),
    ];
    const floor = root.clientHeight;
    const fade = {
      duration: chart.fade.durationMs * timeScale,
      easing: chart.fade.css,
    };

    if (was === null) {
      // The entrance, once: the bars rise one after another.
      if (level === 'reduced') {
        play(root, [{ opacity: 0 }, { opacity: 1 }], fade);
        return;
      }
      const { frontMs, moveMs, markStaggerMs } = chart.measured;
      const on = bars.filter((_, i) => heights[i] > 0);
      const step =
        markStaggerMs ?? (on.length > 1 ? frontMs / (on.length - 1) : 0);
      const easing = chartCurve(CHART_DESIGN.motion.measured.easing).css;
      on.forEach((bar, i) =>
        play(bar, [{ blockSize: '0px' }, { blockSize: bar.style.blockSize }], {
          duration: moveMs * timeScale,
          delay: Math.min(STAGGER.windowMs, i * step) * timeScale,
          easing,
          fill: 'backwards',
        })
      );
      return;
    }

    bars.forEach((bar, i) => {
      const from = was[i] ?? 0;
      const to = heights[i] ?? 0;
      if (from === to) {
        return;
      }
      // Where the bar is on screen: mid-move, its height there.
      const moving = bar.getAnimations().length > 0;
      const live = moving ? bar.getBoundingClientRect().height : from * floor;
      bar.getAnimations().forEach((a) => a.cancel());
      const leaving = to === 0;
      if (level === 'reduced') {
        // A bar taken away is gone at once; a new one fades in.
        if (!leaving) {
          play(bar, [{ opacity: 0 }, { opacity: 1 }], fade);
        }
        return;
      }
      play(
        bar,
        [{ blockSize: `${live}px` }, { blockSize: `${to * floor}px` }],
        {
          duration: travelMs(to * floor - live, leaving) * timeScale,
          easing: leaving ? easingCss('exit-productive') : chart.travel.css,
        }
      );
    });
    // The heights are in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, motionAt]);

  const held = heights[values.length - 1] ?? 0;
  return (
    <div
      className="cds-status-card__strip"
      role="img"
      aria-label={readings.label ?? readingsText(readings, format)}>
      <div ref={slotsRef} className="cds-status-card__strip-slots">
        {heights.map((h, i) => (
          <div key={i} className="cds-status-card__strip-slot">
            <div
              className="cds-status-card__strip-due"
              data-on={
                i >= values.length && i < values.length + overdue
                  ? ''
                  : undefined
              }
              style={{ blockSize: `${held * 100}%` }}
            />
            <div
              className="cds-status-card__strip-bar"
              data-past={i < values.length && past(values[i]) ? '' : undefined}
              style={{ blockSize: `${h * 100}%` }}
            />
          </div>
        ))}
        {/* The boundary, drawn: a bar past it shows so by its height too. */}
        {threshold != null && threshold >= 0 && threshold <= max && max > 0 ? (
          <span
            className="cds-status-card__strip-threshold"
            style={{ insetBlockEnd: `${frac(threshold) * 100}%` }}
          />
        ) : null}
      </div>
      {startLabel != null || endLabel != null ? (
        <div className="cds-status-card__strip-axis" aria-hidden="true">
          <span>{startLabel}</span>
          <span>{endLabel}</span>
        </div>
      ) : null}
    </div>
  );
}
