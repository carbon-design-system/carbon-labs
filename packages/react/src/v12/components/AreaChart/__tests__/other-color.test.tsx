/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The Other area as the plot draws it, in both themes: its line and wash take
// the palette's neutral and the first nine their palette hues, and the
// projected tooltip's key is the neutral too. Read from the option's own
// render functions, so a color forced back to a palette slot fails here.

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
import {
  PALETTE_NEUTRALS,
  paletteColor,
  paletteOther,
  paletteSeriesByMark,
  chartKeyColor,
  resolveChartSkin,
} from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AreaChartProps } from '../index';
import { AreaChartStory as AreaChart } from '../components/AreaChart';
import { tipKey } from '../../Charts/__tests__/tip-keys';
import { SERIES } from '../components/option';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { area } = CHART_FIXTURES.area;

/** The fixture's series and more like them, `count` in all. */
function more(base: readonly ChartSeries[], count: number): ChartSeries[] {
  return Array.from({ length: count }, (_, k) => {
    return (
      base[k] ?? {
        id: `extra-${k}`,
        label: `Extra ${k + 1}`,
        points: base[0].points.map((p) => ({
          x: p.x,
          y: Math.round(p.y * (0.1 + 0.02 * k) * 10) / 10,
          basis: p.basis,
        })),
      }
    );
  });
}

function propsOf(): AreaChartProps {
  const { card, data, format } = area.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: more(data.series, 12),
    now: data.now,
    regions: data.regions,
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

const api = {
  coord: ([x, y]: number[]) => [x, y],
  getWidth: () => 400,
  getHeight: () => 300,
};

/** `#rrggbb` as the `r,g,b` an alpha color spells. */
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');

/**
 * What a series' line and wash are drawn in, from the option's render
 * functions (no entrance: the motion level is none).
 *
 * @param id The series' id.
 * @returns The line's stroke, and the wash's fill as text.
 */
function inkOf(id: string): { stroke: string; wash: string } {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const all = (chart.getOption() as Loose).series as Loose[];
  const read = (name: string) => {
    const series = all.find((s) => s.id === name)!;
    const index = series.data.findIndex((d: Loose) => d.id === id);
    expect(index, `${name} ${id}`).toBeGreaterThanOrEqual(0);
    return series.renderItem({ dataIndex: index }, api);
  };
  return {
    stroke: read(SERIES.lines).children[0].style.stroke,
    wash: JSON.stringify(read(SERIES.washes).children[0].style.fill),
  };
}

describe.each(['light', 'dark'] as const)(
  'the area chart’s colors with 12 series, in the %s theme',
  (theme) => {
    const tip = theme === 'light' ? 'dark' : 'light';
    const mount = () =>
      render(
        <div className={`cds--v12-${theme}`}>
          <div data-motion-level="none">
            <AreaChart {...propsOf()} />
          </div>
        </div>
      );

    it('draws the first nine in their hues and Other in the neutral', () => {
      mount();
      const lines = paletteSeriesByMark(theme, 10).small;
      const washes = paletteSeriesByMark(theme, 10).large;
      const ids = more(area.sizes.sm.data.series, 12).map((s) => s.id);
      ids.slice(0, 9).forEach((id, i) => {
        const ink = inkOf(id);
        expect(ink.stroke, `line ${i}`).toBe(lines[i]);
        expect(ink.wash, `wash ${i}`).toContain(rgb(washes[i]));
      });
      const other = inkOf('other');
      expect(other.stroke).toBe(paletteOther(theme));
      expect(other.wash).toContain(rgb(paletteOther(theme)));
      expect(paletteOther(theme)).not.toBe(lines[9]);
    });

    it('keys Other in the tooltip theme’s neutral in the projected tooltip', () => {
      mount();
      const options = screen.getAllByRole('option');
      act(() => options[0].focus());
      fireEvent.keyDown(document.activeElement!, { key: 'End' });
      const rows = [
        ...document.querySelectorAll('.cds-chart-hover__row'),
      ] as HTMLElement[];
      const keyOf = (text: string) =>
        rows
          .find((r) => r.textContent?.includes(text))!
          .querySelector('.cds-chart-hover__key svg')!.outerHTML;
      const neutral = chartKeyColor(
        theme,
        resolveChartSkin(theme),
        paletteOther(theme)
      );
      expect(tipKey(neutral, tip)).toBe(paletteOther(tip));
      expect(keyOf('Other (3)')).toContain(neutral);
      expect(keyOf('Region B')).not.toContain(neutral);
    });

    it('keys two gray lines in the tooltip theme’s neutrals', () => {
      render(
        <div className={`cds--v12-${theme}`}>
          <div data-motion-level="none">
            <AreaChart
              {...propsOf()}
              series={more(area.sizes.sm.data.series, 2)}
            />
          </div>
        </div>
      );
      act(() => screen.getAllByRole('option')[0].focus());
      const strokes = [
        ...document.querySelectorAll('.cds-chart-hover__key line'),
      ].map((l) => tipKey(l.getAttribute('stroke'), tip));
      const small = PALETTE_NEUTRALS[tip].small;
      expect(strokes).toEqual(
        [small[0], small[small.length - 1]].map(paletteColor)
      );
    });
  }
);

describe('the area chart in a v11 theme', () => {
  it('keeps the palette hues for two series', () => {
    const style = document.createElement('style');
    style.textContent = '* { --cds-chart-classic: none; }';
    document.head.appendChild(style);
    const props = propsOf();
    render(
      <div className="cds--white">
        <div data-motion-level="none">
          <AreaChart {...props} series={more(area.sizes.sm.data.series, 2)} />
        </div>
      </div>
    );
    const hues = paletteSeriesByMark('light', 2).small;
    more(area.sizes.sm.data.series, 2).forEach((s, i) =>
      expect(inkOf(s.id).stroke, `line ${i}`).toBe(hues[i])
    );
    style.remove();
  });
});
