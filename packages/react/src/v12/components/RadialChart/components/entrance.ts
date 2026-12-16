/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The rings' entrance: one flowing motion on one clock.
//
//   stack    every ring grows as one stack on one eased clock: the radii,
//            the gaps (the resting gap on every frame), the strokes and each
//            ring's gray track, drawn on clockwise
//   front    each ring's value is one front on that same clock, a hair after
//            the track: it runs through the measured arc and straight on into
//            the projected arc with no pause, restart or pop where they join
//   rings    each ring's front starts a small step after the one outside it.
//            The step compresses as rings are added, so the whole run of
//            starts stays inside one short window and the rings overlap
//            heavily: the entrance reads as one motion, not one ring after
//            another
//   limit    the ticks turn in together, landing with the last front, and
//            show only over track that is drawn; the label rides the outer
//            tick
//   labels   a half ring's end labels and caption fade in with the stack
//
// Reduced: the plot fades in place (the base's reveal). None: it lands at
// once. Pure: the clock is the base reveal's, and every time is a token.

import {
  chartRevealTokens,
  motionTokens,
  type DurationToken,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import { chartCurve, type ChartEaseFn } from '@carbon-labs/react-charts';
import {
  revealTiming,
  type RevealTiming,
} from '@carbon-labs/react-charts/plot';
import { RADIAL_GEOMETRY } from './geometry';

/** The stack's clock, and each front's: the rings' growth and sweep. */
const SWEEP: DurationToken = 'slow-02';
/** A front starts this long after the track starts, so the track leads the value. */
const FRONT_AFTER: DurationToken = 'fast-00';
/** The most a ring's front starts after the one outside it. */
const RING_STEP: DurationToken = 'fast-01';
/** The window the starts of all the rings' fronts share. */
const RING_WINDOW: DurationToken = 'fast-02';
/** The limit's tick turns in over this; it fades in over `TICK_FADE`. */
const TICK_TURN: DurationToken = chartRevealTokens.rule.duration;
const TICK_FADE: DurationToken = 'fast-02';
/**
 * A duration token's time, read when asked for so a retimed token is
 * followed.
 *
 * @param token The token.
 * @returns Its time.
 */
const timeOf = (token: DurationToken): number => motionTokens.duration[token];

/**
 * Between one ring's front and the next, ms, with `count` rings drawn: a
 * step each, held so the last starts within a window of the first.
 *
 * @param count How many rings are drawn.
 * @returns The offset; none with fewer than two.
 */
export function ringOffset(count: number): number {
  if (count < 2) {
    return 0;
  }
  return Math.min(timeOf(RING_STEP), timeOf(RING_WINDOW) / (count - 1));
}

/** The entrance's clocks at the full level. */
export interface EntrancePlan {
  /** How many rings are drawn. */
  count: number;
  /** The stack's clock, ms. */
  stackMs: number;
  /** Each front's clock, ms. */
  sweepMs: number;
  /** When the first front starts, ms: just after the track. */
  frontAfterMs: number;
  /** Between one ring's front and the next, ms. */
  offsetMs: number;
  /** The limit's tick: when it starts to turn in, how long it turns, how long it fades. */
  tickStartMs: number;
  tickMs: number;
  tickFadeMs: number;
  /** Whether a limit is drawn. */
  limit: boolean;
  /** The curve the stack and every front run on. */
  ease: ChartEaseFn;
  /** The tick's curve. */
  tickEase: ChartEaseFn;
  /** When the last part lands, ms. */
  endMs: number;
}

/**
 * When the stack's eased clock has brought a track to `share` of its sweep.
 *
 * @param ease The stack's curve.
 * @param stackMs The stack's clock, ms.
 * @param share 0 to 1.
 * @returns The time, ms.
 */
export function trackReachedMs(
  ease: ChartEaseFn,
  stackMs: number,
  share: number
): number {
  if (share <= 0) {
    return 0;
  }
  if (share >= 1) {
    return stackMs;
  }
  let lo = 0;
  let hi = 1;
  for (let k = 0; k < 24; k++) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < share) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return hi * stackMs;
}

/**
 * The entrance's clocks.
 *
 * @param count How many rings are drawn.
 * @param limitShare Where the limit sits on its ring, 0 to 1 of the sweep;
 *   `null` with no limit.
 * @returns The plan.
 */
