/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The series cap: ten series at most, the first nine as given and the rest
// grouped into Other, with the values combined the way the header says.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  MAX_SERIES,
  OTHER_SERIES_ID,
  groupOverflowSeries,
  otherLabel,
  seriesName,
} from '../components/series';
import type { ChartPoint, ChartSeries } from '../components/types';

/** `count` series of `length` points, series `s` valuing `s + 1` at every x. */
function make(count: number, length = 3): ChartSeries[] {
  return Array.from({ length: count }, (_, s) => ({
    id: `s${s}`,
    label: `Series ${s}`,
    points: Array.from({ length }, (_, x): ChartPoint => ({ x, y: s + 1 })),
  }));
}

describe('groupOverflowSeries', () => {
  it('caps at ten', () => {
    expect(MAX_SERIES).toBe(10);
  });

  it.each([0, 1, 9, 10])(
    'hands %i series back untouched, as the same array',
    (count) => {
      const series = make(count);
      const result = groupOverflowSeries(series);
      expect(result.series).toBe(series);
      expect(result.grouped).toEqual([]);
      expect(result.other).toBeNull();
      expect(result.capped).toBe(false);
    }
  );

  it.each([
    [11, 2],
    [16, 7],
    [128, 119],
  ])('groups %i series into nine and Other (%i)', (count, grouped) => {
    const series = make(count);
    const result = groupOverflowSeries(series);
    expect(result.series).toHaveLength(10);
    expect(result.capped).toBe(true);
    expect(result.grouped).toHaveLength(grouped);
    expect(result.grouped).toEqual(series.slice(9));
    // The first nine are the very series given, in order.
    result.series.slice(0, 9).forEach((s, i) => expect(s).toBe(series[i]));
    const other = result.series[9];
    expect(other).toBe(result.other);
    expect(other.id).toBe(OTHER_SERIES_ID);
    expect(other.label).toBe(`Other (${grouped})`);
    expect(other.grouped).toBe(grouped);
  });

  it('folds the series asked for into Other, whatever their place', () => {
    const series = make(5);
    const result = groupOverflowSeries(series, {
      fold: new Set(['s1', 's3']),
    });
    expect(result.capped).toBe(true);
    expect(result.series.map((s) => s.id)).toEqual([
      's0',
      's2',
      's4',
      OTHER_SERIES_ID,
    ]);
    expect(result.grouped.map((s) => s.id)).toEqual(['s1', 's3']);
    expect(result.other?.label).toBe('Other (2)');
    // Other keeps the caller's order and the true sum: 2 + 4.
    expect(result.other?.points.map((p) => p.y)).toEqual([6, 6, 6]);
  });

  it('folds with the overflow past nine, folded series first out', () => {
    const series = make(12);
    const result = groupOverflowSeries(series, { fold: new Set(['s2']) });
    expect(result.series).toHaveLength(10);
    expect(result.series.map((s) => s.id)).not.toContain('s2');
    // Eleven left after the fold: nine kept, the folded one and two more.
    expect(result.grouped).toHaveLength(3);
  });

  it('ignores a fold that names no series given', () => {
    const series = make(4);
    const result = groupOverflowSeries(series, { fold: new Set(['nope']) });
    expect(result.series).toBe(series);
    expect(result.other).toBeNull();
  });

  it('sums the grouped series at each x, so totals stay true', () => {
    const series = make(16, 4);
    const { series: out } = groupOverflowSeries(series);
    const total = (list: readonly ChartSeries[], x: number) =>
      list.reduce((a, s) => a + (s.points.find((p) => p.x === x)?.y ?? 0), 0);
    for (let x = 0; x < 4; x++) {
      expect(total(out, x)).toBeCloseTo(total(series, x), 9);
    }
    // Series 9 to 15 value 10 to 16: seven of them.
    expect(out[9].points.map((p) => p.y)).toEqual([91, 91, 91, 91]);
  });

  it('takes the mean when asked, for a rate or an average', () => {
    const { other } = groupOverflowSeries(make(12), { combine: 'mean' });
    // Series 9 to 11 value 10, 11, 12.
    expect(other!.points.map((p) => p.y)).toEqual([11, 11, 11]);
  });

  it('leaves out a point that is not a finite number, and a bound that is not one', () => {
    const series = make(11);
    series[9].points[1] = { x: 1, y: NaN };
    series[10].points[1] = { x: 1, y: 5, low: Infinity, high: 7 };
    series[10].points[2] = { x: Infinity, y: 3 };
    const { other } = groupOverflowSeries(series);
    // x = 1: only the finite value of series 10 counts; x = 2 has series 9's alone.
    expect(other!.points).toEqual([
      { x: 0, y: 21 },
      { x: 1, y: 5, low: 5, high: 7 },
      { x: 2, y: 10 },
    ]);
    expect(other!.points.every((p) => Number.isFinite(p.x + p.y))).toBe(true);
  });

  it('drops an x where no grouped series has a finite value', () => {
    const series = make(11);
    series[9].points[1] = { x: 1, y: NaN };
    series[10].points[1] = { x: 1, y: -Infinity };
    const { other } = groupOverflowSeries(series);
    expect(other!.points.map((p) => p.x)).toEqual([0, 2]);
  });

  it('sums a range and keeps a projected point apart from a measured one', () => {
    const series = make(11, 2);
    series[9].points.push({
      x: 1,
      y: 20,
      basis: 'projected',
      low: 15,
      high: 25,
    });
    series[10].points.push({
      x: 1,
      y: 30,
      basis: 'projected',
      low: 28,
      high: 33,
    });
    const { other } = groupOverflowSeries(series);
    expect(other!.points).toEqual([
      { x: 0, y: 21 },
      { x: 1, y: 21 },
      { x: 1, y: 50, basis: 'projected', low: 43, high: 58 },
    ]);
  });

  it('reads a series on its line where it has no point, for the area chart', () => {
    const series = make(11, 3);
    series[9].points = [
      { x: 0, y: 0 },
      { x: 2, y: 10 },
    ];
    series[10].points = [{ x: 1, y: 4 }];
    const gap = groupOverflowSeries(series).other!.points.map((p) => p.y);
    const line = groupOverflowSeries(series, { between: 'line' }).other!.points;
    // A gap adds nothing; the line reads series 9 at 1 as 5 and series 10 held at 4.
    expect(gap).toEqual([0, 4, 10]);
    expect(line).toEqual([
      { x: 0, y: 4 },
      { x: 1, y: 9 },
      { x: 2, y: 14 },
    ]);
  });

  it('keeps the order of the series and the ids the same from one call to the next', () => {
    const series = make(20);
    const a = groupOverflowSeries(series);
    const b = groupOverflowSeries(series.map((s) => ({ ...s })));
    expect(a.series.map((s) => s.id)).toEqual(b.series.map((s) => s.id));
    expect(a.series.map((s) => s.id)).toEqual([
      ...series.slice(0, 9).map((s) => s.id),
      'other',
    ]);
    // More series grouped: the id and the position stay, the label counts on.
    const more = groupOverflowSeries(make(30));
    expect(more.series[9].id).toBe('other');
    expect(more.series[9].label).toBe('Other (21)');
  });

  it('keeps a series that moves into the group out of the first nine, and the rest in place', () => {
    const before = groupOverflowSeries(make(12));
    const moved = make(12);
    const [gone] = moved.splice(3, 1);
    moved.push(gone);
    const after = groupOverflowSeries(moved);
    expect(before.series.map((s) => s.id).slice(0, 3)).toEqual(
      after.series.map((s) => s.id).slice(0, 3)
    );
    expect(after.series[9].id).toBe(before.series[9].id);
    expect(after.grouped.map((s) => s.id)).toContain('s3');
  });

  it('gives Other an id of its own when a series of the caller’s has `other`', () => {
    const series = make(11);
    series[0].id = 'other';
    const { series: out } = groupOverflowSeries(series);
    expect(new Set(out.map((s) => s.id)).size).toBe(10);
    expect(out[9].id).toBe('other-2');
  });

  it('writes the word the caller gives', () => {
    const { other } = groupOverflowSeries(make(11), { word: 'Otros' });
    expect(other!.label).toBe('Otros (2)');
    expect(otherLabel('Autres', 4)).toBe('Autres (4)');
  });

  it('does not change the series it was given', () => {
    const series = make(14);
    const copy = JSON.stringify(series);
    groupOverflowSeries(series);
    expect(JSON.stringify(series)).toBe(copy);
  });
});

