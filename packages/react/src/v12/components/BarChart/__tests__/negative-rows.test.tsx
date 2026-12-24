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
