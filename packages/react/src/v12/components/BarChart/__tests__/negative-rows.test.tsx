/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// Where a row below zero says its value: past its bars' left end, clear of
// the bars, of a status shape and of the categories. Other rows say theirs
// past the right end.

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartPoint } from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BarChartStory as BarChart } from '../components/BarChart';
import { barModel } from '../components/model';
import { SERIES } from '../components/option';
import type { BarChartData } from '../components/types';
import { installPlotDom, type PlotDom } from './plot-dom';

const WIDTH = 400;
/** The gap between a bar's end and its value, px. */
const GAP = 8;

let dom: PlotDom;
beforeEach(() => {
  dom = installPlotDom({ width: WIDTH, height: 200 });
});
afterEach(() => {
  cleanup();
  dom.restore();
});

/** Rows of one series, or of a stack of several. */
const rows = (...values: number[][]): BarChartData => ({
  orientation: 'horizontal',
  layout: values.length > 1 ? 'stacked' : 'single',
  series: values.map((ys, k) => ({
    id: `s${k}`,
    label: `S${k}`,
    points: ys.map((y, x): ChartPoint => ({ x, y })),
  })),
});

const tree = (data: BarChartData, level: 'full' | 'none') => (
  <div className="cds--v12-light">
    <div data-motion-level={level}>
      <BarChart title="Net change" categories={['Jan', 'Feb']} {...data} />
    </div>
  </div>
);

/** A slot's value label. */
const value = (x: number) =>
  document.querySelector<HTMLElement>(`[data-label^="value:${x}"]`)!;

/** The drawn bars' ends along the rows, px, in the plot's order. */
function ends(): { from: number; to: number }[] {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const bars = (chart as any) // eslint-disable-line @typescript-eslint/no-explicit-any
    .getModel()
    .getSeries()
    .find((s: { id: string }) => s.id === SERIES.bars)
    .getData();
  return Array.from({ length: bars.count() }, (_, i) => {
    const { shape } = bars.getItemGraphicEl(i).childAt(0);
    return { from: shape.x, to: shape.x + shape.width };
  });
}

/** Where a label placed from the right ends, px from the plot's left. */
const endsAt = (el: HTMLElement) => WIDTH - parseFloat(el.style.right);

/** The category column's room, px: the names are held short of it. */
const column = () =>
  parseFloat(
    document.querySelector<HTMLElement>('[data-label="row:0"]')!.style.maxWidth
  ) + GAP;

