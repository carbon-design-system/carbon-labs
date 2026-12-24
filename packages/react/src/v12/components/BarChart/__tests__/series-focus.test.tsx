/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A series in focus from the legend stands out most from the card. In grays
// alone the others dim far enough for the lightest gray in focus to stay ahead
// of the darkest one behind it; a hued, status or v11 chart keeps the legend's
// own dim. A hovered column of several gray series keeps their grays. Read from the bars the chart drew, composited on the card.

import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import {
  CHART_DESIGN,
  CHART_TOKEN_VALUES,
  contrastRatio,
  oklchToHex,
  resolveChartSkin,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import type { PlotOptions } from '@carbon-labs/react-charts/plot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { SERIES } from '../components/option';
import { grayDim } from '../components/shared/seriesDim';
import { compiled, rule } from '../../Charts/__tests__/scss';
import { installPlotDom, type PlotDom } from './plot-dom';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** What the chart last gave the plot, for its texture's shapes. */
const seen = vi.hoisted(() => ({ options: null as unknown }));

vi.mock('@carbon-labs/react-charts/plot', async (original) => {
  const real =
    await original<typeof import('@carbon-labs/react-charts/plot')>();
  return {
    ...real,
    usePlot: (options: PlotOptions<unknown>) => {
      seen.options = options;
      return real.usePlot(options);
    },
  };
});

/** The stylesheet's dim level for a gray chart. */
const SHEET = compiled('BarChart/components/bar-chart.scss');
const LEVEL = Number(
  rule(SHEET, '.cds-bar-chart__plot[data-gray]')['--cds-chart-gray-dim']
);

/** Two series to read and two too small to, which fold into Other (2). */
const FOLDED: ChartSeries[] = [
  ['done', 52, 61],
  ['queued', 28, 24],
  ['retried', 4, 3],
  ['canceled', 3, 4],
].map(([id, a, b]) => ({
  id: String(id),
  label: String(id),
  points: [
    { x: 0, y: Number(a) },
    { x: 1, y: Number(b) },
  ],
}));

/** Three series of a size. */
const THREE: ChartSeries[] = FOLDED.slice(0, 3).map((s, i) => ({
  ...s,
  points: s.points.map((p) => ({ ...p, y: 30 + 5 * i })),
}));

let dom: PlotDom;

beforeEach(() => {
  dom = installPlotDom();
  Element.prototype.getAnimations ??= () => [];
  // The one rule of the chart's stylesheet the dim reads.
  const style = document.createElement('style');
  style.textContent = `.cds-bar-chart__plot[data-gray] { --cds-chart-gray-dim: ${LEVEL}; }`;
  document.head.appendChild(style);
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.head.querySelectorAll('style').forEach((s) => s.remove());
  document.body.innerHTML = '';
});

/**
 * Mounts a chart at the motion level none, where the dim lands at once.
 *
 * @param theme The card's theme.
 * @param props The chart's props.
 */
function mount(theme: 'light' | 'dark', props: Partial<BarChartProps>): void {
  render(
    <div className={`cds--v12-${theme}`}>
      <div data-motion-level="none">
        <BarChart
          title="Jobs"
          series={THREE}
          categories={['Mon', 'Tue']}
          {...props}
        />
      </div>
    </div>
  );
}

/** The first slot's bars as drawn: each series' fill and opacity. */
function bars(): { id: string; fill: string; opacity: number }[] {
  const chart = getInstanceByDom(screen.getByRole('img')) as unknown as Loose;
  const data = chart
    .getModel()
    .getSeries()
    .find((s: Loose) => s.id === SERIES.bars)
    .getData();
  const out: { id: string; fill: string; opacity: number }[] = [];
  for (let i = 0; i < data.count(); i++) {
    const el = data.getItemGraphicEl(i).childAt(0);
    out.push({
      id: String(data.getId(i)),
      fill: el.style.fill,
      // The rescaled dim lands a floating-point hair off its value.
      opacity: +(el.style.opacity ?? 1).toFixed(4),
    });
  }
  return out;
}

/** The legend's chips. */
const chips = () => [
  ...document.querySelectorAll<HTMLElement>('.cds-chart-legend__chip'),
];

/**
 * A color at an opacity over another, as the canvas composites it.
 *
 * @returns `#rrggbb`.
 */
const over = (color: string, under: string, a: number) =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(
        a * parseInt(color.slice(i, i + 2), 16) +
          (1 - a) * parseInt(under.slice(i, i + 2), 16)
      )
        .toString(16)
        .padStart(2, '0')
    )
    .join('');

it('rescales the legend’s dim to the gray one, rest to rest', () => {
  expect(LEVEL).toBeLessThan(CHART_DESIGN.legend.dim);
  expect(grayDim(1, LEVEL)).toBe(1);
  expect(grayDim(CHART_DESIGN.legend.dim, LEVEL)).toBeCloseTo(LEVEL, 6);
  // No level, no change.
  expect(grayDim(CHART_DESIGN.legend.dim, NaN)).toBe(CHART_DESIGN.legend.dim);
});

