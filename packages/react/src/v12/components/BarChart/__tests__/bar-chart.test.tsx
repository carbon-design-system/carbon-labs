/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The bar chart on a real chart: each state, its accessible names, the
// keyboard cursor over its slots, a data change that travels without
// replaying the entrance, the reduced and none levels, and right to left.

import React, { createRef } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartState } from '@carbon-labs/react-charts';
import type { PlotHandle } from '@carbon-labs/react-charts/plot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';
import { SERIES } from '../components/option';

/** The chart instance's own events, as a test sends them. */
type Eventful = { trigger: (type: string, event: unknown) => void };

/** The chart on the plot's image. */
const chartOf = () => getInstanceByDom(screen.getByRole('img'))!;
/** The pointer over a slot's hover column. */
const over = (dataIndex: number) =>
  act(() => {
    (chartOf() as unknown as Eventful).trigger('mouseover', {
      seriesId: SERIES.hover,
      dataIndex,
    });
  });
/** A finger coming down on an element. */
const touch = (el: EventTarget) => {
  const e = new Event('pointerdown', { bubbles: true });
  Object.defineProperty(e, 'pointerType', { value: 'touch' });
  el.dispatchEvent(e);
};

/** The plot's tooltip. */
const tip = () => document.querySelector<HTMLElement>('.cds-chart-hover__tip')!;
/** Its text. */
const tipText = () => tip().textContent ?? '';

const { single, range, stacked } = CHART_FIXTURES.bar;

/** A fixture as the chart's props. */
function propsOf(
  fixture = single.sizes.sm,
  extra: Partial<BarChartProps> = {}
): BarChartProps {
  const { card, data, format } = fixture;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: data.series,
    now: data.now,
    reference: data.reference,
    domain: data.domain,
    ticks: data.ticks,
    format: { ...format, x: () => 'slot' },
    ...extra,
  };
}

/** How many slots the plot has: its options. */
const chartMarkCount = () => screen.getAllByRole('option').length;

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
  props: BarChartProps = propsOf(),
  level?: 'full' | 'reduced' | 'none',
  dir: 'ltr' | 'rtl' = 'ltr'
) {
  const plot = createRef<PlotHandle>();
  const tree = (p: BarChartProps) => (
    <div className="cds--v12-light" dir={dir}>
      <div data-motion-level={level}>
        <BarChart {...p} plotRef={plot} />
      </div>
    </div>
  );
  const view = render(tree(props));
  return { plot, rerender: (p: BarChartProps) => view.rerender(tree(p)) };
}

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

