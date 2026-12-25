/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// Values below zero: each sign stacks on its own side of the baseline, every
// segment is drawn, the axis covers the sums, and a row says its real value
// or its net total.

import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartSeries } from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BarChartStory as BarChart } from '../components/BarChart';
import { barModel, hairlineSeries, type BarModel } from '../components/model';
import { fillOf, SERIES, statusBoxes } from '../components/option';
import { pipMarks } from '../components/shared/hoverMark';
import type { BarChartData } from '../components/types';
import { installPlotDom, type PlotDom } from './plot-dom';

/** One series per list of values, a value per slot. */
const series = (...values: number[][]): ChartSeries[] =>
  values.map((ys, k) => ({
    id: `s${k}`,
    label: `S${k}`,
    points: ys.map((y, x) => ({ x, y })),
  }));

/** A stack of one slot. */
const stack = (...values: number[]): BarChartData => ({
  layout: 'stacked',
  series: series(...values.map((v) => [v])),
});

/** Each mark's span, in series order. */
const spans = (model: BarModel) => model.marks.map((m) => [m.lo, m.hi]);

describe('negative values in the model', () => {
  it('stacks every negative below the baseline, one under another', () => {
    const two = barModel(stack(-4, -3));
    expect(spans(two)).toEqual([
      [-4, 0],
      [-7, -4],
    ]);
    const three = barModel(stack(-4, -3, -2));
    expect(spans(three)).toEqual([
      [-4, 0],
      [-7, -4],
      [-9, -7],
    ]);
    expect(three.marks.every((m) => m.fromHigh)).toBe(true);
    // The first sits on the baseline, the others on the one before.
    expect(three.marks.map((m) => m.stacked)).toEqual([false, true, true]);
  });

  it('stacks the two signs apart, a gap between them at the baseline', () => {
    const model = barModel(stack(10, -4, 5, -2));
    expect(spans(model)).toEqual([
      [0, 10],
      [-4, 0],
      [10, 15],
      [-6, -4],
    ]);
    expect(model.marks.map((m) => m.stacked)).toEqual([
      false,
      true,
      true,
      true,
    ]);
    // The same in either order of the signs.
    const other = barModel(stack(-4, 10));
    expect(spans(other)).toEqual([
      [-4, 0],
      [0, 10],
    ]);
    expect(other.marks.map((m) => m.stacked)).toEqual([true, false]);
  });

  it('stacks a negative projection under its measured bar', () => {
    const model = barModel({
      series: [
        {
          id: 'a',
          label: 'A',
          points: [
            { x: 0, y: -5 },
            { x: 0, y: -3, basis: 'projected' },
          ],
        },
      ],
    });
    expect(spans(model)).toEqual([
      [-5, 0],
      [-8, -5],
    ]);
    expect(model.domain).toEqual([-10, 0]);
  });

  it('gives grouped bars their own stacks', () => {
    const model = barModel({ ...stack(-4, -3, -2), layout: 'grouped' });
    expect(spans(model)).toEqual([
      [-4, 0],
      [-3, 0],
      [-2, 0],
    ]);
  });

  it('reaches the whole negative stack, and ends at zero over it', () => {
    const model = barModel(stack(-4, -3, -2));
    expect(model.domain).toEqual([-10, 0]);
    expect(model.ticks).toEqual([-10, -5, 0]);
    expect(barModel(stack(10, -4, -3)).domain).toEqual([-10, 10]);
    // Small values are not lost under a top of 1.
    expect(barModel(stack(-0.02)).domain).toEqual([-0.02, 0]);
  });

  it('reaches a negative limit and target', () => {
    const data = stack(-4, -3);
    expect(
      barModel({ ...data, reference: { value: -40, label: 'Floor' } }).domain[0]
    ).toBe(-50);
    expect(
      barModel({ ...data, target: [{ x: 0, value: -18 }] }).domain[0]
    ).toBe(-20);
  });

  it('keeps a given domain', () => {
    expect(barModel({ ...stack(-4, -3), domain: [-20, 5] }).domain).toEqual([
      -20, 5,
    ]);
  });

  it('keeps a mark’s key when its sign changes', () => {
    const before = barModel({ series: series([4, -2]) });
    const after = barModel({ series: series([-4, 2]) }, before);
    expect(after.marks.map((m) => m.key)).toEqual(
      before.marks.map((m) => m.key)
    );
  });

  it('folds into Other by size, whatever the sign', () => {
    expect([...hairlineSeries(series([10], [8], [-4], [-3]))]).toEqual([]);
    expect([
      ...hairlineSeries(series([50], [40], [-0.1], [-0.2], [30])),
    ]).toEqual(['s2', 's3']);
    expect([...hairlineSeries(series([-50], [-40], [-0.1], [-0.2]))]).toEqual([
      's2',
      's3',
    ]);
  });

  it('sets a status shape at the far end of a negative segment', () => {
    const data = stack(-40, -30);
    data.series[1].points[0].kind = 'danger';
    const model = barModel(data);
    const [box] = statusBoxes(model, 400, fillOf(model, 'light'), 100);
    // The axis runs from -100 to 0 over 100 px under the 20 px inset: the
    // segment ends 70 px down it.
    expect(model.domain).toEqual([-100, 0]);
    const middle = box.y + box.height / 2;
    expect(middle).toBeGreaterThan(20 + 40);
    expect(middle).toBeLessThan(20 + 70);
    expect(middle).toBeCloseTo(20 + 70 - 6, 0);
  });

  it('puts a pip on the far end of each side of a stack', () => {
    expect(pipMarks(barModel(stack(-4, -3, -2)), 0).map((m) => m.lo)).toEqual([
      -9,
    ]);
    const mixed = pipMarks(barModel(stack(10, -4, 5, -2)), 0);
    expect(mixed.map((m) => (m.fromHigh ? m.lo : m.hi))).toEqual([15, -6]);
  });
});