/** The first, quadratic reading of a series on its line, kept as the reference. */
function referenceLine(
  grouped: readonly ChartSeries[],
  combine: 'sum' | 'mean'
): ChartPoint[] {
  const lines = grouped
    .map((s) =>
      s.points
        .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y))
        .sort((a, b) => a.x - b.x)
    )
    .filter((l) => l.length > 0);
  const at = (points: ChartPoint[], x: number): number => {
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
  };
  const xs = [...new Set(lines.flatMap((l) => l.map((p) => p.x)))].sort(
    (a, b) => a - b
  );
  return xs.map((x) => {
    const ys = lines.map((l) => at(l, x));
    const total = ys.reduce((a, b) => a + b, 0);
    const point: ChartPoint = {
      x,
      y: combine === 'mean' ? total / Math.max(1, ys.length) : total,
    };
    if (
      lines.some((l) => l.some((p) => p.x === x && p.basis === 'projected'))
    ) {
      point.basis = 'projected';
    }
    return point;
  });
}

/** A small seeded generator, so a failure repeats. */
function seeded(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

describe('groupOverflowSeries between: line', () => {
  it('gives the same points as the first reading on random ragged grids', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const rand = seeded(seed);
      const count = 10 + Math.floor(rand() * 20);
      const series: ChartSeries[] = Array.from({ length: count }, (_, s) => {
        const length = Math.floor(rand() * 12);
        const points: ChartPoint[] = Array.from({ length }, () => ({
          // A coarse grid, so series share some x and miss others; and some
          // repeat an x.
          x: Math.floor(rand() * 15),
          y: Math.round(rand() * 100) / 4,
          ...(rand() < 0.3 ? { basis: 'projected' as const } : {}),
        }));
        if (rand() < 0.2) {
          points.push({ x: NaN, y: 1 });
        }
        // Some series come unsorted, as callers may give them.
        return { id: `s${s}`, label: `S${s}`, points };
      });
      for (const combine of ['sum', 'mean'] as const) {
        const got = groupOverflowSeries(series, { between: 'line', combine })
          .other!.points;
        expect(got, `seed ${seed} ${combine}`).toEqual(
          referenceLine(series.slice(9), combine)
        );
      }
    }
  });

  it('reads each point a bounded number of times, not once per x', () => {
    // 12 series of 300 points on one shared grid: the first reading scanned
    // a series at every x, some 300 reads of each point.
    let reads = 0;
    const series: ChartSeries[] = Array.from({ length: 12 }, (_, s) => ({
      id: `s${s}`,
      label: `S${s}`,
      points: Array.from({ length: 300 }, (_, x) => {
        const p = { y: s + x } as ChartPoint;
        Object.defineProperty(p, 'x', {
          enumerable: true,
          get() {
            reads++;
            return x;
          },
        });
        return p;
      }),
    }));
    const { other } = groupOverflowSeries(series, { between: 'line' });
    expect(other!.points).toHaveLength(300);
    // Three series grouped, 300 points each: linear is a few dozen reads
    // per point; the first reading made some 600 per point.
    expect(reads).toBeLessThan(3 * 300 * 60);
  });

  it('takes a large ragged input within a generous budget', () => {
    const series = Array.from({ length: 128 }, (_, s) => ({
      id: `s${s}`,
      label: `S${s}`,
      points: Array.from({ length: 2000 }, (_, i) => ({
        x: i * 2 + (s % 2),
        y: i,
      })),
    }));
    const start = performance.now();
    groupOverflowSeries(series, { between: 'line' });
    // The quadratic reading took seconds here; this is tens of ms.
    expect(performance.now() - start).toBeLessThan(2000);
  });
});

