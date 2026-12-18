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
// or restart; its flat fill follows on the same front. Under the default rule
// every vertex, the first included, starts the family's rise below its own
// place (never past the foot) and rises on the same clock as the front; under
// the `base` and `share` rules a series' first vertex starts at the plot's
// foot, clipped by it, and runs to its place over one rise. The soft edge rides the
// front while the line's end is in view; where a vertex starts low enough to
// be under the foot's clip (a value near the foot, or the `base` rule's start
// at the foot), it rides the line's visible tip instead, where the rising
// line comes up over the foot, so the fade is never laid where it can't be
// seen. Reduced: the plot fades in place (the base's reveal); none: at once.
// Pure: the clock is the base reveal's.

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

/**
 * Where a vertex starts its rise, below its place:
 *   base    at the baseline: each vertex rises out of the plot's foot, the
 *           whole way to its value, so the mask the foot makes is what shows
 *           the rise. No number of its own: the distance is the vertex's own
 *           height, and the clock is the multi-body cap's for every vertex.
 *   fixed   the family's rise (`measured.rise`, a distance token) below its
 *           place.
 *   share   a share of the plot's height below its place (`RISE_SHARE`).
 * A vertex never starts below the foot, and the foot is clipped.
 */
export type RiseFrom = 'base' | 'fixed' | 'share';

/** The rule the plot enters by. */
export const RISE_FROM: RiseFrom = 'fixed';
/** The `share` rule's share of the plot's height. */
const RISE_SHARE = 0.25;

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
  /** Each point's rise, ms; and the family's rise, px: how far below its place a vertex starts under `fixed`, and the width of the first vertex's run from the foot under the other rules. */
  riseMs: number;
  risePx: number;
  /** Where a vertex starts, and the distances the other rules take. */
  riseFrom: RiseFrom;
  fixedPx: number;
  share: number;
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
 * @param riseFrom Where a vertex starts its rise.
 * @returns The plan.
 */
