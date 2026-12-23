/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The model: lines on one grid split at now, values read between points,
// the scale, the range held inside the data, and the motion's marks.

import { describe, expect, it } from 'vitest';
import type { ChartSeries } from '@carbon-labs/react-charts';
import {
  areaModel,
  clampRange,
  cleanSeries,
  niceCeil,
  plotMarks,
  seriesExtent,
  valueAt,
} from '../components/model';
import { slotsInView, timeTicks } from '../components/axis';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';

const series: ChartSeries[] = [
  {
    id: 'a',
    label: 'A',
    points: [
      { x: 0, y: 2 },
      { x: 10, y: 4 },
      { x: 20, y: 6, basis: 'projected' },
      { x: 30, y: 8, basis: 'projected' },
    ],
  },
  {
    id: 'b',
    label: 'B',
    points: [
      { x: 0, y: 1 },
      { x: 10, y: 1 },
      { x: 20, y: 3, basis: 'projected' },
      { x: 30, y: 2, basis: 'projected' },
    ],
  },
];

describe('the area model', () => {
  it('reads a value on the line between two points, held at the ends', () => {
    const points = series[0].points;
    expect(valueAt(points, 5)).toBe(3);
    expect(valueAt(points, -5)).toBe(2);
    expect(valueAt(points, 99)).toBe(8);
    expect(valueAt([], 5)).toBeNull();
  });

  it('splits each series at the last measured point', () => {
    const m = areaModel({ series });
    expect(m.now).toBe(10);
    expect(m.projects).toBe(true);
    expect(m.slots).toEqual([0, 10, 20, 30]);
    const a = m.lines[0];
    // One vertex per grid time: past now they sit on now, and before it.
    expect(a.measured).toEqual([
      { x: 0, y: 2 },
      { x: 10, y: 4 },
      { x: 10, y: 4 },
      { x: 10, y: 4 },
    ]);
    expect(a.projected).toEqual([
      { x: 10, y: 4 },
      { x: 10, y: 4 },
      { x: 20, y: 6 },
      { x: 30, y: 8 },
    ]);
  });

  it('takes now between two points and keeps the vertex count', () => {
    const m = areaModel({ series, now: 15 });
    expect(m.grid).toEqual([0, 10, 15, 20, 30]);
    expect(m.lines[0].measured).toHaveLength(5);
    expect(m.lines[0].measured[2]).toEqual({ x: 15, y: 5 });
  });

  it('draws nothing projected when now is the last time', () => {
    const m = areaModel({ series, now: 30 });
    expect(m.projects).toBe(false);
  });

  it('leaves hidden series out and keeps the scale', () => {
    const all = areaModel({ series });
    const some = areaModel({ series }, new Set(['a']));
    expect(some.lines.map((l) => l.id)).toEqual(['b']);
    expect(some.lines[0].index).toBe(1);
    expect(some.domain).toEqual(all.domain);
  });

  it('scales from zero to a round number over the data, or the given domain', () => {
    expect(areaModel({ series }).domain).toEqual([0, 10]);
    expect(areaModel({ series }).ticks).toEqual([0, 5, 10]);
    expect(
      areaModel({ series, domain: [0, 20], ticks: [0, 20] }).ticks
    ).toEqual([0, 20]);
    expect(niceCeil(13)).toBe(20);
    expect(niceCeil(0)).toBe(1);
  });

  it('holds a range inside the data, its ends in order', () => {
    expect(seriesExtent(series)).toEqual([0, 30]);
    expect(clampRange([0, 30], undefined)).toEqual([0, 30]);
    expect(clampRange([0, 30], [20, 5])).toEqual([5, 20]);
    expect(clampRange([0, 30], [25, 40])).toEqual([15, 30]);
    expect(clampRange([0, 30], [10, 11], 5)).toEqual([10, 15]);
  });

  it('leaves out points that are not finite numbers, and falls back where an input is not', () => {
    const bad = [
      {
        id: 'a',
        label: 'A',
        points: [
          { x: 0, y: 1 },
          { x: NaN, y: 2 },
          { x: 10, y: Infinity },
          { x: 20, y: NaN },
          { x: 30, y: 4 },
        ],
      },
    ];
    expect(cleanSeries(series)).toBe(series);
    expect(cleanSeries(bad)[0].points.map((p) => p.x)).toEqual([0, 30]);
    const model = areaModel({
      series: bad,
      now: NaN,
      domain: [NaN, NaN],
      ticks: [0, NaN, 5],
      regions: [
        { from: NaN, to: 5, label: 'x' },
        { from: 1, to: 5, label: 'y' },
      ],
    });
    expect(model.slots).toEqual([0, 30]);
    expect(model.now).toBe(30);
    expect(model.domain).toEqual([0, 5]);
    expect(model.ticks).toEqual([0, 5]);
    expect(model.regions.map((r) => r.label)).toEqual(['y']);
    expect(model.lines[0].measured.every((p) => Number.isFinite(p.y))).toBe(
      true
    );
    // Nothing finite at all: an empty chart, not a crash.
    const none = areaModel({
      series: [{ id: 'n', label: 'N', points: [{ x: NaN, y: NaN }] }],
    });
    expect(none.lines).toEqual([]);
    expect(none.extent).toEqual([0, 0]);
    expect(seriesExtent(bad)).toEqual([0, 30]);
  });

  it('takes a range that is not finite numbers as the whole extent', () => {
    expect(clampRange([0, 30], [NaN, 10])).toEqual([0, 30]);
    expect(clampRange([0, 30], [5, Infinity])).toEqual([0, 30]);
    expect(clampRange([0, 30], [NaN, NaN])).toEqual([0, 30]);
  });

  it('gives the motion one mark per series in each phase, a stagger apart', () => {
    const marks = plotMarks(areaModel({ series }));
    expect(marks.map((m) => [m.key, m.basis, m.group])).toEqual([
      ['a', 'measured', 0],
      ['a:projected', 'projected', 0],
      ['b', 'measured', 1],
      ['b:projected', 'projected', 1],
    ]);
  });

  it('reads the fixture', () => {
    const { data } = CHART_FIXTURES.area.area.sizes.lg;
    const m = areaModel(data);
    expect(m.lines).toHaveLength(2);
    expect(m.now).toBe(data.now);
    expect(m.regions).toEqual(data.regions);
  });
});

describe('the time axis', () => {
  const m = areaModel({ series });
  const box = { x: 0, y: 0, w: 300, h: 100 };

  it('labels times far enough apart to read', () => {
    // 10 per 100px: every slot clears the gap.
    expect(timeTicks(m, [0, 30], box)).toEqual([10, 20]);
    // Narrow: every other slot.
    expect(timeTicks(m, [0, 30], { ...box, w: 120 })).toEqual([20]);
  });

  it('reaches the slots in view', () => {
    expect(slotsInView(m, [5, 25])).toEqual([10, 20]);
  });
});
