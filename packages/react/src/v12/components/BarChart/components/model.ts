/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart's data as marks: which slot each value sits in, what it
// spans on the value axis, whether it is measured or projected, where the
// rule between them goes, and which marks turned from projected to measured
// since the data before. Pure, so the plot and the tests read the same.

import {
  MAX_SERIES,
  OTHER_WORD,
  groupOverflowSeries,
  type ChartPoint,
  type ChartReference,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import type { PlotMark } from '@carbon-labs/react-charts/plot';
import type {
  BarChartData,
  BarLayout,
  BarOrientation,
  BarProjection,
} from './types';

/** How a mark is drawn. */
export type BarShape =
  /** A bar from the baseline to its value. */
  | 'bar'
  /** A short pill at its value. */
  | 'pill'
  /** A projected value's likely range. */
  | 'range';

/** One mark. */
export interface BarMark {
  /** Stays the same across a data change: the series and the x. */
  key: string;
  slot: number;
  series: number;
  seriesId: string;
  point: ChartPoint;
  /** What this bar adds to its stack: the point's value, or one sign of Other's. */
  value: number;
  /** The second bar of one point, under the baseline: the first says it. */
  twin: boolean;
  projected: boolean;
  shape: BarShape;
  /** Its span on the value axis. */
  lo: number;
  hi: number;
  /** It meets another segment at its baseline end, a gap between them. */
  stacked: boolean;
  /** A bar below the baseline: it grows from its high end, down or left. */
  fromHigh: boolean;
}

/** The data, as the plot draws it. */
export interface BarModel {
  layout: BarLayout;
  orientation: BarOrientation;
  projection: BarProjection;
  /** The series take the palette's hues because the caller asked. */
  category: boolean;
  /** One series over named categories, each then a hue when `category`. */
  categorical: boolean;
  series: readonly ChartSeries[];
  /** The series shown: every one but those the legend hides. */
  visible: readonly ChartSeries[];
  /** The x of each slot, in order. */
  slots: number[];
  marks: BarMark[];
  /** A value below zero somewhere in the series, hidden ones included. */
  signed: boolean;
  /** The first projected slot, the rule just before it; -1 with nothing projected. */
  split: number;
  domain: [number, number];
  ticks: number[];
  reference?: ChartReference;
  /** A stacked bar's target, per slot. */
  target: { slot: number; value: number }[];
  /** Marks measured now that the data before projected: their projection dissolves out as they grow. */
  landed: ReadonlySet<string>;
}

/**
 * A round number at or over a value: 1, 2, 2.5 or 5 times a power of ten.
 *
 * @param value The value.
 * @returns The number.
 */
export function niceCeil(value: number): number {
  if (value <= 0) {
    return 1;
  }
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((s) => s * power >= value) ?? 10;
  return step * power;
}

/** Whether a point is projected. */
const isProjected = (p: ChartPoint) => p.basis === 'projected';

/**
 * Whether any series has a projected point.
 *
 * @param series The series.
 * @returns Whether one does.
 */
export const hasProjected = (series: readonly ChartSeries[]): boolean =>
  series.some((s) => s.points.some(isProjected));

/** Whether a value is a finite number. */
const finite = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n);

/**
 * A point that can be drawn: one whose x and y are finite numbers, a bound
 * that isn't one given up (the value stands in for it). Null for a point
 * that has no x or y to draw.
 *
 * @param point The point.
 * @returns The point to draw, or null.
 */
function cleanPoint(point: ChartPoint): ChartPoint | null {
  if (!finite(point?.x) || !finite(point?.y)) {
    return null;
  }
  if (
    (point.low === undefined || finite(point.low)) &&
    (point.high === undefined || finite(point.high))
  ) {
    return point;
  }
  const { low, high, ...rest } = point;
  return {
    ...rest,
    ...(finite(low) ? { low } : {}),
    ...(finite(high) ? { high } : {}),
  };
}

/**
 * The share of the tallest stack a stacked series must reach at its largest
 * to be read as a segment, both taken by size, whatever the sign: under it
 * the series is a hairline in every bar at any size (about 5 px on a plot
 * 100 px tall), so it folds into Other with the series past the ninth. A
 * share, not px, so the group does not change as the plot is resized.
 */
export const LEGIBLE_SHARE = 0.05;