let dom: PlotDom;
beforeEach(() => {
  dom = installPlotDom();
});
afterEach(() => {
  cleanup();
  dom.restore();
});

/** The chart with no motion, so what is drawn is where it ends. */
function mount(data: BarChartData) {
  render(
    <div className="cds--v12-light">
      <div data-motion-level="none">
        <BarChart title="Net change" categories={['Jan', 'Feb']} {...data} />
      </div>
    </div>
  );
}

/** Each mark's drawn box along the value axis, px: its start and end. */
function drawn(data: BarChartData): [number, number][] {
  mount(data);
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const bars = (chart as any) // eslint-disable-line @typescript-eslint/no-explicit-any
    .getModel()
    .getSeries()
    .find((s: { id: string }) => s.id === SERIES.bars)
    .getData();
  const rows = data.orientation === 'horizontal';
  return barModel(data).marks.map((m, i) => {
    const { shape } = bars.getItemGraphicEl(i).childAt(m.projected ? 1 : 0);
    const from = rows ? shape.x : shape.y;
    return [from, from + (rows ? shape.width : shape.height)];
  });
}

/** The rows' value labels. */
const rowValues = () =>
  [...document.querySelectorAll('[data-label^="value:"]')].map(
    (el) => el.textContent
  );

describe.each(['vertical', 'horizontal'] as const)(
  'negative segments drawn, %s',
  (orientation) => {
    it.each([
      ['two negatives', [-4, -3]],
      ['three negatives', [-4, -3, -2]],
      ['mixed signs', [10, -4, 5, -2]],
    ])('draws every segment, none over another: %s', (_name, values) => {
      const boxes = drawn({ ...stack(...values), orientation });
      boxes.forEach(([from, to]) => expect(to - from).toBeGreaterThan(1));
      const sorted = [...boxes].sort((a, b) => a[0] - b[0]);
      sorted.slice(1).forEach(([from], i) => {
        // Each a gap past the one before.
        expect(from - sorted[i][1]).toBeCloseTo(2, 5);
      });
    });

    it('draws a negative projection past its measured bar', () => {
      const [measured, projected] = drawn({
        orientation,
        series: [
          {
            id: 'a',
            label: 'A',
            points: [
              { x: 0, y: -5 },
              { x: 0, y: -3, basis: 'projected' },
            ],
          },
        ],
      });
      expect(projected[1] - projected[0]).toBeGreaterThan(1);
      const clear =
        orientation === 'horizontal'
          ? measured[0] - projected[1]
          : projected[0] - measured[1];
      expect(clear).toBeCloseTo(2, 5);
    });
  }
);

