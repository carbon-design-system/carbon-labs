/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The area chart's data as lines: every series on one grid of times (each
// point's time, and now), measured up to now and projected after it, the
// value between two points read on the line that joins them. Each line
// keeps one vertex per grid time, so a data change moves every vertex from
// where it is: a vertex past now sits on now in the measured line, and one
// before now sits on now in the projected line. Pure, so the plot and the
// tests read the same.

import {
  OTHER_WORD,
  groupOverflowSeries,
  type ChartPoint,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import type { PlotMark } from '@carbon-labs/react-charts/plot';
import type { AreaChartData, AreaRange, AreaRegion } from './types';

/** A value at a time. */
export interface AreaPoint {
  x: number;
  y: number;
}

/** One series, as the plot draws it. */
export interface AreaLine {
  id: string;
  label: string;
  /** Its place among every series plotted: its color. */
  index: number;
  /** How many series it stands for, when it is the group past the ninth: Other. */
  grouped?: number;
  /** Its own points, by time. */
  points: AreaPoint[];
  /** One vertex per grid time; those past now sit on now. */
  measured: AreaPoint[];
  /** One vertex per grid time; those before now sit on now. */
  projected: AreaPoint[];
}

/** The data, as the plot draws it. */
export interface AreaModel {
  series: readonly ChartSeries[];
  /** The series shown: every one but those the legend hides. */
  lines: AreaLine[];
  /** Every point's time, in order: the plot's slots. */
  slots: number[];
  /** The slots and now, in order. */
  grid: number[];
  /** The last measured time; the data's end when nothing is projected. */
  now: number;
  /** Whether any time is projected. */
  projects: boolean;
  /** The first time to the last. */
  extent: [number, number];
  domain: [number, number];
  ticks: number[];
  regions: AreaRegion[];
  /** The series take the palette's hues: the caller asked, or a v11 theme. */
  category: boolean;
}

/**
 * The model as a theme draws it: in a v11 theme the series keep their hues.
 *
 * @param model The model.
 * @param classic Whether the theme is a v11 one.
 * @returns The model, with `category` set for v11.
 */
export const inLook = (model: AreaModel, classic?: boolean): AreaModel =>
  classic && !model.category ? { ...model, category: true } : model;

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

/**
 * A series' value at a time: on the line between its neighbors, held at its
 * ends.
 *
 * @param points The points, by time.
 * @param x The time.
 * @returns The value, or null with no points.
 */
export function valueAt(
  points: readonly AreaPoint[],
  x: number
): number | null {
  if (!points.length) {
    return null;
  }
  if (x <= points[0].x) {
    return points[0].y;
  }
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (x <= b.x) {
      return b.x > a.x ? a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) : b.y;
    }
  }
  return points[points.length - 1].y;
}

const isProjected = (p: ChartPoint) => p.basis === 'projected';

const finite = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n);

/** The least and the greatest of some numbers, with no spread to overflow. */
function bounds(values: readonly number[]): [number, number] {
  let low = Infinity;
  let high = -Infinity;
  for (const v of values) {
    low = Math.min(low, v);
    high = Math.max(high, v);
  }
  return [low, high];
}

/**
 * The series without any point whose time or value is not a finite number.
 * The same series back when every point is finite.
 *
 * @param series The series.
 * @returns The series to draw.
 */
export function cleanSeries(
  series: readonly ChartSeries[]
): readonly ChartSeries[] {
  const ok = (p: ChartPoint) => finite(p?.x) && finite(p?.y);
  if (series.every((s) => s.points.every(ok))) {
    return series;
  }
  return series.map((s) => ({ ...s, points: s.points.filter(ok) }));
}

/**
 * The last measured time: `now` when given, else the last point not marked
 * projected.
 *
 * @param series The series.
 * @param now The time given.
 * @returns The time, or null with no points.
 */