/**
 * The ids of the stacked series too small to read, for Other to take: those
 * whose largest value, by size, is under `LEGIBLE_SHARE` of the tallest stack. One
 * such series alone stays (Other of one would hold nothing a segment
 * doesn't), unless Other is there anyway for the series past the ninth; and
 * nothing folds when fewer than two series would be left to read (a stack of
 * a hundred equal slivers keeps the plain cap).
 *
 * @param series The series, in the caller's order.
 * @returns The ids; empty when nothing folds.
 */
export function hairlineSeries(
  series: readonly ChartSeries[]
): ReadonlySet<string> {
  const none = new Set<string>();
  if (series.length < 2) {
    return none;
  }
  // A bar's stack is every series at its x, measured and projected alike.
  const totals = new Map<number, number>();
  for (const s of series) {
    for (const p of s.points) {
      if (finite(p?.x) && finite(p.y)) {
        totals.set(p.x, (totals.get(p.x) ?? 0) + Math.abs(p.y));
      }
    }
  }
  const tallest = Math.max(0, ...totals.values());
  if (!(tallest > 0)) {
    return none;
  }
  const small = new Set(
    series
      .filter(
        (s) =>
          Math.max(
            0,
            ...s.points.map((p) => (finite(p?.y) ? Math.abs(p.y) : 0))
          ) <
          tallest * LEGIBLE_SHARE
      )
      .map((s) => s.id)
  );
  const worth =
    small.size >= 2 || (small.size === 1 && series.length > MAX_SERIES);
  return worth && series.length - small.size >= 2 ? small : none;
}

/**
 * The series a layout plots: the first for `single`, else at most ten: the
 * first nine, and the rest grouped into Other. Grouped bars and rates take
 * the mean if asked; a stacked layout always sums, so its totals are true,
 * and folds the series too small to read into Other with the rest
 * (`hairlineSeries`). The given array itself when nothing is grouped, and so
 * for a series that has been grouped already.
 *
 * @param data The data.
 * @returns The series.
 */
export function plottedSeries(
  data: Pick<BarChartData, 'series' | 'layout' | 'otherValue' | 'labels'>
): readonly ChartSeries[] {
  const layout = data.layout ?? 'single';
  if (layout === 'single') {
    return data.series.slice(0, 1);
  }
  const { series, grouped, other } = groupOverflowSeries(data.series, {
    word: data.labels?.other ?? OTHER_WORD,
    combine: layout === 'stacked' ? 'sum' : data.otherValue,
    fold: layout === 'stacked' ? hairlineSeries(data.series) : undefined,
  });
  return other && layout === 'stacked'
    ? series.map((s) => (s === other ? { ...s, members: grouped } : s))
    : series;
}

/** A stack's Other keeps the series it holds, so each sign of its sum is drawn. */
type PlottedSeries = ChartSeries & { members?: readonly ChartSeries[] };

/**
 * Other's two sums, at each x and basis where its series have both signs:
 * their gains and their losses, which its own point nets.
 *
 * @param series A series plotted.
 * @returns The two sums by `x:basis`; empty for any other series.
 */
function bothSigns(series: PlottedSeries): Map<string, number[]> {
  const sums = new Map<string, number[]>();
  for (const s of series.members ?? []) {
    for (const p of s.points) {
      if (finite(p?.x) && finite(p.y)) {
        const key = `${p.x}:${isProjected(p)}`;
        const [up, down] = sums.get(key) ?? [0, 0];
        sums.set(key, [up + Math.max(0, p.y), down + Math.min(0, p.y)]);
      }
    }
  }
  for (const [key, [up, down]] of sums) {
    if (!up || !down) {
      sums.delete(key);
    }
  }
  return sums;
}

/**
 * The series a layout draws: `plottedSeries`, without any point that has no
 * finite x or y. A series with none left draws as empty. The same series
 * back when every point is clean.
 *
 * @param data The data.
 * @returns The series.
 */
function drawn(data: BarChartData): readonly ChartSeries[] {
  const every = plottedSeries(data);
  return every.map((s) => {
    const points = s.points.map(cleanPoint);
    return points.every((p, i) => p === s.points[i])
      ? s
      : { ...s, points: points.filter((p): p is ChartPoint => p !== null) };
  });
}

/**
 * The data as marks. At one slot a series' projected value continues its
 * measured one: stacked on it, as the stacked layout stacks every series
 * (measured segments first, then projected ones). Grouped bars stack within
 * their own series.
 *
 * @param data The data.
 * @param before The model shown before it, for a live update.
 * @param hidden The series the legend hides.
 * @returns The model.
 */
