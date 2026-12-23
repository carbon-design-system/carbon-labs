/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The series cap: a chart plots at most ten series, whatever it is given. The
// first nine keep their palette colors and the rest are grouped into one
// neutral "Other (N)" series, the tenth. Ten is the palette's length (past it
// two series would share a color) and keeps a plot's draw cost flat: the area
// chart's frame time climbs steeply past sixteen series. Pure data: nothing
// here draws.
//
// How the grouped series' points combine, at each x:
//
//   sum   (default) The value is a count or an amount (requests, TB, jobs),
//         so the Other series is the sum of the series it groups and the
//         totals stay true: a stacked bar or an area reaches the same height
//         with or without the cap. Every fixture of the family is additive,
//         in every layout: grouped bars take it too, since a group's Other
//         bar then says how much sits outside the nine.
//   mean  The value is an average, a rate or a share, where a sum would
//         claim more than any series measured. A chart with such values asks
//         for it. A stacked layout is always additive, so it never takes it.
//
// A series with no point at an x adds nothing there (`gap`, for bars, whose
// slots are categories); the area chart reads it on the line between its
// neighbors, held at its ends, as it draws it (`line`), so a ragged grid does
// not dip. A point whose x or y is not a finite number is left out; a bound
// (`low`, `high`) that is not one is left out of the range. A projected point
// stays apart from a measured one at the same x, as a bar's projection that
// continues its measured bar does, so a total that mixes the two is not lost.

import type { ChartPoint, ChartSeries } from './types';

/** The most series a chart plots: nine palette colors, and Other. */
export const MAX_SERIES = 10;

/** The grouped series' id. */
export const OTHER_SERIES_ID = 'other';

/** The word for the grouped series, by default. */
export const OTHER_WORD = 'Other';

/** How the grouped series' values combine at an x. */
export type OtherCombine = 'sum' | 'mean';

/** What a series with no point at an x gives there. */
export type OtherBetween = 'gap' | 'line';

/** What `groupOverflowSeries` takes. */
export interface GroupOverflowOptions {
  /** The word for the group, before its count. Default "Other". */
  word?: string;
  /** Sum (default) or mean. See the header: sum for counts and amounts. */
  combine?: OtherCombine;
  /** Nothing (`gap`, default) or the value on the series' own line (`line`). */
  between?: OtherBetween;
  /**
   * Ids of series that go into Other whatever their place: a chart that
   * knows some series are too small to read folds them in with the overflow.
   * Other keeps the caller's order of what it groups.
   */
  fold?: ReadonlySet<string>;
}

/** The series to plot, and what was grouped to get them. */
export interface GroupedSeries {
  /** At most `MAX_SERIES`; the given array itself when nothing is grouped. The last is Other when `capped`. */
  series: readonly ChartSeries[];
  /** The series grouped into Other, in the caller's order; empty when nothing is. */
  grouped: readonly ChartSeries[];
  /** The Other series, which is the last of `series`; null when nothing is grouped. */
  other: ChartSeries | null;
  capped: boolean;
}

/**
 * The group's label: the word and the number of series grouped.
 *
 * @param word The word, "Other".
 * @param count How many series.
 * @returns "Other (4)".
 */
export const otherLabel = (word: string, count: number) => `${word} (${count})`;

/**
 * A series as it is read aloud: the group says how many series it stands for.
 *
 * @param series The series.
 * @param word The word for the group, "Other".
 * @param countText How the count is said, from the number: "4 series".
 * @returns The name: "Other, 4 series" for the group, else the label.
 */
export function seriesName(
  series: Pick<ChartSeries, 'label' | 'grouped'>,
  word: string,
  countText: (count: number) => string
): string {
  return series.grouped
    ? `${word}, ${countText(series.grouped)}`
    : series.label;
}

const finite = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(n);

/** Whether a point has a finite x and y. */
const usable = (p: ChartPoint | undefined): p is ChartPoint =>
  !!p && finite(p.x) && finite(p.y);

const isProjected = (p: ChartPoint) => p.basis === 'projected';

/**
 * A value on a series' line: between its neighbors, held at its ends.
 *
 * @param points The series' points, sorted by x.
 * @param x The x.
 * @param i The index of the first point after `x` (the first from 1 whose x
 *   is at or past it), or the length when none is.
 * @returns The value.
 */
function onLine(points: readonly ChartPoint[], x: number, i: number): number {
  if (x <= points[0].x) {
    return points[0].y;
  }
  if (i >= points.length) {
    return points[points.length - 1].y;
  }
  const a = points[i - 1];
  const b = points[i];
  return b.x > a.x ? a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) : b.y;
}

/** What a list of numbers comes to. */
const reduce = (values: readonly number[], combine: OtherCombine) =>
  values.reduce((a, b) => a + b, 0) /
  (combine === 'mean' ? Math.max(1, values.length) : 1);

/**
 * The status of what lands on an x: the most severe of its points'. Success
 * holds only when every point says it.
 */
const worstKind = (kinds: readonly ChartPoint['kind'][]) =>
  kinds.includes('danger')
    ? 'danger'
    : kinds.includes('warning')
      ? 'warning'
      : kinds.length && kinds.every((k) => k === 'success')
        ? 'success'
        : undefined;