function measuredEnd(
  series: readonly ChartSeries[],
  now: number | undefined
): number | null {
  if (finite(now)) {
    return now;
  }
  const times = series.flatMap((s) =>
    s.points.filter((p) => !isProjected(p)).map((p) => p.x)
  );
  if (times.length) {
    return bounds(times)[1];
  }
  const all = series.flatMap((s) => s.points.map((p) => p.x));
  return all.length ? bounds(all)[0] : null;
}

/**
 * The series the plot draws, at most ten: the first nine, and the rest
 * summed (or averaged, for rates) into Other, each time read on a series'
 * own line. The draw cost climbs steeply with the number of areas, so no
 * caller, and no story, reaches the draw path with more. The given array
 * itself when nothing is grouped, and so for a series grouped already.
 *
 * @param data The data.
 * @returns The series.
 */
export function plottedSeries(
  data: Pick<AreaChartData, 'series' | 'otherValue' | 'labels'>
): readonly ChartSeries[] {
  return groupOverflowSeries(data.series, {
    word: data.labels?.other ?? OTHER_WORD,
    combine: data.otherValue,
    between: 'line',
  }).series;
}

/**
 * The data as lines.
 *
 * @param data The data.
 * @param hidden The series the legend hides.
 * @returns The model.
 */
export function areaModel(
  data: Pick<
    AreaChartData,
    | 'series'
    | 'now'
    | 'regions'
    | 'domain'
    | 'ticks'
    | 'otherValue'
    | 'labels'
    | 'seriesColors'
  >,
  hidden?: ReadonlySet<string>
): AreaModel {
  // A point that isn't a finite number can't be drawn: it is left out.
  const series = cleanSeries(plottedSeries(data));
  const slots = [
    ...new Set(series.flatMap((s) => s.points.map((p) => p.x))),
  ].sort((a, b) => a - b);
  const first = slots[0] ?? 0;
  const last = slots[slots.length - 1] ?? 0;
  const end = measuredEnd(series, data.now) ?? last;
  const now = Math.min(last, Math.max(first, end));
  const projects = now < last;
  const grid = slots.includes(now)
    ? slots
    : [...slots, now].sort((a, b) => a - b);

  const lines: AreaLine[] = [];
  series.forEach((s, index) => {
    if (hidden?.has(s.id)) {
      return;
    }
    const points = s.points
      .map((p) => ({ x: p.x, y: p.y }))
      .sort((a, b) => a.x - b.x);
    if (!points.length) {
      return;
    }
    const atNow = valueAt(points, now)!;
    const on = (x: number) => ({ x, y: valueAt(points, x)! });
    lines.push({
      id: s.id,
      label: s.label,
      ...(s.grouped ? { grouped: s.grouped } : {}),
      index,
      points,
      measured: grid.map((x) => (x <= now ? on(x) : { x: now, y: atNow })),
      projected: grid.map((x) => (x >= now ? on(x) : { x: now, y: atNow })),
    });
  });

  // The scale holds every series, hidden or not, so hiding one moves none.
  const [least, most] = bounds(series.flatMap((s) => s.points.map((p) => p.y)));
  const [d0, d1] = data.domain ?? [];
  const low = finite(d0) ? d0 : Math.min(0, least);
  const high = finite(d1) ? d1 : niceCeil(Math.max(0, most));
  const ticks = data.ticks
    ? data.ticks.filter(finite)
    : [low, (low + high) / 2, high];

  return {
    series,
    lines,
    slots,
    grid,
    now,
    projects,
    extent: [first, last],
    domain: [low, high],
    ticks,
    regions: (data.regions ?? []).filter((r) => finite(r.from) && finite(r.to)),
    category: data.seriesColors === 'category',
  };
}

/**
 * A value as a share of the value axis, 0 to 1.
 *
 * @param model The model.
 * @param value The value.
 * @returns The share.
 */
export function valueShare(model: AreaModel, value: number): number {
  const [low, high] = model.domain;
  return high === low ? 0 : (value - low) / (high - low);
}

/**
 * The series' first time to their last.
 *
 * @param series The series.
 * @returns The extent; zero to zero with no points.
 */
