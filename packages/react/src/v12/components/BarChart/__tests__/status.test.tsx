/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// Color and status on a real bar chart, in both themes: bars are neutral
// until the data gives a status, a rise or a fall colors nothing, a status
// comes with a shape and a word, and category hues are asked for.

import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartSeries } from '@carbon-labs/react-charts';
import { chartStatusEdge, measuredRamp } from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { SERIES } from '../components/option';
import { installPlotDom, type PlotDom } from './plot-dom';

/** One series that rises and falls, with the statuses given by place. */
function seriesOf(
  kinds: Record<number, 'success' | 'warning' | 'danger'> = {}
): ChartSeries[] {
  return [
    {
      id: 'jobs',
      label: 'Jobs',
      points: [20, 60, 10, 80].map((y, i) => ({
        x: i,
        y,
        basis: 'measured' as const,
        ...(kinds[i] ? { kind: kinds[i] } : null),
      })),
    },
  ];
}

const CATEGORIES = ['North', 'South', 'East', 'West'];

function propsOf(extra: Partial<BarChartProps> = {}): BarChartProps {
  return {
    title: 'Queue',
    series: seriesOf(),
    format: { x: (x: number) => `Slot ${x + 1}`, y: (y: number) => `${y}` },
    ...extra,
  };
}

let dom: PlotDom;

beforeEach(() => {
  dom = installPlotDom();
  Element.prototype.getAnimations ??= () => [];
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  };
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const api = {
  coord: ([x, y]: number[]) => [x * 10, 300 - y * 3],
  getWidth: () => 400,
  getHeight: () => 300,
};

/** Each bar as the option's render function draws it. */
function bars(): Loose[] {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const series = (chart.getOption() as Loose).series.find(
    (s: Loose) => s.id === SERIES.bars
  );
  return series.data.map((_: unknown, dataIndex: number) =>
    series.renderItem({ dataIndex }, api)
  );
}
const fills = () => bars().map((b) => b.children[0].style.fill);
const keyWords = () =>
  [...document.querySelectorAll('.cds-bar-chart__statuses li')].map(
    (li) => li.textContent
  );
const mount = (props: BarChartProps, theme = 'light') =>
  render(
    <div className={`cds--v12-${theme}`}>
      <BarChart {...props} />
    </div>
  );

describe.each(['light', 'dark'] as const)('bar status, %s', (theme) => {
  it('draws bars that rise and fall in the neutral, with no key', () => {
    mount(propsOf(), theme);
    for (const fill of fills()) {
      expect(measuredRamp(theme)).toContain(fill);
    }
    expect(new Set(fills()).size).toBe(1);
    expect(keyWords()).toEqual([]);
    expect(bars()[0].children).toHaveLength(3);
  });

  it('colors only the bars whose data has a status, with shape and word', () => {
    mount(propsOf({ series: seriesOf({ 1: 'warning', 3: 'danger' }) }), theme);
    const [a, b, c, d] = fills();
    expect(a).toBe(c);
    expect(measuredRamp(theme)).toContain(a);
    expect(new Set([a, b, d]).size).toBe(3);

    // The shape: a diamond (four corners) and a square, none on the others.
    const marks = bars().map((bar) => bar.children[3].children[1]);
    expect(marks.map((m) => m.invisible)).toEqual([true, false, true, false]);
    expect(marks[1].style.fill).toBe(b);
    expect(marks[1].shape.points).toHaveLength(4);
    expect(marks[1].shape.points[0][0]).not.toBe(marks[1].shape.points[1][0]);

    // The word: in the key, the plot's name and the slot's name.
    expect(keyWords()).toEqual(['Warning', 'Critical']);
    const summary = screen.getByRole('img').getAttribute('aria-label');
    expect(summary).toContain('Warning: Slot 2.');
    expect(summary).toContain('Critical: Slot 4.');
    const names = screen
      .getAllByRole('option')
      .map((o) => o.getAttribute('aria-label') ?? o.textContent);
    expect(names[1]).toContain('Warning');
    expect(names[0]).not.toContain('Warning');
  });

  it('edges the warning’s key in the tooltip where the tooltip is light', () => {
    mount(propsOf({ series: seriesOf({ 1: 'warning' }) }), theme);
    act(() => {
      (
        getInstanceByDom(screen.getByRole('img'))! as unknown as {
          trigger: (type: string, event: unknown) => void;
        }
      ).trigger('mouseover', { seriesId: SERIES.hover, dataIndex: 1 });
    });
    const mark = document.querySelector<SVGElement>(
      '.cds-chart-hover__key [data-status="warning"] > *'
    )!;
    // The tooltip takes the theme opposite the card's.
    const edge = chartStatusEdge('warning', 'light', { classic: false })!;
    expect(mark.getAttribute('style')).toContain(
      `stroke:${theme === 'dark' ? edge.stroke : 'none'}`
    );
  });

  it('keys and says the chart’s own status once, with no mark on each bar', () => {
    mount(propsOf({ kind: 'danger' }), theme);
    expect(new Set(fills()).size).toBe(1);
    expect(measuredRamp(theme)).not.toContain(fills()[0]);
    expect(bars()[0].children).toHaveLength(3);
    expect(keyWords()).toEqual(['Critical']);
    const summary = screen.getByRole('img').getAttribute('aria-label');
    expect(summary).toMatch(/Critical\.$/);
  });

  it('gives each category a hue only when asked', () => {
    mount(propsOf({ categories: CATEGORIES }), theme);
    expect(new Set(fills()).size).toBe(1);
    cleanup();
    mount(propsOf({ categories: CATEGORIES, seriesColors: 'category' }), theme);
    expect(new Set(fills()).size).toBe(4);
  });
});
