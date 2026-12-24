/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The lens through a real plot: a fill that opts in has the pointer over a
// projected mark handed to its surface at the full level, and not at the
// reduced level, at `none`, or while the family holds it off; a measured
// mark never takes it; and unmounting or a data change leaves nothing of it.
// The surface is a stand-in that records; the chart, its marks and the field
// are real.

import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import type { BandFillPulse, FillShape } from '@carbon-labs/v12-motion/gpu';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Plot,
  registerBarPlot,
  seriesShapes,
  type PlotContext,
  type PlotFillSpec,
  type PlotMark,
  type PlotOption,
} from '../plot';
import { flushFillOpens } from '../components/plot/fill';
import { chartFill } from '../index';
import { installPlotDom, type PlotDom } from './plot-dom';

const world = vi.hoisted(() => ({
  pulses: [] as (BandFillPulse | null)[],
  shapes: [] as readonly unknown[],
  frames: [] as (() => void)[],
  opened: 0,
}));

vi.mock('@carbon-labs/v12-motion/gpu', async (original) => ({
  ...(await original<typeof import('@carbon-labs/v12-motion/gpu')>()),
  detectGpu: () => ({ tier: 1, webgl2: true }),
  createBandFill: () => {
    world.opened += 1;
    return {
      lost: false,
      setFrame() {},
      setParams() {},
      setShape(shape: { shapes: readonly unknown[] }) {
        world.shapes = shape.shapes;
      },
      setPulse(pulse: BandFillPulse | null) {
        world.pulses.push(pulse);
      },
      draw() {},
      clear() {},
      dispose() {},
    };
  },
}));

type Data = { values: number[]; projectedFrom: number };
const FIRST: Data = { values: [2, 4, 6, 8, 7], projectedFrom: 3 };
const NEXT: Data = { values: [2, 4, 6, 8], projectedFrom: 3 };

const marks = ({ values, projectedFrom }: Data): PlotMark[] =>
  values.map((y, i) => ({
    key: `k${i}`,
    basis: i < projectedFrom ? 'measured' : 'projected',
    x: (i + 0.5) / values.length,
    y: y / 10,
  }));

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

let seen: PlotContext | null = null;

const option = (data: Data, context: PlotContext): PlotOption => {
  seen = context;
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
          const [x, top] = api.coord([
            params.dataIndex + 0.5,
            data.values[params.dataIndex],
          ]);
          const base = api.coord([0, 0])[1];
          return {
            type: 'rect',
            name: 'fill',
            shape: { x: x - 10, y: top, width: 20, height: base - top },
            style: { fill: context.skin.ink },
          };
        },
      },
    ],
  } as PlotOption;
};

const fill: PlotFillSpec = {
  look: (theme) => chartFill('C2', theme === 'dark'),
  lens: true,
  shapes: (chart, context) =>
    seriesShapes(chart, 'bars', {
      filter: (i) => i >= FIRST.projectedFrom,
      reveal: (_i, key) => context.dissolve(key),
    }),
};

let dom: PlotDom;
let now = 0;

function mount(level: MotionLevel | undefined, lensOff = false, data = FIRST) {
  const tree = (off: boolean, d: Data) => (
    <div className="cds--v12-light">
      <div data-motion-level={level}>
        <Plot
          label="Jobs waiting"
          register={registerBarPlot}
          data={d}
          marks={marks}
          option={option}
          fill={fill}
          lensOff={off}
        />
      </div>
    </div>
  );
  const view = render(tree(lensOff, data));
  // The fill's WebGL surface opens on a frame of its own.
  act(() => flushFillOpens());
  // The entrance has played out: a mark is hit only once it shows.
  act(() => seen!.reveal.settle());
  return {
    el: screen.getByRole('img'),
    set: (off: boolean, d: Data = data) => view.rerender(tree(off, d)),
    unmount: view.unmount,
  };
}

/** The center of the n-th mark the fill was handed. */
function center(n: number): [number, number] {
  const s = world.shapes[n] as Extract<FillShape, { kind: 'rect' }>;
  return [(s.x0 + s.x1) / 2, (s.y0 + s.y1) / 2];
}

/** The pointer at a place, as the chart's event layer reports it. */
function pointer(el: HTMLElement, x: number, y: number) {
  act(() => {
    (getInstanceByDom(el)!.getZr() as Loose).trigger('mousemove', {
      offsetX: x,
      offsetY: y,
    });
  });
}

/** Runs the frame clock `ms`, a frame at a time. */
function run(ms: number) {
  const end = now + ms;
  act(() => {
    while (now < end) {
      now += 1000 / 60;
      world.frames.splice(0).forEach((cb) => cb());
    }
  });
}
const last = () => world.pulses[world.pulses.length - 1];