describe('the bar chart', () => {
  it('draws its plot as an image named by a summary of the data', () => {
    mount();
    const plot = screen.getByRole('img');
    expect(plot.getAttribute('aria-label')).toContain('Jobs waiting');
    expect(plot.getAttribute('aria-label')).toContain('Projected:');
    expect(getInstanceByDom(plot)).toBeDefined();
    expect(screen.getByRole('group', { name: 'Job queue' })).toBeDefined();
  });

  it('takes its name from `label` when given', () => {
    mount(propsOf(undefined, { label: 'Jobs waiting, rising past the limit' }));
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe(
      'Jobs waiting, rising past the limit'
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
          .getByRole('group', { name: 'Job queue' })
          .getAttribute('aria-busy')
      ).toBe('true');
    }
  });

  it('labels the rule and the reference', () => {
    mount();
    expect(screen.getByText('Now')).toBeDefined();
    expect(screen.getByText('Planned limit')).toBeDefined();
  });

  it('gives the keyboard one option per slot, named in words', () => {
    mount();
    const list = screen.getByRole('listbox');
    const options = screen.getAllByRole('option');
    expect(list).toBeDefined();
    expect(options).toHaveLength(single.sizes.sm.data.series[0].points.length);
    expect(options[0].getAttribute('aria-label')).toMatch(
      /^slot, Jobs waiting, [\d,]+$/
    );
    expect(options.at(-1)!.getAttribute('aria-label')).toMatch(/projected$/);
  });

  it('travels on a data change, and never replays the entrance', () => {
    const { rerender } = mount();
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    rerender(propsOf(single.next.sm));
    expect(setOption).toHaveBeenCalledTimes(1);
    // A merge: the marks move from where they are.
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    expect(clear).not.toHaveBeenCalled();
    expect(getInstanceByDom(screen.getByRole('img'))).toBe(chart);
  });

  it('redraws nothing when the same data comes again', () => {
    const props = propsOf();
    const { rerender } = mount(props);
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const setOption = vi.spyOn(chart, 'setOption');
    rerender({ ...props });
    expect(setOption).not.toHaveBeenCalled();
  });

  it('replays the entrance only on its handle', () => {
    const { plot } = mount();
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const clear = vi.spyOn(chart, 'clear');
    act(() => plot.current!.replay());
    expect(clear).toHaveBeenCalledTimes(1);
  });

  it.each(['reduced', 'none'] as const)(
    'turns the chart’s own animation off at the %s level',
    (level) => {
      mount(propsOf(), level);
      const chart = getInstanceByDom(screen.getByRole('img'))!;
      expect((chart.getOption() as { animation?: boolean }).animation).toBe(
        false
      );
    }
  );

  it('animates at the full level', () => {
    mount(propsOf(), 'full');
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    expect((chart.getOption() as { animation?: boolean }).animation).toBe(true);
  });

  it('draws a range projection with ranges and pills', () => {
    mount(propsOf(range.sizes.sm, { projection: 'range' }));
    const options = screen.getAllByRole('option');
    expect(options.at(-1)!.getAttribute('aria-label')).toMatch(
      /[\d.]+ to [\d.]+, projected$/
    );
  });

  it('keys more than one series in a legend, and the cursor moves between them', () => {
    const { data } = stacked.sizes.sm;
    mount(
      propsOf(stacked.sizes.sm, {
        series: data.series,
        categories: data.categories,
        target: data.target,
        layout: 'stacked',
      })
    );
    const chips = document.querySelectorAll('.cds-chart-card__legend button');
    expect(chips).toHaveLength(3);
    expect(screen.getAllByRole('option')).toHaveLength(data.categories!.length);
    expect(screen.getAllByRole('option')[0].getAttribute('aria-label')).toMatch(
      /^Jan, Web, /
    );
  });

  it('draws rows on their side: a category column, totals, no rule', () => {
    const { data } = CHART_FIXTURES.bar.horizontalStacked.sizes.sm;
    mount(
      propsOf(CHART_FIXTURES.bar.horizontalStacked.sizes.sm, {
        series: data.series,
        categories: data.categories,
        now: undefined,
        reference: undefined,
        layout: 'stacked',
        orientation: 'horizontal',
      })
    );
    const plot = document.querySelector('.cds-bar-chart__plot')!;
    expect(plot.getAttribute('data-orientation')).toBe('horizontal');
    expect(plot.querySelectorAll('.cds-bar-chart__label--row')).toHaveLength(
      data.categories!.length
    );
    expect(plot.querySelectorAll('.cds-bar-chart__label--value')).toHaveLength(
      data.categories!.length
    );
    expect(screen.queryByText('Now')).toBeNull();
    expect(screen.getAllByRole('option')[0].getAttribute('aria-label')).toMatch(
      /^Source A, Standard, /
    );
  });

  it('shows no legend for one series', () => {
    mount();
    expect(document.querySelector('.cds-chart-card__legend')).toBeNull();
  });

  it('moves along the slots with the keyboard, the tooltip following', async () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    const first = tipText();
    expect(tip().hidden).toBe(false);
    expect(first).toContain('Jobs waiting');
    fireEvent.keyDown(options[0], { key: 'ArrowRight' });
    expect(document.activeElement).toBe(screen.getAllByRole('option')[1]);
    expect(tip().hidden).toBe(false);
    expect(tipText()).not.toBe(first);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    // It snaps out, and is gone when the snap ends.
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('writes a slot’s tooltip: its basis, each value and the reference', () => {
    mount();
    const points = single.sizes.sm.data.series[0].points;
    const now = points.findIndex((p) => p.basis === 'projected') - 1;
    const options = screen.getAllByRole('option');
    act(() => options[now].focus());
    expect(tip().querySelector('.cds-chart-hover__heading')?.textContent).toBe(
      'slot · now'
    );
    expect(tipText()).toContain('Jobs waiting');
    expect(tipText()).toContain('Planned limit');
    fireEvent.keyDown(options[now], { key: 'ArrowRight' });
    expect(tip().querySelector('.cds-chart-hover__heading')?.textContent).toBe(
      'slot · projected'
    );
    expect(tipText()).toContain('Likely range');
    // Every row has its key.
    expect(tip().querySelectorAll('.cds-chart-hover__key svg').length).toBe(
      tip().querySelectorAll('.cds-chart-hover__row').length
    );
  });

  it('shows the pointer’s slot, and the keyboard’s over it', () => {
    mount();
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const over = (dataIndex: number) =>
      act(() => {
        (chart as unknown as Eventful).trigger('mouseover', {
          seriesId: SERIES.hover,
          dataIndex,
        });
      });
    over(2);
    expect(tip().hidden).toBe(false);
    const pointed = tipText();
    act(() => screen.getAllByRole('option')[0].focus());
    const keyed = tipText();
    expect(keyed).not.toBe(pointed);
    over(3);
    expect(tipText()).toBe(keyed);
    act(() => {
      (chart as unknown as Eventful).trigger('globalout', {});
    });
    expect(tip().hidden).toBe(false);
  });

  it('says a held slot’s new values after a data change', () => {
    const { rerender } = mount();
    over(2);
    const before = tipText();
    const base = propsOf();
    rerender({
      ...base,
      series: base.series.map((s) => ({
        ...s,
        points: s.points.map((p) => ({ ...p, y: p.y + 7 })),
      })),
    });
    expect(tip().hidden).toBe(false);
    expect(tipText()).not.toBe(before);
  });

  it('lets a pinned tooltip go when its slot leaves the data', () => {
    const { rerender } = mount();
    const canvas = document.querySelector('.cds-bar-chart__canvas')!;
    act(() => touch(canvas));
    const last = propsOf().series[0].points.length - 1;
    over(last);
    act(() => {
      (chartOf() as unknown as Eventful).trigger('globalout', {});
    });
    expect(tip().hidden).toBe(false);
    const base = propsOf();
    rerender({
      ...base,
      series: base.series.map((s) => ({
        ...s,
        points: s.points.slice(0, last - 2),
      })),
    });
    expect(document.querySelector('.cds-chart-hover__rule')).toBeNull();
    return vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('shows a tapped slot again after a tap outside let it go', () => {
    mount();
    const canvas = document.querySelector('.cds-bar-chart__canvas')!;
    act(() => touch(canvas));
    over(2);
    const band = document.querySelector<HTMLElement>('.cds-bar-chart__band')!;
    expect(band.style.opacity).toBe('1');
    act(() => touch(document.body));
    expect(band.style.opacity).toBe('0');
    // The library sends no new mouseover for the same column: the tap's click shows it.
    act(() => touch(canvas));
    act(() => {
      (chartOf() as unknown as Eventful).trigger('click', {
        seriesId: SERIES.hover,
        dataIndex: 2,
      });
    });
    expect(band.style.opacity).toBe('1');
  });

  it('draws its band as the hover’s own wash', () => {
    mount();
    const band = document.querySelector('.cds-bar-chart__band')!;
    expect(band.classList.contains('cds-chart-hover__band')).toBe(true);
    expect(band.getAttribute('aria-hidden')).toBe('true');
  });

  // Catches pips re-appearing on hover by default when not opted in.
  it('shows no pip on the hovered bar by default', () => {
    mount();
    const pips = () =>
      document.querySelectorAll<HTMLElement>('.cds-chart-hover__pip');
    expect(pips()).toHaveLength(0);
    over(0);
    expect(pips()).toHaveLength(0);
    over(chartMarkCount() - 1);
    expect(pips()).toHaveLength(0);
    expect(tip()).not.toBeNull();
  });

  // Catches the opt-in `pips` prop failing to restore the disc/ring pip on hover.
  it('puts a pip on the hovered bar when pips is set, a ring where it is projected', () => {
    mount(propsOf(single.sizes.sm, { pips: true }));
    const pips = () =>
      document.querySelectorAll<HTMLElement>('.cds-chart-hover__pip');
    expect(pips()).toHaveLength(0);
    over(0);
    expect(pips()).toHaveLength(1);
    expect(pips()[0].hasAttribute('data-projected')).toBe(false);
    // The last slot of the fixture is projected.
    over(chartMarkCount() - 1);
    expect(pips()).toHaveLength(1);
    expect(pips()[0].hasAttribute('data-projected')).toBe(true);
    // The tooltip shows beside it.
    expect(tip()).not.toBeNull();
  });

  it('glides its tooltip between slots, as the area chart does', () => {
    mount();
    over(0);
    expect(tip()!.hasAttribute('data-glide')).toBe(true);
  });

  // Catches the pips sliding or popping again: they are still.
  it('moves its band and its tooltip on one glide clock between two slots, its pips jump', () => {
    // A page lays what jsdom does not: the band by its shares, the box by its place.
    const rects = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: Element) {
        const el = this as HTMLElement;
        if (el.classList.contains('cds-bar-chart__band')) {
          const share = (v: string) => (parseFloat(v) || 0) / 100;
          return new DOMRect(
            share(el.style.insetInlineStart) * 600,
            0,
            share(el.style.inlineSize) * 600,
            100
          );
        }
        return new DOMRect(parseFloat(el.style.left) || 0, 0, 100, 40);
      });
    try {
      mount(propsOf(undefined, { pips: true }));
      over(2);
      dom.animations.length = 0;
      over(9);
      const band = document.querySelector('.cds-bar-chart__band')!;
      const box = dom.animations.filter(
        (a) => a.options.id === 'chart-hover-glide'
      );
      const bandMoves = dom.animations.filter(
        (a) => a.el === band && 'transform' in a.keyframes[0]
      );
      const pipMoves = dom.animations.filter(
        (a) => a.options.id === 'chart-hover-pip'
      );
      expect(box).toHaveLength(1);
      expect(bandMoves).toHaveLength(1);
      // The band's clock is the box's: one time, one curve.
      expect(bandMoves[0].options.duration).toBe(box[0].options.duration);
      expect(bandMoves[0].options.easing).toBe(box[0].options.easing);
      // The pips are still: they jump to the next bar with no motion.
      expect(document.querySelectorAll('.cds-chart-hover__pip')).toHaveLength(
        1
      );
      expect(pipMoves).toHaveLength(0);
    } finally {
      rects.mockRestore();
    }
  });

  // Catches a pip that scales, slides or pops with its own motion, or that
  // does not leave with the plot's hover, at each motion level.
  describe.each(['full', 'reduced', 'none'] as const)(
    'a still pip at the %s level',
    (level) => {
      const leave = () =>
        act(() => {
          (chartOf() as unknown as Eventful).trigger('globalout', {});
        });
      const pipEl = () =>
        document.querySelector<HTMLElement>('.cds-chart-hover__pip');

      it('appears and jumps with no motion of its own, and goes with the hover', () => {
        mount(propsOf(undefined, { pips: true }), level);
        over(2);
        const left = pipEl()?.style.left;
        expect(left).toBeDefined();
        over(9);
        expect(pipEl()?.style.left).not.toBe(left);
        // Every animation on a pip is its fade out, in opacity alone.
        const own = () =>
          dom.animations.filter((a) =>
            (a.el as HTMLElement).classList?.contains('cds-chart-hover__pip')
          );
        expect(own()).toHaveLength(0);
        leave();
        // A fade where it stands with the tooltip (full) or on the reduced
        // clock (reduced); at once at none.
        expect(own()).toHaveLength(level === 'none' ? 0 : 1);
        for (const a of own()) {
          expect(a.options.id).toBe('chart-hover-exit');
          expect(
            Object.keys(a.keyframes[0]).filter((k) => k !== 'offset')
          ).toEqual(['opacity']);
        }
      });
    }
  );

  it('moves its band to the next slot, which jsdom lays no distance to', () => {
    mount();
    const band = document.querySelector<HTMLElement>('.cds-bar-chart__band')!;
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    expect(band.style.opacity).toBe('1');
    const left = band.style.insetInlineStart;
    dom.animations.length = 0;
    fireEvent.keyDown(options[0], { key: 'ArrowRight' });
    expect(band.style.insetInlineStart).not.toBe(left);
    expect(dom.animations.filter((a) => a.el === band)).toHaveLength(0);
    // The plot's hover never dims the other marks.
    expect(document.querySelector('[data-over]')).toBeNull();
  });

  it('writes its words in another language through `labels`', () => {
    mount(
      propsOf(undefined, {
        labels: {
          now: 'Ahora',
          basisProjected: 'proyectado',
          span: (a, b) => `${a} a ${b}`,
        },
      })
    );
    expect(screen.getByText('Ahora')).toBeDefined();
    expect(
      screen.getAllByRole('option').at(-1)!.getAttribute('aria-label')
    ).toMatch(/, proyectado$/);
  });

  it('hides a series from its legend chip, and its marks leave the plot', () => {
    const { data } = stacked.sizes.sm;
    mount(
      propsOf(stacked.sizes.sm, {
        series: data.series,
        categories: data.categories,
        layout: 'stacked',
      })
    );
    const plot = screen.getByRole('img');
    expect(plot.getAttribute('aria-label')).toContain('Mobile,');
    const chip = screen.getByRole('button', { name: /Mobile/ });
    act(() => {
      fireEvent.click(chip);
    });
    expect(screen.getByRole('img').getAttribute('aria-label')).not.toContain(
      'Mobile,'
    );
  });

  it('names an empty plot, with no cursor', () => {
    mount(
      propsOf(undefined, { series: [], now: undefined, reference: undefined })
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('No data');
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  describe('labels on a data change', () => {
    let restoreOffsets: () => void;
    beforeEach(() => {
      // jsdom has no layout: a label's place is its inline style.
      const proto = HTMLElement.prototype;
      const saved = {
        left: Object.getOwnPropertyDescriptor(proto, 'offsetLeft'),
        top: Object.getOwnPropertyDescriptor(proto, 'offsetTop'),
      };
      Object.defineProperty(proto, 'offsetLeft', {
        configurable: true,
        get(this: HTMLElement) {
          return parseFloat(this.style.left) || 0;
        },
      });
      Object.defineProperty(proto, 'offsetTop', {
        configurable: true,
        get(this: HTMLElement) {
          return parseFloat(this.style.top) || 0;
        },
      });
      restoreOffsets = () => {
        Object.defineProperty(proto, 'offsetLeft', saved.left!);
        Object.defineProperty(proto, 'offsetTop', saved.top!);
      };
    });
    afterEach(() => restoreOffsets());

    const ruleMoves = () =>
      dom.animations.filter(
        (a) =>
          (a.el as HTMLElement).dataset.label === 'rule' &&
          a.keyframes.some((k) => 'translate' in k)
      );
    const ruleFades = () =>
      dom.animations.filter(
        (a) =>
          (a.el as HTMLElement).dataset.label === 'rule' &&
          a.keyframes.some((k) => 'opacity' in k)
      );

    it('travel with the marks at the full level', () => {
      const { rerender } = mount(propsOf(), 'full');
      dom.animations.length = 0;
      rerender(propsOf(single.next.sm));
      const moves = ruleMoves();
      expect(moves).toHaveLength(1);
      expect(moves[0].keyframes.at(-1)).toEqual({ translate: '0 0' });
      expect(moves[0].options.duration).toBeGreaterThanOrEqual(0);
    });

    it('fade in place at the reduced level', () => {
      const { rerender } = mount(propsOf(), 'reduced');
      dom.animations.length = 0;
      rerender(propsOf(single.next.sm));
      expect(ruleMoves()).toHaveLength(0);
      expect(ruleFades()).toHaveLength(1);
    });

    it('land at once at the none level', () => {
      const { rerender } = mount(propsOf(), 'none');
      dom.animations.length = 0;
      rerender(propsOf(single.next.sm));
      expect(ruleMoves()).toHaveLength(0);
      expect(ruleFades()).toHaveLength(0);
    });

    it('stay put when nothing but the size changes', () => {
      const props = propsOf();
      const { rerender } = mount(props, 'full');
      dom.animations.length = 0;
      rerender({ ...props });
      expect(ruleMoves()).toHaveLength(0);
    });
  });

  it('keeps the plot left to right in a right-to-left page', () => {
    mount(propsOf(), undefined, 'rtl');
    expect(screen.getByRole('img').closest('[dir="ltr"]')).not.toBeNull();
    expect(
      document.querySelector('.cds-bar-chart__plot')!.getAttribute('dir')
    ).toBe('ltr');
    expect(screen.getByRole('listbox').closest('[dir="ltr"]')).not.toBeNull();
  });
});

describe('the card’s width', () => {
  it('is the size’s by default, and the column’s with `width="fill"`', () => {
    mount();
    const el = () => document.querySelector<HTMLElement>('.cds-chart-card')!;
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('380px');
    expect(el().hasAttribute('data-width')).toBe(false);
    cleanup();
    mount(propsOf(single.sizes.sm, { width: 'fill' }));
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('100%');
    expect(el().getAttribute('data-width')).toBe('fill');
  });
});
