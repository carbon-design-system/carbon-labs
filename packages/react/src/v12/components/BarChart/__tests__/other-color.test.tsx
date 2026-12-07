/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The Other series as the plot draws it, in both themes: its bars take the
// palette's neutral and the first nine their palette hues, whatever the
// layout, and the projected tooltip's key is the neutral too. Read from the
// option's own render functions, so a color forced back to a palette slot
// fails here.

import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartSeries } from '@carbon-labs/react-charts';
import { paletteOther, paletteSeriesByMark } from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { SERIES } from '../components/option';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { stacked, grouped } = CHART_FIXTURES.bar;

/** The fixture's series and more like them, `count` in all. */
function more(base: readonly ChartSeries[], count: number): ChartSeries[] {
  return Array.from({ length: count }, (_, k) => {
    const lead = base[0];
    return (
      base[k] ?? {
        id: `extra-${k}`,
        label: `Extra ${k + 1}`,
        points: lead.points.map((p) => ({
          x: p.x,
          y: Math.round(p.y * (0.3 + 0.01 * k) * 10) / 10,
          basis: p.basis,
        })),
      }
    );
  });
}

function propsOf(
  set: typeof stacked,
  layout: 'grouped' | 'stacked'
): BarChartProps {
  const { card, data, format } = set.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: more(data.series, 12),
    categories: data.categories,
    now: data.now,
    layout,
    format: { ...format, x: () => 'slot' },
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

/** A canvas-less api: a value's pixel, and the plot's size. */
const api = {
  coord: ([x, y]: number[]) => [x * 10, 300 - y * 4],
  getWidth: () => 400,
  getHeight: () => 300,
};

/**
 * The fill of a bar's measured rect, as the option's render function draws it.
 *
 * @param key The mark's key prefix, `other:` or a series id.
 * @returns The fill.
 */
function measuredFill(key: string): string {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const series = (chart.getOption() as Loose).series.find(
    (s: Loose) => s.id === SERIES.bars
  );
  const index = series.data.findIndex((d: Loose) => d.id.startsWith(key));
  expect(index, key).toBeGreaterThanOrEqual(0);
  const item = series.renderItem({ dataIndex: index }, api);
  return item.children[0].style.fill;
}

describe.each([
  ['stacked', stacked],
  ['grouped', grouped],
] as const)('the %s bars’ colors with 12 series', (layout, set) => {
  it.each(['light', 'dark'] as const)(
    'draws the first nine in their hues and Other in the neutral, in the %s theme',
    (theme) => {
      render(
        <div className={`cds--v12-${theme}`}>
          <BarChart {...propsOf(set, layout)} />
        </div>
      );
      const hues = paletteSeriesByMark(theme, 10).large;
      const ids = more(set.sizes.sm.data.series, 12).map((s) => s.id);
      ids.slice(0, 9).forEach((id, i) => {
        expect(measuredFill(`${id}:`), `series ${i}`).toBe(hues[i]);
      });
      expect(measuredFill('other:')).toBe(paletteOther(theme));
      expect(paletteOther(theme)).not.toBe(hues[9]);
    }
  );

  it.each(['light', 'dark'] as const)(
    'keys Other in the neutral in the projected tooltip, in the %s theme',
    (theme) => {
      render(
        <div className={`cds--v12-${theme}`}>
          <BarChart {...propsOf(set, layout)} />
        </div>
      );
      const options = screen.getAllByRole('option');
      act(() => options[options.length - 1].focus());
      fireEvent.keyDown(document.activeElement!, { key: 'End' });
      const rows = [
        ...document.querySelectorAll('.cds-chart-hover__row'),
      ] as HTMLElement[];
      const row = rows.find((r) => r.textContent?.includes('Other (3)'));
      expect(row, 'the Other row').toBeDefined();
      const key = row!.querySelector('.cds-chart-hover__key svg')!.outerHTML;
      expect(key.toLowerCase()).toContain(paletteOther(theme));
      // A row of a palette series is not the neutral.
      const first = rows.find((r) => r.textContent?.includes('Extra 4'))!;
      expect(
        first
          .querySelector('.cds-chart-hover__key svg')!
          .outerHTML.toLowerCase()
      ).not.toContain(paletteOther(theme));
    }
  );
});