export function barModel(
  data: BarChartData,
  before?: BarModel,
  hidden?: ReadonlySet<string>
): BarModel {
  const layout = data.layout ?? 'single';
  const orientation = data.orientation ?? 'vertical';
  const projection = data.projection ?? 'value';
  const series = drawn(data);
  const shown = series.filter((s) => !hidden?.has(s.id));
  // Anything below zero, in a hidden series too: hiding one moves the axis,
  // and the rows are still laid out the same way.
  const signed = series.some(
    (s) =>
      bothSigns(s).size > 0 || s.points.some((p) => p.y < 0 || (p.low ?? 0) < 0)
  );

  // Every x, in the order the series give them; hiding a series moves none.
  const slots: number[] = [];
  const slotOf = new Map<number, number>();
  for (const s of series) {
    for (const p of s.points) {
      if (!slotOf.has(p.x)) {
        slotOf.set(p.x, slots.length);
        slots.push(p.x);
      }
    }
  }

  // Zero is the baseline. A domain end that isn't a finite number is none.
  const [d0, d1] = data.domain ?? [];
  const baseline = Math.min(
    Math.max(0, finite(d0) ? d0 : 0),
    finite(d1) ? d1 : Infinity
  );

  // Each mark, its value span stacked on the ones between it and the baseline.
  // Each sign stacks on its own side: the far end of each, by stack.
  const marks: BarMark[] = [];
  const tops = new Map<string, number>();
  const bottoms = new Map<string, number>();
  // The negative segment on the baseline, by stack.
  const feet = new Map<string, BarMark>();
  for (const basis of [false, true]) {
    for (const s of shown) {
      const si = series.indexOf(s);
      const measuredAt = new Set(
        s.points.filter((p) => !isProjected(p)).map((p) => p.x)
      );
      const signs = bothSigns(s);
      for (const point of s.points) {
        const projected = isProjected(point);
        if (projected !== basis) {
          continue;
        }
        const slot = slotOf.get(point.x)!;
        const shape: BarShape =
          projection === 'range' ? (projected ? 'range' : 'pill') : 'bar';
        const stack = layout === 'grouped' ? `${slot}:${si}` : String(slot);
        // Other with both signs is two bars, a sum each; every other point one.
        const parts =
          shape === 'bar' ? signs.get(`${point.x}:${projected}`) : undefined;
        for (const [n, value] of (parts ?? [point.y]).entries()) {
          let lo: number;
          let hi: number;
          let stacked = false;
          let fromHigh = false;
          let foot = false;
          if (shape === 'range') {
            [lo, hi] = [point.low ?? value, point.high ?? value];
          } else if (shape === 'pill') {
            [lo, hi] = [value, value];
          } else {
            const down = value < 0;
            const ends = down ? bottoms : tops;
            const under = ends.get(stack);
            if (under == null) {
              lo = Math.min(baseline, value);
              hi = Math.max(baseline, value);
              fromHigh = value < baseline;
              foot = down;
              // A value across the baseline from its side adds nothing to it.
              ends.set(
                stack,
                down ? Math.min(baseline, value) : fromHigh ? baseline : value
              );
            } else {
              lo = down ? under + value : under;
              hi = down ? under : under + value;
              stacked = true;
              fromHigh = down;
              ends.set(stack, down ? lo : hi);
            }
          }
          // A projection that continues a measured bar keeps its own key, so
          // the measured one isn't taken for it.
          const continues = projected && measuredAt.has(point.x);
          const own = layout === 'single' ? '' : `${s.id}:`;
          const mark: BarMark = {
            key: `${own}${point.x}${continues ? ':projected' : ''}${n ? ':below' : ''}`,
            slot,
            series: si,
            seriesId: s.id,
            point,
            value,
            twin: n > 0,
            projected,
            shape,
            lo,
            hi,
            stacked,
            fromHigh,
          };
          marks.push(mark);
          if (foot) {
            feet.set(stack, mark);
          }
        }
      }
    }
  }
  // Where both sides have a segment they meet at the baseline: the negative
  // one keeps the stack's gap there.
  for (const [stack, mark] of feet) {
    mark.stacked = (tops.get(stack) ?? baseline) > baseline;
  }
  // Slot, then series, then measured before projected: the plot's order.
  marks.sort(
    (a, b) =>
      a.slot - b.slot ||
      a.series - b.series ||
      Number(a.projected) - Number(b.projected)
  );

  // A reference or a target without a finite value is left out.
  const reference =
    data.reference && finite(data.reference.value) ? data.reference : undefined;
  const targets = (data.target ?? []).filter(
    (t) => finite(t?.x) && finite(t.value)
  );
  const lines = targets.map((t) => t.value);
  if (reference) {
    lines.push(reference.value);
  }
  // The axis reaches below zero for negative values: each point's, each
  // negative stack's sum, the reference and the targets.
  const least = Math.min(
    0,
    ...shown.flatMap((s) => s.points.map((p) => p.low ?? p.y)),
    ...marks.map((m) => m.lo),
    ...lines
  );
  const low = finite(d0) ? d0 : least < 0 ? -niceCeil(-least) : 0;
  const top = Math.max(0, ...marks.map((m) => m.hi), ...lines);
  // With everything at or under zero, the axis ends there.
  const high = finite(d1) ? d1 : top === 0 && low < 0 ? 0 : niceCeil(top);
  const domain: [number, number] = [low, high];
  // A given domain can start above a negative value: its mark stops at that
  // end, inside the plot. What is said of it stays the value.
  for (const m of marks) {
    if (m.lo < 0) {
      m.lo = Math.max(m.lo, low);
      m.hi = Math.max(m.hi, low);
    }
  }
  const ticks = data.ticks
    ? data.ticks.filter(finite)
    : [low, (low + high) / 2, high];

  // The rule sits before the first slot past now. Where measured and
  // projected share every slot, there is no rule.
  const firstProjected =
    data.now != null
      ? slots.findIndex((x) => x > data.now!)
      : (marks.find((m) => m.projected)?.slot ?? -1);
  const split =
    firstProjected > 0 &&
    marks.some((m) => m.projected) &&
    !marks.some((m) => !m.projected && m.slot >= firstProjected)
      ? firstProjected
      : -1;

  const wasProjected = new Set(
    before?.marks.filter((m) => m.projected).map((m) => m.key)
  );
  const landed = new Set(
    marks
      .filter((m) => !m.projected && wasProjected.has(m.key))
      .map((m) => m.key)
  );

  const target = targets
    .filter((t) => slotOf.has(t.x))
    .map((t) => ({ slot: slotOf.get(t.x)!, value: t.value }));

  return {
    layout,
    orientation,
    projection,
    category: data.seriesColors === 'category',
    categorical: layout === 'single' && !!data.categories,
    series,
    visible: shown,
    slots,
    marks,
    signed,
    split,
    domain,
    ticks,
    reference,
    target,
    landed,
  };
}