/** One point from what lands on an x. */
function pointOf(
  x: number,
  projected: boolean,
  ys: number[],
  bounds: { low: number[]; high: number[]; ranged: boolean },
  combine: OtherCombine,
  kinds: readonly ChartPoint['kind'][] = []
): ChartPoint {
  const point: ChartPoint = { x, y: reduce(ys, combine) };
  const kind = worstKind(kinds);
  if (kind) {
    point.kind = kind;
  }
  if (projected) {
    point.basis = 'projected';
  }
  if (bounds.ranged) {
    point.low = reduce(bounds.low, combine);
    point.high = reduce(bounds.high, combine);
  }
  return point;
}

/**
 * The points of the series grouped into Other, combined at each x.
 *
 * @param grouped The series.
 * @param combine How their values combine.
 * @param between What a series with no point at an x gives there.
 * @returns The points, by x, a measured point before a projected one.
 */
function combinePoints(
  grouped: readonly ChartSeries[],
  combine: OtherCombine,
  between: OtherBetween
): ChartPoint[] {
  const lines = grouped
    .map((s) => s.points.filter(usable).sort((a, b) => a.x - b.x))
    .filter((points) => points.length > 0);

  if (between === 'line') {
    // Each series is sorted by x (above, once), so one pointer per series
    // walks it as x climbs: the whole pass is linear in the points, not a
    // scan of every series at every x.
    const xs = [...new Set(lines.flatMap((l) => l.map((p) => p.x)))].sort(
      (a, b) => a - b
    );
    const projectedAt = new Set(
      lines.flatMap((l) => l.filter(isProjected).map((p) => p.x))
    );
    const next = lines.map(() => 1);
    return xs.map((x) => {
      const ys = lines.map((points, k) => {
        let i = next[k];
        while (i < points.length && x > points[i].x) {
          i++;
        }
        next[k] = i;
        return onLine(points, x, i);
      });
      return pointOf(
        x,
        projectedAt.has(x),
        ys,
        { low: [], high: [], ranged: false },
        combine
      );
    });
  }

  // One cell per x and basis: the values that land there.
  const cells = new Map<
    string,
    {
      x: number;
      projected: boolean;
      ys: number[];
      kinds: ChartPoint['kind'][];
      bounds: { low: number[]; high: number[]; ranged: boolean };
    }
  >();
  for (const points of lines) {
    for (const p of points) {
      const projected = isProjected(p);
      const key = `${p.x}|${projected ? 1 : 0}`;
      let cell = cells.get(key);
      if (!cell) {
        cell = {
          x: p.x,
          projected,
          ys: [],
          kinds: [],
          bounds: { low: [], high: [], ranged: false },
        };
        cells.set(key, cell);
      }
      cell.ys.push(p.y);
      cell.kinds.push(p.kind);
      // A bound that is not finite is the value's own.
      cell.bounds.low.push(finite(p.low) ? p.low : p.y);
      cell.bounds.high.push(finite(p.high) ? p.high : p.y);
      cell.bounds.ranged ||= finite(p.low) || finite(p.high);
    }
  }
  return [...cells.values()]
    .sort((a, b) => a.x - b.x || Number(a.projected) - Number(b.projected))
    .map((c) => pointOf(c.x, c.projected, c.ys, c.bounds, combine, c.kinds));
}

/**
 * Caps a chart's series at ten: the first nine as they are, the rest grouped
 * into one neutral "Other (N)" series, the tenth.
 *
 * The series keep the caller's order, and Other is last. Its id is `other`
 * (`other-2`, and so on, when a series of the caller's has that id) however
 * many series it groups, so a data change that moves a series in or out of
 * the group is a data change like any other, not a new series. Ten series or
 * fewer come back as the given array, untouched.
 *
 * @param series The series given.
 * @param options The word for the group, how its values combine and how a
 *   gap is read; see the header for which a chart takes.
 * @returns The series to plot, and the ones grouped.
 */
export function groupOverflowSeries(
  series: readonly ChartSeries[],
  {
    word = OTHER_WORD,
    combine = 'sum',
    between = 'gap',
    fold,
  }: GroupOverflowOptions = {}
): GroupedSeries {
  const folding = !!fold && series.some((s) => fold.has(s.id));
  const folded = (s: ChartSeries) => !!fold?.has(s.id);
  if (series.length <= MAX_SERIES && !folding) {
    return { series, grouped: [], other: null, capped: false };
  }
  const left = folding ? series.filter((s) => !folded(s)) : series;
  const kept = left.slice(0, MAX_SERIES - 1);
  const grouped = series.filter((s) => !kept.includes(s));
  const taken = new Set(kept.map((s) => s.id));
  let id: string = OTHER_SERIES_ID;
  for (let n = 2; taken.has(id); n++) {
    id = `${OTHER_SERIES_ID}-${n}`;
  }
  const other: ChartSeries = {
    id,
    label: otherLabel(word, grouped.length),
    points: combinePoints(grouped, combine, between),
    grouped: grouped.length,
  };
  return { series: [...kept, other], grouped, other, capped: true };
}