beforeEach(() => {
  dom = installPlotDom();
  world.pulses = [];
  world.shapes = [];
  world.frames = [];
  world.opened = 0;
  now = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (cb: () => void) =>
    world.frames.push(cb)
  );
  vi.stubGlobal('cancelAnimationFrame', () => {
    world.frames.length = 0;
  });
});
afterEach(() => {
  cleanup();
  dom.restore();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('opening the fill', () => {
  const tree = (level: MotionLevel) => (
    <div className="cds--v12-light">
      <div data-motion-level={level}>
        <Plot
          label="Jobs waiting"
          register={registerBarPlot}
          data={FIRST}
          marks={marks}
          option={option}
          fill={fill}
        />
      </div>
    </div>
  );

  // Catches the plot leaving the fill to its own frame where no entrance
  // hides the wait: the projected marks would paint hollow, then fill.
  it.each(['reduced', 'none'] as const)(
    'opens WebGL with the first paint at %s',
    (level) => {
      render(tree(level));
      expect(world.opened).toBe(1);
      expect(world.shapes).toHaveLength(2);
    }
  );

  // Catches the full level opening in the mount's frame, where the entrance
  // hides the wait and a page of charts would compile together.
  it('leaves WebGL to a frame of its own at full', () => {
    render(tree('full'));
    expect(world.opened).toBe(0);
    act(() => flushFillOpens());
    expect(world.opened).toBe(1);
  });
});

describe('the lens through a plot', () => {
  // Catches the pointer over a projected bar never reaching the surface at
  // the full level.
  it('moves the dots of the projected bar under the pointer', () => {
    const { el } = mount('full');
    expect(world.shapes).toHaveLength(2);
    const [x, y] = center(0);
    pointer(el, x, y);
    run(300);
    expect(last()?.field?.slots).toHaveLength(1);
    expect(last()?.field?.slots[0]).toMatchObject({ shape: 0, x, y });
  });

  // Catches a neighbor moving: the field names only the bar under the pointer.
  it('names only the bar under the pointer, and the next on a move', () => {
    const { el } = mount('full');
    pointer(el, ...center(0));
    run(300);
    pointer(el, ...center(1));
    run(1000 / 60);
    const named = last()!
      .field!.slots.map((s) => s.shape)
      .sort();
    expect(named).toEqual([0, 1]);
    run(300);
    expect(last()!.field!.slots.map((s) => s.shape)).toEqual([1]);
  });

  // Catches a measured (solid) bar taking a lens: it is not in the fill's
  // marks, so the pointer over it names nothing.
  it('never moves a measured bar', () => {
    const { el } = mount('full');
    const chart = getInstanceByDom(el)!;
    const measured = seriesShapes(chart, 'bars', { filter: (i) => i < 3 });
    expect(measured).toHaveLength(3);
    const m = measured[1] as Extract<FillShape, { kind: 'rect' }>;
    pointer(el, (m.x0 + m.x1) / 2, (m.y0 + m.y1) / 2);
    run(300);
    expect(world.pulses.every((p) => p === null)).toBe(true);
  });

  // Catches the lens running at the reduced level or `none`, where the lift
  // and the pip carry the hover.
  it.each<MotionLevel>(['reduced', 'none'])(
    'is off at the %s level',
    (level) => {
      const { el } = mount(level);
      pointer(el, ...center(0));
      run(300);
      expect(world.pulses.every((p) => p === null)).toBe(true);
    }
  );

  // Catches the keyboard cursor or a pin not holding the lens: on at once,
  // off at once, and on again with the pointer's next move.
  it('is held off while the family says so, and lets go when it does', () => {
    const view = mount('full');
    const [x, y] = center(0);
    pointer(view.el, x, y);
    run(300);
    expect(last()).not.toBeNull();
    act(() => view.set(true));
    expect(last()).toBeNull();
    const count = world.pulses.length;
    pointer(view.el, x + 1, y);
    run(300);
    expect(world.pulses.slice(count).every((p) => p === null)).toBe(true);
    act(() => view.set(false));
    pointer(view.el, x + 1, y);
    run(300);
    expect(last()?.field?.slots[0].shape).toBe(0);
  });

  // Catches a field left on a slot after a data change, and handlers left
  // on the chart after unmount.
  it('drops the field on a data change, and takes everything down', () => {
    const view = mount('full');
    const zr = getInstanceByDom(view.el)!.getZr() as Loose;
    const off = vi.spyOn(zr, 'off');
    pointer(view.el, ...center(0));
    run(300);
    expect(last()).not.toBeNull();
    act(() => view.set(false, NEXT));
    expect(last()).toBeNull();
    view.unmount();
    expect(off.mock.calls.map((c) => c[0])).toEqual(
      expect.arrayContaining(['mousemove', 'globalout'])
    );
    expect(world.frames).toHaveLength(0);
  });
});
