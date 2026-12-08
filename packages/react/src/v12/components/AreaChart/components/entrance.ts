/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The area chart's entrance. Each series is one front on one eased clock
// (the family's measured front), from the plot's left edge through now into
// the projection, with no pause at now; the next series follows a stagger
// later. The stagger compresses as series are added, so the whole entrance
// stays near one front and a window of stagger however many are drawn, and
// the largest area leads, so the background anchors first. Behind the front
// each point rises from a little below its place as the front reaches it,
// under a soft leading edge on the line and the wash, so the last rise
// lands as the clock ends. The rule draws down as the first front crosses
// now. The projected line is the measured line's continuation: it comes in on
// the same front through now, a dot at a time (the dotted line's own marks),
// each dot under the same soft edge the solid line fades under and rising from
// the same drop at its place, so the front passes the join with no pause, gap
// or restart; its flat fill follows on the same front. A series' first vertex
// starts below the plot's foot, clipped by it, and rises on the same clock as
// the front, over a run of one rise. Reduced: the plot fades in place (the
// base's reveal); none: at once. Pure: the clock is the base reveal's.

import {
  motionTokens,
  type DurationToken,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import {
  CHART_DESIGN,
  chartCurve,
  resolveChartMotion,
  type ChartEaseFn,
} from '@carbon-labs/react-charts';
import {
  revealTiming,
  type RevealTiming,
} from '@carbon-labs/react-charts/plot';
import { densify, edgeEase, invertEase, type Px } from './geometry';

/** The most stagger between one series and the next. */
const STAGGER_STEP: DurationToken = 'fast-02';
/** The window the staggers of all the series share: the whole run of them is held to it. */
const STAGGER_WINDOW: DurationToken = 'slow-01';

/**
 * A duration token's time, read when asked for so a retimed token is
 * followed.
 *
 * @param token The token.
 * @returns Its time.
 */
const timeOf = (token: DurationToken): number => motionTokens.duration[token];

/**
 * Between one series and the next, ms, with `count` series drawn: a step
 * each, held so that the last series starts within a window of the first.
 *
 * @param count How many series are drawn.
 * @returns The stagger; none with fewer than two.
 */
export function staggerFor(count: number): number {
  if (count < 2) {
    return 0;
  }
  return Math.min(timeOf(STAGGER_STEP), timeOf(STAGGER_WINDOW) / (count - 1));
}

/** The entrance's clocks and distances at the full level. */
export interface EntrancePlan {
  /** One front's clock, ms: the front's travel and the last point's rise. */
  frontMs: number;
  /** The front's travel, ms. */
  travelMs: number;
  /** Each point's rise, ms, and how far below its place it starts, px. */
  riseMs: number;
  risePx: number;
  /** The soft leading edge, px. */
  softPx: number;
  /** Between one series and the next, ms: set by how many are drawn. */
  staggerMs: number;
  /** How many series are drawn. */
  count: number;
  ease: ChartEaseFn;
  /** The rule's draw. */
  ruleMs: number;
  ruleEase: ChartEaseFn;
}

/**
 * The entrance's clocks, from the family's measured front.
 *
 * @param count How many series are drawn: the stagger between them follows.
 * @returns The plan.
 */
export function entrancePlan(count = 1): EntrancePlan {
  const m = resolveChartMotion('full');
  const frontMs = m.measured.frontMs;
  const riseMs = Math.min(frontMs - 1, m.measured.moveMs);
  return {
    frontMs,
    travelMs: Math.max(1, frontMs - riseMs),
    riseMs,
    risePx: m.measured.rise,
    softPx: m.measured.soften,
    staggerMs: staggerFor(count),
    count,
    ease: m.measured.ease,
    ruleMs: m.nowRule.durationMs,
    ruleEase: chartCurve(CHART_DESIGN.motion.nowRule.easing).ease,
  };
}

/** When the last series lands, ms: its place after the first and the front. */
export const entranceEnd = (plan: EntrancePlan): number =>
  Math.max(0, plan.count - 1) * plan.staggerMs + plan.frontMs;

/**
 * The reveal's clocks for the area chart: at the full level, one measured
 * mark per series on the whole front, the stagger compressed to the number
 * drawn; the projected marks land with them (the dots and the fill ride
 * each series' own front, so they have no clock of their own); the reveal
 * runs until the last series lands. Off the full level, the base's.
 *
 * @param level The motion level.
 * @param count How many series are drawn.
 * @returns The clocks.
 */
export function areaTiming(level: MotionLevel, count = 1): RevealTiming {
  const base = revealTiming(level);
  if (level !== 'full') {
    return base;
  }
  const plan = entrancePlan(count);
  return {
    ...base,
    measured: {
      ...base.measured,
      frontMs: plan.frontMs,
      moveMs: plan.frontMs,
      staggerMs: plan.staggerMs,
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
  };
}

/** Where the plot is, chart px. */
export interface PlotBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One series' entrance at a moment. */
export interface SeriesEntrance {
  /** Its own clock, ms; Infinity once landed. */
  te: number;
  /** Its front, chart px; Infinity once past the plot. */
  front: number;
  /** Whether its points are still rising. */
  rising: boolean;
}

/** The front's run, px: the plot and the soft edge, so the faded tip leaves the right edge. */
export const runOf = (plan: EntrancePlan, box: PlotBox) => box.w + plan.softPx;

/**
 * A series' entrance at the reveal's time.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param t The reveal's time, ms; Infinity once settled.
 * @param group The series' place in the order.
 * @returns Its clock and front.
 */
export function seriesEntrance(
  plan: EntrancePlan,
  box: PlotBox,
  t: number,
  group: number
): SeriesEntrance {
  if (!Number.isFinite(t)) {
    return { te: Infinity, front: Infinity, rising: false };
  }
  const te = t - group * plan.staggerMs;
  const front =
    te >= plan.travelMs
      ? Infinity
      : box.x + plan.ease(Math.max(0, te) / plan.travelMs) * runOf(plan, box);
  return { te, front, rising: plan.risePx > 0 && te < plan.frontMs };
}

/**
 * When a front reaches a point, ms on its own clock.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param x The point, chart px.
 * @returns The time.
 */
export function reachMs(plan: EntrancePlan, box: PlotBox, x: number): number {
  return plan.travelMs * invertEase(plan.ease, (x - box.x) / runOf(plan, box));
}

/**
 * How much of its drop a point has left, 0 to 1: all of it until the front
 * reaches the point, then easing off over the rise.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param state The series' entrance.
 * @param x The point, chart px.
 * @returns The share left.
 */
export function restAt(
  plan: EntrancePlan,
  box: PlotBox,
  state: SeriesEntrance,
  x: number
): number {
  if (!state.rising) {
    return 0;
  }
  const k = (state.te - reachMs(plan, box, x)) / Math.max(1, plan.riseMs);
  return 1 - plan.ease(Math.min(1, Math.max(0, k)));
}

/**
 * How far below its place a point sits, px: its whole rise until the front
 * reaches it, then easing up over the rise.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param state The series' entrance.
 * @param x The point, chart px.
 * @returns The drop.
 */
export function liftAt(
  plan: EntrancePlan,
  box: PlotBox,
  state: SeriesEntrance,
  x: number
): number {
  return plan.risePx * restAt(plan, box, state, x);
}

/**
 * How much a point is held to the plot's foot rather than to its rise: 1 at
 * the plot's left edge, where a series' first vertex is, easing to 0 over
 * one rise, so the line leaves the foot in a short run and not in a spike.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param x The point, chart px.
 * @returns The weight, 0 to 1.
 */
export function leadAt(plan: EntrancePlan, box: PlotBox, x: number): number {
  return plan.risePx > 0 ? 1 - edgeEase((x - box.x) / plan.risePx) : 0;
}

/**
 * A line as it stands in the entrance: a vertex every few px under the
 * front, each dropped by its rise; the first vertex, at the plot's left
 * edge, starts at the plot's foot (`below` px beyond the baseline, past the
 * clip) and rises on its own clock, never below that start.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param state The series' entrance.
 * @param line The line at rest.
 * @param baseY The baseline.
 * @param below How far beyond the baseline the foot is, px.
 * @returns The line.
 */
export function risenLine(
  plan: EntrancePlan,
  box: PlotBox,
  state: SeriesEntrance,
  line: readonly Px[],
  baseY: number,
  below = 0
): Px[] {
  if (!state.rising || line.length < 2) {
    return [...line];
  }
  const reach = Math.min(state.front, box.x + box.w + plan.softPx);
  const foot = baseY + below;
  // The run from the foot is on the first vertex's clock, so it only ever
  // settles: a vertex ahead of it never starts a rise the run has left.
  const first = restAt(plan, box, state, box.x);
  return densify(line, box.x, reach, RISE_STEP).map(([x, y]): Px => {
    // At the left edge the drop is the first vertex's: the whole way from
    // the foot, on its clock. It gives way to each vertex's own rise over one
    // rise's width, so while the first is further down than one rise, the
    // vertices beside it are no further down than it is (no notch at the
    // edge).
    const lead = leadAt(plan, box, x);
    const drop =
      lead * first * Math.max(0, foot - y) +
      (1 - lead) * plan.risePx * restAt(plan, box, state, x);
    return [x, Math.min(foot, y + drop)];
  });
}

/** The most px between vertices under a rise. */
const RISE_STEP = 3;

/**
 * The soft edge's strength at a point behind a front.
 *
 * @param plan The plan.
 * @param front The front, chart px.
 * @param x The point.
 * @returns The strength, 0 to 1.
 */
export function softAt(plan: EntrancePlan, front: number, x: number): number {
  return plan.softPx > 0 && Number.isFinite(front)
    ? edgeEase((front - x) / plan.softPx)
    : 1;
}

/**
 * The rule's draw, 0 to 1: it starts as the first front crosses now.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param t The reveal's time; Infinity once settled.
 * @param xNow Now, chart px.
 * @returns The draw.
 */
export function ruleDraw(
  plan: EntrancePlan,
  box: PlotBox,
  t: number,
  xNow: number
): number {
  if (!Number.isFinite(t)) {
    return 1;
  }
  const start = reachMs(plan, box, xNow);
  return plan.ruleEase(
    Math.min(1, Math.max(0, (t - start) / Math.max(1, plan.ruleMs)))
  );
}

/** Where a front is on its own clock, chart px: the left edge before it starts, `Infinity` once past the plot. */
function frontAt(plan: EntrancePlan, box: PlotBox, te: number): number {
  return te >= plan.travelMs
    ? Infinity
    : box.x + plan.ease(Math.max(0, te) / plan.travelMs) * runOf(plan, box);
}

/** A series' projected dots and fill in the entrance at a moment. */
export interface DotCascade {
  /** The front, chart px: the dots after it are not in yet. */
  front: number;
  /** The dots at or behind this are in whole and at rest, chart px (none before the first is). */
  settled: number;
  /** A dot's strength at a place, 0 to 1: 0 ahead of the front, easing in behind it as the line's soft edge does, 1 a soft edge behind. */
  pop(x: number): number;
  /** How far below its place a dot at `x` sits, px: the line's own rise there. */
  lift(x: number): number;
}

/**
 * A series' projected dots in the entrance: the measured line's continuation
 * on its own front, a dot at a time from now to the right edge. Each dot is
 * under the soft edge the solid line fades under (`softAt`) and sits the
 * drop the line has at that place (`liftAt`), so the front passes now with
 * no pause: the strength and the height are one function of the place on
 * both sides of it. It is over when the front has left the plot and the
 * last rise has landed, which is as its clock ends. The fill rides the
 * line's own front and rise, so it is never ahead of the dots.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param t The reveal's time, or null at rest.
 * @param place The series' place in the order.
 * @returns The cascade, or null at rest or once landed.
 */
export function dotCascade(
  plan: EntrancePlan,
  box: PlotBox,
  t: number | null,
  place: number
): DotCascade | null {
  if (t == null || !Number.isFinite(t)) {
    return null;
  }
  const te = t - place * plan.staggerMs;
  if (te >= plan.frontMs) {
    return null;
  }
  const state = seriesEntrance(plan, box, t, place);
  const front = frontAt(plan, box, te);
  // Whole under the soft edge, and risen: both have to be behind it.
  const behind = Number.isFinite(front) ? front - plan.softPx : Infinity;
  const risen =
    plan.risePx > 0 && te <= plan.riseMs
      ? -Infinity
      : frontAt(plan, box, te - plan.riseMs);
  return {
    front,
    settled: Math.min(behind, risen),
    pop: (x) => softAt(plan, front, x),
    lift: (x) => liftAt(plan, box, state, x),
  };
}

/**
 * The dots of a dotted line: one every `pitch` px along it, from its start,
 * where a line dashed `[0, pitch]` with round caps puts them.
 *
 * @param line The line, chart px.
 * @param pitch The distance between dots, center to center.
 * @returns The dots' centers.
 */
export function dotsAlong(line: readonly Px[], pitch: number): Px[] {
  const dots: Px[] = [];
  if (!line.length || !(pitch > 0)) {
    return dots;
  }
  dots.push([line[0][0], line[0][1]]);
  let next = pitch;
  let walked = 0;
  for (let i = 1; i < line.length; i++) {
    const [x0, y0] = line[i - 1];
    const [x1, y1] = line[i];
    const length = Math.hypot(x1 - x0, y1 - y0);
    while (length > 0 && walked + length >= next) {
      const k = (next - walked) / length;
      dots.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k]);
      next += pitch;
    }
    walked += length;
  }
  return dots;
}

/** A series rising behind its front this frame. */
export interface Rise {
  /** Its front, chart px; Infinity once past the plot. */
  front: number;
  /** A line of the series as it stands now; `below` is how far past the baseline the foot is. */
  line(rest: readonly Px[], baseY: number, below?: number): Px[];
}

/**
 * A series' rise at the reveal's time, or null once it has landed (or at
 * rest).
 *
 * @param plan The plan.
 * @param box The plot.
 * @param t The reveal's time, or null at rest.
 * @param group The series' place in the order.
 * @returns The rise.
 */
export function riseAt(
  plan: EntrancePlan,
  box: PlotBox,
  t: number | null,
  group: number
): Rise | null {
  if (t == null) {
    return null;
  }
  const state = seriesEntrance(plan, box, t, group);
  if (!state.rising && !Number.isFinite(state.front)) {
    return null;
  }
  return {
    front: state.front,
    line: (rest, baseY, below = 0) =>
      risenLine(plan, box, state, rest, baseY, below),
  };
}
