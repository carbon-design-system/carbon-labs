/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The cone chart on a real chart: one named image left to right, the six
// multiples it draws, a keyboard cursor, a tooltip on the pointer and the
// cursor, a data change that never replays, the motion levels, right to left
// and its states.

import React, { createRef, type ComponentProps } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { chartStatusEdge, resolveChartMotion } from '@carbon-labs/react-charts';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from '../../Charts/__tests__/plot-dom';
import { liveGroup } from '../components/draw';
import { panelBox } from '../components/geometry';
import { buildModel } from '../components/model';
import { coneTip } from '../components/tooltip';
import { ConeChart, type ConeChartHandle } from '../index';

// The chart's frame drivers, kept so a test can see them stop.
const drivers = vi.hoisted(() => [] as { running: boolean }[]);
vi.mock('@carbon-labs/v12-motion/charts', async (original) => {
  const real =
    await original<typeof import('@carbon-labs/v12-motion/charts')>();
  return {
    ...real,
    createFrameDriver: (...args: Parameters<typeof real.createFrameDriver>) => {
      const driver = real.createFrameDriver(...args);
      drivers.push(driver);
      return driver;
    },
  };
});

const { sizes, next } = CHART_FIXTURES.cone.cones;
const first = sizes.sm.data;
const later = next.sm.data;

let dom: PlotDom;