/**
 * A value as a share of the value axis, 0 to 1.
 *
 * @param model The model.
 * @param value The value.
 * @returns The share.
 */
export function valueShare(model: BarModel, value: number): number {
  const [low, high] = model.domain;
  return high === low ? 0 : (value - low) / (high - low);
}

/**
 * The marks for the plot's motion: each one's center across the plot and
 * its far edge up it.
 *
 * @param model The model.
 * @returns The marks.
 */
export function plotMarks(model: BarModel): PlotMark[] {
  const n = Math.max(1, model.slots.length);
  return model.marks.map((m) => ({
    key: m.key,
    basis: m.projected ? 'projected' : 'measured',
    x: (m.slot + 0.5) / n,
    y: valueShare(model, m.hi),
    group: model.layout === 'single' ? undefined : m.series,
  }));
}

/**
 * The marks at one slot, in series order.
 *
 * @param model The model.
 * @param slot The slot.
 * @returns The marks.
 */
export function marksAt(model: BarModel, slot: number): BarMark[] {
  return model.marks.filter((m) => m.slot === slot);
}

/**
 * A slot's net total, where its bars stack values of both signs: the number
 * its row says.
 *
 * @param model The model.
 * @param slot The slot.
 * @returns The sum of the values shown, or null for a slot with one sign,
 *   grouped bars or ranges.
 */
export function netTotal(model: BarModel, slot: number): number | null {
  if (model.layout === 'grouped' || model.projection === 'range') {
    return null;
  }
  const values = marksAt(model, slot).map((m) => m.value);
  return values.some((v) => v < 0) && values.some((v) => v > 0)
    ? values.reduce((sum, v) => sum + v, 0)
    : null;
}