export function seriesExtent(series: readonly ChartSeries[]): [number, number] {
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of series) {
    for (const p of s.points) {
      if (finite(p.x)) {
        lo = Math.min(lo, p.x);
        hi = Math.max(hi, p.x);
      }
    }
  }
  return Number.isFinite(lo) ? [lo, hi] : [0, 0];
}

/**
 * A range held inside the data's extent, its ends in order, at least a
 * width apart.
 *
 * @param extent The data's first time to its last.
 * @param range The range, or none for the whole extent; a range that isn't
 *   finite numbers is none.
 * @param least The least width.
 * @returns The range.
 */
export function clampRange(
  extent: readonly [number, number],
  range: AreaRange | undefined | null,
  least = 0
): [number, number] {
  const [lo, hi] = extent;
  if (!range || !finite(range[0]) || !finite(range[1]) || !(hi > lo)) {
    return [lo, hi];
  }
  const start = Math.min(range[0], range[1]);
  const width = Math.min(
    hi - lo,
    Math.max(least, Math.abs(range[1] - range[0]))
  );
  const a = Math.min(Math.max(lo, start), hi - width);
  return [a, a + width];
}

/**
 * The order the series enter in, as each line's place in it: the largest
 * area first (the background the others sit on), then the rest by their
 * peaks, highest first. A tie keeps the series' own order.
 *
 * @param model The model.
 * @returns Each line's place, by its index in `model.lines`.
 */
export function entranceOrder(
  model: Pick<AreaModel, 'lines' | 'grid'>
): number[] {
  const { lines, grid } = model;
  const size = lines.map((line) => {
    let area = 0;
    let peak = -Infinity;
    for (let i = 0; i < grid.length; i++) {
      const y = Math.max(0, valueAt(line.points, grid[i]) ?? 0);
      peak = Math.max(peak, y);
      if (i > 0) {
        const before = Math.max(0, valueAt(line.points, grid[i - 1]) ?? 0);
        area += ((y + before) / 2) * (grid[i] - grid[i - 1]);
      }
    }
    return { area, peak };
  });
  const indices = lines.map((_, i) => i);
  const largest = indices.reduce(
    (best, i) => (size[i].area > size[best].area ? i : best),
    0
  );
  const rest = indices
    .filter((i) => i !== largest)
    .sort((a, b) => size[b].peak - size[a].peak || a - b);
  const order = lines.length ? [largest, ...rest] : [];
  const place: number[] = [];
  order.forEach((index, rank) => {
    place[index] = rank;
  });
  return place;
}

/**
 * The marks for the plot's motion: one per series in each phase, at now,
 * so the series arrive a stagger apart, in the entrance's order (the
 * largest area first), and a data change's clock follows how far now's
 * value moves.
 *
 * @param model The model.
 * @returns The marks.
 */
export function plotMarks(model: AreaModel): PlotMark[] {
  const [lo, hi] = model.extent;
  const share = (x: number) => (hi > lo ? (x - lo) / (hi - lo) : 0);
  const places = entranceOrder(model);
  return model.lines.flatMap((line, i): PlotMark[] => {
    const group = places[i];
    const atNow = valueAt(line.points, model.now) ?? 0;
    const tail = line.points[line.points.length - 1];
    return [
      {
        key: line.id,
        basis: 'measured',
        x: share(model.now),
        y: valueShare(model, atNow),
        group,
      },
      {
        key: `${line.id}:projected`,
        basis: 'projected',
        x: 1,
        y: valueShare(model, tail.y),
        group,
      },
    ];
  });
}

/**
 * The visible series' values at a time.
 *
 * @param model The model.
 * @param x The time.
 * @returns Each line's value.
 */
export function valuesAt(
  model: AreaModel,
  x: number
): { line: AreaLine; value: number }[] {
  return model.lines.map((line) => ({
    line,
    value: valueAt(line.points, x) ?? 0,
  }));
}