/** The props a fixture gives. */
const props = (data: typeof first) => ({
  multiples: data.multiples,
  now: data.now,
  domain: data.domain,
  format: {
    value: { style: 'unit', unit: 'percent', maximumFractionDigits: 0 },
    x: { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' },
    locale: 'en-US',
  } as const,
  label: 'Headroom by region',
});

/** What a mount takes besides the data. */
interface MountOptions {
  level?: MotionLevel;
  dir?: 'ltr' | 'rtl';
  state?: 'ready' | 'loading' | 'empty' | 'error';
  labels?: ComponentProps<typeof ConeChart>['labels'];
  zone?: 'light' | 'dark';
}

/**
 * Renders a chart in a theme zone and a motion scope.
 *
 * @param data The data.
 * @param extra The scope's level and direction, and more props.
 * @returns The render and the handle.
 */
function mount(data = first, extra: MountOptions = {}) {
  const handle = createRef<ConeChartHandle>();
  const tree = (d: typeof first) => (
    <div className={`cds--v12-${extra.zone ?? 'light'}`} dir={extra.dir}>
      <div data-motion-level={extra.level} data-testid="scope">
        <ConeChart
          ref={handle}
          {...props(d)}
          state={extra.state}
          labels={extra.labels}
        />
      </div>
    </div>
  );
  const view = render(tree(data));
  return {
    handle,
    view,
    rerender: (d: typeof first) => view.rerender(tree(d)),
  };
}

/** The plot's tooltip, and its heading. */
const tip = () => document.querySelector<HTMLElement>('.cds-chart-hover__tip')!;
const heading = () =>
  tip().querySelector('.cds-chart-hover__heading')?.textContent;

/** The chart on the plot's image. */
const chartOf = () => getInstanceByDom(screen.getByRole('img'))!;

/** A pointer at a place in the plot. */
const point = (el: Element, type: string, x: number, y: number) =>
  act(() => {
    el.dispatchEvent(
      new MouseEvent(type, { clientX: x, clientY: y, bubbles: true })
    );
  });

beforeEach(() => {
  drivers.length = 0;
  dom = installPlotDom({ width: 328, height: 182 });
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

describe('the plot', () => {
  it('is a named image on one chart, left to right', () => {
    mount();
    const el = screen.getByRole('img', { name: props(first).label });
    expect(el.getAttribute('dir')).toBe('ltr');
    expect(el.classList.contains('cds-cone-chart__plot')).toBe(true);
    expect(getInstanceByDom(el)).toBeDefined();
  });

  it('draws one series for each multiple, each with its one item', () => {
    mount();
    const series = (
      chartOf().getOption() as {
        series: { id: string; data: { id: string }[] }[];
      }
    ).series;
    expect(series).toHaveLength(first.multiples.length);
    expect(series.map((s) => s.id)).toEqual(
      first.multiples.map((m) => `region-${m.label}`)
    );
    for (const s of series) {
      expect(s.data).toHaveLength(1);
    }
  });

  it('draws each multiple’s baseline, rule, cone, edges and line', () => {
    mount();
    const group = liveGroup(chartOf(), `region-${first.multiples[0].label}`)!;
    for (const name of [
      'baseline',
      'rule',
      'solid',
      'upper',
      'lower',
      'line',
    ]) {
      expect(group.childOfName?.(name), name).toBeTruthy();
    }
  });

  it('starts the entrance with the rule undrawn and the labels held back', () => {
    mount();
    const rule = liveGroup(
      chartOf(),
      `region-${first.multiples[0].label}`
    )!.childOfName?.('rule') as unknown as {
      shape: { y1: number; y2: number };
    };
    expect(rule.shape.y2).toBe(rule.shape.y1);
    expect(
      document.querySelector<HTMLElement>('.cds-cone-chart__label')!.style
        .opacity
    ).toBe('0');
  });

  it('labels each multiple in the DOM, hidden from assistive technology', () => {
    mount();
    const labels = document.querySelector('.cds-cone-chart__labels')!;
    expect(labels.getAttribute('aria-hidden')).toBe('true');
    expect(labels.getAttribute('dir')).toBe('ltr');
    expect(
      [...labels.querySelectorAll('p')].map((p) => p.firstChild?.textContent)
    ).toEqual(first.multiples.map((m) => m.label));
  });

  it('lays the labels out three across, two rows down', () => {
    mount();
    const places = [
      ...document.querySelectorAll<HTMLElement>('.cds-cone-chart__label'),
    ].map((p) => [p.style.left, p.style.top]);
    expect(new Set(places.map((p) => p[0])).size).toBe(3);
    expect(new Set(places.map((p) => p[1])).size).toBe(2);
  });

  it('colors the label of a multiple that needs attention', () => {
    mount();
    const labels = [
      ...document.querySelectorAll<HTMLElement>('.cds-cone-chart__label'),
    ];
    first.multiples.forEach((m, i) => {
      expect(labels[i].style.color !== '', m.label).toBe(m.kind === 'danger');
    });
    expect(first.multiples.some((m) => m.kind === 'danger')).toBe(true);
  });

  it('flags a status with a sign of its own beside its color', () => {
    const kinds = ['success', 'warning', 'danger'] as const;
    mount({
      ...first,
      multiples: first.multiples.map((m, i) => ({ ...m, kind: kinds[i] })),
    });
    const flags = [
      ...document.querySelectorAll<HTMLElement>('.cds-cone-chart__label'),
    ].map((label) => label.querySelector('[data-status]'));
    expect(
      flags.slice(0, 3).map((f) => f?.getAttribute('data-status'))
    ).toEqual([...kinds]);
    expect(new Set(flags.slice(0, 3).map((f) => f?.textContent)).size).toBe(3);
    expect(flags[3]).toBeNull();
  });
});

describe.each(['light', 'dark'] as const)(
  'a warning’s keys, %s card',
  (zone) => {
    const data = {
      ...first,
      multiples: first.multiples.map((m) => ({
        ...m,
        kind: 'warning' as const,
      })),
    };
    // The tooltip takes the theme opposite the card's: a dark card's is light.
    const edge = chartStatusEdge('warning', 'light', {
      classic: false,
    })!.stroke;
    const edged = (swatch: string) =>
      expect(swatch.includes(`stroke="${edge}"`)).toBe(zone === 'dark');

    it('edges the reading’s line key where the tooltip is light', () => {
      mount(data, { zone });
      act(() => screen.getAllByRole('option')[0].focus());
      edged(tip().querySelector('.cds-chart-hover__key svg')!.innerHTML);
    });

    it('edges the cone’s key where the tooltip is light', () => {
      const model = buildModel(data);
      const t = model.regions[0].horizon.t;
      edged(coneTip(model, 0, t, zone)!.rows[0].swatch!);
    });
  }
);

describe('the keyboard cursor', () => {
  const columns = Math.max(...first.multiples.map((m) => m.points.length)) + 1;

  it('is a list box with one option for each reading and the horizon, named for its reading', () => {
    mount();
    const list = screen.getByRole('listbox', {
      name: `${props(first).label}, by reading`,
    });
    const options = within(list).getAllByRole('option');
    expect(options).toHaveLength(columns);
    expect(options[0].getAttribute('aria-label')).toBe(
      `${first.multiples[0].label}, 8:00 AM: ${Math.round(first.multiples[0].points[0].y)}%, Measured`
    );
    expect(options.at(-1)!.getAttribute('aria-label')).toMatch(/, Projected$/);
    expect(options.at(-1)!.getAttribute('aria-label')).toContain(' to ');
  });

  it('shows the tooltip of the reading it moves to', async () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[2].focus());
    expect(tip().hidden).toBe(false);
    expect(heading()).toContain(`${first.multiples[0].label} ·`);
    fireEvent.keyDown(options[2], { key: 'ArrowDown' });
    // The multiple under the first, in the second row.
    expect(heading()).toContain(`${first.multiples[3].label} ·`);
    fireEvent.keyDown(options[2], { key: 'Escape' });
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('lies over the multiple it is on', () => {
    mount();
    const cursor = document.querySelector<HTMLElement>('.cds-chart-cursor')!;
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    const first_ = { left: cursor.style.left, top: cursor.style.top };
    fireEvent.keyDown(options[0], { key: 'ArrowDown' });
    // Down is the multiple under it: the same column, the next row.
    expect(cursor.style.left).toBe(first_.left);
    expect(Number.parseFloat(cursor.style.top)).toBeGreaterThan(
      Number.parseFloat(first_.top)
    );
    expect(cursor.style.width).not.toBe('');
  });

  it('moves Up and Down between multiples by column, and on to the next column', () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    const seriesOf = () =>
      first.multiples.findIndex((m) => heading()?.startsWith(`${m.label} ·`));
    const down = () => fireEvent.keyDown(options[0], { key: 'ArrowDown' });
    const up = () => fireEvent.keyDown(options[0], { key: 'ArrowUp' });
    expect([seriesOf()]).toEqual([0]);
    down();
    expect(seriesOf()).toBe(3);
    up();
    expect(seriesOf()).toBe(0);
    down();
    down();
    expect(seriesOf()).toBe(1);
  });

  it('keeps left to right in a right-to-left page', () => {
    mount(first, { dir: 'rtl' });
    expect(screen.getByRole('img').getAttribute('dir')).toBe('ltr');
    expect(
      document.querySelector('.cds-chart-cursor')!.getAttribute('dir')
    ).toBe('ltr');
    expect(
      document.querySelector('.cds-cone-chart__labels')!.getAttribute('dir')
    ).toBe('ltr');
  });
});

describe('the pointer', () => {
  /** A point in the first multiple's plot, a share of the way across it. */
  const inFirst = (share: number): [number, number] => {
    const box = panelBox(0, 328, 182, first.multiples.length);
    return [box.left + share * (box.right - box.left), box.top + 10];
  };

  it('shows the tooltip of the multiple under it, and hides it on leaving', async () => {
    mount();
    const el = screen.getByRole('img');
    point(el, 'pointermove', ...inFirst(0.05));
    expect(tip().hidden).toBe(false);
    expect(heading()).toContain(`${first.multiples[0].label} ·`);
    const said = tip().textContent;
    // The same reading again: nothing new to say.
    point(el, 'pointermove', inFirst(0.05)[0] + 0.5, inFirst(0.05)[1]);
    expect(tip().textContent).toBe(said);
    point(el, 'pointerleave', 0, 0);
    // The rules keep their places and fade out with the box.
    expect(
      document.querySelectorAll('.cds-chart-hover__rule')
    ).not.toHaveLength(0);
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
    await vi.waitFor(() =>
      expect(document.querySelectorAll('.cds-chart-hover__rule')).toHaveLength(
        0
      )
    );
  });

  it('draws one hairline at the time across every multiple, with a pip on each reading', () => {
    mount();
    point(screen.getByRole('img'), 'pointermove', ...inFirst(0.05));
    const rules = [
      ...document.querySelectorAll<HTMLElement>('.cds-chart-hover__rule'),
    ];
    expect(rules).toHaveLength(first.multiples.length);
    // The same time in each multiple: each rule sits as far into its own
    // multiple as the others do.
    const offsets = rules.map(
      (r, i) =>
        parseFloat(r.style.left) -
        panelBox(i, 328, 182, first.multiples.length).left
    );
    for (const o of offsets) {
      expect(Math.abs(o - offsets[0])).toBeLessThanOrEqual(1);
    }
    expect(
      document.querySelectorAll('.cds-chart-hover__pip').length
    ).toBeGreaterThanOrEqual(first.multiples.length);
    // No wash, and no cone takes a tone step: the plot's marks hold still.
    expect(
      document.querySelector<HTMLElement>('.cds-chart-hover__band')
    ).toBeNull();
  });

  it('draws no pips past now, where there is no line', () => {
    mount();
    point(screen.getByRole('img'), 'pointermove', ...inFirst(0.99));
    expect(document.querySelectorAll('.cds-chart-hover__rule').length).toBe(
      first.multiples.length
    );
    expect(document.querySelectorAll('.cds-chart-hover__pip')).toHaveLength(0);
  });

  it('moves to the next multiple across the gutter with no gap', () => {
    mount();
    const el = screen.getByRole('img');
    point(el, 'pointermove', 97, 30);
    expect(heading()).toContain(`${first.multiples[0].label} ·`);
    point(el, 'pointermove', 111, 30);
    expect(heading()).toContain(`${first.multiples[1].label} ·`);
  });

  it('shows nothing past the last row', () => {
    mount();
    point(screen.getByRole('img'), 'pointermove', 4, 180);
    expect(tip().hidden).toBe(true);
  });

  it('says the reading in the measured part and the range past the rule', () => {
    mount();
    const el = screen.getByRole('img');
    point(el, 'pointermove', ...inFirst(0.02));
    expect(heading()).toBe(`${first.multiples[0].label} · 8:00 AM`);
    expect(tip().textContent).toContain('Measured');
    expect(tip().textContent).toContain(
      `${Math.round(first.multiples[0].points[0].y)}%`
    );
    point(el, 'pointermove', ...inFirst(0.99));
    expect(tip().textContent).toContain('Projected');
    expect(tip().textContent).toContain(' to ');
    expect(tip().querySelector('.cds-chart-hover__key svg')).not.toBeNull();
  });
});

describe('the hover’s lifetime', () => {
  const inFirst = (share: number): [number, number] => {
    const box = panelBox(0, 328, 182, first.multiples.length);
    return [box.left + share * (box.right - box.left), box.top + 10];
  };
  const rules = () =>
    document.querySelectorAll('.cds-chart-hover__rule').length;
  const tap = (el: Element, x: number, y: number) =>
    act(() => {
      const e = new MouseEvent('pointerdown', {
        clientX: x,
        clientY: y,
        bubbles: true,
      });
      Object.defineProperty(e, 'pointerType', { value: 'touch' });
      el.dispatchEvent(e);
    });

  it('shows a tapped time again after a tap outside, with the finger never leaving', async () => {
    mount();
    const el = screen.getByRole('img');
    tap(el, ...inFirst(0.05));
    expect(rules()).toBeGreaterThan(0);
    tap(document.body, 0, 0);
    await vi.waitFor(() => expect(rules()).toBe(0));
    tap(el, ...inFirst(0.05));
    expect(rules()).toBeGreaterThan(0);
  });

  it('keeps a time dismissed after Escape until the pointer leaves', async () => {
    mount();
    const el = screen.getByRole('img');
    const [x, y] = inFirst(0.05);
    point(el, 'pointermove', x, y);
    expect(rules()).toBeGreaterThan(0);
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    await vi.waitFor(() => expect(rules()).toBe(0));
    point(el, 'pointermove', x + 0.5, y);
    expect(rules()).toBe(0);
    point(el, 'pointerleave', 0, 0);
    point(el, 'pointermove', x, y);
    expect(rules()).toBeGreaterThan(0);
  });

  it('keeps the keyboard’s tooltip on the pointer’s time when the pointer leaves', () => {
    mount();
    const el = screen.getByRole('img');
    point(el, 'pointermove', ...inFirst(0.0));
    const pointed = heading();
    act(() => screen.getAllByRole('option')[0].focus());
    const keyed = heading();
    // The same reading, claimed by both.
    expect(keyed).toBe(pointed);
    point(el, 'pointerleave', 0, 0);
    expect(rules()).toBeGreaterThan(0);
    expect(heading()).toBe(keyed);
  });

  it('lets a pinned time go when it leaves the data', async () => {
    const { rerender } = mount();
    tap(screen.getByRole('img'), ...inFirst(0.0));
    point(screen.getByRole('img'), 'pointerleave', 0, 0);
    expect(rules()).toBeGreaterThan(0);
    rerender(later);
    await vi.waitFor(() => expect(rules()).toBe(0));
  });
});

describe('a data change', () => {
  it('keeps the chart and never replays the entrance', () => {
    const { rerender } = mount();
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    rerender(later);
    expect(chartOf()).toBe(chart);
    expect(clear).not.toHaveBeenCalled();
    expect(setOption).toHaveBeenCalledTimes(1);
    expect(setOption.mock.calls[0][1]).toBeUndefined();
  });

  it('slides the window: the line keeps the reading that left, to be clipped', () => {
    const { rerender } = mount();
    const line = () =>
      liveGroup(chartOf(), `region-${first.multiples[0].label}`)!.childOfName?.(
        'line'
      ) as unknown as { shape: { points: number[][] } };
    const before = line().shape.points.length;
    rerender(later);
    const points = line().shape.points;
    expect(points.length).toBeGreaterThanOrEqual(before);
    // The oldest reading is left of the plot now.
    expect(points[0][0]).toBeLessThan(
      panelBox(0, 328, 182, first.multiples.length).left
    );
  });

  it('is no change when the parent builds the same data again', () => {
    const { rerender } = mount();
    const setOption = vi.spyOn(chartOf(), 'setOption');
    rerender({
      ...first,
      multiples: first.multiples.map((m) => ({
        ...m,
        points: m.points.map((p) => ({ ...p })),
        cone: { ...m.cone },
      })),
    });
    expect(setOption).not.toHaveBeenCalled();
  });

  it('shows the hovered reading’s tooltip again with the new values', () => {
    const { rerender } = mount();
    const el = screen.getByRole('img');
    point(el, 'pointermove', 4, 30);
    const said = heading();
    const rule = () =>
      document.querySelector<HTMLElement>('.cds-chart-hover__rule')!.style.left;
    const before = rule();
    rerender(later);
    // The same reading, where the slid window now puts it.
    expect(tip().hidden).toBe(false);
    expect(heading()).toBe(said);
    expect(rule()).not.toBe(before);
  });

  it('replays the entrance only through its handle', () => {
    const { handle } = mount();
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    act(() => handle.current!.replay());
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

describe('the motion level', () => {
  it('animates at the full level', () => {
    mount();
    expect((chartOf().getOption() as { animation: boolean }).animation).toBe(
      true
    );
    expect(dom.animations).toHaveLength(0);
  });

  it('fades the plot and the labels in place on the reduced clock, and draws every multiple landed', () => {
    mount(first, { level: 'reduced' });
    const chart = chartOf();
    expect((chart.getOption() as { animation: boolean }).animation).toBe(false);
    const fade = resolveChartMotion('reduced').fade.durationMs;
    const fades = dom.animations.filter((a) => a.options.duration === fade);
    expect(fades.map((a) => a.el)).toEqual(
      expect.arrayContaining([
        chart.getDom(),
        document.querySelector('.cds-cone-chart__labels'),
      ])
    );
    const rule = liveGroup(
      chart,
      `region-${first.multiples[0].label}`
    )!.childOfName?.('rule') as unknown as {
      shape: { y1: number; y2: number };
    };
    expect(rule.shape.y2).toBeGreaterThan(rule.shape.y1);
    expect(
      document.querySelector<HTMLElement>('.cds-cone-chart__label')!.style
        .opacity
    ).toBe('');
  });

  it('lands at once at none', () => {
    mount(first, { level: 'none' });
    expect((chartOf().getOption() as { animation: boolean }).animation).toBe(
      false
    );
    expect(dom.animations).toHaveLength(0);
  });

  it.each<MotionLevel>(['reduced', 'none'])(
    'shows and hides the tooltip in one frame at the %s level',
    (level) => {
      mount(first, { level });
      const options = screen.getAllByRole('option');
      dom.animations.length = 0;
      act(() => options[0].focus());
      expect(tip().hidden).toBe(false);
      fireEvent.keyDown(options[0], { key: 'Escape' });
      expect(tip().hidden).toBe(true);
      expect(dom.animations.filter((a) => tip().contains(a.el))).toHaveLength(
        0
      );
    }
  );
});

describe('the states', () => {
  it.each([
    ['loading', 'Loading'],
    ['empty', 'No data to show'],
    ['error', 'The data couldn’t be loaded'],
  ] as const)('draws no plot while %s, and says so', (state, words) => {
    mount(first, { state });
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(
      `${props(first).label}: ${words}`
    );
    expect(
      document.querySelector('.cds-cone-chart')!.getAttribute('aria-busy')
    ).toBe(state === 'loading' ? 'true' : null);
  });

  it('is empty with no multiples', () => {
    render(<ConeChart {...props(first)} multiples={[]} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/No data to show$/);
  });

  it('is empty when no multiple has a reading', () => {
    render(
      <ConeChart
        {...props(first)}
        multiples={[{ label: 'A', points: [], cone: { low: 0, high: 1 } }]}
      />
    );
    expect(screen.getByRole('status').textContent).toMatch(/No data to show$/);
  });

  it('draws once the data arrives', () => {
    const view = render(<ConeChart {...props(first)} state="loading" />);
    expect(screen.queryByRole('img')).toBeNull();
    view.rerender(<ConeChart {...props(first)} />);
    expect(screen.getByRole('img')).toBeDefined();
  });
});

describe('unmounting', () => {
  it('leaves no observer, chart or canvas behind', () => {
    const before = dom.live();
    const { view } = mount();
    const chart = chartOf();
    const el = screen.getByRole('img');
    view.unmount();
    expect(dom.live()).toEqual(before);
    expect(chart.isDisposed()).toBe(true);
    expect(el.querySelectorAll('canvas')).toHaveLength(0);
  });
});

describe('a multiple that needs attention', () => {
  const index = first.multiples.findIndex((m) => m.kind === 'danger');
  const name = first.multiples[index].label;

  it('says so in its cursor options, for its readings and its range', () => {
    mount();
    // Down from the first multiple, until the one that needs attention.
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    const dispatch = vi.spyOn(chartOf(), 'dispatchAction');
    for (
      let i = 0;
      i < first.multiples.length &&
      (
        dispatch.mock.calls.at(-1)?.[0] as unknown as
          | { seriesIndex?: number }
          | undefined
      )?.seriesIndex !== index;
      i++
    ) {
      fireEvent.keyDown(options[0], { key: 'ArrowDown' });
    }
    const names = screen
      .getAllByRole('option')
      .map((o) => o.getAttribute('aria-label')!);
    expect(names.every((n) => n.startsWith(`${name}, `))).toBe(true);
    expect(names.every((n) => n.endsWith(', Needs attention'))).toBe(true);
    expect(names.at(-1)).toMatch(/, Projected, Needs attention$/);
  });

  it('leaves the others’ names as they are', () => {
    mount();
    const names = screen
      .getAllByRole('option')
      .map((o) => o.getAttribute('aria-label')!);
    expect(names.some((n) => n.includes('Needs attention'))).toBe(false);
  });

  it('says so in its tooltip, and only its tooltip', () => {
    mount();
    const el = screen.getByRole('img');
    const box = panelBox(index, 328, 182, first.multiples.length);
    point(el, 'pointermove', box.left + 4, box.top + 10);
    expect(heading()).toContain(`${name} ·`);
    expect(tip().querySelector('.cds-chart-hover__note')?.textContent).toBe(
      'Needs attention'
    );
    const other = index === 0 ? 1 : 0;
    const otherBox = panelBox(other, 328, 182, first.multiples.length);
    point(el, 'pointermove', otherBox.left + 4, otherBox.top + 10);
    expect(tip().textContent).not.toContain('Needs attention');
  });

  it('marks its visible label with a shape, as well as its color', () => {
    mount();
    const labels = [
      ...document.querySelectorAll<HTMLElement>('.cds-cone-chart__label'),
    ];
    labels.forEach((label, i) => {
      expect(
        label.querySelector('.cds-cone-chart__flag') !== null,
        first.multiples[i].label
      ).toBe(i === index);
    });
  });

  it('is in the plot’s description, with a summary of every multiple', () => {
    mount();
    const el = screen.getByRole('img');
    const summary = document.getElementById(
      el.getAttribute('aria-describedby')!
    )!;
    expect(summary.textContent).toContain('Needs attention');
    for (const m of first.multiples) {
      expect(summary.textContent).toContain(`${m.label}, `);
    }
    expect(summary.textContent!.match(/Projected/g)).toHaveLength(
      first.multiples.length
    );
  });

  it.each([
    ['a v12 theme', false, ['Good', 'Warning', 'Needs attention']],
    ['a v11 theme', true, ['Needs attention']],
  ])('speaks only the statuses %s draws', (_name, classic, drawn) => {
    const style = document.createElement('style');
    style.textContent = classic ? '* { --cds-chart-classic: none; }' : '';
    document.head.appendChild(style);
    const kinds = ['success', 'warning', 'danger'] as const;
    mount({
      ...first,
      multiples: first.multiples.map((m, i) => ({ ...m, kind: kinds[i] })),
    });
    const id = screen.getByRole('img').getAttribute('aria-describedby')!;
    const summary = document.getElementById(id)!.textContent!;
    for (const word of ['Good', 'Warning', 'Needs attention']) {
      expect(summary.includes(`, ${word}`), word).toBe(drawn.includes(word));
    }
    // The cursor starts on the first multiple, a success.
    for (const option of screen.getAllByRole('option')) {
      expect(option.getAttribute('aria-label')!.endsWith(', Good')).toBe(
        drawn.includes('Good')
      );
    }
    style.remove();
  });

  it('uses the words it is given', () => {
    mount(first, {
      labels: {
        attention: 'Demande de l’attention',
        measured: 'Mesuré',
        projected: 'Prévu',
      },
    });
    const names = screen
      .getAllByRole('option')
      .map((o) => o.getAttribute('aria-label')!);
    expect(names[0]).toContain(', Mesuré');
    expect(names.at(-1)).toContain(', Prévu');
    const el = screen.getByRole('img');
    expect(
      document.getElementById(el.getAttribute('aria-describedby')!)!.textContent
    ).toContain('Demande de l’attention');
  });
});

describe('the labels on a data change', () => {
  const offset = Object.getOwnPropertyDescriptor(
    HTMLElement.prototype,
    'offsetLeft'
  );

  beforeEach(() => {
    // jsdom lays nothing out: a label's place is its own left and top.
    for (const side of ['offsetLeft', 'offsetTop'] as const) {
      Object.defineProperty(HTMLElement.prototype, side, {
        configurable: true,
        get() {
          return Number.parseFloat(
            (this as HTMLElement).style[side === 'offsetLeft' ? 'left' : 'top']
          );
        },
      });
    }
  });
  afterEach(() => {
    for (const side of ['offsetLeft', 'offsetTop'] as const) {
      delete (HTMLElement.prototype as unknown as Record<string, unknown>)[
        side
      ];
    }
    if (offset) {
      Object.defineProperty(HTMLElement.prototype, 'offsetLeft', offset);
    }
  });

  const reversed = {
    ...first,
    multiples: [...first.multiples].reverse(),
  };

  it('travel with the marks when the multiples change places', () => {
    const { rerender } = mount();
    const before = dom.animations.length;
    rerender(reversed);
    const moves = dom.animations
      .slice(before)
      .filter(
        (a) =>
          a.el.classList.contains('cds-cone-chart__label') &&
          a.keyframes.some((k) => 'translate' in k)
      );
    expect(moves.length).toBeGreaterThan(0);
    expect(moves.every((a) => (a.options.duration as number) >= 0)).toBe(true);
  });

  it('move nothing when the data changes and no label does', () => {
    const { rerender } = mount();
    const before = dom.animations.length;
    rerender(later);
    expect(
      dom.animations
        .slice(before)
        .filter((a) => a.el.classList.contains('cds-cone-chart__label'))
    ).toHaveLength(0);
  });

  it('fade in place at the reduced level', () => {
    const { rerender } = mount(first, { level: 'reduced' });
    const before = dom.animations.length;
    rerender(reversed);
    const fades = dom.animations
      .slice(before)
      .filter((a) => a.el.classList.contains('cds-cone-chart__label'));
    expect(fades.length).toBeGreaterThan(0);
    expect(
      fades.every((a) => a.keyframes.every((k) => !('translate' in k)))
    ).toBe(true);
  });
});

describe('a feed of readings', () => {
  it('keeps the drawn line to the window and a spare slot, however many slides', () => {
    const feed = (step: number) => ({
      ...first,
      multiples: first.multiples.map((m) => ({
        ...m,
        points: m.points.map((p, j) => ({
          x: p.x + step * 1_800_000,
          y: p.y + ((j + step) % 3),
        })),
        cone: { ...m.cone, at: (m.cone.at ?? 0) + step * 1_800_000 },
      })),
      now: first.now + step * 1_800_000,
    });
    const { rerender } = mount(feed(0));
    const line = () =>
      (
        liveGroup(
          chartOf(),
          `region-${first.multiples[0].label}`
        )!.childOfName?.('line') as unknown as { shape: { points: number[][] } }
      ).shape.points;
    const window = first.multiples[0].points.length;
    const sizes: number[] = [];
    for (let step = 1; step <= 60; step++) {
      rerender(feed(step));
      sizes.push(line().length);
    }
    expect(Math.max(...sizes)).toBeLessThanOrEqual(window + 2);
    expect(sizes.at(-1)).toBe(sizes[5]);
  });

  it('takes the reading that left off the drawn line before the line moves', () => {
    const feed = (step: number) => ({
      ...first,
      multiples: first.multiples.map((m) => ({
        ...m,
        points: m.points.map((p) => ({ ...p, x: p.x + step * 1_800_000 })),
        cone: { ...m.cone, at: (m.cone.at ?? 0) + step * 1_800_000 },
      })),
      now: first.now + step * 1_800_000,
    });
    const { rerender } = mount(feed(0));
    const chart = chartOf();
    const line = () =>
      (
        liveGroup(chart, `region-${first.multiples[0].label}`)!.childOfName?.(
          'line'
        ) as unknown as { shape: { points: number[][] } }
      ).shape.points;
    rerender(feed(1));
    rerender(feed(2));
    const drawn = line().length;
    const real = chart.setOption.bind(chart);
    let seen = -1;
    vi.spyOn(chart, 'setOption').mockImplementationOnce(((
      ...args: Parameters<typeof chart.setOption>
    ) => {
      seen = line().length;
      return real(...args);
    }) as typeof chart.setOption);
    rerender(feed(3));
    expect(seen).toBe(drawn - 1);
    expect(line().length).toBe(drawn);
  });
});

describe('a data change during the entrance', () => {
  it('goes on in the same chart, with the entrance still running', () => {
    const { rerender } = mount();
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    const label = () =>
      document.querySelector<HTMLElement>('.cds-cone-chart__label')!;
    expect(label().style.opacity).toBe('0');
    expect(() => rerender(later)).not.toThrow();
    expect(chartOf()).toBe(chart);
    expect(clear).not.toHaveBeenCalled();
    expect(setOption).toHaveBeenCalledTimes(1);
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    // Not restarted, and not landed early: the labels wait for their turn.
    expect(label().style.opacity).toBe('0');
    const rule = liveGroup(
      chart,
      `region-${first.multiples[0].label}`
    )!.childOfName?.('rule') as unknown as {
      shape: { y1: number; y2: number };
    };
    expect(rule.shape.y2).toBe(rule.shape.y1);
  });
});

describe('the frame driver', () => {
  it('runs while the entrance does, and stops when the chart unmounts', () => {
    const { view } = mount();
    // The reveal's own driver, and the chart's.
    expect(drivers.length).toBeGreaterThanOrEqual(2);
    expect(drivers.some((d) => d.running)).toBe(true);
    view.unmount();
    expect(drivers.every((d) => !d.running)).toBe(true);
  });

  it('stops the one before it when the entrance plays again', () => {
    const { handle } = mount();
    const before = drivers.length;
    act(() => handle.current!.replay());
    const started = drivers.slice(0, before);
    // The first run's chart driver is stopped; the replay's runs.
    expect(drivers.length).toBeGreaterThan(before);
    expect(started.filter((d) => d.running).length).toBeLessThan(
      started.length
    );
    expect(drivers.at(-1)!.running).toBe(true);
  });

  it('starts none at the reduced level, where everything has landed', () => {
    mount(first, { level: 'reduced' });
    expect(drivers.some((d) => d.running)).toBe(false);
  });
});
