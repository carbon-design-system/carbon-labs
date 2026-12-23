/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The line chart: the area chart with its wash off. It renders on the chart
// family's card, names itself and its parts as a line chart, draws no wash
// and no projected solid, takes the area chart's props but `fill`, and keeps
// the legend, the hover, the range selector and the states.

import React, { createRef } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import { CHART_DESIGN, LINE_WIDTH } from '@carbon-labs/react-charts';
import { AreaChart } from '@carbon-labs/react-area-chart';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LineChart, type LineChartProps } from '../index';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import {
  installPlotDom,
  type PlotDom,
} from '../../AreaChart/__tests__/plot-dom';

const { area } = CHART_FIXTURES.area;

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/** A fixture as the chart's props. */
function propsOf(extra: Partial<LineChartProps> = {}): LineChartProps {
  const { card, data, format } = area.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: data.series,
    now: data.now,
    regions: data.regions,
    domain: data.domain,
    ticks: data.ticks,
    format: { ...format, x: () => 'slot' },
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

/**
 * Renders a chart in a theme zone, at the none motion level so it is at
 * rest.
 *
 * @param chart The chart.
 * @returns The render.
 */
const mount = (chart: React.ReactElement) =>
  render(
    <div className="cds--v12-light">
      <div data-motion-level="none">{chart}</div>
    </div>
  );

const chartOf = () => getInstanceByDom(screen.getByRole('img'))!;
const optionSeries = () => (chartOf().getOption() as Loose).series as Loose[];
const api = {
  coord: ([x, y]: number[]) => [x, y],
  getWidth: () => 400,
  getHeight: () => 300,
};
/** One series' drawn item at rest. */
function drawn(name: string, id: string): Loose {
  const series = optionSeries().find((s) => s.id === name)!;
  const index = series.data.findIndex((d: Loose) => d.id === id);
  expect(index, `${name} ${id}`).toBeGreaterThanOrEqual(0);
  return series.renderItem({ dataIndex: index }, api);
}
const chips = () =>
  document.querySelectorAll<HTMLElement>('.cds-chart-card__legend button');

describe('the line chart', () => {
  it('draws its plot as an image named by a summary of the data, on the card', () => {
    mount(<LineChart {...propsOf()} />);
    const plot = screen.getByRole('img');
    const name = plot.getAttribute('aria-label')!;
    expect(name).toContain('Region A');
    expect(name).toContain('Projected:');
    expect(
      screen.getByRole('group', { name: 'Requests per minute' })
    ).toBeDefined();
    expect(getInstanceByDom(plot)).toBeDefined();
  });

  it('says line, and never area, in its default words', () => {
    const { container } = mount(<LineChart {...propsOf()} />);
    expect(LineChart.displayName).toBe('LineChart');
    const words = [
      screen.getByRole('img').getAttribute('aria-label'),
      ...[...document.querySelectorAll('[aria-label]')].map((el) =>
        el.getAttribute('aria-label')
      ),
      container.textContent,
    ].join('\n');
    expect(words).not.toMatch(/\barea\b/i);
    expect(container.querySelector('.cds-line-chart')).not.toBeNull();
  });

  it('draws a line per series and no wash and no projected solid', () => {
    mount(<LineChart {...propsOf()} />);
    const washes = optionSeries().find((s) => s.id === 'washes')!;
    expect(washes.data).toHaveLength(0);
    for (const { id } of area.sizes.sm.data.series) {
      const line = drawn('lines', id).children[0];
      expect(line.name).toBe('line');
      expect(line.shape.points.length).toBeGreaterThan(1);
      const projected = drawn('projected', id);
      expect(projected.children.map((c: Loose) => c.type)).toEqual([
        'polyline',
      ]);
      expect(projected.children[0].style.lineDash).toBeDefined();
    }
  });

  it('draws what the area chart draws with its fill set to none', () => {
    mount(<AreaChart {...propsOf()} fill="none" />);
    const areaDrawn = optionSeries().map((s) => [
      s.id,
      s.data,
      s.data.map((d: Loose) =>
        JSON.stringify(s.renderItem({ dataIndex: s.data.indexOf(d) }, api))
      ),
    ]);
    cleanup();
    mount(<LineChart {...propsOf()} />);
    const lineDrawn = optionSeries().map((s) => [
      s.id,
      s.data,
      s.data.map((d: Loose) =>
        JSON.stringify(s.renderItem({ dataIndex: s.data.indexOf(d) }, api))
      ),
    ]);
    expect(lineDrawn).toEqual(areaDrawn);
  });

  it('keeps the area chart’s wash by default, as the control', () => {
    mount(<AreaChart {...propsOf()} />);
    const washes = optionSeries().find((s) => s.id === 'washes')!;
    expect(washes.data).toHaveLength(2);
  });

  it('ignores a `fill` a caller passes anyway', () => {
    const loose = { ...propsOf(), fill: 'wash' } as LineChartProps;
    mount(<LineChart {...loose} />);
    expect(optionSeries().find((s) => s.id === 'washes')!.data).toHaveLength(0);
  });

  it('takes its name from `label` and its words from `labels`', () => {
    mount(
      <LineChart
        {...propsOf({
          label: 'Requests level off in both regions',
          labels: { now: 'Today' },
        })}
      />
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Requests level off in both regions'
    );
    expect(screen.getByText('Today')).toBeDefined();
  });

  it('forwards its ref to the card and its class name beside its own', () => {
    const ref = createRef<HTMLDivElement>();
    mount(<LineChart {...propsOf({ className: 'mine' })} ref={ref} />);
    expect(ref.current).toBeInstanceOf(HTMLDivElement);
    expect(ref.current!.classList.contains('cds-line-chart')).toBe(true);
    expect(ref.current!.classList.contains('cds-area-chart')).toBe(true);
    expect(ref.current!.classList.contains('mine')).toBe(true);
  });

  it.each([
    ['loading', null],
    ['empty', 'No data to show'],
  ] as const)(
    'shows the card’s %s state in place of the plot',
    (state, text) => {
      mount(<LineChart {...propsOf({ state })} />);
      expect(screen.queryByRole('img')).toBeNull();
      if (text) {
        expect(screen.getByText(text)).toBeDefined();
      }
    }
  );
});

describe('the line chart’s legend', () => {
  it('keys each series by its line alone', () => {
    mount(<LineChart {...propsOf()} />);
    expect(chips()).toHaveLength(2);
    for (const chip of chips()) {
      expect(chip.querySelector('svg line')).not.toBeNull();
      expect(chip.querySelector('svg rect')).toBeNull();
    }
    cleanup();
    mount(<AreaChart {...propsOf()} />);
    expect(chips()[0].querySelector('svg rect')).not.toBeNull();
  });

  it('dims the other series’ lines on a chip’s hover and gives the focused one the line’s weight', () => {
    mount(<LineChart {...propsOf()} />);
    const partsOf = (name: string) => {
      const data = (
        chartOf() as unknown as {
          getModel: () => {
            getSeries: () => {
              id: string;
              getData: () => {
                count: () => number;
                getItemGraphicEl: (i: number) => {
                  traverse: (fn: (part: Loose) => void) => void;
                };
              };
            }[];
          };
        }
      )
        .getModel()
        .getSeries()
        .find((s) => s.id === name)!
        .getData();
      return Array.from({ length: data.count() }, (_, i) => {
        const found: Loose[] = [];
        data.getItemGraphicEl(i).traverse((part) => {
          if (part.style) {
            found.push(part);
          }
        });
        return found;
      });
    };
    const opacities = (parts: Loose[]) => [
      ...new Set(parts.map((p) => p.style.opacity)),
    ];
    act(() => {
      fireEvent.pointerEnter(chips()[0]);
    });
    for (const name of ['lines', 'projected']) {
      const [focused, other] = partsOf(name);
      expect(opacities(focused)).toEqual([1]);
      expect(opacities(other)).toEqual([CHART_DESIGN.legend.dim]);
      const stroke = (parts: Loose[]) =>
        parts.find((p) => p.type === 'polyline')!;
      expect(stroke(focused).style.lineWidth).toBeGreaterThan(LINE_WIDTH);
      expect(stroke(other).style.lineWidth).toBe(LINE_WIDTH);
    }
    // No wash is left to dim.
    expect(partsOf('washes')).toHaveLength(0);
  });
});

describe('the line chart’s range selector and hover', () => {
  it('shows the range selector when asked, and reads each slot by keyboard', () => {
    mount(<LineChart {...propsOf({ rangeSelector: true })} />);
    expect(screen.getByRole('slider', { name: 'Time range' })).toBeDefined();
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(area.sizes.sm.data.series[0].points.length);
    expect(options[0].getAttribute('aria-label')).toMatch(
      /^slot, Region A, [\d.]+$/
    );
    act(() => options[0].focus());
    const tip = document.querySelector<HTMLElement>('.cds-chart-hover__tip')!;
    expect(tip.hidden).toBe(false);
    expect(tip.textContent).toContain('Region B');
  });

  it('moves a data change and a new range without drawing a wash', () => {
    const view = mount(<LineChart {...propsOf()} />);
    const next = area.next.sm.data;
    view.rerender(
      <div className="cds--v12-light">
        <div data-motion-level="none">
          <LineChart {...propsOf({ series: next.series, now: next.now })} />
        </div>
      </div>
    );
    expect(optionSeries().find((s) => s.id === 'washes')!.data).toHaveLength(0);
    expect(
      drawn('lines', next.series[0].id).children[0].shape.points.length
    ).toBeGreaterThan(1);
  });
});

describe('the card’s width', () => {
  it('is the size’s by default, and the column’s with `width="fill"`', () => {
    mount(<LineChart {...propsOf()} />);
    const el = () => document.querySelector<HTMLElement>('.cds-chart-card')!;
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('380px');
    expect(el().hasAttribute('data-width')).toBe(false);
    cleanup();
    mount(<LineChart {...propsOf({ width: 'fill' })} />);
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('100%');
    expect(el().getAttribute('data-width')).toBe('fill');
  });
});
