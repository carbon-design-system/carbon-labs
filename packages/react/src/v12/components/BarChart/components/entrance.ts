/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart's entrance. One front crosses the plot from the first slot to
// the last, measured bars and projected ones alike with no gap between them:
// each bar grows from its baseline over the multi-body cap as the front
// reaches it. The planned limit's line sweeps along the front, and the now
// rule drops in where the front crosses from the measured bars to the
// projected ones. With several series (stacked or grouped), each series
// starts a stagger after the one before, the staggers together within the
// multi-body cap. Reduced: the plot fades in place (the base's reveal);
// none: at once. Pure: the clock is the base reveal's.

import {
  MULTI_BODY_CAP,
  motionTokens,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import {
  CHART_DESIGN,
  chartCurve,
  resolveChartMotion,
} from '@carbon-labs/react-charts';
import {
  revealTiming,
  type Reveal,
  type RevealClock,
  type RevealTiming,
} from '@carbon-labs/react-charts/plot';

/**
 * The gap between one series' start and the next: the base's stagger, and
 * never more than the multi-body cap shared by every gap, so twelve layers
 * start within one cap rather than eleven staggers.
 *
 * @param layers How many series start a stagger apart.
 * @param stagger The base stagger, ms.
 * @returns The gap, ms.
 */
export function layerStagger(layers: number, stagger: number): number {
  return layers > 1
    ? Math.min(stagger, motionTokens.duration[MULTI_BODY_CAP] / (layers - 1))
    : 0;
}

/** Per-bar grow and projected fill-in easing: immediate launch from baseline, smooth settle. */
export const BAR_ENTRANCE_EASING = {
  name: 'entrance',
  mode: 'productive',
} as const;

/**
 * The reveal's clocks for the bar chart. At the full level the projected
 * bars take the measured bars' front, move and stagger and start with them
 * (`unified`), each bar (measured and projected) enters on `entrance-productive`
 * while keeping the front's stagger unchanged, and the rule starts where the
 * front crosses to the projected bars. Off the full level, the base's.
 *
 * @param level The motion level.
 * @param layers How many series start a stagger apart: 1 for a single
 *   series.
 * @returns The clocks.
 */
export function barTiming(level: MotionLevel, layers = 1): RevealTiming {
  const base = revealTiming(level);
  if (level !== 'full') {
    return base;
  }
  const barEase = chartCurve(BAR_ENTRANCE_EASING).ease;
  const measured = {
    ...base.measured,
    ease: barEase,
    staggerMs: layerStagger(layers, base.measured.staggerMs),
  };
  return {
    ...base,
    measured,
    projected: {
      ...measured,
      afterMs: 0,
      dissolveMs: measured.moveMs,
    },
    rule: {
      afterMs: 0,
      durationMs: resolveChartMotion(level).nowRule.durationMs,
      ease: chartCurve(CHART_DESIGN.motion.nowRule.easing).ease,
    },
    unified: true,
  };
}

/**
 * The clock of a line that sweeps with the front, like the planned limit:
 * its end is where the front is, half a bar's grow later, so the line meets
 * each bar as it is half grown. Off the full level, no time at all.
 *
 * @param reveal The reveal.
 * @returns The clock.
 */
export function sweepClock(reveal: Reveal): RevealClock {
  const { level, timing } = reveal;
  const { frontMs, moveMs, frontEase, ease } = timing.measured;
  return {
    duration: level === 'full' ? Math.max(1, frontMs - moveMs) : 0,
    delay: level === 'full' ? moveMs / 2 : 0,
    easing: frontEase ?? ease,
  };
}
