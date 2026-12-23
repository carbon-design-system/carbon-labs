/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The series cap on the bar chart: at most ten series plotted whatever it is
// given, the first nine as given and the rest one neutral Other, in every
// layout; the Other chip, its names, hiding the group, a data change that
// moves a series in or out of it, the reduced and none levels, and right to
// left.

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
  MAX_SERIES,
  neutralSteps,
  paletteOther,
  paletteSeriesByMark,
  resolveChartSkin,
} from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { barModel, plottedSeries } from '../components/model';
import { huedSeries, measuredColor, seriesInk } from '../components/option';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { stacked, grouped } = CHART_FIXTURES.bar;

/**
 * The fixture's series and more like them, `count` in all: each extra one a
 * large share of the first, so every series reads as a segment of its own (a
 * hairline would fold into Other).
 *
 * @param base The fixture's series.
 * @param count How many series in all.
 * @returns The series.
 */
function more(base: readonly ChartSeries[], count: number): ChartSeries[] {
  return Array.from({ length: count }, (_, k) => {
    const own = base[k];
    if (own) {
      return own;
    }
    const lead = base[0];
    return {
      id: `extra-${k}`,
      label: `Extra ${k + 1}`,
      points: lead.points.map((p) => ({
        x: p.x,
        y: Math.round(p.y * (0.3 + 0.01 * k) * 10) / 10,
        basis: p.basis,
      })),
    };
  });
}

/** A fixture as the chart's props, with `count` series. */
function propsOf(
  set = stacked,
  layout: 'grouped' | 'stacked' = 'stacked',
  count = 12,
  extra: Partial<BarChartProps> = {}
): BarChartProps {
  const { card, data, format } = set.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: more(data.series, count),
    categories: data.categories,
    now: data.now,
    layout,
    format: { ...format, x: () => 'slot' },
    ...extra,
  };
}

let dom: PlotDom;

/**
 * Renders a chart in a theme zone, at a motion level.
 *
 * @param props The chart's props.
 * @param level The motion level.
 * @param dir The page's direction.
 * @returns The render.
 */
function mount(
  props: BarChartProps,
  level?: 'full' | 'reduced' | 'none',
  dir: 'ltr' | 'rtl' = 'ltr'
) {
  const tree = (p: BarChartProps) => (
    <div className="cds--v12-light" dir={dir}>
      <div data-motion-level={level}>
        <BarChart {...p} />
      </div>
    </div>
  );
  const view = render(tree(props));
  return { rerender: (p: BarChartProps) => view.rerender(tree(p)) };
}

const chips = () =>
  [
    ...document.querySelectorAll('.cds-chart-card__legend button'),
  ] as HTMLElement[];
const plotName = () => screen.getByRole('img').getAttribute('aria-label')!;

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

