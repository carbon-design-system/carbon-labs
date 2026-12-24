/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The lens on the fill: a family that opts in has the pointer's place handed
// to its surface as the field's pulse, at every draw; one that doesn't, or a
// fill with no lattice, never does. The surface and the page's frame clock
// are stand-ins; the field is the engine's own.

import type { BandFillPulse, FillShape } from '@carbon-labs/v12-motion/gpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPlotFill,
  flushFillOpens,
  type FillLook,
} from '../components/plot/fill';
import type { PlotChart } from '../components/plot/runtime';

const world = vi.hoisted(() => ({
  pulses: [] as (BandFillPulse | null)[],
  draws: 0,
  disposed: 0,
  paint: new Set<() => void>(),
  zr: new Map<string, Set<(e: unknown) => void>>(),
}));

vi.mock('@carbon-labs/v12-motion/gpu', async (original) => ({
  ...(await original<typeof import('@carbon-labs/v12-motion/gpu')>()),
  detectGpu: () => ({ tier: 1, webgl2: true }),
  createBandFill: () => ({
    lost: false,
    setFrame() {},
    setParams() {},
    setShape() {},
    setPulse(pulse: BandFillPulse | null) {
      world.pulses.push(pulse);
    },
    draw() {
      world.draws += 1;
    },
    clear() {},
    dispose() {
      world.disposed += 1;
    },
  }),
  createCpuBandFill: () => null,
}));

vi.mock('@carbon-labs/v12-motion/charts', () => ({
  getPlotRect: () => ({ x: 0, y: 0, width: 200, height: 140 }),
  createFillLayer: () => {
    const host = document.body.appendChild(document.createElement('div'));
    const frame = () => ({
      width: 200,
      height: 140,
      dpr: 1,
      backingWidth: 200,
      backingHeight: 140,
    });
    return {
      host,
      zlevel: 1,
      frame,
      fitCanvas(canvas: HTMLCanvasElement) {
        canvas.width = 200;
        canvas.height = 140;
        return frame();
      },
      onPaint(cb: () => void) {
        world.paint.add(cb);
        return () => world.paint.delete(cb);
      },
      dispose() {
        host.remove();
      },
    };
  },
}));

// A WebGL surface opens on a frame of its own: these open it at once.
const opened = (...args: Parameters<typeof createPlotFill>) => {
  const fill = createPlotFill(...args);
  flushFillOpens();
  return fill;
};

const chart = {
  isDisposed: () => false,
  getWidth: () => 200,
  getHeight: () => 140,
  getZr: () => ({
    on: (name: string, fn: (e: unknown) => void) => {
      if (!world.zr.has(name)) {
        world.zr.set(name, new Set());
      }
      world.zr.get(name)!.add(fn);
    },
    off: (name: string, fn: (e: unknown) => void) => {
      world.zr.get(name)?.delete(fn);
    },
  }),
} as unknown as PlotChart;

const DOTS = { texture: 'dots', pitch: 3 } as unknown as FillLook;
const HATCH = { texture: 'hatch', pitch: 3 } as unknown as FillLook;
const shapes = (): FillShape[] => [
  { kind: 'rect', x0: 10, y0: 20, x1: 50, y1: 120 },
  { kind: 'rect', x0: 70, y0: 20, x1: 110, y1: 120 },
];
const move = (offsetX: number, offsetY: number) =>
  world.zr.get('mousemove')?.forEach((fn) => fn({ offsetX, offsetY }));
const listeners = () =>
  [...world.zr.values()].reduce((sum, set) => sum + set.size, 0);
const lastPulse = () => world.pulses[world.pulses.length - 1];

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  });
  world.pulses = [];
  world.draws = 0;
  world.disposed = 0;
  world.paint.clear();
  world.zr.clear();
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = '';
});