describe('what a negative row says', () => {
  const rows = (data: BarChartData) => {
    mount({ ...data, orientation: 'horizontal' });
    return rowValues();
  };

  it.each([
    ['a lone negative bar', { series: series([-8, 8]) }, ['-8', '8']],
    ['one negative in a stack', stack(-4), ['-4']],
    ['two negatives, their total', stack(-4, -3), ['-7']],
    ['three negatives, their total', stack(-4, -3, -2), ['-9']],
    ['mixed signs, the net', stack(10, -4), ['6']],
    ['mixed signs, a negative net', stack(3, -8, -2), ['-7']],
    ['signs that cancel', stack(4, -4), ['0']],
    [
      'grouped negatives, the largest',
      { ...stack(-3, -4, -2), layout: 'grouped' as const },
      ['-4'],
    ],
    [
      'grouped with a positive, the largest positive',
      { ...stack(10, -40), layout: 'grouped' as const },
      ['10'],
    ],
    [
      'a negative range, its far end',
      {
        projection: 'range' as const,
        series: [
          {
            id: 'a',
            label: 'A',
            points: [
              { x: 0, y: -5 },
              {
                x: 1,
                y: -6,
                low: -9,
                high: -2,
                basis: 'projected' as const,
              },
            ],
          },
        ],
      },
      ['-5', '-9'],
    ],
  ])('%s', (_name, data, said) => {
    expect(rows(data)).toEqual(said);
  });

  it('keeps each value in the tooltip and aloud', () => {
    mount({ ...stack(10, 8, -4, -3), orientation: 'horizontal' });
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    act(() => {
      (chart as any).trigger('mouseover', {
        // eslint-disable-line @typescript-eslint/no-explicit-any
        seriesId: SERIES.hover,
        dataIndex: 0,
      });
    });
    const tip = document.querySelector('.cds-chart-hover__tip')!.textContent;
    for (const value of ['S0', '10', 'S1', '8', 'S2', '-4', 'S3', '-3']) {
      expect(tip).toContain(value);
    }
    expect(tip).not.toContain('Other');
    const said = screen.getByRole('img').getAttribute('aria-label')!;
    expect(said).toContain('S2, Jan to Jan: -4 to -4.');
    expect(said).toContain('S3, Jan to Jan: -3 to -3.');
  });
});

/** The plot's accessible name. */
const aloud = () => screen.getByRole('img').getAttribute('aria-label')!;

describe('a mixed stack’s net total', () => {
  /** The tooltip's text with the pointer on a slot. */
  const tooltip = (slot: number) => {
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    act(() => {
      (
        chart as unknown as {
          trigger: (type: string, event: unknown) => void;
        }
      ).trigger('mouseover', { seriesId: SERIES.hover, dataIndex: slot });
    });
    return [...document.querySelectorAll('.cds-chart-hover__row')].map(
      (row) => row.textContent
    );
  };
  /** A mixed row, then a row of one sign. */
  const data: BarChartData = {
    layout: 'stacked',
    series: series([10, 3], [-4, 8]),
  };

  it.each(['horizontal', 'vertical'] as const)(
    'is in the tooltip and said aloud, %s',
    (orientation) => {
      mount({ ...data, orientation });
      expect(tooltip(0)).toContain('Total6');
      expect(tooltip(1).join()).not.toContain('Total');
      expect(aloud()).toContain('Total: Jan 6.');
      const [mixed, oneSign] = screen
        .getAllByRole('option')
        .map((o) => o.getAttribute('aria-label') ?? o.textContent);
      expect(mixed).toContain('Total 6');
      expect(oneSign).not.toContain('Total');
    }
  );

  it('takes the caller’s word, and is not said of grouped bars', () => {
    mount({ ...data, labels: { total: 'Net' } });
    expect(tooltip(0)).toContain('Net6');
    expect(aloud()).toContain('Net: Jan 6.');
    cleanup();
    mount({ ...data, layout: 'grouped' });
    expect(tooltip(0).join()).not.toContain('Total');
    expect(aloud()).not.toContain('Total');
  });
});

describe('a negative series hidden from the legend', () => {
  const data: BarChartData = {
    layout: 'stacked',
    series: series([10, 20], [-40, -5]),
  };

  it('lets the axis close up', () => {
    expect(barModel(data).domain[0]).toBeLessThan(0);
    expect(barModel(data, undefined, new Set(['s1'])).domain[0]).toBe(0);
    const range: BarChartData = {
      projection: 'range',
      layout: 'grouped',
      series: [
        ...series([10]),
        {
          id: 'b',
          label: 'B',
          points: [
            { x: 0, y: 5, low: -30, high: 8, basis: 'projected' as const },
          ],
        },
      ],
    };
    expect(barModel(range).domain[0]).toBeLessThan(0);
    expect(barModel(range, undefined, new Set(['b'])).domain[0]).toBe(0);
  });
});