describe('a row below zero', () => {
  it('says its value past the left end, clear of the category', () => {
    render(tree(rows([-20, 10]), 'none'));
    const [down, up] = ends();
    const label = value(0);
    expect(label.textContent).toBe('-20');
    expect(label.style.left).toBe('');
    expect(endsAt(label)).toBeCloseTo(down.from - GAP, 5);
    // Room for the text between the column and the bar.
    const text = 3 * 12 * 0.62;
    expect(endsAt(label) - text).toBeGreaterThanOrEqual(column() - 0.5);
    // The positive row keeps its place.
    expect(parseFloat(value(1).style.left)).toBeCloseTo(up.to + GAP, 5);
    expect(value(1).style.right).toBe('');
  });

  it('follows the far end of a negative stack', () => {
    render(tree(rows([-4], [-3]), 'none'));
    const [, far] = ends();
    expect(value(0).textContent).toBe('-7');
    expect(endsAt(value(0))).toBeCloseTo(far.from - GAP, 5);
  });

  it('takes the side of a mixed stack’s net total', () => {
    render(tree(rows([10, 3], [-4, -8]), 'none'));
    const [up, , , down] = ends();
    expect(value(0).textContent).toBe('6');
    expect(parseFloat(value(0).style.left)).toBeCloseTo(up.to + GAP, 5);
    expect(value(1).textContent).toBe('-5');
    expect(endsAt(value(1))).toBeCloseTo(down.from - GAP, 5);
  });

  it('starts short of a status shape at its bar’s end', () => {
    const data = rows([-100, -0.5]);
    data.series[0].points[1].kind = 'danger';
    render(tree(data, 'none'));
    const [, sliver] = ends();
    // The bar is too short to hold its shape, which goes on past it.
    expect(endsAt(value(1))).toBeLessThan(sliver.from - GAP);
  });

  it('leaves a chart with nothing below zero as it was', () => {
    render(tree(rows([20, 10]), 'none'));
    const [first] = ends();
    // The bars start at the category column.
    expect(first.from).toBeCloseTo(column(), 0);
  });

  it('fades its value in across a change of sign, without crossing', () => {
    const view = render(tree(rows([20, 10]), 'full'));
    dom.animations.length = 0;
    view.rerender(tree(rows([-20, 10]), 'full'));
    const [call] = dom.animations.filter((a) => a.el === value(0));
    expect(call.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(value(0).textContent).toBe('-20');
  });
});

/** The share of the plot the bars keep at least. */
const BARS = 0.35;

/** A value's text as wide as the plot takes it to be, px. */
const widthOf = (text: string) =>
  (text.length + 0.6 * (text.match(/[MWmw%@]/g)?.length ?? 0)) * 12 * 0.62;

/** The value axis' two ends, px from the plot's left. */
function axis(low: number, high: number): [number, number] {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const at = (v: number) => chart.convertToPixel({ gridIndex: 0 }, [v, 0])[0];
  return [at(low), at(high)];
}

/** The values drawn. */
const said = () => [
  ...document.querySelectorAll<HTMLElement>('[data-label^="value:"]'),
];

/**
 * Every value drawn is inside the plot, clear of the names and of every bar
 * in its row.
 *
 * @param data The data drawn.
 * @param width The plot's width.
 * @returns The values drawn.
 */
function clear(data: BarChartData, width: number): string[] {
  const marks = barModel(data).marks;
  const bars = ends();
  return said().map((el) => {
    const x = Number(el.dataset.label!.split(':')[1]);
    const text = el.textContent!;
    const from = el.style.right
      ? width - parseFloat(el.style.right) - widthOf(text)
      : parseFloat(el.style.left);
    const to = from + widthOf(text);
    expect(from).toBeGreaterThanOrEqual(column() - 1);
    expect(to).toBeLessThanOrEqual(width + 1);
    marks.forEach((m, i) => {
      if (m.slot === x && bars[i].to > bars[i].from) {
        expect(to <= bars[i].from || from >= bars[i].to).toBe(true);
      }
    });
    return text;
  });
}

const names = [
  'North American enterprise accounts',
  'EMEA',
  'Asia Pacific and Japan region',
  'LATAM',
];
const money = (v: number) =>
  `${v < 0 ? '-' : ''}$${Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2 })} USD`;
const energy = (v: number) => `${v.toLocaleString('en-US')} MWh`;
const large = [1234567, -2345678, 987654, -3456789];

/** Rows of long names and long values. */
const long = (
  values: number[],
  format: (v: number) => string
): BarChartData => ({
  ...rows(values),
  categories: names,
  format: { value: format },
});

/** Renders at a plot's width. */
function renderAt(width: number, data: BarChartData) {
  dom.restore();
  dom = installPlotDom({ width, height: 300 });
  render(tree(data, 'none'));
}

describe.each([
  ['money', money],
  ['energy', energy],
])('long values on a narrow plot: %s', (_name, format) => {
  it.each([256, 326, 420])(
    'keeps the bars, and draws no value over anything, at %i px',
    (width) => {
      const data = long(large, format);
      renderAt(width, data);
      const [from, to] = axis(...barModel(data).domain);
      expect(to - from).toBeGreaterThanOrEqual(width * BARS - 1);
      expect(column()).toBeGreaterThanOrEqual(56);
      clear(data, width).forEach((text) =>
        expect(large.map(format)).toContain(text)
      );
      // What is not drawn is still said.
      const aloud = screen.getByRole('img').getAttribute('aria-label')!;
      expect(aloud).toContain(format(large[0]));
      expect(aloud).toContain(format(large[3]));
    }
  );

  it('says every value where there is room', () => {
    const data = long(large, format);
    renderAt(700, data);
    expect(clear(data, 700)).toEqual(large.map(format));
  });
});

describe('a chart with nothing below zero on a narrow plot', () => {
  it('is laid out as it was, however long its values', () => {
    renderAt(326, long(large.map(Math.abs), money));
    expect(column()).toBeCloseTo(326 * 0.35, 0);
    expect(said()).toHaveLength(4);
  });
});

describe('a given domain that cuts negative values off', () => {
  it.each([
    [0, 100, [40, -25, 10, -60]],
    [-50, 100, [40, -80, 10, -60]],
  ])('keeps each value inside the card, from %i to %i', (low, high, values) => {
    const data: BarChartData = {
      ...rows(values),
      categories: ['Jan', 'Feb', 'Mar', 'Apr'],
      domain: [low, high],
    };
    render(tree(data, 'none'));
    expect(clear(data, WIDTH)).toEqual(values.map(String));
    // No bar leaves the axis.
    const [start] = axis(low, high);
    ends().forEach(({ from }) =>
      expect(from).toBeGreaterThanOrEqual(start - 0.5)
    );
  });
});