describe('the lens on a fill', () => {
  // Catches the pointer never reaching the surface: it is the mark under
  // the pointer, in the field, with the pointer's place.
  it('hands the surface the mark under the pointer', () => {
    const marks = shapes();
    const fill = opened(chart, {
      shapes: () => marks,
      look: () => DOTS,
      lens: () => true,
    });
    move(30, 60);
    vi.advanceTimersByTime(300);
    expect(lastPulse()?.field?.slots).toHaveLength(1);
    expect(lastPulse()?.field?.slots[0]).toMatchObject({
      shape: 0,
      x: 30,
      y: 60,
      strength: 1,
    });
    fill.dispose();
  });

  // Catches the fill's own paint dropping the lens: a paint draws again
  // from the shapes the chart just drew, with the field as it is.
  it('keeps the field through a chart paint', () => {
    const fill = opened(chart, {
      shapes: () => shapes(),
      look: () => DOTS,
      lens: () => true,
    });
    move(30, 60);
    vi.advanceTimersByTime(300);
    world.pulses = [];
    world.paint.forEach((cb) => cb());
    expect(world.pulses).toHaveLength(1);
    expect(lastPulse()?.field?.slots[0].shape).toBe(0);
    fill.dispose();
  });

  // Catches a family that did not ask for a lens getting one: its marks
  // never move, and nothing listens.
  it('gives a family that did not opt in no listener and no pulse', () => {
    const fill = opened(chart, {
      shapes: () => shapes(),
      look: () => DOTS,
    });
    expect(listeners()).toBe(0);
    move(30, 60);
    vi.advanceTimersByTime(300);
    expect(world.pulses).toHaveLength(0);
    fill.dispose();
  });

  // Catches a lens on marks with no dot lattice (a hatch, a solid mark that
  // has no fill at all).
  it('moves nothing on a texture that is not a lattice, or on no marks', () => {
    for (const look of [HATCH, null]) {
      world.pulses = [];
      const fill = opened(chart, {
        shapes: () => shapes(),
        look: () => look,
        lens: () => true,
      });
      move(30, 60);
      vi.advanceTimersByTime(300);
      expect(world.pulses.every((p) => p === null)).toBe(true);
      fill.dispose();
    }
  });

  // Catches the keyboard cursor, reduced motion, level `none` or a pin (all
  // `lens()` returning false) leaving a mark pushed: the lens lets go at
  // once and the pointer does not start it again.
  it('lets go when the family says not now, and stays off', () => {
    let allowed = true;
    const fill = opened(chart, {
      shapes: () => shapes(),
      look: () => DOTS,
      lens: () => allowed,
    });
    move(30, 60);
    vi.advanceTimersByTime(300);
    expect(lastPulse()).not.toBeNull();
    allowed = false;
    fill.refreshLens();
    expect(lastPulse()).toBeNull();
    const draws = world.draws;
    move(32, 62);
    vi.advanceTimersByTime(300);
    expect(world.draws).toBe(draws);
    allowed = true;
    fill.refreshLens();
    move(32, 62);
    vi.advanceTimersByTime(300);
    expect(lastPulse()?.field?.slots[0].shape).toBe(0);
    fill.dispose();
  });

  // Catches a lens that starts off when the plot mounts into a level that
  // says no: nothing is ever handed the surface.
  it('starts off when it is not allowed at mount', () => {
    const fill = opened(chart, {
      shapes: () => shapes(),
      look: () => DOTS,
      lens: () => false,
    });
    move(30, 60);
    vi.advanceTimersByTime(300);
    expect(world.pulses.every((p) => p === null)).toBe(true);
    fill.dispose();
  });

  // Catches the field outliving a data change: a new number of marks drops
  // it, so a slot never lands on a mark that is not the one it was.
  it('drops the field when the number of marks changes', () => {
    let marks = shapes();
    const fill = opened(chart, {
      shapes: () => marks,
      look: () => DOTS,
      lens: () => true,
    });
    move(30, 60);
    vi.advanceTimersByTime(300);
    expect(lastPulse()).not.toBeNull();
    marks = [marks[1]];
    world.paint.forEach((cb) => cb());
    expect(lastPulse()).toBeNull();
    fill.dispose();
  });

  // Catches handlers, frames or draws left after dispose, or after rapid
  // moves, or a leave in the middle of an ease.
  it('leaves nothing behind', () => {
    const fill = opened(chart, {
      shapes: () => shapes(),
      look: () => DOTS,
      lens: () => true,
    });
    expect(listeners()).toBe(2);
    for (let x = 12; x < 108; x += 3) {
      move(x, 60);
      vi.advanceTimersByTime(7);
    }
    world.zr.get('globalout')?.forEach((fn) => fn({}));
    vi.advanceTimersByTime(30);
    fill.dispose();
    expect(listeners()).toBe(0);
    expect(world.disposed).toBe(1);
    const draws = world.draws;
    move(30, 60);
    vi.advanceTimersByTime(1000);
    expect(world.draws).toBe(draws);
    expect(vi.getTimerCount()).toBe(0);
  });
});
