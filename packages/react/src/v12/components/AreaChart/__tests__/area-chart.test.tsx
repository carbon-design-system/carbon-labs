/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The area chart on a real chart: each state, its accessible names, the
// keyboard cursor over its slots, the legend, a data change that travels
// without replaying the entrance, a range change that lands at once, the
// reduced and none levels, and right to left.

import React, { createRef } from 'react';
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
  LINE_WIDTH,
  type ChartState,
} from '@carbon-labs/react-charts';
import type { PlotHandle } from '@carbon-labs/react-charts/plot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AreaChartProps } from '../index';
import { AreaChartStory as AreaChart } from '../components/AreaChart';
import { SERIES } from '../components/option';
import { areaProjectedSwatch } from '../components/text';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { area } = CHART_FIXTURES.area;

/** A fixture as the chart's props. */
function propsOf(
  fixture = area.sizes.sm,
  extra: Partial<AreaChartProps> = {}
): AreaChartProps {
  const { card, data, format } = fixture;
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

/**
 * Renders a chart in a theme zone, at a motion level.
 *
 * @param props The chart's props.
 * @param level The motion level.
 * @param dir The page's direction.
 * @returns The render and the plot's handle.
 */
function mount(
  props: AreaChartProps = propsOf(),
  level?: 'full' | 'reduced' | 'none',
  dir: 'ltr' | 'rtl' = 'ltr'
) {
  const plot = createRef<PlotHandle>();
  const onMarkHover = vi.fn();
  const tree = (p: AreaChartProps) => (
    <div className="cds--v12-light" dir={dir}>
      <div data-motion-level={level}>
        <AreaChart {...p} plotRef={plot} onMarkHover={onMarkHover} />
      </div>
    </div>
  );
  const view = render(tree(props));
  return {
    plot,
    onMarkHover,
    rerender: (p: AreaChartProps) => view.rerender(tree(p)),
  };
}

const chartOf = () => getInstanceByDom(screen.getByRole('img'))!;

/** The chart instance's own events, as a test sends them. */
type Eventful = { trigger: (type: string, event: unknown) => void };
/** The pointer over a slot's hover column. */
const over = (dataIndex: number) =>
  act(() => {
    (chartOf() as unknown as Eventful).trigger('mouseover', {
      seriesId: 'hover',
      dataIndex,
    });
  });

/** The plot's tooltip, its heading, and the legend's chips. */
const tip = () => document.querySelector<HTMLElement>('.cds-chart-hover__tip')!;
const heading = () =>
  tip().querySelector('.cds-chart-hover__heading')?.textContent;
const chips = () =>
  document.querySelectorAll<HTMLElement>('.cds-chart-card__legend button');

beforeEach(() => {
  dom = installPlotDom();
  // jsdom has no Web Animations list: the card's rolling number reads it.
  Element.prototype.getAnimations ??= () => [];
  // Nor a matrix type: the rolling number reads where its roll stands.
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

describe('the area chart', () => {
  it('draws its plot as an image named by a summary of the data', () => {
    mount();
    const plot = screen.getByRole('img');
    const name = plot.getAttribute('aria-label')!;
    expect(name).toContain('Region A');
    expect(name).toContain('Projected:');
    expect(name).toContain('Maintenance');
    expect(getInstanceByDom(plot)).toBeDefined();
    expect(
      screen.getByRole('group', { name: 'Requests per minute' })
    ).toBeDefined();
  });

  it('takes its name from `label` when given', () => {
    mount(propsOf(undefined, { label: 'Requests level off in both regions' }));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Requests level off in both regions'
    );
  });

  it.each<[ChartState, string | null]>([
    ['loading', null],
    ['empty', 'No data to show'],
    ['error', 'The data couldn’t be loaded'],
  ])('shows the card’s %s state in place of the plot', (state, text) => {
    mount(propsOf(undefined, { state }));
    expect(screen.queryByRole('img')).toBeNull();
    if (text) {
      expect(screen.getByText(text)).toBeDefined();
    } else {
      expect(
        screen
          .getByRole('group', { name: 'Requests per minute' })
          .getAttribute('aria-busy')
      ).toBe('true');
    }
  });

  it('labels the rule and the region', () => {
    mount();
    expect(screen.getByText('Now')).toBeDefined();
    expect(screen.getByText('Maintenance')).toBeDefined();
  });

  describe('the region label', () => {
    /** Gives the label probe a width per character; nothing else a size. */
    function measureProbe(perChar: number) {
      return vi
        .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: HTMLElement) {
          const width = this.classList.contains('cds-area-chart__label--probe')
            ? (this.textContent ?? '').length * perChar
            : 0;
          return new DOMRect(0, 0, width, 0);
        });
    }
    const region = () =>
      document.querySelector<HTMLElement>('.cds-area-chart__label--region');
    const rule = () =>
      document.querySelector<HTMLElement>('.cds-area-chart__label--now');
    /** The fixture's region, moved to start `slots` after now, two slots wide. */
    const after = (slots: number) => {
      const { data } = area.sizes.sm;
      const slot = 10 * 60 * 1000;
      const from = data.now + slots * slot;
      return propsOf(area.sizes.sm, {
        regions: [{ from, to: from + 2 * slot, label: 'Maintenance' }],
      });
    };

    it('stays whole when the line above the plot has room', () => {
      const spy = measureProbe(1);
      mount();
      expect(region()?.textContent).toBe('Maintenance');
      spy.mockRestore();
    });

    it('is written above the plot, on the rule’s line, from its band’s start', () => {
      const spy = measureProbe(1);
      mount();
      expect(region()?.style.top).toBe(rule()?.style.top);
      expect(region()?.style.top).toBe('21px');
      expect(parseFloat(region()?.style.left ?? '')).toBeLessThan(
        parseFloat(rule()?.style.left ?? '')
      );
      spy.mockRestore();
    });

    it('is not held to its band’s width', () => {
      // 55px of text over a band two slots wide, about 40px.
      const spy = measureProbe(5);
      mount();
      expect(region()?.textContent).toBe('Maintenance');
      spy.mockRestore();
    });

    it('is cut with an ellipsis to end before the rule’s label', () => {
      const spy = measureProbe(14);
      mount();
      const text = region()?.textContent ?? '';
      expect(text.endsWith('\u2026')).toBe(true);
      expect(text.length).toBeLessThan('Maintenance'.length);
      expect('Maintenance'.startsWith(text.slice(0, -1))).toBe(true);
      spy.mockRestore();
    });

    it('is left out when not even a few letters fit, the plot’s name still saying it', () => {
      const spy = measureProbe(100);
      mount();
      expect(region()).toBeNull();
      expect(screen.getByRole('img').getAttribute('aria-label')).toContain(
        'Maintenance'
      );
      spy.mockRestore();
    });

    it('runs on to the plot’s edge when its band starts past the rule’s label', () => {
      const spy = measureProbe(5);
      mount(after(2));
      expect(region()?.textContent).toBe('Maintenance');
      spy.mockRestore();
    });

    it('gives way to the rule’s label where both need the place', () => {
      // The rule's label is 300px wide: a band that starts under it has no label.
      const spy = measureProbe(100);
      mount(after(1));
      expect(region()).toBeNull();
      expect(rule()?.textContent).toBe('Now');
      spy.mockRestore();
    });

    it('is left out when its band is out of the range in view', () => {
      const spy = measureProbe(1);
      const { data } = area.sizes.sm;
      const first = data.series[0].points[0].x;
      mount(propsOf(area.sizes.sm, { range: [first, first + 60 * 1000] }));
      expect(region()).toBeNull();
      spy.mockRestore();
    });

    it('is fitted the same in a right-to-left page', () => {
      const spy = measureProbe(14);
      mount(propsOf(), undefined, 'rtl');
      const text = region()?.textContent ?? '';
      expect(text.endsWith('\u2026')).toBe(true);
      spy.mockRestore();
    });
  });

  it('gives the keyboard one option per slot, named in words', () => {
    mount();
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(area.sizes.sm.data.series[0].points.length);
    expect(options[0].getAttribute('aria-label')).toMatch(
      /^slot, Region A, [\d.]+$/
    );
    expect(options.at(-1)!.getAttribute('aria-label')).toMatch(/projected$/);
  });

  it('moves along the slots with the keyboard, the tooltip and the seam following', async () => {
    const { onMarkHover } = mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    expect(tip().hidden).toBe(false);
    const first = tip().textContent;
    fireEvent.keyDown(options[0], { key: 'ArrowRight' });
    expect(tip().textContent).not.toBe(first);
    expect(onMarkHover).toHaveBeenLastCalledWith(
      expect.objectContaining({ slot: 1 }),
      'keyboard'
    );
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    expect(onMarkHover).toHaveBeenLastCalledWith(null, 'keyboard');
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('writes a slot’s tooltip: its basis and each series’ value', () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    expect(tip().textContent).toContain('Region A');
    expect(tip().textContent).toContain('Region B');
    expect(heading()).not.toContain('projected');
    fireEvent.keyDown(options[0], { key: 'End' });
    expect(heading()).toBe('slot · projected');
    // The text in the box: the leaving text's copy under it is for the glide.
    expect(
      tip().querySelectorAll('.sel__tip-text .cds-chart-hover__key svg')
    ).toHaveLength(2);
  });

  it('keys a projected slot’s rows as the mark looks: four whole dots, not a lattice or a cut dash', () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    const keys = () =>
      [
        ...tip().querySelectorAll('.sel__tip-text .cds-chart-hover__key svg'),
      ].map((svg) => svg.innerHTML);
    // Measured: a solid line.
    for (const key of keys()) {
      expect(key).toContain('<line');
      expect(key).not.toContain('stroke-dasharray');
    }
    fireEvent.keyDown(options[0], { key: 'End' });
    expect(heading()).toBe('slot · projected');
    for (const key of keys()) {
      // Whole dots only: four round dots a pitch of 4 apart, none cut by the
      // key's edge; no dashes.
      const dots = [
        ...key.matchAll(/<circle cx="(\d+)" cy="(\d+)" r="(\d+)"/g),
      ];
      expect(dots).toHaveLength(4);
      for (const [, cx, , r] of dots) {
        expect(Number(cx) - Number(r)).toBeGreaterThanOrEqual(0);
        expect(Number(cx) + Number(r)).toBeLessThanOrEqual(14);
      }
      expect(dots.map((d) => Number(d[1]) - Number(dots[0][1]))).toEqual([
        0, 4, 8, 12,
      ]);
      expect(key).not.toContain('stroke-dasharray');
      // The key in use is the dotted line alone, like the measured rows'
      // key is the line alone.
      expect(key).not.toContain('<rect');
    }
    // The other key, one constant away: the same whole dots on the area's
    // fill, one flat rect at a low alpha.
    const ink = { wash: 'rgb(1, 2, 3)', projected: 'rgb(4, 5, 6)' } as never;
    const onArea = areaProjectedSwatch(ink, 'area');
    expect(onArea.match(/<circle/g)).toHaveLength(4);
    expect(onArea.match(/<rect/g)).toHaveLength(1);
    expect(onArea).toMatch(/fill-opacity="0\.\d+"/);
    expect(areaProjectedSwatch(ink, 'dots')).not.toContain('<rect');
  });

  it('draws a hairline at the slot and a pip on each shown series, hollow when projected', () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    const rule = document.querySelectorAll<HTMLElement>(
      '.cds-chart-hover__rule'
    );
    expect(rule).toHaveLength(1);
    const pips = () =>
      document.querySelectorAll<HTMLElement>('.cds-chart-hover__pip');
    expect(pips()).toHaveLength(2);
    expect(pips()[0].hasAttribute('data-projected')).toBe(false);
    // Each pip sits on the rule.
    const x = parseFloat(rule[0].style.left);
    for (const p of pips()) {
      const middle = parseFloat(p.style.left) + parseFloat(p.style.width) / 2;
      expect(Math.abs(middle - x)).toBeLessThanOrEqual(1);
    }
    fireEvent.keyDown(options[0], { key: 'End' });
    expect(pips()[0].hasAttribute('data-projected')).toBe(true);
  });

  it('slides the pips with the hairline between readings, on its one clock', () => {
    const animated: {
      el: Element;
      keys: Record<string, unknown>;
      timing: { duration?: number; easing?: string };
    }[] = [];
    const proto = Element.prototype as { animate?: unknown };
    const had = Object.prototype.hasOwnProperty.call(proto, 'animate');
    const original = proto.animate;
    proto.animate = function (
      this: Element,
      keys: Record<string, unknown>,
      timing: { duration?: number; easing?: string }
    ) {
      animated.push({ el: this, keys, timing });
      return {
        cancel() {},
        finished: Promise.resolve(),
        onfinish: null,
        effect: { getComputedTiming: () => ({ progress: 0 }) },
      };
    };
    try {
      mount(propsOf(), 'full');
      const options = screen.getAllByRole('option');
      act(() => options[0].focus());
      animated.length = 0;
      fireEvent.keyDown(options[0], { key: 'End' });
      const of = (cls: string) =>
        animated.filter(
          (a) => a.el.classList.contains(cls) && a.keys && 'translate' in a.keys
        );
      const pips = of('cds-chart-hover__pip');
      const rules = of('cds-chart-hover__rule');
      expect(pips.length).toBeGreaterThan(0);
      expect(rules.length).toBeGreaterThan(0);
      // Each pip travels on the hairline's duration and curve.
      for (const p of pips) {
        expect(p.timing.duration).toBe(rules[0].timing.duration);
        expect(p.timing.easing).toBe(rules[0].timing.easing);
      }
    } finally {
      if (had) {
        proto.animate = original;
      } else {
        delete proto.animate;
      }
    }
  });

  it('dims no series on the pointer’s hover', () => {
    mount(propsOf(), 'none');
    const chart = chartOf() as unknown as {
      trigger: (type: string, event: unknown) => void;
    };
    act(() => chart.trigger('mouseover', { seriesId: 'hover', dataIndex: 2 }));
    expect(tip().hidden).toBe(false);
    for (const chip of chips()) {
      expect(
        ['', '1'].includes(
          chip.style.getPropertyValue('--cds-chart-legend-dim')
        )
      ).toBe(true);
    }
  });

  it('says a held slot’s new values after a data change', () => {
    const { rerender } = mount();
    over(2);
    const before = tip().textContent;
    const base = propsOf();
    rerender({
      ...base,
      series: base.series.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p, y: p.y + 3 })),
      })),
    });
    expect(tip().hidden).toBe(false);
    expect(tip().textContent).not.toBe(before);
  });

  it('lets a pinned tooltip go when the range leaves its slot (jsdom proves the rule goes, not its fade)', async () => {
    const xs = area.sizes.sm.data.series[0].points.map((p) => p.x);
    const { rerender } = mount();
    const canvas = document.querySelector('.cds-area-chart__canvas')!;
    act(() => {
      const e = new Event('pointerdown', { bubbles: true });
      Object.defineProperty(e, 'pointerType', { value: 'touch' });
      canvas.dispatchEvent(e);
    });
    over(xs.length - 1);
    act(() => {
      (chartOf() as unknown as Eventful).trigger('globalout', {});
    });
    expect(document.querySelectorAll('.cds-chart-hover__rule')).toHaveLength(1);
    rerender(propsOf(undefined, { range: [xs[2], xs[8]] }));
    // The rule keeps its place while the box goes, then goes. jsdom has no
    // Element.animate, so this proves only that it goes; the fade on the box's
    // clock is asserted in Charts/__tests__/hover-exit and hover-glide.
    await vi.waitFor(() =>
      expect(document.querySelectorAll('.cds-chart-hover__rule')).toHaveLength(
        0
      )
    );
  });

  it('shows the pointer’s slot, and the keyboard’s over it', () => {
    mount();
    const chart = chartOf() as unknown as {
      trigger: (type: string, event: unknown) => void;
    };
    act(() => chart.trigger('mouseover', { seriesId: 'hover', dataIndex: 2 }));
    expect(tip().hidden).toBe(false);
    const pointed = tip().textContent;
    act(() => screen.getAllByRole('option')[0].focus());
    const keyed = tip().textContent;
    expect(keyed).not.toBe(pointed);
    act(() => chart.trigger('mouseover', { seriesId: 'hover', dataIndex: 3 }));
    expect(tip().textContent).toBe(keyed);
  });

  it('emphasizes a series on its chip’s hover: the others dim to the legend’s dim, in the chips and the plot', () => {
    mount(propsOf(), 'none');
    act(() => {
      fireEvent.pointerEnter(chips()[0]);
    });
    expect(
      Number(chips()[1].style.getPropertyValue('--cds-chart-legend-dim'))
    ).toBeCloseTo(CHART_DESIGN.legend.dim, 6);
    expect(CHART_DESIGN.legend.dim).toBe(0.55);
  });

  it('dims the other series’ projected areas and lines on a chip’s hover, and gives the focused one the line’s weight', () => {
    mount(propsOf(), 'none');
    /** Each drawn item's parts of a series on the chart. */
    const partsOf = (name: string) => {
      const data = (
        chartOf() as unknown as {
          getModel: () => {
            getSeries: () => {
              id: string;
              getData: () => {
                count: () => number;
                getItemGraphicEl: (i: number) => {
                  traverse: (f: (part: GraphicPart) => void) => void;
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
        const parts: GraphicPart[] = [];
        data.getItemGraphicEl(i).traverse((part) => {
          if (part.style) {
            parts.push(part);
          }
        });
        return parts;
      });
    };
    type GraphicPart = {
      type: string;
      style: { opacity?: number; lineWidth?: number };
    };
    const opacities = (parts: GraphicPart[]) => [
      ...new Set(parts.map((p) => p.style.opacity)),
    ];
    const rest = partsOf(SERIES.projected);
    expect(rest).toHaveLength(2);
    act(() => {
      fireEvent.pointerEnter(chips()[0]);
    });
    const [focused, other] = partsOf(SERIES.projected);
    // The projected area and its dotted line, for the series not in focus,
    // take the legend's dim; the focused series stays whole.
    expect(opacities(other)).toEqual([CHART_DESIGN.legend.dim]);
    expect(opacities(focused)).toEqual([1]);
    // The dotted line takes the focus' added weight; the other keeps its own.
    const dotted = (parts: GraphicPart[]) =>
      parts.find((p) => p.type === 'polyline')!;
    expect(dotted(focused).style.lineWidth).toBeGreaterThan(LINE_WIDTH);
    expect(dotted(other).style.lineWidth).toBe(LINE_WIDTH);
    // The measured wash and line dim alike.
    for (const name of [SERIES.washes, SERIES.lines]) {
      const [on, off] = partsOf(name);
      expect(opacities(on)).toEqual([1]);
      expect(opacities(off)).toEqual([CHART_DESIGN.legend.dim]);
    }
  });

  it('travels on a data change, and never replays the entrance', () => {
    const { rerender } = mount(propsOf(), 'reduced');
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    rerender(propsOf(area.next.sm));
    expect(setOption).toHaveBeenCalledTimes(1);
    // A merge: the marks move from where they are.
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    expect(clear).not.toHaveBeenCalled();
    expect(chartOf()).toBe(chart);
  });

  it('redraws nothing when the same data comes again', () => {
    const props = propsOf();
    const { rerender } = mount(props, 'none');
    const setOption = vi.spyOn(chartOf(), 'setOption');
    rerender({ ...props, series: props.series.map((s) => ({ ...s })) });
    expect(setOption).not.toHaveBeenCalled();
  });

  it('shows a new range at once, and offers finer slots inside it', () => {
    const { data } = area.sizes.sm;
    const xs = data.series[0].points.map((p) => p.x);
    const { rerender } = mount(propsOf(), 'none');
    const setOption = vi.spyOn(chartOf(), 'setOption');
    rerender(propsOf(undefined, { range: [xs[2], xs[8]] }));
    expect(setOption).toHaveBeenCalledTimes(1);
    // An hour across the plot: the data's points sit far apart, so the
    // slots are half its step, read between the points.
    expect(screen.getAllByRole('option')).toHaveLength(13);
  });

  it('replays the entrance only on its handle', () => {
    const { plot } = mount();
    const clear = vi.spyOn(chartOf(), 'clear');
    act(() => plot.current!.replay());
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it.each(['reduced', 'none'] as const)(
    'turns the chart’s own animation off at the %s level',
    (level) => {
      mount(propsOf(), level);
      expect((chartOf().getOption() as { animation?: boolean }).animation).toBe(
        false
      );
    }
  );

  it('fades its labels in on the reduced clock, and not at none', () => {
    mount(propsOf(), 'reduced');
    const labels = document.querySelector('.cds-area-chart__labels')!;
    expect(dom.animations.some((a) => a.el === labels)).toBe(true);
    cleanup();
    dom.animations.length = 0;
    mount(propsOf(), 'none');
    const still = document.querySelector('.cds-area-chart__labels')!;
    expect(dom.animations.some((a) => a.el === still)).toBe(false);
  });

  it('keys more than one series in chips, and a chip hides its series', () => {
    mount();
    const chips = document.querySelectorAll('.cds-chart-card__legend button');
    expect(chips).toHaveLength(2);
    expect(screen.getByRole('img').getAttribute('aria-label')).toContain(
      'Region B,'
    );
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: /Region B/ }));
    });
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toContain(
      'Region B,'
    );
  });

  it('shows no chips for one series, or with `legend="none"`', () => {
    const chips = () =>
      document.querySelectorAll('.cds-chart-card__legend button').length;
    mount(
      propsOf(undefined, { series: area.sizes.sm.data.series.slice(0, 1) })
    );
    expect(chips()).toBe(0);
    cleanup();
    mount(propsOf(undefined, { legend: 'none', rangeSelector: true }));
    expect(chips()).toBe(0);
    // The range selector, when asked for, stays.
    expect(screen.getByRole('slider', { name: 'Time range' })).toBeDefined();
  });

  it('draws no range selector unless asked for: a chart with a range of its own still takes it', () => {
    const xs = area.sizes.sm.data.series[0].points.map((p) => p.x);
    const sliders = () => screen.queryAllByRole('slider').length;
    const { rerender } = mount(propsOf());
    expect(sliders()).toBe(0);
    expect(document.querySelector('.cds-area-chart__range-track')).toBeNull();
    // The legend is still there, and the span in view is still held.
    expect(
      document.querySelectorAll('.cds-chart-card__legend button')
    ).not.toHaveLength(0);
    const onRangeChange = vi.fn();
    rerender(propsOf(undefined, { range: [xs[2], xs[8]], onRangeChange }));
    expect(sliders()).toBe(0);
    expect(screen.getAllByRole('option').length).toBeLessThan(xs.length);
    // Only the strip reports a change, so without it there is nothing to call.
    expect(onRangeChange).not.toHaveBeenCalled();
    rerender(propsOf(undefined, { rangeSelector: true }));
    expect(sliders()).toBe(3);
  });

  it('writes its words in another language through `labels`', () => {
    mount(
      propsOf(undefined, {
        labels: { now: 'Ahora', basisProjected: 'proyectado' },
      })
    );
    expect(screen.getByText('Ahora')).toBeDefined();
    expect(
      screen.getAllByRole('option').at(-1)!.getAttribute('aria-label')
    ).toMatch(/, proyectado$/);
  });

  it('names an empty plot, with no cursor', () => {
    mount(propsOf(undefined, { series: [], now: undefined, regions: [] }));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('No data');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('keeps the plot left to right in a right-to-left page', () => {
    mount(propsOf(), undefined, 'rtl');
    expect(screen.getByRole('img').closest('[dir="ltr"]')).not.toBeNull();
    expect(
      document.querySelector('.cds-area-chart__plot')!.getAttribute('dir')
    ).toBe('ltr');
    expect(screen.getByRole('listbox').closest('[dir="ltr"]')).not.toBeNull();
  });

  describe('the range selector', () => {
    const xs = area.sizes.sm.data.series[0].points.map((p) => p.x);
    /** The fixture with the range selector on: it is opt-in. */
    const withStrip = (
      fixture?: Parameters<typeof propsOf>[0],
      extra: Partial<AreaChartProps> = {}
    ) => propsOf(fixture, { rangeSelector: true, ...extra });

    it('reads the range and each end as times', () => {
      mount(withStrip(undefined, { defaultRange: [xs[6], xs[12]] }));
      const win = screen.getByRole('slider', { name: 'Time range' });
      expect(win.getAttribute('aria-valuetext')).toBe('slot to slot');
      expect(win.getAttribute('aria-valuenow')).toBe(String(xs[6]));
      expect(
        screen.getByRole('slider', { name: 'Start of range' })
      ).toBeDefined();
      expect(
        screen.getByRole('slider', { name: 'End of range' })
      ).toBeDefined();
    });

    it('holds its own range: the arrows move it, Shift resizes it, Home and End', () => {
      const onRangeChange = vi.fn();
      mount(
        withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
      );
      const win = () => screen.getByRole('slider', { name: 'Time range' });
      const step = xs[1] - xs[0];
      // An hour in view: the zoom level's bucket is half the data's step.
      const half = step / 2;
      fireEvent.keyDown(win(), { key: 'ArrowRight' });
      expect(onRangeChange).toHaveBeenLastCalledWith([
        xs[6] + half,
        xs[12] + half,
      ]);
      expect(win().getAttribute('aria-valuenow')).toBe(String(xs[6] + half));
      fireEvent.keyDown(win(), { key: 'ArrowLeft', shiftKey: true });
      const [a, b] = onRangeChange.mock.lastCall![0];
      expect(a).toBe(xs[6] + half);
      expect(b).toBe(xs[12]);
      expect(b - a).toBeGreaterThanOrEqual(step);
      fireEvent.keyDown(win(), { key: 'Home' });
      expect(onRangeChange.mock.lastCall![0][0]).toBe(xs[0]);
      fireEvent.keyDown(win(), { key: 'End' });
      expect(onRangeChange.mock.lastCall![0][1]).toBe(xs.at(-1));
    });

    it('follows a held range and only asks to change it', () => {
      const onRangeChange = vi.fn();
      mount(withStrip(undefined, { range: [xs[6], xs[12]], onRangeChange }));
      const win = screen.getByRole('slider', { name: 'Time range' });
      fireEvent.keyDown(win, { key: 'ArrowRight' });
      expect(onRangeChange).toHaveBeenCalledTimes(1);
      expect(win.getAttribute('aria-valuenow')).toBe(String(xs[6]));
    });

    describe('by pointer', () => {
      const hour = 3_600_000;
      const lo = xs[0];
      const hi = xs.at(-1)!;
      /** The strip is 400px wide in these tests, over the data's whole time. */
      const px = (t: number) => ((t - lo) / (hi - lo)) * 400;
      const track = () =>
        document.querySelector<HTMLElement>('.cds-area-chart__range-track')!;
      const handle = (name: string) => screen.getByRole('slider', { name });
      const down = (el: Element, x: number, extra = {}) =>
        fireEvent.pointerDown(el, {
          clientX: x,
          pointerId: 7,
          button: 0,
          ...extra,
        });
      const move = (x: number) =>
        fireEvent.pointerMove(track(), { clientX: x, pointerId: 7 });
      let capture: ReturnType<typeof vi.fn>;
      const hadPointerEvent = 'PointerEvent' in window;
      beforeEach(() => {
        capture = vi.fn();
        Element.prototype.setPointerCapture = capture;
        // jsdom has no pointer events: a mouse event that carries the id.
        if (!hadPointerEvent) {
          (window as unknown as Record<string, unknown>).PointerEvent =
            class extends MouseEvent {
              pointerId: number;
              pointerType: string;
              constructor(type: string, init: PointerEventInit = {}) {
                super(type, init);
                this.pointerId = init.pointerId ?? 0;
                this.pointerType = init.pointerType ?? 'mouse';
              }
            };
        }
      });
      afterEach(() => {
        delete (Element.prototype as Partial<Element>).setPointerCapture;
        if (!hadPointerEvent) {
          delete (window as unknown as Record<string, unknown>).PointerEvent;
        }
      });

      it('focuses the handle a press lands on, and still drags it', () => {
        mount(withStrip());
        const end = handle('End of range');
        expect(document.activeElement).not.toBe(end);
        down(end, px(xs[12]));
        expect(document.activeElement).toBe(end);
        const before = end.getAttribute('aria-valuenow');
        move(px(xs[10]));
        expect(end.getAttribute('aria-valuenow')).not.toBe(before);
        fireEvent.pointerUp(track(), { pointerId: 7 });
      });

      it('captures the pointer on a press, and moves the window with it', () => {
        const onRangeChange = vi.fn();
        mount(
          withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
        );
        down(screen.getByRole('slider', { name: 'Time range' }), px(xs[9]));
        expect(capture).toHaveBeenCalledWith(7);
        expect(onRangeChange).not.toHaveBeenCalled();
        move(px(xs[9]) + 40);
        const [a, b] = onRangeChange.mock.lastCall![0];
        expect(a).toBeGreaterThan(xs[6]);
        // Its width is kept.
        expect(b - a).toBeCloseTo(xs[12] - xs[6], 3);
        fireEvent.pointerUp(track(), { pointerId: 7 });
        onRangeChange.mockClear();
        move(px(xs[9]) + 120);
        expect(onRangeChange).not.toHaveBeenCalled();
      });

      it('stops a drag on cancel and on a lost capture', () => {
        const onRangeChange = vi.fn();
        mount(
          withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
        );
        const win = screen.getByRole('slider', { name: 'Time range' });
        down(win, px(xs[9]));
        move(px(xs[9]) + 40);
        expect(onRangeChange).toHaveBeenCalled();
        fireEvent.pointerCancel(track(), { pointerId: 7 });
        onRangeChange.mockClear();
        move(px(xs[9]) + 120);
        expect(onRangeChange).not.toHaveBeenCalled();
        down(win, px(xs[9]));
        fireEvent.lostPointerCapture(track(), { pointerId: 7 });
        move(px(xs[9]) + 120);
        expect(onRangeChange).not.toHaveBeenCalled();
      });

      it('moves an end with the pointer, the other end kept', () => {
        const onRangeChange = vi.fn();
        mount(
          withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
        );
        down(handle('End of range'), px(xs[12]));
        move(px(xs[16]));
        const [a, b] = onRangeChange.mock.lastCall![0];
        expect(a).toBe(xs[6]);
        expect(b).toBeGreaterThan(xs[15]);
        expect(b).toBeLessThanOrEqual(xs[17]);
        fireEvent.pointerUp(track(), { pointerId: 7 });
      });

      it('holds one pointer by its id: a second finger neither takes the drag nor leaves a state behind', () => {
        const onRangeChange = vi.fn();
        mount(
          withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
        );
        const strip = track();
        down(handle('End of range'), px(xs[12]));
        expect(strip.dataset.active).toBe('end');
        expect(strip.dataset.pressEnd).toBe('pointer');
        expect(capture).toHaveBeenCalledTimes(1);
        // A second pointer presses the window and moves: it is not heard.
        down(handle('Time range'), px(xs[8]), { pointerId: 9 });
        expect(capture).toHaveBeenCalledTimes(1);
        fireEvent.pointerMove(strip, { clientX: px(xs[3]), pointerId: 9 });
        expect(onRangeChange).not.toHaveBeenCalled();
        // Its release, cancel and lost capture leave the end in hand.
        fireEvent.pointerUp(strip, { pointerId: 9 });
        fireEvent.pointerCancel(strip, { pointerId: 9 });
        fireEvent.lostPointerCapture(strip, { pointerId: 9 });
        expect(strip.dataset.active).toBe('end');
        expect(strip.dataset.pressEnd).toBe('pointer');
        // The first pointer still drags the end, the other end kept.
        move(px(xs[16]));
        const [a, b] = onRangeChange.mock.lastCall![0];
        expect(a).toBe(xs[6]);
        expect(b).toBeGreaterThan(xs[12]);
        // And its release clears every state.
        fireEvent.pointerUp(strip, { pointerId: 7 });
        expect(strip.dataset.active).toBeUndefined();
        expect(strip.dataset.pressEnd).toBeUndefined();
        expect(strip.dataset.pressStart).toBeUndefined();
        onRangeChange.mockClear();
        move(px(xs[3]));
        expect(onRangeChange).not.toHaveBeenCalled();
      });

      it('brings the window to a press on the strip, centered', () => {
        const onRangeChange = vi.fn();
        mount(
          withStrip(undefined, { defaultRange: [xs[2], xs[6]], onRangeChange })
        );
        down(track(), px(xs[14]));
        const [a, b] = onRangeChange.mock.lastCall![0];
        expect((a + b) / 2).toBeGreaterThan(xs[13]);
        expect((a + b) / 2).toBeLessThan(xs[15]);
        expect(b - a).toBeCloseTo(xs[6] - xs[2], 3);
      });

      it('ignores any button but the first', () => {
        const onRangeChange = vi.fn();
        mount(
          withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
        );
        down(track(), px(xs[2]), { button: 2 });
        move(px(xs[3]));
        expect(capture).not.toHaveBeenCalled();
        expect(onRangeChange).not.toHaveBeenCalled();
      });

      describe('the ends as a slider’s thumbs', () => {
        const range = (): [number, number] => [xs[6], xs[12]];
        const startOf = () => handle('Start of range');
        const endOf = () => handle('End of range');
        const num = (el: Element, name: string) =>
          Number(el.getAttribute(name));
        const move2 = (x: number, init = {}) =>
          fireEvent.pointerMove(track(), {
            clientX: x,
            pointerId: 7,
            ...init,
          });

        it('takes a press anywhere in its 24px hit area, and keeps the offset it landed at', () => {
          const onRangeChange = vi.fn();
          mount(withStrip(undefined, { defaultRange: range(), onRangeChange }));
          const at = px(xs[12]);
          // 10px off the end's center, and still the end's: nothing jumps.
          down(track(), at + 10);
          expect(document.activeElement).toBe(endOf());
          expect(onRangeChange).not.toHaveBeenCalled();
          move2(at + 10);
          expect(onRangeChange).not.toHaveBeenCalled();
          move2(at + 10 - 40);
          const [a, b] = onRangeChange.mock.lastCall![0];
          expect(a).toBe(xs[6]);
          expect(b).toBeLessThan(xs[12]);
          expect(b).toBeGreaterThan(xs[9]);
          fireEvent.pointerUp(track(), { pointerId: 7 });
        });

        it('leaves a press 13px away to the window and the strip', () => {
          const onRangeChange = vi.fn();
          mount(withStrip(undefined, { defaultRange: range(), onRangeChange }));
          // Past the hit area's reach, on the strip beyond the window.
          down(track(), px(xs[12]) + 13);
          expect(document.activeElement).not.toBe(endOf());
          expect(onRangeChange).toHaveBeenCalled();
          fireEvent.pointerUp(track(), { pointerId: 7 });
        });

        it('takes the nearer end where two hit areas meet', () => {
          const onRangeChange = vi.fn();
          // A bucket apart: about 17px, so the areas overlap.
          mount(
            withStrip(undefined, {
              defaultRange: [xs[6], xs[7]],
              onRangeChange,
            })
          );
          const a = px(xs[6]);
          const b = px(xs[7]);
          expect(b - a).toBeLessThan(24);
          down(track(), a + (b - a) / 4);
          expect(document.activeElement).toBe(startOf());
          fireEvent.pointerUp(track(), { pointerId: 7 });
          down(track(), b - (b - a) / 4);
          expect(document.activeElement).toBe(endOf());
          fireEvent.pointerUp(track(), { pointerId: 7 });
        });

        it('takes the end the first move points to, where two ends sit on one spot', () => {
          const hour = 3_600_000;
          const points = Array.from({ length: 2001 }, (_, i) => ({
            x: i * hour,
            y: 10 + (i % 7),
          }));
          const onRangeChange = vi.fn();
          mount(
            withStrip(undefined, {
              series: [{ id: 'a', label: 'A', points }],
              now: undefined,
              regions: [],
              domain: undefined,
              ticks: undefined,
              defaultRange: [0, hour],
              onRangeChange,
            })
          );
          // 2000 steps over 400px: the ends are 0.2px apart.
          down(track(), 3);
          move2(60);
          expect(document.activeElement).toBe(endOf());
          expect(onRangeChange.mock.lastCall![0][0]).toBe(0);
          expect(onRangeChange.mock.lastCall![0][1]).toBeGreaterThan(hour);
          fireEvent.pointerUp(track(), { pointerId: 7 });
        });

        it('never crosses the other end or leaves the extent, dragged as far as it goes', () => {
          const onRangeChange = vi.fn();
          mount(withStrip(undefined, { defaultRange: range(), onRangeChange }));
          const step = xs[1] - xs[0];
          down(endOf(), px(xs[12]));
          move2(-500);
          let [a, b] = onRangeChange.mock.lastCall![0];
          expect(a).toBe(xs[6]);
          expect(b - a).toBeGreaterThanOrEqual(step);
          move2(900);
          [a, b] = onRangeChange.mock.lastCall![0];
          expect(b).toBe(xs.at(-1));
          fireEvent.pointerUp(track(), { pointerId: 7 });
          down(startOf(), px(a));
          move2(900);
          [a, b] = onRangeChange.mock.lastCall![0];
          expect(b).toBe(xs.at(-1));
          expect(b - a).toBeGreaterThanOrEqual(step);
          move2(-900);
          expect(onRangeChange.mock.lastCall![0][0]).toBe(xs[0]);
          fireEvent.pointerUp(track(), { pointerId: 7 });
        });

        it('hovers on the hit area’s say, not on touch, and lets go on leave', () => {
          mount(withStrip(undefined, { defaultRange: range() }));
          move2(px(xs[6]) + 8);
          expect(track().dataset.hover).toBe('start');
          move2(px(xs[9]));
          expect(track().dataset.hover).toBeUndefined();
          move2(px(xs[12]) - 8);
          expect(track().dataset.hover).toBe('end');
          fireEvent.pointerLeave(track());
          expect(track().dataset.hover).toBeUndefined();
          move2(px(xs[6]), { pointerType: 'touch' });
          expect(track().dataset.hover).toBeUndefined();
        });

        it('presses an end in as a slider does: at rest under a pointer, 1px in under a touch, let go on release', () => {
          mount(withStrip(undefined, { defaultRange: range() }));
          down(endOf(), px(xs[12]));
          expect(track().dataset.pressEnd).toBe('pointer');
          expect(track().dataset.active).toBe('end');
          expect(track().dataset.input).toBe('pointer');
          fireEvent.pointerUp(track(), { pointerId: 7 });
          expect(track().dataset.pressEnd).toBeUndefined();
          expect(track().dataset.active).toBeUndefined();
          down(startOf(), px(xs[6]), { pointerType: 'touch' });
          expect(track().dataset.pressStart).toBe('inset');
          fireEvent.pointerCancel(track(), { pointerId: 7 });
          expect(track().dataset.pressStart).toBeUndefined();
        });

        it('presses an end 1px in under a key, shows the ring for it, and lets go on key up', () => {
          mount(withStrip(undefined, { defaultRange: range() }));
          down(endOf(), px(xs[12]));
          fireEvent.pointerUp(track(), { pointerId: 7 });
          expect(track().dataset.input).toBe('pointer');
          fireEvent.keyDown(endOf(), { key: 'ArrowLeft' });
          expect(track().dataset.pressEnd).toBe('inset');
          expect(track().dataset.input).toBeUndefined();
          fireEvent.keyUp(endOf(), { key: 'ArrowLeft' });
          expect(track().dataset.pressEnd).toBeUndefined();
        });

        it('steps by key as a slider’s thumb: a bucket, ten with Shift or a page, to the ends', () => {
          const from: [number, number] = [xs[0], xs[3]];
          const stepped = (init: Partial<KeyboardEventInit>) => {
            mount(withStrip(undefined, { defaultRange: from }));
            const before = num(endOf(), 'aria-valuenow');
            fireEvent.keyDown(endOf(), init);
            const moved = num(endOf(), 'aria-valuenow') - before;
            cleanup();
            return moved;
          };
          const one = stepped({ key: 'ArrowRight' });
          expect(one).toBeGreaterThan(0);
          expect(stepped({ key: 'ArrowRight', shiftKey: true })).toBeCloseTo(
            10 * one,
            3
          );
          expect(stepped({ key: 'PageUp' })).toBeCloseTo(10 * one, 3);
          expect(stepped({ key: 'ArrowLeft' })).toBeCloseTo(-one, 3);
          mount(withStrip(undefined, { defaultRange: range() }));
          fireEvent.keyDown(startOf(), { key: 'Home' });
          expect(num(startOf(), 'aria-valuenow')).toBe(xs[0]);
          fireEvent.keyDown(startOf(), { key: 'End' });
          // The start stops a step short of the end.
          expect(
            num(endOf(), 'aria-valuenow') - num(startOf(), 'aria-valuenow')
          ).toBeGreaterThanOrEqual(xs[1] - xs[0]);
        });

        it('is a slider with a range of its own and a time for its value', () => {
          mount(withStrip(undefined, { defaultRange: range() }));
          const end = endOf();
          expect(end.getAttribute('tabindex')).toBe('0');
          expect(num(end, 'aria-valuemin')).toBe(xs[6]);
          expect(num(end, 'aria-valuemax')).toBe(xs.at(-1));
          expect(end.getAttribute('aria-valuetext')).toBe('slot');
          const start = startOf();
          expect(num(start, 'aria-valuemin')).toBe(xs[0]);
          expect(num(start, 'aria-valuemax')).toBe(xs[12]);
        });

        it('sits on a whole pixel’s middle, with a box 24px wide by CSS', () => {
          mount(withStrip(undefined, { defaultRange: range() }));
          for (const el of [startOf(), endOf()]) {
            expect(el.getAttribute('style')).toMatch(/\d+\.5px/);
          }
        });

        it('keeps the strip left to right in a right-to-left page: the arrows still go with the plot', () => {
          mount(
            withStrip(undefined, { defaultRange: range() }),
            undefined,
            'rtl'
          );
          expect(track().closest('[dir="ltr"]')?.getAttribute('dir')).toBe(
            'ltr'
          );
          const before = num(endOf(), 'aria-valuenow');
          fireEvent.keyDown(endOf(), { key: 'ArrowRight' });
          expect(num(endOf(), 'aria-valuenow')).toBeGreaterThan(before);
        });

        it('tells the strip its motion level, so the growth lands at once off the full level', () => {
          mount(withStrip(undefined, { defaultRange: range() }));
          expect(track().dataset.level).toBe('full');
          cleanup();
          mount(withStrip(undefined, { defaultRange: range() }), 'reduced');
          expect(track().dataset.level).toBe('reduced');
          cleanup();
          mount(withStrip(undefined, { defaultRange: range() }), 'none');
          expect(track().dataset.level).toBe('none');
        });
      });

      describe('over a span that is not a whole number of buckets', () => {
        const ragged = {
          series: [
            {
              id: 'a',
              label: 'A',
              points: Array.from({ length: 101 }, (_, i) => ({
                x: i * hour,
                y: 10 + (i % 7),
              })),
            },
          ],
          now: undefined,
          regions: [],
          domain: undefined,
          ticks: undefined,
        };
        const base = withStrip(undefined, {
          ...ragged,
          defaultRange: [0, 50 * hour],
        });

        it('takes the end handle to the data’s end by pointer and by key', () => {
          const onRangeChange = vi.fn();
          mount({ ...base, onRangeChange });
          down(handle('End of range'), 200);
          move(400);
          expect(onRangeChange.mock.lastCall![0][1]).toBe(100 * hour);
          fireEvent.pointerUp(track(), { pointerId: 7 });
        });

        it('takes the end handle’s End key to the data’s end', () => {
          const onRangeChange = vi.fn();
          mount({ ...base, onRangeChange });
          fireEvent.keyDown(handle('End of range'), { key: 'End' });
          expect(onRangeChange).toHaveBeenLastCalledWith([0, 100 * hour]);
        });

        it('takes the window’s End key to the data’s end', () => {
          const onRangeChange = vi.fn();
          mount({ ...base, onRangeChange });
          fireEvent.keyDown(
            screen.getByRole('slider', { name: 'Time range' }),
            {
              key: 'End',
            }
          );
          expect(onRangeChange).toHaveBeenLastCalledWith([
            50 * hour,
            100 * hour,
          ]);
        });
      });
    });

    it('takes a range, a domain, a now and points that are not finite as the data’s own', () => {
      const bad = [
        {
          ...area.sizes.sm.data.series[0],
          points: [
            ...area.sizes.sm.data.series[0].points,
            { x: NaN, y: 3 },
            { x: xs.at(-1)! + 1, y: NaN },
          ],
        },
      ];
      expect(() =>
        mount(
          withStrip(undefined, {
            series: bad,
            now: NaN,
            domain: [NaN, NaN],
            ticks: [NaN],
            range: [NaN, NaN],
          })
        )
      ).not.toThrow();
      const win = screen.getByRole('slider', { name: 'Time range' });
      expect(win.getAttribute('aria-valuenow')).toBe(String(xs[0]));
      expect(screen.getByRole('img').getAttribute('aria-label')).not.toMatch(
        /NaN/
      );
    });

    it('moves one end with its own keys', () => {
      const onRangeChange = vi.fn();
      mount(
        withStrip(undefined, { defaultRange: [xs[6], xs[12]], onRangeChange })
      );
      const end = screen.getByRole('slider', { name: 'End of range' });
      fireEvent.keyDown(end, { key: 'End' });
      expect(onRangeChange).toHaveBeenLastCalledWith([xs[6], xs.at(-1)]);
    });
  });
});

describe('the card’s width', () => {
  it('is the size’s by default, and the column’s with `width="fill"`', () => {
    mount();
    const el = () => document.querySelector<HTMLElement>('.cds-chart-card')!;
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('380px');
    expect(el().hasAttribute('data-width')).toBe(false);
    cleanup();
    mount(propsOf(undefined, { width: 'fill' }));
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('100%');
    expect(el().getAttribute('data-width')).toBe('fill');
  });
});

describe('the grid on a change of tick count', () => {
  /** The grid's drawn lines: its one item's line children. */
  const lines = () =>
    (
      chartOf() as unknown as {
        getModel: () => {
          getSeries: () => {
            id: string;
            getData: () => {
              getItemGraphicEl: (i: number) => {
                childrenRef: () => {
                  type: string;
                  shape: { x1: number; x2: number; y1: number; y2: number };
                  stopAnimation: (scope?: string, toLast?: boolean) => void;
                }[];
              };
            };
          }[];
        };
      }
    )
      .getModel()
      .getSeries()
      .find((s) => s.id === SERIES.grid)!
      .getData()
      .getItemGraphicEl(0)
      .childrenRef()
      .filter((c) => c.type === 'line')
      .map((c) => {
        c.stopAnimation(undefined, true);
        return c;
      });

  it.each([
    [3, 5],
    [5, 3],
    [4, 5],
  ])(
    'keeps each region end upright and each gridline level, %i to %i ticks',
    (from, to) => {
      const [lo, hi] = area.sizes.sm.data.domain!;
      const ticked = (count: number) =>
        propsOf(area.sizes.sm, {
          ticks: Array.from(
            { length: count },
            (_, i) => lo + ((hi - lo) * (i + 1)) / count
          ),
        });
      const view = mount(ticked(from));
      const upright = lines().filter((l) => l.shape.x1 === l.shape.x2);
      const level = lines().filter((l) => l.shape.y1 === l.shape.y2);
      expect(upright.length).toBeGreaterThan(0);
      view.rerender(ticked(to));
      const now = lines();
      for (const line of upright) {
        if (now.includes(line)) {
          expect(line.shape.x1).toBe(line.shape.x2);
        }
      }
      for (const line of level) {
        if (now.includes(line)) {
          expect(line.shape.y1).toBe(line.shape.y2);
        }
      }
      // The ends stay the same lines: they are not remade from gridlines.
      expect(now.filter((l) => l.shape.x1 === l.shape.x2)).toEqual(upright);
    }
  );
});
