/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The series cap on the area chart: at most ten areas reach the draw path
// whatever it is given, the first nine as given and the rest one neutral
// Other, summed so the totals stay true; the Other chip, its names, hiding
// the group, a data change that moves a series in or out of it, the reduced
// and none levels, and right to left.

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
  groupOverflowSeries,
  paletteOther,
} from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AreaChartProps } from '../index';
import { AreaChartStory as AreaChart } from '../components/AreaChart';
import { areaModel, plotMarks, plottedSeries } from '../components/model';
import { seriesInk } from '../components/text';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { area } = CHART_FIXTURES.area;

/**
 * The fixture's series and more like them, `count` in all.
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
    return {
      id: `extra-${k}`,
      label: `Extra ${k + 1}`,
      points: base[0].points.map((p) => ({
        x: p.x,
        y: Math.round(p.y * (0.1 + 0.02 * k) * 10) / 10,
        basis: p.basis,
      })),
    };
  });
}

/** The fixture as the chart's props, with `count` series. */
function propsOf(
  count = 12,
  extra: Partial<AreaChartProps> = {}
): AreaChartProps {
  const { card, data, format } = area.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: more(data.series, count),
    now: data.now,
    regions: data.regions,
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
  props: AreaChartProps,
  level?: 'full' | 'reduced' | 'none',
  dir: 'ltr' | 'rtl' = 'ltr'
) {
  const tree = (p: AreaChartProps) => (
    <div className="cds--v12-light" dir={dir}>
      <div data-motion-level={level}>
        <AreaChart {...p} />
      </div>
    </div>
  );
  const view = render(tree(props));
  return { rerender: (p: AreaChartProps) => view.rerender(tree(p)) };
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

describe('the area model past ten series', () => {
  it.each([10, 11, 16, 128])(
    'hands the draw path at most ten series, given %i',
    (count) => {
      const model = areaModel({
        series: more(area.sizes.sm.data.series, count),
      });
      expect(model.lines).toHaveLength(Math.min(count, MAX_SERIES));
      expect(plotMarks(model)).toHaveLength(2 * Math.min(count, MAX_SERIES));
    }
  );

  it('sums the grouped series at each time, so the total stays true', () => {
    const series = more(area.sizes.sm.data.series, 16);
    const model = areaModel({ series });
    const other = model.lines[9];
    expect(other.id).toBe('other');
    expect(other.label).toBe('Other (7)');
    expect(other.grouped).toBe(7);
    for (const p of other.points) {
      const sum = series
        .slice(9)
        .reduce((a, s) => a + (s.points.find((q) => q.x === p.x)?.y ?? 0), 0);
      expect(p.y).toBeCloseTo(sum, 6);
    }
  });

  it('colors the first nine from the palette and Other in the neutral', () => {
    for (const theme of ['light', 'dark'] as const) {
      const lines = Array.from({ length: 10 }, (_, i) =>
        seriesInk(theme, 10, i, i === 9)
      );
      expect(new Set(lines.map((c) => c.line)).size).toBe(10);
      expect(lines[9]).toEqual({
        line: paletteOther(theme),
        wash: paletteOther(theme),
        projected: paletteOther(theme),
      });
    }
  });

  it('reads a grouped series on its own line where it has no point: a ragged grid does not dip', () => {
    // Nine series on the grid 0, 10, 20; two more, one with no point at 10
    // and one with points only at 10 and 20.
    const grid = [0, 10, 20];
    const flat = (id: string, xs: number[], y: number): ChartSeries => ({
      id,
      label: id,
      points: xs.map((x) => ({ x, y })),
    });
    const series = [
      ...Array.from({ length: 9 }, (_, k) => flat(`s${k}`, grid, 1)),
      flat('a', [0, 20], 10),
      flat('b', [10, 20], 4),
    ];
    const model = areaModel({ series });
    const other = model.lines[9];
    // At 10: a's line between its points (10) plus b's own point (4). A
    // gap would count b alone, and the Other area would dip to 4 there.
    expect(other.points.map((p) => [p.x, p.y])).toEqual([
      [0, 14],
      [10, 14],
      [20, 14],
    ]);
    expect(plottedSeries({ series })[9].points.map((p) => p.y)).toEqual([
      14, 14, 14,
    ]);
    const gap = groupOverflowSeries(series, { between: 'gap' }).other!.points;
    expect(gap.map((p) => [p.x, p.y])).toEqual([
      [0, 10],
      [10, 4],
      [20, 14],
    ]);
  });

  it('plots a series that is already grouped as it is', () => {
    const series = more(area.sizes.sm.data.series, 12);
    const once = plottedSeries({ series });
    expect(plottedSeries({ series: once })).toBe(once);
  });

  it('takes the mean of the group on request', () => {
    const series = more(area.sizes.sm.data.series, 12);
    const sum = plottedSeries({ series })[9].points[0].y;
    const mean = plottedSeries({ series, otherValue: 'mean' })[9].points[0].y;
    expect(mean).toBeCloseTo(sum / 3, 9);
  });

  it('keeps the group’s marks keyed the same, whoever is in it', () => {
    const series = more(area.sizes.sm.data.series, 12);
    const before = plotMarks(areaModel({ series }));
    const after = plotMarks(
      areaModel({ series: [series[11], ...series.slice(0, 11)] })
    );
    const other = (marks: typeof before) =>
      marks.filter((m) => m.key.startsWith('other')).map((m) => m.key);
    expect(other(after)).toEqual(other(before));
    expect(other(after)).toEqual(['other', 'other:projected']);
  });
});

describe('the area chart with 12 series', () => {
  it('keys at most ten series, the last the Other chip, with no control to expand it', () => {
    mount(propsOf());
    expect(chips()).toHaveLength(10);
    expect(chips().at(-1)!.textContent).toBe('Other (3)');
    expect(chips()[0].textContent).toBe('Region A');
    expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(10);
  });

  it('names the group with its count, in the chip, the plot and the cursor', () => {
    mount(propsOf());
    expect(
      screen.getByRole('button', { name: 'Other, 3 series' })
    ).toBeDefined();
    expect(plotName()).toContain('Other, 3 series');
    act(() => screen.getAllByRole('option')[0].focus());
    for (let i = 0; i < 9; i++) {
      fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
    }
    expect(screen.getAllByRole('option')[0].getAttribute('aria-label')).toMatch(
      /Other, 3 series/
    );
  });

  it('hides the whole group from its chip, the rest staying', () => {
    mount(propsOf());
    expect(plotName()).toContain('Other, 3 series');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Other, 3 series' }));
    });
    expect(plotName()).not.toContain('Other, 3 series');
    expect(plotName()).toContain('Region A');
    expect(
      screen
        .getByRole('button', { name: 'Other, 3 series' })
        .getAttribute('aria-pressed')
    ).toBe('false');
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Other, 3 series' }));
    });
    expect(plotName()).toContain('Other, 3 series');
  });

  it('leaves ten series alone: no Other', () => {
    mount(propsOf(10));
    expect(chips()).toHaveLength(10);
    expect(plotName()).not.toContain('Other');
  });

  it('moves a series in or out of Other as a data change, never replaying the entrance', () => {
    const props = propsOf(12);
    const { rerender } = mount(props, 'reduced');
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    const added: ChartSeries = {
      ...props.series[0],
      id: 'newcomer',
      label: 'Newcomer',
    };
    rerender({ ...props, series: [added, ...props.series] });
    expect(setOption).toHaveBeenCalledTimes(1);
    // A merge: the areas move from where they are.
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    expect(clear).not.toHaveBeenCalled();
    expect(getInstanceByDom(screen.getByRole('img'))).toBe(chart);
    expect(chips().at(-1)!.textContent).toBe('Other (4)');
    rerender(props);
    expect(chips().at(-1)!.textContent).toBe('Other (3)');
    expect(clear).not.toHaveBeenCalled();
    expect(getInstanceByDom(screen.getByRole('img'))).toBe(chart);
  });

  it.each(['full', 'reduced', 'none'] as const)(
    'sets the chart’s own animation as it does with two series, at the %s level',
    (level) => {
      const flag = () =>
        (
          getInstanceByDom(screen.getByRole('img'))!.getOption() as {
            animation?: boolean;
          }
        ).animation;
      mount(propsOf(2), level);
      const two = flag();
      cleanup();
      mount(propsOf(), level);
      expect(flag()).toBe(two);
      if (level !== 'full') {
        expect(two).toBe(false);
      }
    }
  );

  it('writes the group’s words in another language through `labels`', () => {
    mount(
      propsOf(12, {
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
    mount(propsOf(), undefined, 'rtl');
    expect(chips().at(-1)!.textContent).toBe('Other (3)');
    act(() => chips()[0].focus());
    fireEvent.keyDown(document.activeElement!, { key: 'ArrowLeft' });
    expect(document.activeElement).toBe(chips()[1]);
    fireEvent.keyDown(document.activeElement!, { key: 'End' });
    expect(document.activeElement).toBe(chips().at(-1));
    expect(
      document.querySelector('.cds-area-chart__plot')?.getAttribute('dir') ??
        'ltr'
    ).toBe('ltr');
  });
});
