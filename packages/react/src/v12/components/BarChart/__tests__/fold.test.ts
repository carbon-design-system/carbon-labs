/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import type { ChartSeries } from '@carbon-labs/react-charts';
import {
  barModel,
  hairlineSeries,
  LEGIBLE_SHARE,
  plottedSeries,
} from '../components/model';

/** A series with one value at each of three slots. */
function series(id: string, y: number): ChartSeries {
  return {
    id,
    label: id.toUpperCase(),
    points: [0, 1, 2].map((x) => ({ x, y })),
  } as ChartSeries;
}

describe('stacked series too small to read', () => {
  // Catches the fold rule drifting from its share of the tallest stack.
  it('folds series whose largest value is under the legible share', () => {
    const data = [
      series('a', 100),
      series('b', 80),
      series('c', 60),
      series('d', 1),
      series('e', 1),
    ];
    const total = 240 + 2;
    expect(1).toBeLessThan(total * LEGIBLE_SHARE);
    expect([...hairlineSeries(data)].sort()).toEqual(['d', 'e']);
  });

  // Catches Other(N) losing a series' value: a stack's total must stay true.
  it('groups them into Other with the sum, so totals stay true', () => {
    const input = {
      layout: 'stacked' as const,
      series: [
        series('a', 100),
        series('b', 80),
        series('c', 60),
        series('d', 1),
        series('e', 2),
      ],
    };
    const plotted = plottedSeries(input);
    expect(plotted.map((s) => s.id)).toHaveLength(4);
    const other = plotted[plotted.length - 1];
    expect(other.points.map((p) => p.y)).toEqual([3, 3, 3]);
    const model = barModel(input);
    const top = Math.max(...model.marks.map((m) => m.hi));
    expect(top).toBe(243);
  });

  // Catches a lone small series becoming an Other of one.
  it('leaves one small series alone', () => {
    const data = [series('a', 100), series('b', 80), series('c', 1)];
    expect(hairlineSeries(data).size).toBe(0);
    expect(plottedSeries({ layout: 'stacked', series: data })).toHaveLength(3);
  });

  // Catches a lone small series staying out of Other when the overflow makes one anyway.
  it('takes a lone small series in when Other is there for the overflow', () => {
    const data = [
      ...Array.from({ length: 10 }, (_, i) => series(`s${i}`, 50)),
      series('tiny', 1),
    ];
    expect([...hairlineSeries(data)]).toEqual(['tiny']);
  });

  // Catches a stack of slivers folding into one Other with nothing to read beside it.
  it('keeps the plain cap when almost everything is small', () => {
    const data = [
      series('a', 1000),
      ...['b', 'c', 'd'].map((id) => series(id, 1)),
    ];
    const small = hairlineSeries(data);
    expect(data.length - small.size).toBeGreaterThanOrEqual(2);
    const slivers = [series('a', 1), series('b', 1)];
    expect(hairlineSeries(slivers).size).toBe(0);
  });

  // Catches grouped bars folding: only a stack's segments are hairlines.
  it('does not fold grouped bars', () => {
    const data = [
      series('a', 100),
      series('b', 80),
      series('c', 60),
      series('d', 1),
      series('e', 1),
    ];
    expect(plottedSeries({ layout: 'grouped', series: data })).toBe(data);
  });
});
