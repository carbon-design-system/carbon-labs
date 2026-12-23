/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The plot on a real chart: it mounts left to right, plays its entrance
// once, redraws on a theme change and travels on a data change without
// replaying it, follows the motion level, and leaves nothing behind.

import React, { createRef } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Plot,
  enterFrom,
  registerBarPlot,
  seriesShapes,
  type PlotContext,
  type PlotFillSpec,
  type PlotHandle,
  type PlotMark,
  type PlotOption,
} from '../plot';
import { markTravels, revealLayout } from '../components/plot/usePlot';
import { chartFill, resolveChartMotion } from '../index';
import { installPlotDom, type PlotDom } from './plot-dom';

type Data = { values: number[]; projectedFrom: number };

const FIRST: Data = { values: [2, 4, 6, 8, 7], projectedFrom: 3 };
const NEXT: Data = { values: [2, 4, 6, 8, 7, 9], projectedFrom: 4 };

const marks = ({ values, projectedFrom }: Data): PlotMark[] =>
  values.map((y, i) => ({
    key: `k${i}`,
    basis: i < projectedFrom ? 'measured' : 'projected',
    x: (i + 0.5) / values.length,
    y: y / 10,
  }));

/** What each option build saw, for the tests to read. */
const built: { data: Data; theme: string; ink: string; level: MotionLevel }[] =
  [];
let seen: PlotContext | null = null;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

const option = (data: Data, context: PlotContext): PlotOption => {
  seen = context;
  built.push({
    data,
    theme: context.theme,
    ink: context.skin.ink,
    level: context.level,
  });
  const all = marks(data);
  return {
    grid: { left: 0, right: 0, top: 0, bottom: 0 },
    xAxis: { type: 'value', min: 0, max: data.values.length, show: false },
    yAxis: { type: 'value', min: 0, max: 10, show: false },
    series: [
      {
        id: 'bars',
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        data: data.values.map((y, i) => ({ id: `k${i}`, value: [i + 0.5, y] })),
        renderItem: (params: Loose, api: Loose) => {
          const mark = all[params.dataIndex];
          const [x, top] = api.coord([params.dataIndex + 0.5, mark.y! * 10]);
          const base = api.coord([0, 0])[1];
          const box = { x: x - 10, y: top, width: 20, height: base - top };
          return {
            type: 'rect',
            name: 'fill',
            shape: box,
            style: { fill: context.skin.ink },
            transition: ['shape'],
            updateAnimation: context.reveal.travel(),
            enterFrom: enterFrom.rectFromBottom(box),
            enterAnimation: context.reveal.enter(mark.basis, mark.key),
          };
        },
      },
    ],
  } as PlotOption;
};

const fill: PlotFillSpec = {
  look: (theme) => chartFill('C2', theme === 'dark'),
  shapes: (chart, context) =>
    seriesShapes(chart, 'bars', {
      filter: (i) => i >= FIRST.projectedFrom,
      reveal: (_i, key) => context.dissolve(key),
    }),
};

let dom: PlotDom;

/**
 * Renders a plot inside a theme zone and a motion scope.
 *
 * @param data The data.
 * @param extra More props, and the scope's level.
 * @returns The render, the handle and the scope.
 */
function mount(
  data: Data = FIRST,
  extra: { level?: MotionLevel; renderer?: 'auto' | 'cpu' } = {}
) {
  const handle = createRef<PlotHandle>();
  const tree = (d: Data) => (
    <div className="cds--v12-light" data-testid="zone">
      <div data-motion-level={extra.level} data-testid="scope">
        <Plot
          ref={handle}
          label="Jobs waiting"
          register={registerBarPlot}
          data={d}
          marks={marks}
          option={option}
          fill={fill}
          renderer={extra.renderer}
        />
      </div>
    </div>
  );
  const view = render(tree(data));
  return {
    handle,
    el: screen.getByRole('img'),
    zone: screen.getByTestId('zone'),
    rerender: (d: Data) => view.rerender(tree(d)),
    unmount: view.unmount,
  };
}