describe('the bar model past ten series', () => {
  it.each(['grouped', 'stacked'] as const)(
    'plots at most ten series in a %s layout',
    (layout) => {
      for (const count of [10, 11, 16, 128]) {
        const model = barModel({
          series: more(stacked.sizes.sm.data.series, count),
          layout,
        });
        // A stack also folds the series too small to read into Other, so it
        // may plot fewer.
        const most = Math.min(count, MAX_SERIES);
        if (layout === 'stacked') {
          expect(model.series.length).toBeLessThanOrEqual(most);
        } else {
          expect(model.series).toHaveLength(most);
        }
        expect(new Set(model.marks.map((m) => m.seriesId)).size).toBe(
          model.series.length
        );
      }
    }
  );

  it('gives Other the sum of the grouped series, so a stack reaches its true total', () => {
    const series = more(stacked.sizes.sm.data.series, 14);
    const model = barModel({ series, layout: 'stacked' });
    const total = (slot: number) =>
      series.reduce(
        (a, s) => a + (s.points.find((p) => p.x === model.slots[slot])?.y ?? 0),
        0
      );
    const top = (slot: number) =>
      Math.max(...model.marks.filter((m) => m.slot === slot).map((m) => m.hi));
    for (let slot = 0; slot < model.slots.length; slot++) {
      expect(top(slot)).toBeCloseTo(total(slot), 6);
    }
    const other = model.series[9];
    expect(other.id).toBe('other');
    expect(other.label).toBe('Other (5)');
  });

  it('takes the mean of grouped bars on request, and always sums a stack', () => {
    const series = more(grouped.sizes.sm.data.series, 12);
    const rest = series.slice(9);
    const at = (s: ChartSeries) => s.points[0].y;
    const sum = rest.reduce((a, s) => a + at(s), 0);
    const g = (
      otherValue?: 'sum' | 'mean',
      layout: 'grouped' | 'stacked' = 'grouped'
    ) => plottedSeries({ series, layout, otherValue })[9].points[0].y;
    expect(g()).toBeCloseTo(sum, 9);
    expect(g('mean')).toBeCloseTo(sum / 3, 9);
    expect(g('mean', 'stacked')).toBeCloseTo(sum, 9);
  });

  it('draws a single chart’s first series only, with no Other', () => {
    const series = more(stacked.sizes.sm.data.series, 12);
    expect(barModel({ series, layout: 'single' }).series).toHaveLength(1);
    expect(plottedSeries({ series, layout: 'single' })).toHaveLength(1);
  });

  it('keeps the mark keys of the grouped series stable, whoever is in the group', () => {
    const series = more(stacked.sizes.sm.data.series, 12);
    const before = barModel({ series, layout: 'stacked' });
    // A series moves to the front: one of the nine falls into Other.
    const next = [series[11], ...series.slice(0, 11)];
    const after = barModel({ series: next, layout: 'stacked' }, before);
    const keys = (m: typeof before) =>
      new Set(m.marks.filter((k) => k.seriesId === 'other').map((k) => k.key));
    expect(keys(after)).toEqual(keys(before));
    expect(after.series[9].id).toBe('other');
  });
});

describe('the bar chart’s colors past ten series', () => {
  it.each(['grouped', 'stacked'] as const)(
    'gives each of 4 to 9 series a palette hue of its own in a %s layout, not a shared neutral',
    (layout) => {
      for (const theme of ['light', 'dark'] as const) {
        for (let count = 4; count <= 9; count++) {
          const model = barModel({
            series: more(stacked.sizes.sm.data.series, count),
            layout,
          });
          const colors = model.series.map((_, i) =>
            measuredColor(model, undefined, resolveChartSkin(theme), theme, i)
          );
          expect(new Set(colors).size, `${count} series`).toBe(count);
          expect(colors).toEqual(paletteSeriesByMark(theme, count).large);
        }
        // Up to three series take the neutral steps, one set for both layouts.
        const three = barModel({
          series: more(stacked.sizes.sm.data.series, 3),
          layout,
        });
        expect(
          three.series.map((_, i) =>
            measuredColor(three, undefined, resolveChartSkin(theme), theme, i)
          )
        ).toEqual(neutralSteps(theme));
      }
    }
  );

  it('takes a hue of the palette for each of the first nine, in any layout, and the neutral for Other', () => {
    for (const theme of ['light', 'dark'] as const) {
      const hued = huedSeries('grouped', 'vertical', 10);
      expect(hued).toBe(true);
      const colors = Array.from({ length: 10 }, (_, i) =>
        seriesInk(hued, theme, 10, i, i === 9)
      );
      expect(new Set(colors).size).toBe(10);
      expect(colors.slice(0, 9)).toEqual(
        paletteSeriesByMark(theme, 10).large.slice(0, 9)
      );
      expect(colors[9]).toBe(paletteOther(theme));
    }
  });

  it('keeps the neutrals for up to three series', () => {
    expect(huedSeries('grouped', 'vertical', 3)).toBe(false);
    expect(huedSeries('stacked', 'vertical', 2)).toBe(false);
    expect(huedSeries('single', 'vertical', 12)).toBe(false);
    expect(huedSeries('stacked', 'horizontal', 2)).toBe(true);
  });
});