export function entrancePlan(
  count: number,
  limitShare: number | null = null
): EntrancePlan {
  const ease = chartCurve(chartRevealTokens.front.easing).ease;
  const stackMs = timeOf(SWEEP);
  const sweepMs = timeOf(SWEEP);
  const frontAfterMs = timeOf(FRONT_AFTER);
  const offsetMs = ringOffset(count);
  const fronts = frontAfterMs + Math.max(0, count - 1) * offsetMs + sweepMs;
  const tickMs = timeOf(TICK_TURN);
  const limit = limitShare !== null;
  // The tick lands with the last front, and not before the track under it
  // is drawn.
  const tickStartMs = limit
    ? Math.max(
        fronts - tickMs,
        trackReachedMs(ease, stackMs, limitShare as number)
      )
    : fronts;
  return {
    count,
    stackMs,
    sweepMs,
    frontAfterMs,
    offsetMs,
    tickStartMs,
    tickMs,
    tickFadeMs: timeOf(TICK_FADE),
    limit,
    ease,
    tickEase: chartCurve(chartRevealTokens.rule.easing).ease,
    endMs: Math.max(stackMs, fronts, limit ? tickStartMs + tickMs : 0),
  };
}

/**
 * Where the limit sits on the rings: the largest share of any ring's
 * sweep, so the tick is never over track that is not drawn.
 *
 * @param rings The rings' maxima.
 * @param limit The limit's value; none with no limit.
 * @returns 0 to 1, or `null` with no limit.
 */
export function limitShareOf(
  rings: ReadonlyArray<{ max: number }>,
  limit: number | undefined
): number | null {
  if (limit === undefined) {
    return null;
  }
  return rings.reduce(
    (most, r) =>
      Math.max(most, r.max > 0 ? Math.min(1, Math.max(0, limit / r.max)) : 0),
    0
  );
}

/**
 * The reveal's clocks for the rings: at the full level one clock that runs
 * until the last part lands, with every mark on it (the plot draws each
 * frame itself, from the reveal's time); off the full level, the base's.
 *
 * @param level The motion level.
 * @param count How many rings are drawn.
 * @param limitShare Where the limit sits, 0 to 1; `null` with none.
 * @returns The clocks.
 */
export function radialTiming(
  level: MotionLevel,
  count: number,
  limitShare: number | null = null
): RevealTiming {
  const base = revealTiming(level);
  if (level !== 'full') {
    return base;
  }
  const plan = entrancePlan(count, limitShare);
  return {
    ...base,
    measured: {
      ...base.measured,
      frontMs: plan.endMs,
      moveMs: plan.endMs,
      staggerMs: 0,
      ease: plan.ease,
      frontEase: plan.ease,
    },
    projected: {
      ...base.projected,
      frontMs: 0,
      moveMs: 0,
      dissolveMs: 0,
      staggerMs: 0,
      afterMs: 0,
    },
    rule: { ...base.rule, afterMs: 0, durationMs: 0 },
    // The projected marks ride the same clock: they start with the measured
    // ones, not after them.
    unified: true,
  };
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** The entrance at a moment: every part's progress, 0 to 1. */
export interface EntranceFrame {
  /** The stack's growth (radii, strokes, tracks, labels), eased. */
  stack: number;
  /** Each ring's front, eased: its share of the way from 0 to its last value. */
  fronts: number[];
  /** The limit's tick: its turn into place, eased; and its opacity. */
  tick: number;
  tickOpacity: number;
}

/**
 * Whether the entrance is still drawing at a reveal time.
 *
 * @param plan The plan.
 * @param t Ms since the entrance started; `Infinity` once settled.
 * @returns True while frames are drawn.
 */
export const entering = (plan: EntrancePlan, t: number): boolean =>
  Number.isFinite(t) && t < plan.endMs;

/**
 * The entrance at the reveal's time.
 *
 * @param plan The plan.
 * @param t Ms since the entrance started.
 * @returns Every part's progress.
 */
export function entranceAt(plan: EntrancePlan, t: number): EntranceFrame {
  return {
    stack: plan.ease(clamp01(t / Math.max(1, plan.stackMs))),
    fronts: Array.from({ length: plan.count }, (_, i) =>
      plan.ease(
        clamp01(
          (t - plan.frontAfterMs - i * plan.offsetMs) /
            Math.max(1, plan.sweepMs)
        )
      )
    ),
    tick: plan.tickEase(
      clamp01((t - plan.tickStartMs) / Math.max(1, plan.tickMs))
    ),
    tickOpacity: clamp01((t - plan.tickStartMs) / Math.max(1, plan.tickFadeMs)),
  };
}

/** A ring's start scale and stroke share on the stack's growth. */
export function stackGrowth(stack: number): { scale: number; thick: number } {
  const from = RADIAL_GEOMETRY.startScale;
  return { scale: from + (1 - from) * stack, thick: stack };
}