describe('a value that rounds to nothing', () => {
  const dollars = {
    locale: 'en-US',
    value: { style: 'currency' as const, currency: 'USD' },
  };

  it.each([
    ['signs netting to nothing', stack(0.3, -0.1, -0.2), '0'],
    ['a tiny negative', stack(-0.0004), '0'],
    [
      'a tiny negative, its own format',
      { ...stack(-0.4), format: { value: (v: number) => v.toFixed(0) } },
      '0',
    ],
    [
      'a tiny negative, as money',
      { ...stack(-0.0004), format: dollars },
      '$0.00',
    ],
  ])('is written as zero: %s', (_name, data, zero) => {
    mount({ ...data, orientation: 'horizontal' });
    expect(rowValues()).toEqual([zero]);
    // No "-0" or "-$0.00"; a "-0.1" is a value of its own.
    expect(aloud()).not.toMatch(/-\$?0(\.00)?(?!\.?\d)/);
  });

  it('keeps the sign of a value that shows', () => {
    mount({ ...stack(-0.004, -0.001), orientation: 'horizontal' });
    expect(rowValues()).toEqual(['-0.005']);
  });
});

/** Twelve stacked series: nine of 10, then -30, 30 and -30 past the cap. */
const capped = stack(10, 10, 10, 10, 10, 10, 10, 10, 10, -30, 30, -30);

describe('Other with both signs', () => {
  const other = (data: BarChartData) =>
    barModel(data).marks.filter((m) => m.seriesId === 'other');
  const spansOfOther = (data: BarChartData) =>
    other(data).map((m) => [m.lo, m.hi]);

  it('draws its gains over the baseline and its losses under it', () => {
    expect(spansOfOther(capped)).toEqual([
      [90, 120],
      [-60, 0],
    ]);
    expect(barModel(capped).domain[0]).toBeLessThanOrEqual(-60);
    expect(new Set(other(capped).map((m) => m.key)).size).toBe(2);
  });

  it('draws both where they cancel in the small-series fold', () => {
    expect(spansOfOther(stack(100, 100, 3, -3))).toEqual([
      [200, 203],
      [-3, 0],
    ]);
  });

  it('keeps one mark where Other has one sign', () => {
    expect(other(stack(100, 100, 3, 2))).toHaveLength(1);
    expect(other(stack(100, 100, -3, -2))).toHaveLength(1);
  });

  it.each(['vertical', 'horizontal'] as const)(
    'draws both, %s',
    (orientation) => {
      const data = { ...capped, orientation };
      const boxes = drawn(data);
      const own = barModel(data).marks.flatMap((m, i) =>
        m.seriesId === 'other' ? [boxes[i]] : []
      );
      expect(own).toHaveLength(2);
      own.forEach(([from, to]) => expect(to - from).toBeGreaterThan(1));
    }
  );

  it('says Other once, with its net value', () => {
    mount({ ...capped, orientation: 'horizontal' });
    expect(rowValues()).toEqual(['60']);
    expect(screen.getAllByRole('button', { name: /Other/ })).toHaveLength(1);
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    act(() => {
      (chart as any).trigger('mouseover', {
        // eslint-disable-line @typescript-eslint/no-explicit-any
        seriesId: SERIES.hover,
        dataIndex: 0,
      });
    });
    const tip = document.querySelector('.cds-chart-hover__tip')!.textContent!;
    expect(tip.split('Other (3)')).toHaveLength(2);
    expect(tip).toContain('-30');
    expect(aloud().split('Other, 3 series')).toHaveLength(2);
    expect(aloud()).toContain('Other, 3 series, Jan to Jan: -30 to -30.');
  });
});

describe('a given domain that cuts negative values off', () => {
  it('cuts their bars at the axis’ end', () => {
    expect(
      spans(barModel({ series: series([40, -25, 10, -60]), domain: [0, 100] }))
    ).toEqual([
      [0, 40],
      [0, 0],
      [0, 10],
      [0, 0],
    ]);
    expect(
      spans(barModel({ series: series([20, -80]), domain: [-50, 100] }))
    ).toEqual([
      [0, 20],
      [-50, 0],
    ]);
  });

  it('cuts a range the same way, and still says its bounds', () => {
    const data: BarChartData = {
      orientation: 'horizontal',
      projection: 'range',
      domain: [-50, 100],
      series: [
        {
          id: 'a',
          label: 'A',
          points: [{ x: 0, y: -60, low: -90, high: -20, basis: 'projected' }],
        },
      ],
    };
    expect(spans(barModel(data))).toEqual([[-50, -20]]);
    mount(data);
    expect(rowValues()).toEqual(['-90']);
    expect(aloud()).toContain('-90 to -20');
  });
});