describe.each(['light', 'dark'] as const)('gray bars in %s', (theme) => {
  const card = oklchToHex(CHART_TOKEN_VALUES[theme].surface);

  it.each([
    ['a stack of two and Other', { series: FOLDED, layout: 'stacked' }],
    ['three grouped series', { series: THREE, layout: 'grouped' }],
    ['two stacked series', { series: THREE.slice(0, 2), layout: 'stacked' }],
  ] as const)(
    'keep the series in focus ahead of the rest: %s',
    (_name, props) => {
      mount(theme, props);
      const count = chips().length;
      for (let k = 0; k < count; k++) {
        // The keyboard and the pointer take the same way to the focus.
        act(() => chips()[k].focus());
        const drawn = bars().filter((b) => b.id.endsWith(':0'));
        const seen = drawn.map((b) => ({
          ...b,
          ratio: contrastRatio(over(b.fill, card, b.opacity), card),
        }));
        const on = seen.filter((b) => b.opacity === 1);
        const off = seen.filter((b) => b.opacity < 1);
        expect(on).toHaveLength(1);
        expect(off).toHaveLength(count - 1);
        for (const b of off) {
          expect(on[0].ratio, `${on[0].id} over ${b.id}`).toBeGreaterThan(
            b.ratio * 1.25
          );
          // Still there to see.
          expect(b.ratio, b.id).toBeGreaterThan(1.25);
        }
        act(() => chips()[k].blur());
      }
    }
  );

  // A projected bar is a texture over the canvas, which the dim on the
  // canvas' elements never reaches: its reveal has to carry the same level.
  it('dim a projected bar’s texture to the same level', () => {
    mount(theme, {
      layout: 'grouped',
      series: THREE.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p, basis: 'projected' as const })),
      })),
    });
    act(() => chips()[0].focus());
    const chart = getInstanceByDom(screen.getByRole('img')) as Loose;
    const shapes = (seen.options as PlotOptions<never>).fill!.shapes(chart, {
      dissolve: () => 1,
      reveal: { progress: () => 0 },
      skin: resolveChartSkin(theme),
      theme,
    } as Loose as never)!;
    const reveals = shapes.map((s) => s.reveal!);
    // Two slots: the series in focus whole, the other two at the gray dim.
    expect(reveals.filter((r) => r === 1)).toHaveLength(2);
    expect(reveals.filter((r) => Math.abs(r - LEVEL) < 1e-6)).toHaveLength(4);
  });

  it('dim the same under the pointer', () => {
    mount(theme, { layout: 'grouped' });
    fireEvent.pointerEnter(chips()[2], { pointerType: 'mouse' });
    const opacities = new Set(bars().map((b) => b.opacity));
    expect([...opacities].sort()).toEqual([LEVEL, 1]);
  });

  it.each([
    [
      'hued',
      {
        series: [...THREE, { ...THREE[0], id: 'more', label: 'more' }],
        layout: 'grouped',
        seriesColors: 'category',
      },
    ],
    [
      'status',
      {
        layout: 'grouped',
        series: THREE.map((s) => ({
          ...s,
          points: s.points.map((p) => ({ ...p, kind: 'danger' as const })),
        })),
      },
    ],
  ] as const)('leave a %s chart on the legend’s dim', (_name, props) => {
    mount(theme, props as Partial<BarChartProps>);
    act(() => chips()[0].focus());
    const opacities = new Set(bars().map((b) => b.opacity));
    expect([...opacities].sort()).toEqual([CHART_DESIGN.legend.dim, 1]);
  });

  it('leaves a v11 chart on the legend’s dim', () => {
    const style = document.createElement('style');
    style.textContent = '* { --cds-chart-classic: none; }';
    document.head.appendChild(style);
    mount(theme, { layout: 'grouped' });
    act(() => chips()[0].focus());
    const opacities = new Set(bars().map((b) => b.opacity));
    expect([...opacities].sort()).toEqual([CHART_DESIGN.legend.dim, 1]);
  });
});

// The column under the cursor: its wash marks it. Its bars also take a color
// step, except where several series are told apart by their grays.
describe.each(['light', 'dark'] as const)('a hovered column in %s', (theme) => {
  /** The first slot's fills, at rest and with the cursor on it. */
  function hovered(): { rest: string[]; on: string[] } {
    // One series draws its bars by slot alone, several by series and slot.
    const fills = () =>
      bars()
        .filter((b) => b.id === '0' || b.id.endsWith(':0'))
        .map((b) => b.fill);
    const rest = fills();
    expect(rest).not.toHaveLength(0);
    act(() => screen.getAllByRole('option')[0].focus());
    expect(
      document.querySelector<HTMLElement>('.cds-bar-chart__band')!.style.opacity
    ).toBe('1');
    return { rest, on: fills() };
  }

  it.each([
    ['grouped', { layout: 'grouped' }],
    ['stacked', { layout: 'stacked' }],
  ] as const)('keeps several gray series’ fills, %s', (_name, props) => {
    mount(theme, props);
    const { rest, on } = hovered();
    expect(on).toEqual(rest);
  });

  it.each([
    ['one series', { series: THREE.slice(0, 1) }],
    ['three series with no layout, which draws the first', {}],
    [
      'a status chart',
      {
        layout: 'grouped',
        series: THREE.map((s) => ({
          ...s,
          points: s.points.map((p) => ({ ...p, kind: 'danger' as const })),
        })),
      },
    ],
  ] as const)('steps the fills of %s', (_name, props) => {
    mount(theme, props as Partial<BarChartProps>);
    const { rest, on } = hovered();
    on.forEach((fill, i) => expect(fill).not.toBe(rest[i]));
  });

  it('steps a v11 chart’s fills', () => {
    const style = document.createElement('style');
    style.textContent = '* { --cds-chart-classic: none; }';
    document.head.appendChild(style);
    mount(theme, { layout: 'grouped' });
    const { rest, on } = hovered();
    on.forEach((fill, i) => expect(fill).not.toBe(rest[i]));
  });
});