describe('a folded point’s status', () => {
  const of = (kinds: (ChartPoint['kind'] | undefined)[]) =>
    groupOverflowSeries(
      make(MAX_SERIES + kinds.length - 1).map((s, i) => ({
        ...s,
        points: s.points.map((p) => ({
          ...p,
          kind: kinds[i - MAX_SERIES + 1],
        })),
      }))
    ).other!.points[0].kind;

  it('is the most severe of what it groups', () => {
    expect(of(['warning', 'danger'])).toBe('danger');
    expect(of(['success', 'warning'])).toBe('warning');
    expect(of([undefined, 'warning'])).toBe('warning');
  });

  it('is success only when every one says it, else none', () => {
    expect(of(['success', 'success'])).toBe('success');
    expect(of(['success', undefined])).toBeUndefined();
    expect(of([undefined, undefined])).toBeUndefined();
  });
});

describe('seriesName', () => {
  const count = (n: number) => `${n} series`;
  it('says how many series the group holds', () => {
    const { other } = groupOverflowSeries(make(13));
    expect(seriesName(other!, 'Other', count)).toBe('Other, 4 series');
  });
  it('is the label for any other series', () => {
    expect(seriesName(make(1)[0], 'Other', count)).toBe('Series 0');
  });
});

describe('the series cap’s source', () => {
  it('holds no literal color, time or curve', () => {
    const code = readFileSync(
      fileURLToPath(new URL('../components/series.ts', import.meta.url)),
      'utf8'
    )
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    expect(code.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi)).toBeNull();
    expect(code.match(/\b\d+(?:\.\d+)?m?s\b|cubic-bezier\(/g)).toBeNull();
  });
});
