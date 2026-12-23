/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The reveal: how a chart's marks arrive, and how they answer a data change.
//
//   entrance   once per chart, in three phases on the chart reveal tokens:
//              the measured marks on one front, left to right, each making
//              one move when the front reaches it; the now rule once they
//              have landed; the projected marks on a second front, each
//              dissolving in through its fill. The measured front is the
//              family's (its design's `motion.measured.front`, slow-03). A
//              chart whose projected marks continue the measured ones can ask
//              for one front instead (`unified`): both phases start together
//              and the rule drops in where the front crosses between them
//   data       a data change never replays the entrance: marks that stay
//              travel from where they are, new ones enter and old ones leave
//              on the same clock, which follows the farthest travel and is
//              capped at the seam's multi-body cap when more than one mark
//              moves
//   reduced    nothing moves: the plot fades in place on the family's one
//              reduced fade, and a data change cross-fades the old picture
//              over the new
//   none       everything lands at once
//
// The clocks are the motion seam's: the front's schedule and the frame loop
// come from its chart entry, the durations and curves from its tokens; the
// measured front and the reduced fade are the family's (`resolveChartMotion`). A mark the chart library animates reads its delay from this
// clock (`enter`), and a fill reads its progress (`dissolve`), so the two
// can't drift.

import {
  chartRevealTokens,
  clamp01,
  durationStepForDistance,
  motionTokens,
  MULTI_BODY_CAP,
  type DurationToken,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import {
  createFrameDriver,
  linear,
  revealSchedule,
  type FrameDriver,
} from '@carbon-labs/v12-motion/charts';
import { CHART_DESIGN } from '../design';
import { chartCurve, resolveChartMotion, type ChartEaseFn } from '../motion';
import type { ChartBasis } from '../types';
import type { PlotChart } from './runtime';

/* ── timing ───────────────────────────────────────────────────────────── */

/** One phase of the entrance. */
export interface RevealPhaseTiming {
  /** The window the phase's marks depart and land in. */
  frontMs: number;
  /** Each mark's own move. */
  moveMs: number;
  /** Between one group and the next. */
  staggerMs: number;
  /** Each mark's move. */
  ease: ChartEaseFn;
  /** How the departures are spaced, when it differs from the move. */
  frontEase?: ChartEaseFn;
}

/** The entrance's clocks at one motion level. */
export interface RevealTiming {
  level: MotionLevel;
  /** The fade that stands in for every move at the reduced level; 0 at `none`. */
  fade: { durationMs: number; ease: ChartEaseFn };
  measured: RevealPhaseTiming;
  projected: RevealPhaseTiming & {
    /** After the measured marks land. */
    afterMs: number;
    /** Each projected mark's dissolve through its fill. */
    dissolveMs: number;
  };
  rule: { afterMs: number; durationMs: number; ease: ChartEaseFn };
  /**
   * The projected marks ride the measured marks' front instead of following
   * it: both start from 0 (the layout puts them on one front, `revealLayout`
   * with `whole`), and the rule starts where the front crosses from the
   * measured marks to the projected ones. `projected.afterMs` is then from
   * the start, not from the measured marks' landing. Default: three phases.
   */
  unified?: boolean;
}

/**
 * A duration token's time, read when asked for so a retimed token is
 * followed.
 *
 * @param token The token.
 * @returns Its time.
 */
const timeOf = (token: DurationToken): number => motionTokens.duration[token];

/**
 * The entrance's clocks at a motion level, from the chart reveal tokens and
 * the family's measured front. At the reduced level the only clock left is
 * the family's reduced fade; at `none` there is none.
 *
 * @param level The level.
 * @returns The clocks.
 */
export function revealTiming(level: MotionLevel = 'full'): RevealTiming {
  const t = chartRevealTokens;
  const gap = timeOf(t.phaseGap.duration);
  const move = chartCurve(t.move.easing).ease;
  return {
    level,
    fade: {
      durationMs:
        level === 'full' ? 0 : resolveChartMotion(level).fade.durationMs,
      ease: linear,
    },
    measured: {
      frontMs: timeOf(CHART_DESIGN.motion.measured.front),
      moveMs: timeOf(t.move.duration),
      staggerMs: gap,
      ease: move,
      frontEase: chartCurve(t.front.easing).ease,
    },
    projected: {
      frontMs: timeOf(t.projectedFront.duration),
      moveMs: timeOf(t.move.duration),
      staggerMs: 0,
      ease: chartCurve(t.dissolve.easing).ease,
      frontEase: chartCurve(t.projectedFront.easing).ease,
      afterMs: gap,
      dissolveMs: timeOf(t.dissolve.duration),
    },
    rule: {
      afterMs: 0,
      durationMs: timeOf(t.rule.duration),
      ease: chartCurve(t.rule.easing).ease,
    },
  };
}

/* ── layout ───────────────────────────────────────────────────────────── */

/**
 * One mark in the entrance: a key that survives a data change, where it
 * sits across its phase (0 at the phase's first edge, 1 at its last) and the
 * group it belongs to (a series; each starts a stagger after the one
 * before). Marks that share a position depart together.
 */
export interface RevealSlot {
  key: string;
  u: number;
  group?: number;
}

/** The marks of each phase. */
export type RevealLayout = Record<ChartBasis, readonly RevealSlot[]>;

/**
 * Slots from positions in px (or any one unit): `u` runs from the first
 * position to the last.
 *
 * @param items Each mark's key and position.
 * @returns The slots.
 */
export function revealSlots(
  items: ReadonlyArray<{ key: string; x: number; group?: number }>
): RevealSlot[] {
  if (!items.length) {
    return [];
  }
  const lo = Math.min(...items.map((m) => m.x));
  const span = Math.max(...items.map((m) => m.x)) - lo;
  return items.map((m) => ({
    key: m.key,
    u: span > 0 ? (m.x - lo) / span : 0,
    group: m.group,
  }));
}

const layoutKey = (layout: RevealLayout): string =>
  (['measured', 'projected'] as const)
    .map((phase) =>
      layout[phase]
        .map((s) => `${s.key}@${s.u.toFixed(4)}/${s.group ?? 0}`)
        .join(',')
    )
    .join('|');

/* ── the plan ─────────────────────────────────────────────────────────── */

/** When each part of the entrance starts, ms from its start. */
export interface RevealPlan {
  measured: ReadonlyMap<string, number>;
  projected: ReadonlyMap<string, number>;
  rule: number;
  /** When the last part lands. */
  end: number;
}

/**
 * One phase's departures: the front's curve spreads them so the last mark
 * lands when the front ends, each group a stagger after the one before.
 *
 * @param slots The phase's marks.
 * @param timing The phase's clocks.
 * @param base When the phase starts.
 * @returns Each mark's start.
 */
function phaseStarts(
  slots: readonly RevealSlot[],
  timing: RevealPhaseTiming,
  base: number
): Map<string, number> {
  const schedule = revealSchedule({
    frontDuration: Math.max(0, timing.frontMs - timing.moveMs),
    moveDuration: Math.max(1, timing.moveMs),
    frontEasing: timing.frontEase ?? timing.ease,
    moveEasing: timing.ease,
  });
  return new Map(
    slots.map((s) => [
      s.key,
      base + schedule.startAt(s.u) + (s.group ?? 0) * timing.staggerMs,
    ])
  );
}

/**
 * When the front crosses from the last measured mark to the first projected
 * one: half way between their departures. With no projected marks, when the
 * measured marks have landed.
 *
 * @param measured The measured marks' starts.
 * @param projected The projected marks' starts.
 * @param landed When the measured marks have landed.
 * @returns The time.
 */
function splitStart(
  measured: ReadonlyMap<string, number>,
  projected: ReadonlyMap<string, number>,
  landed: number
): number {
  if (!measured.size || !projected.size) {
    return landed;
  }
  const last = Math.max(...measured.values());
  const first = Math.min(...projected.values());
  return Math.max(0, (last + first) / 2);
}

// @carbon-explore chart-reveal — A chart arrives once, in three phases: the measured marks on one front from left to right, the now rule, then the projected marks dissolving in. A data change moves marks from where they are and never replays it. TBD
/**
 * The entrance, planned: measured marks, then the rule, then the projected
 * marks. Off the full level every part starts at once and the plan ends
 * with the fade.
 *
 * @param timing The clocks.
 * @param layout The marks.
 * @returns The starts.
 */
export function planReveal(
  timing: RevealTiming,
  layout: RevealLayout
): RevealPlan {
  if (timing.level !== 'full') {
    const atOnce = (slots: readonly RevealSlot[]) =>
      new Map(slots.map((s) => [s.key, 0]));
    return {
      measured: atOnce(layout.measured),
      projected: atOnce(layout.projected),
      rule: 0,
      end: timing.fade.durationMs,
    };
  }
  const measured = phaseStarts(layout.measured, timing.measured, 0);
  let landed = 0;
  for (const start of measured.values()) {
    landed = Math.max(landed, start + timing.measured.moveMs);
  }
  const projected = phaseStarts(
    layout.projected,
    timing.projected,
    (timing.unified ? 0 : landed) + timing.projected.afterMs
  );
  const rule = timing.unified
    ? splitStart(measured, projected, landed) + timing.rule.afterMs
    : landed + timing.rule.afterMs;
  const mark = Math.max(timing.projected.moveMs, timing.projected.dissolveMs);
  let end = Math.max(landed, rule + timing.rule.durationMs);
  for (const start of projected.values()) {
    end = Math.max(end, start + mark);
  }
  return { measured, projected, rule, end };
}

/* ── a data change ────────────────────────────────────────────────────── */

/** The one clock of a data change. */
export interface TravelClock {
  durationMs: number;
  /** The change's one easing: marks that stay, enter or leave all use it. */
  ease: ChartEaseFn;
  /** The same easing, for a mark that enters with the change. */
  enterEase: ChartEaseFn;
}

/**
 * A data change's clock: the step of the farthest travel, capped when more
 * than one mark travels, so one command lands on one mark's clock. Off the
 * full level nothing travels.
 *
 * @param travels How far each mark's leading edge moves, px.
 * @param level The motion level.
 * @returns The clock.
 */
export function travelClock(
  travels: readonly number[],
  level: MotionLevel = 'full'
): TravelClock {
  if (level !== 'full') {
    return { durationMs: 0, ease: linear, enterEase: linear };
  }
  const moving = travels.map(Math.abs).filter((px) => px > 0);
  const step = timeOf(durationStepForDistance(Math.max(0, ...moving)));
  const ease = chartCurve(chartRevealTokens.move.easing).ease;
  return {
    durationMs:
      moving.length > 1 ? Math.min(step, timeOf(MULTI_BODY_CAP)) : step,
    ease,
    enterEase: ease,
  };
}

/* ── the controller ───────────────────────────────────────────────────── */

/** An animation's clock, as the chart library takes it. */
export interface RevealClock {
  duration: number;
  delay: number;
  easing: ChartEaseFn;
}

/** A mark's start and clock when it entered with a data change. */
interface Born {
  start: number;
  durationMs: number;
  ease: ChartEaseFn;
}

export interface RevealOptions {
  /** Every driven frame, and after each play, settle and update: redraw the fill here. */
  onFrame?: () => void;
}

/** A chart's reveal. */
export interface Reveal {
  /** Ms since the entrance started; 0 before it; `Infinity` once settled. */
  readonly t: number;
  readonly running: boolean;
  readonly level: MotionLevel;
  readonly timing: RevealTiming;
  /** When the last part lands. */
  readonly end: number;
  /** How many times the entrance has played. */
  readonly plays: number;
  /** A mark's move, eased 0 to 1. A key the reveal doesn't know is 1. */
  progress(basis: ChartBasis, key: string): number;
  /** A projected mark's dissolve, eased 0 to 1: its fill's reveal. */
  dissolve(key: string): number;
  /** The now rule's draw, eased 0 to 1. */
  rule(): number;
  /**
   * The clock a mark's own entrance takes, for the chart library: its move
   * or its dissolve, delayed to its place on the front. Read when the chart
   * renders, so a mark added later waits only for its own slot. Off the full
   * level, no time at all.
   */
  enter(
    basis: ChartBasis,
    key: string,
    what?: 'move' | 'dissolve'
  ): RevealClock;
  /** The now rule's clock. */
  ruleEnter(): RevealClock;
  /** A staying mark's move on the last data change. */
  travel(): RevealClock;
  /** Plans again and starts from 0. Reduced: the plot fades in; none: at once. */
  play(): void;
  /** Jumps to the end. */
  settle(): void;
  /**
   * New marks or places, the clock kept: a mark already planned keeps its
   * start, a new one enters on `clock` (while the entrance runs, in its own
   * slot), a missing one is dropped. Never restarts the entrance.
   */
  update(layout: RevealLayout, clock?: TravelClock): void;
  /** New clocks, used from the next play; the level applies at once. */
  setTiming(timing: RevealTiming): void;
  /** Call right before new data lands. Reduced: the old picture fades out over the new. */
  beforeUpdate(): void;
  attach(chart: PlotChart | null): void;
  /** Stops and detaches. A later attach brings it back. */
  dispose(): void;
}

/**
 * Fades an element in or out in place.
 *
 * @param el The element.
 * @param to The opacity it ends at; it starts at the other end.
 * @param durationMs The fade's time.
 * @returns The animation, or null where the platform has none.
 */
function fade(
  el: HTMLElement,
  to: 0 | 1,
  durationMs: number
): Animation | null {
  if (durationMs <= 0 || typeof el.animate !== 'function') {
    return null;
  }
  return el.animate([{ opacity: 1 - to }, { opacity: to }], {
    duration: durationMs,
    easing: 'linear',
    fill: to ? 'none' : 'forwards',
  });
}

/**
 * A reveal for one chart.
 *
 * @param timing The clocks.
 * @param layout The marks.
 * @param options What to call on each frame.
 * @returns The reveal.
 */
export function createReveal(
  timing: RevealTiming,
  layout: RevealLayout,
  options: RevealOptions = {}
): Reveal {
  let current = timing;
  let marks = layout;
  let starts: Record<ChartBasis, Map<string, number>> = {
    measured: new Map(),
    projected: new Map(),
  };
  let ruleStart = 0;
  let end = 0;
  let t = 0;
  let plays = 0;
  let running = false;
  let chart: PlotChart | null = null;
  let driver: FrameDriver | null = null;
  let travel: TravelClock = travelClock([], 'none');
  const born = new Map<string, Born>();

  const still = () => current.level !== 'full' || !Number.isFinite(t);

  const plan = () => {
    const next = planReveal(current, marks);
    starts = {
      measured: new Map(next.measured),
      projected: new Map(next.projected),
    };
    ruleStart = next.rule;
    end = next.end;
    born.clear();
  };
  plan();

  const open = (
    start: number | undefined,
    durationMs: number,
    ease: ChartEaseFn
  ): number =>
    still() || start === undefined
      ? 1
      : ease(clamp01((t - start) / Math.max(1, durationMs)));

  const stop = () => {
    driver?.stop();
    driver = null;
    running = false;
  };

  const run = () => {
    stop();
    if (!chart || chart.isDisposed() || still() || t >= end) {
      return;
    }
    const from = t;
    driver = createFrameDriver(chart, (elapsed) => {
      t = from + elapsed;
      if (t >= end) {
        t = Infinity;
        stop();
      }
      options.onFrame?.();
    });
    running = true;
    driver.start();
  };

  const reveal: Reveal = {
    get t() {
      return t;
    },
    get running() {
      return running;
    },
    get level() {
      return current.level;
    },
    get timing() {
      return current;
    },
    get end() {
      return end;
    },
    get plays() {
      return plays;
    },
    progress(basis, key) {
      const late = born.get(key);
      return late
        ? open(late.start, late.durationMs, late.ease)
        : open(
            starts[basis].get(key),
            current[basis].moveMs,
            current[basis].ease
          );
    },
    dissolve(key) {
      const late = born.get(key);
      return late
        ? open(late.start, late.durationMs, late.ease)
        : open(
            starts.projected.get(key),
            current.projected.dissolveMs,
            current.projected.ease
          );
    },
    rule: () => open(ruleStart, current.rule.durationMs, current.rule.ease),
    enter(basis, key, what = 'move') {
      const phase = current[basis];
      if (current.level !== 'full') {
        return { duration: 0, delay: 0, easing: phase.ease };
      }
      const late = born.get(key);
      if (late) {
        return {
          duration: late.durationMs,
          delay: Number.isFinite(t) ? Math.max(0, late.start - t) : 0,
          easing: late.ease,
        };
      }
      const start = starts[basis].get(key);
      return {
        duration:
          what === 'dissolve' ? current.projected.dissolveMs : phase.moveMs,
        delay:
          start === undefined || !Number.isFinite(t)
            ? 0
            : Math.max(0, start - t),
        easing: phase.ease,
      };
    },
    ruleEnter: () => ({
      duration: current.level === 'full' ? current.rule.durationMs : 0,
      delay: still() ? 0 : Math.max(0, ruleStart - t),
      easing: current.rule.ease,
    }),
    travel: () => ({
      duration: current.level === 'full' ? travel.durationMs : 0,
      delay: 0,
      easing: travel.ease,
    }),
    play() {
      stop();
      plan();
      plays += 1;
      if (current.level !== 'full') {
        t = Infinity;
        if (chart && !chart.isDisposed()) {
          fade(chart.getDom(), 1, current.fade.durationMs);
        }
        options.onFrame?.();
        return;
      }
      t = 0;
      options.onFrame?.();
      run();
    },
    settle() {
      stop();
      t = Infinity;
      options.onFrame?.();
    },
    update(next, clock) {
      if (clock) {
        travel = clock;
      }
      if (layoutKey(next) === layoutKey(marks)) {
        return;
      }
      marks = next;
      const fresh = planReveal(current, next);
      if (current.level !== 'full') {
        starts = {
          measured: new Map(fresh.measured),
          projected: new Map(fresh.projected),
        };
        born.clear();
        options.onFrame?.();
        return;
      }
      const settled = !Number.isFinite(t);
      const now = settled ? end : t;
      let last = settled ? now : end;
      for (const key of [...born.keys()]) {
        if (!fresh.measured.has(key) && !fresh.projected.has(key)) {
          born.delete(key);
        }
      }
      for (const basis of ['measured', 'projected'] as const) {
        const kept = new Map<string, number>();
        for (const [key, planned] of fresh[basis]) {
          const old = starts[basis].get(key);
          if (old !== undefined) {
            kept.set(key, old);
          } else if (settled && clock) {
            // The entrance is over: the mark enters with the change.
            kept.set(key, now);
            born.set(key, {
              start: now,
              durationMs: clock.durationMs,
              ease: clock.enterEase,
            });
            last = Math.max(last, now + clock.durationMs);
          } else {
            // Mid-entrance: its own slot, no earlier than now.
            const start = Math.max(now, planned);
            kept.set(key, start);
            last = Math.max(
              last,
              start +
                (basis === 'projected'
                  ? Math.max(
                      current.projected.moveMs,
                      current.projected.dissolveMs
                    )
                  : current.measured.moveMs)
            );
          }
        }
        starts[basis] = kept;
      }
      end = last;
      if (settled && last > now) {
        // Take the clock up where it stopped, so the new marks run.
        t = now;
      }
      options.onFrame?.();
      run();
    },
    setTiming(next) {
      current = next;
      if (next.level !== 'full' && running) {
        stop();
        t = Infinity;
        options.onFrame?.();
      }
    },
    beforeUpdate() {
      const ms = current.fade.durationMs;
      if (
        current.level !== 'reduced' ||
        !chart ||
        chart.isDisposed() ||
        ms <= 0
      ) {
        return;
      }
      let snapshot: HTMLCanvasElement;
      try {
        snapshot = chart.renderToCanvas({
          pixelRatio: chart.getDevicePixelRatio(),
        });
      } catch {
        return;
      }
      const s = snapshot.style;
      s.position = 'absolute';
      s.inset = '0';
      s.inlineSize = `${chart.getWidth()}px`;
      s.blockSize = `${chart.getHeight()}px`;
      s.pointerEvents = 'none';
      chart.getDom().appendChild(snapshot);
      const gone = () => snapshot.remove();
      const fading = fade(snapshot, 0, ms);
      if (fading) {
        fading.finished.then(gone, gone);
      } else {
        gone();
      }
    },
    attach(next) {
      if (chart === next) {
        return;
      }
      stop();
      chart = next;
    },
    dispose() {
      stop();
      chart = null;
    },
  };
  return reveal;
}

/* ── the chart library's side ─────────────────────────────────────────── */

/**
 * Where a mark's entrance starts from, for a custom series' `enterFrom`:
 * the state the chart library animates from to the mark's own. Off the full
 * level the entrance takes no time, so none of them moves.
 */
export const enterFrom = {
  /** A rect growing from its bottom edge. */
  rectFromBottom: (r: { y: number; height: number }) => ({
    shape: { y: r.y + r.height, height: 0 },
  }),
  /** A rect opening from its middle. */
  rectFromMiddle: (r: { y: number; height: number }) => ({
    shape: { y: r.y + r.height / 2, height: 0 },
  }),
  /** A circle growing from nothing. */
  circleFromZero: () => ({ shape: { r: 0 } }),
  /** A sector sweeping from its start angle. */
  sweepFrom: (startAngle: number) => ({ shape: { endAngle: startAngle } }),
  /** A fade, for a projected mark's outline as its fill dissolves in. */
  fade: () => ({ style: { opacity: 0 } }),
} as const;

/**
 * Replays a chart's entrance: the reveal from 0, then the chart cleared and
 * its option set again, the only way the chart library runs an entrance
 * twice. For a story's control; a data change never calls it.
 *
 * @param chart The chart.
 * @param reveal Its reveal.
 * @param option The option to set.
 */
export function replayReveal(
  chart: PlotChart,
  reveal: Reveal,
  option: Parameters<PlotChart['setOption']>[0]
): void {
  if (chart.isDisposed()) {
    return;
  }
  reveal.play();
  chart.clear();
  chart.setOption(option, { notMerge: true });
}