describe.each([
  ['stacked', stacked],
  ['grouped', grouped],
] as const)('the bar chart with 12 series, %s', (layout, set) => {
  it('keys at most ten series, the last the Other chip, in the series’ order', () => {
    mount(propsOf(set, layout));
    expect(chips()).toHaveLength(10);
    expect(chips().at(-1)!.textContent).toBe('Other (3)');
    expect(
      chips()
        .slice(0, 3)
        .map((c) => c.textContent)
    ).toEqual(
      more(set.sizes.sm.data.series, 12)
        .slice(0, 3)
        .map((s) => s.label)
    );
    // No control to expand the group: ten toggle buttons, and nothing else.
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(10);
  });

  it('names the group with its count, in the chip, the plot and the cursor', () => {
    mount(propsOf(set, layout));
    expect(
      screen.getByRole('button', { name: 'Other, 3 series' })
    ).toBeDefined();
    expect(plotName()).toContain('Other, 3 series');
    // The cursor's Down key walks the series: nine presses reach Other.
    const first = screen.getAllByRole('option')[0];
    act(() => first.focus());
    for (let i = 0; i < 9; i++) {
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    }
    expect(screen.getAllByRole('option')[0].getAttribute('aria-label')).toMatch(
      /Other, 3 series/
    );
  });

  it('hides the whole group from its chip, the rest staying', () => {
    mount(propsOf(set, layout));
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    expect(plotName()).toContain('Other, 3 series');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Other, 3 series' }));
    });
    expect(plotName()).not.toContain('Other, 3 series');
    expect(plotName()).toContain('Extra 4');
    expect(
      screen
        .getByRole('button', { name: 'Other, 3 series' })
        .getAttribute('aria-pressed')
    ).toBe('false');
    expect(getInstanceByDom(screen.getByRole('img'))).toBe(chart);
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Other, 3 series' }));
    });
    expect(plotName()).toContain('Other, 3 series');
  });

  it('leaves ten series alone: no Other, no regrouping', () => {
    mount(propsOf(set, layout, 10));
    expect(chips()).toHaveLength(10);
    expect(chips().some((c) => /Other/.test(c.textContent!))).toBe(false);
    expect(plotName()).not.toContain('Other');
  });

  it('moves a series in or out of Other as a data change, never replaying the entrance', () => {
    const props = propsOf(set, layout, 12);
    const { rerender } = mount(props, 'reduced');
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    // One more series in front: the ninth falls into the group.
    const first = props.series[0];
    const added: ChartSeries = { ...first, id: 'newcomer', label: 'Newcomer' };
    rerender({ ...props, series: [added, ...props.series] });
    expect(setOption).toHaveBeenCalledTimes(1);
    // A merge: the marks move from where they are.
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    expect(clear).not.toHaveBeenCalled();
    expect(getInstanceByDom(screen.getByRole('img'))).toBe(chart);
    expect(chips().at(-1)!.textContent).toBe('Other (4)');
    // And back out of it.
    rerender(props);
    expect(chips().at(-1)!.textContent).toBe('Other (3)');
    expect(clear).not.toHaveBeenCalled();
    expect(getInstanceByDom(screen.getByRole('img'))).toBe(chart);
  });

  it.each(['reduced', 'none'] as const)(
    'turns the chart’s own animation off at the %s level, as with fewer series',
    (level) => {
      mount(propsOf(set, layout), level);
      const chart = getInstanceByDom(screen.getByRole('img'))!;
      expect((chart.getOption() as { animation?: boolean }).animation).toBe(
        false
      );
    }
  );

  it('animates at the full level', () => {
    mount(propsOf(set, layout), 'full');
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    expect((chart.getOption() as { animation?: boolean }).animation).toBe(true);
  });

  it('writes the group’s words in another language through `labels`', () => {
    mount(
      propsOf(set, layout, 12, {
        labels: { other: 'Otros', otherCount: (n) => `${n} series en total` },
      })
    );
    expect(chips().at(-1)!.textContent).toBe('Otros (3)');
    expect(
      screen.getByRole('button', { name: 'Otros, 3 series en total' })
    ).toBeDefined();
    expect(plotName()).toContain('Otros, 3 series en total');
  });

  it('keeps the legend’s order and mirrors its arrows in a right-to-left page', () => {
    mount(propsOf(set, layout), undefined, 'rtl');
    expect(chips().at(-1)!.textContent).toBe('Other (3)');
    const all = chips();
    act(() => all[0].focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chips()[1]);
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement).toBe(chips().at(-1));
    // The plot stays left to right.
    expect(
      document.querySelector('.cds-bar-chart__plot')!.getAttribute('dir')
    ).toBe('ltr');
  });
});