export function entrancePlan(
  count = 1,
  riseFrom: RiseFrom = RISE_FROM
): EntrancePlan {
  const m = resolveChartMotion('full');
  const frontMs = m.measured.frontMs;
  const riseMs = Math.min(frontMs - 1, m.measured.moveMs);
  return {
    frontMs,
    travelMs: Math.max(1, frontMs - riseMs),
    riseMs,
    risePx: m.measured.rise,
    riseFrom,
    fixedPx: m.measured.rise,
    share: RISE_SHARE,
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
 * How far a point at `y` starts below its place, px: by the plan's rule,
 * and never past the foot.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param y The point's place, chart px.
 * @param foot The foot, chart px: the lowest a point is drawn.
 * @returns The distance.
 */
export function startDrop(
  plan: EntrancePlan,
  box: PlotBox,
  y: number,
  foot: number
): number {
  const far = Math.max(0, foot - y);
  switch (plan.riseFrom) {
    case 'fixed':
      return Math.min(far, plan.fixedPx);
    case 'share':
      return Math.min(far, plan.share * box.h);
    default:
      return far;
  }
}

/**
 * How far below its place a point sits, px: its whole drop until the front
 * reaches it, then easing up over the rise.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param state The series' entrance.
 * @param x The point, chart px.
 * @param drop How far below its place the point starts, px (`startDrop`).
 * @returns The drop.
 */
export function liftAt(
  plan: EntrancePlan,
  box: PlotBox,
  state: SeriesEntrance,
  x: number,
  drop: number = plan.risePx
): number {
  return drop * restAt(plan, box, state, x);
}

/**
 * How much a point is held to the plot's foot rather than to its rise: 1 at
 * the plot's left edge, where a series' first vertex is, easing to 0 over
 * one rise, so the line leaves the foot in a short run and not in a spike.
 * Only the rules that start vertices far below their place have it (`base`,
 * `share`): under `fixed` every vertex, the first included, starts the same
 * step below its own place, so there is no run from the foot to ease.
 *
 * @param plan The plan.
 * @param box The plot.
 * @param x The point, chart px.
 * @returns The weight, 0 to 1.
 */
export function leadAt(plan: EntrancePlan, box: PlotBox, x: number): number {
  return plan.risePx > 0 && plan.riseFrom !== 'fixed'
    ? 1 - edgeEase((x - box.x) / plan.risePx)
    : 0;
}

/**
 * A line as it stands in the entrance: a vertex every few px under the
 * front, each dropped by its rise; under the `base` and `share` rules the
 * first vertex, at the plot's left edge, starts at the plot's foot (`below` px
 * beyond the baseline, past the clip) and rises on its own clock, never below
 * that start; under `fixed` it starts as every vertex does.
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
  // Where there is a run from the foot it is on the first vertex's clock, so
  // it only ever settles: a vertex ahead of it never starts a rise the run
  // has left.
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
      (1 - lead) * startDrop(plan, box, y, foot) * restAt(plan, box, state, x);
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

/** A series' soft leading edge in the entrance, chart px. */
export interface SoftEdge {
  /** Where the series is last in view: past it the line is under the foot, or the front has not reached. `-Infinity` before any of it is. */
  tip: number;
  /** Where the edge is clear: the tip while the series is coming up into view; the front once the end of what is drawn is in view. */
  clear: number;
}

/** Where a line is last in view. */
export interface Visible {
  /** The place, chart px. */
  x: number;
  /** Whether the line's drawn end is in view, so its soft edge is on the front. */
  atEnd: boolean;
}

/**
 * Where a risen line is last in view: the right-most place it is above
 * `limit`, on the line between the last vertex above it and the next.
 * A vertex under the foot's clip is not in view, so where a vertex starts
 * low (from the foot, or from a fixed distance clamped at it) the line's end
 * in view can be behind the front.
 *
 * @param points The line as it stands, cut at its front, x ascending.
 * @param limit The lowest y in view, chart px.
 * @returns The place, or null when none of the line is in view.
 */
export function visibleTip(
  points: readonly Px[],
  limit: number
): Visible | null {
  for (let i = points.length - 1; i >= 0; i--) {
    const [x, y] = points[i];
    if (y < limit) {
      if (i === points.length - 1) {
        return { x, atEnd: true };
      }
      // The next vertex is at or under the limit and this one above it, so
      // `y1 - y` is positive.
      const [x1, y1] = points[i + 1];
      return { x: x + ((x1 - x) * (limit - y)) / (y1 - y), atEnd: false };
    }
  }
  return null;
}

/**
 * A series' soft leading edge: clear at its tip, so the line fades out over
 * the soft edge behind the place it comes into view. While the end of what
 * is drawn (the front) is in view the edge is on the front, which runs the
 * soft edge past the series' end so the whole series is whole as it lands.
 * Where the line comes up from under the foot behind the front, the edge is
 * on the tip, and runs on the soft edge past the series' end as the last of
 * it comes into view, never ahead of the front.
 *
 * @param plan The plan.
 * @param seen Where the series is last in view, or null when none of it is.
 * @param end The series' last place, chart px.
 * @param front The series' front, chart px; Infinity once past the plot.
 * @returns The edge.
 */
export function softEdge(
  plan: EntrancePlan,
  seen: Visible | null,
  end: number,
  front: number
): SoftEdge {
  if (seen === null) {
    return { tip: -Infinity, clear: -Infinity };
  }
  if (seen.atEnd) {
    return { tip: front, clear: front };
  }
  const soft = plan.softPx;
  const done =
    soft > 0 ? Math.min(1, Math.max(0, (seen.x - (end - soft)) / soft)) : 0;
  return { tip: seen.x, clear: Math.min(front, seen.x + soft * done) };
}

/**
 * The soft edge's strength at a place, 0 to 1: 0 at and past where it is
 * clear, 1 a soft edge behind that.
 *
 * @param plan The plan.
 * @param edge The series' edge.
 * @param x The place, chart px.
 * @returns The strength.
 */
export const edgeAt = (
  plan: EntrancePlan,
  edge: SoftEdge,
  x: number
): number => (plan.softPx > 0 ? edgeEase((edge.clear - x) / plan.softPx) : 1);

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
  /** How far below its place a dot at `x` sits, px: the line's own rise there, from the `drop` it starts (`startDrop`). */
  lift(x: number, drop?: number): number;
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
 * @param edge The series' soft edge, where its dots come into view: by
 *   default the soft edge is on the front.
 * @returns The cascade, or null at rest or once landed.
 */
export function dotCascade(
  plan: EntrancePlan,
  box: PlotBox,
  t: number | null,
  place: number,
  edge?: SoftEdge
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
  const behind = edge
    ? edge.clear - plan.softPx
    : Number.isFinite(front)
      ? front - plan.softPx
      : Infinity;
  const risen =
    plan.risePx > 0 && te <= plan.riseMs
      ? -Infinity
      : frontAt(plan, box, te - plan.riseMs);
  return {
    front,
    settled: Math.min(behind, risen),
    pop: (x) => (edge ? edgeAt(plan, edge, x) : softAt(plan, front, x)),
    lift: (x, drop) => liftAt(plan, box, state, x, drop),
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