/** Lets a mutation observer report. */
const settle = () => act(() => new Promise<void>((r) => setTimeout(r, 0)));

beforeEach(() => {
  built.length = 0;
  seen = null;
  dom = installPlotDom();
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

describe('the plot', () => {
  it('mounts left to right, as a named image, on one chart', () => {
    const { el } = mount();
    expect(el.getAttribute('dir')).toBe('ltr');
    expect(el.getAttribute('aria-label')).toBe('Jobs waiting');
    expect(el.classList.contains('cds-chart-plot')).toBe(true);
    expect(getInstanceByDom(el)).toBeDefined();
  });

  it('plays its entrance once, in the zone’s colors', () => {
    mount();
    expect(seen!.reveal.plays).toBe(1);
    expect(built).toHaveLength(1);
    expect(built[0]).toMatchObject({ theme: 'light', level: 'full' });
    expect(built[0].ink).toMatch(/^#[0-9a-f]{6}$/);
    expect(seen!.reveal.running).toBe(true);
    // A mark waits for its place on the front.
    expect(seen!.reveal.enter('measured', 'k2').delay).toBeGreaterThan(0);
  });

  it('redraws in the new colors on a theme change, and replays nothing', async () => {
    const { el, zone } = mount();
    const chart = getInstanceByDom(el)!;
    const setOption = vi.spyOn(chart, 'setOption');
    const light = built[0].ink;
    zone.className = 'cds--v12-dark';
    await settle();
    expect(built).toHaveLength(2);
    expect(built[1].theme).toBe('dark');
    expect(built[1].ink).not.toBe(light);
    expect(setOption).toHaveBeenCalledTimes(1);
    // A merge, not a fresh option: the marks stay where they are.
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    expect(getInstanceByDom(el)).toBe(chart);
    expect(seen!.reveal.plays).toBe(1);
    expect(seen!.reveal.travel().duration).toBe(0);
  });

  it('travels on a data change, and never replays the entrance', () => {
    const { el, rerender } = mount();
    const chart = getInstanceByDom(el)!;
    const clear = vi.spyOn(chart, 'clear');
    seen!.reveal.settle();
    rerender(NEXT);
    expect(built.at(-1)!.data).toBe(NEXT);
    expect(seen!.reveal.plays).toBe(1);
    expect(clear).not.toHaveBeenCalled();
    // Every bar moves a little: more than one mark, so the cap holds.
    const travel = seen!.reveal.travel();
    expect(travel.duration).toBeGreaterThan(0);
    expect(travel.delay).toBe(0);
    // The new mark enters on the same clock.
    expect(seen!.reveal.enter('projected', 'k5', 'dissolve')).toMatchObject({
      duration: travel.duration,
      delay: 0,
    });
    expect(seen!.reveal.dissolve('k5')).toBe(0);
    expect(seen!.reveal.dissolve('k4')).toBe(1);
  });

  it('builds nothing again when nothing changed', () => {
    const { rerender } = mount();
    rerender(FIRST);
    expect(built).toHaveLength(1);
  });

  it('replays the entrance only through its handle', () => {
    const { handle } = mount();
    seen!.reveal.settle();
    act(() => handle.current!.replay());
    expect(seen!.reveal.plays).toBe(2);
    expect(seen!.reveal.running).toBe(true);
  });
});

describe('the motion level', () => {
  it('lets the chart animate at the full level, with no fade', () => {
    const { el } = mount();
    expect(
      (getInstanceByDom(el)!.getOption() as { animation: boolean }).animation
    ).toBe(true);
    expect(dom.animations).toHaveLength(0);
  });

  it('fades the plot in place on the reduced clock at the reduced level', () => {
    const { el, rerender } = mount(FIRST, { level: 'reduced' });
    const chart = getInstanceByDom(el)!;
    expect(built[0].level).toBe('reduced');
    expect((chart.getOption() as { animation: boolean }).animation).toBe(false);
    expect(seen!.reveal.running).toBe(false);
    expect(seen!.reveal.progress('measured', 'k2')).toBe(1);
    const fades = dom.animations.filter((a) => a.el === chart.getDom());
    expect(fades).toHaveLength(1);
    expect(fades[0].options).toMatchObject({
      duration: resolveChartMotion('reduced').fade.durationMs,
      easing: 'linear',
    });
    // A data change: nothing travels, nothing replays.
    rerender(NEXT);
    expect(seen!.reveal.travel().duration).toBe(0);
    expect(seen!.reveal.plays).toBe(1);
    expect(dom.animations.filter((a) => a.el === chart.getDom())).toHaveLength(
      1
    );
  });

  it('lands at once at none', () => {
    const { el } = mount(FIRST, { level: 'none' });
    expect(built[0].level).toBe('none');
    expect(
      (getInstanceByDom(el)!.getOption() as { animation: boolean }).animation
    ).toBe(false);
    expect(seen!.reveal.progress('projected', 'k4')).toBe(1);
    expect(dom.animations).toHaveLength(0);
  });

  it('follows the system setting, read through the seam', async () => {
    mount();
    expect(built.at(-1)!.level).toBe('full');
    await act(async () => dom.setReducedMotion(true));
    expect(built.at(-1)!.level).toBe('reduced');
    expect(seen!.reveal.plays).toBe(1);
  });
});

describe('the fill', () => {
  it('draws on the 2D canvas where there is no WebGL', () => {
    const { el } = mount();
    expect(el.getAttribute('data-fill')).toBe('cpu');
    expect(el.querySelectorAll('[data-zlevel] canvas')).toHaveLength(1);
  });
});

describe('unmounting', () => {
  it('leaves no observer, listener, chart or canvas behind', () => {
    const before = dom.live();
    const { el, unmount } = mount();
    const chart = getInstanceByDom(el)!;
    const during = dom.live();
    expect(during.resize).toBe(before.resize + 1);
    // The theme watch and the level watch.
    expect(during.mutation).toBe(before.mutation + 2);
    expect(during.media).toBe(before.media + 1);
    unmount();
    expect(dom.live()).toEqual(before);
    expect(chart.isDisposed()).toBe(true);
    expect(el.querySelectorAll('canvas')).toHaveLength(0);
    expect(seen!.reveal.running).toBe(false);
  });
});

describe('the plot’s marks', () => {
  it('spreads each phase along x', () => {
    const layout = revealLayout(marks(FIRST));
    expect(layout.measured.map((s) => s.key)).toEqual(['k0', 'k1', 'k2']);
    expect(layout.measured[0].u).toBe(0);
    expect(layout.measured[1].u).toBeCloseTo(0.5, 9);
    expect(layout.measured[2].u).toBe(1);
    expect(layout.projected.map((s) => s.u)).toEqual([0, 1]);
  });

  it('spreads both phases along one front with whole', () => {
    const phases = revealLayout(marks(FIRST));
    const whole = revealLayout(marks(FIRST), 'whole');
    expect(whole.measured.map((s) => s.key)).toEqual(
      phases.measured.map((s) => s.key)
    );
    expect(whole.projected.map((s) => s.key)).toEqual(
      phases.projected.map((s) => s.key)
    );
    // The last measured mark is no longer at the end of the front, and the
    // projected marks continue it.
    expect(whole.measured[0].u).toBe(0);
    expect(whole.measured.at(-1)!.u).toBeLessThan(1);
    expect(whole.projected.at(-1)!.u).toBe(1);
    expect(whole.projected[0].u).toBeGreaterThan(whole.measured.at(-1)!.u);
  });

  it('measures how far each mark travels', () => {
    const before = marks(FIRST);
    const after = marks(NEXT);
    const px = markTravels(before, after, 600, 100);
    // Five staying marks, the last of them now measured; one new.
    expect(px).toHaveLength(6);
    expect(px[0]).toBeCloseTo((0.5 / 5 - 0.5 / 6) * 600, 6);
    // A mark whose basis changed, and a new one, grow their own height.
    expect(px[3]).toBe(80);
    expect(px[5]).toBe(90);
    // A mark that leaves shrinks by its height.
    expect(markTravels(after, before, 600, 100).at(-1)).toBe(90);
  });
});
