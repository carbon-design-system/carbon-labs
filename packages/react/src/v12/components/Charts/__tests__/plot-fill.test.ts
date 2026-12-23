/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The fill's surface: WebGL where the device has it, the 2D canvas where it
// doesn't or after a context is lost, and nothing left behind. The seam's
// surfaces are stand-ins here; what they draw is checked from frames.

import type { FillShape } from '@carbon-labs/v12-motion/gpu';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createPlotFill,
  flushFillOpens,
  type FillLook,
} from '../components/plot/fill';
import type { PlotChart } from '../components/plot/runtime';
import { CHART_DESIGN } from '../index';

/** A stand-in surface that records what it is given. */
interface Surface {
  kind: 'gpu' | 'cpu';
  canvas: HTMLCanvasElement;
  draws: number;
  clears: number;
  disposed: boolean;
  lost: boolean;
  shapes: readonly FillShape[] | null;
}

const world = vi.hoisted(() => ({
  gpuTier: 1 as 0 | 1,
  gpuReason: undefined as string | undefined,
  webglWorks: true,
  slot: true,
  surfaces: [] as unknown[],
  paint: new Set<() => void>(),
  layerDisposed: 0,
  host: null as HTMLElement | null,
}));

/**
 * A stand-in surface on a canvas.
 *
 * @param kind Which surface it stands for.
 * @param canvas Its canvas.
 * @returns The surface.
 */
function surface(kind: 'gpu' | 'cpu', canvas: HTMLCanvasElement) {
  const s: Surface = {
    kind,
    canvas,
    draws: 0,
    clears: 0,
    disposed: false,
    lost: false,
    shapes: null,
  };
  world.surfaces.push(s);
  return {
    get lost() {
      return s.lost;
    },
    setFrame() {},
    setParams() {},
    setShape(shape: { shapes: readonly FillShape[] }) {
      s.shapes = shape.shapes;
    },
    draw() {
      s.draws += 1;
    },
    clear() {
      s.clears += 1;
    },
    dispose() {
      s.disposed = true;
    },
  };
}

vi.mock('@carbon-labs/v12-motion/gpu', () => ({
  detectGpu: () => ({
    tier: world.gpuTier,
    webgl2: world.gpuTier === 1,
    reason: world.gpuReason,
  }),
  createBandFill: (canvas: HTMLCanvasElement) =>
    world.webglWorks ? surface('gpu', canvas) : null,
  createCpuBandFill: (canvas: HTMLCanvasElement) => surface('cpu', canvas),
}));

vi.mock('@carbon-labs/v12-motion/charts', () => ({
  getPlotRect: () => ({ x: 10, y: 20, width: 300, height: 100 }),
  createFillLayer: () => {
    if (!world.slot) {
      return null;
    }
    const host = document.body.appendChild(document.createElement('div'));
    world.host = host;
    const frame = () => ({
      width: 400,
      height: 200,
      dpr: 2,
      backingWidth: 800,
      backingHeight: 400,
    });
    return {
      host,
      zlevel: 1,
      frame,
      fitCanvas(canvas: HTMLCanvasElement) {
        canvas.width = 800;
        canvas.height = 400;
        return frame();
      },
      onPaint(cb: () => void) {
        world.paint.add(cb);
        return () => world.paint.delete(cb);
      },
      dispose() {
        world.layerDisposed += 1;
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
  getWidth: () => 400,
  getHeight: () => 200,
} as unknown as PlotChart;

const LOOK = { texture: 'dots', pitch: 3 } as unknown as FillLook;
const SHAPES: FillShape[] = [{ kind: 'rect', x0: 0, y0: 0, x1: 10, y1: 10 }];
const surfaces = () => world.surfaces as Surface[];

beforeEach(() => {
  Object.assign(world, {
    gpuTier: 1,
    gpuReason: undefined,
    webglWorks: true,
    slot: true,
    surfaces: [],
    layerDisposed: 0,
    host: null,
  });
  world.paint.clear();
});
afterEach(() => {
  document.body.innerHTML = '';
});

describe('the fill’s surface', () => {
  it('draws on WebGL where the device has it', () => {
    const onTier = vi.fn();
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
      onTier,
    });
    expect(fill.tier).toBe('gpu');
    expect(onTier).toHaveBeenLastCalledWith('gpu', '');
    expect(surfaces()).toHaveLength(1);
    expect(surfaces()[0]).toMatchObject({ kind: 'gpu', draws: 1 });
    expect(surfaces()[0].shapes).toBe(SHAPES);
    fill.dispose();
  });

  it('falls back to the 2D canvas when WebGL is missing', () => {
    world.gpuTier = 0;
    world.gpuReason = 'no-webgl2';
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
    });
    expect(fill.tier).toBe('cpu');
    expect(fill.reason).toBe('no-webgl2');
    expect(surfaces()).toHaveLength(1);
    expect(surfaces()[0]).toMatchObject({ kind: 'cpu', draws: 1 });
    fill.dispose();
  });

  it('falls back when a context can’t be made', () => {
    world.webglWorks = false;
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
    });
    expect(fill.tier).toBe('cpu');
    // The canvas that failed is gone: only the 2D one is in the slot.
    expect(world.host!.querySelectorAll('canvas')).toHaveLength(1);
    fill.dispose();
  });

  it('skips WebGL when told to', () => {
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
      renderer: 'cpu',
    });
    expect(fill.tier).toBe('cpu');
    expect(fill.reason).toBe('forced');
    fill.dispose();
  });

  it('moves to the 2D canvas when its context is lost, and stays', () => {
    const onTier = vi.fn();
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
      onTier,
    });
    const [gpu] = surfaces();
    gpu.canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(fill.tier).toBe('cpu');
    expect(fill.reason).toBe('context-lost');
    expect(onTier).toHaveBeenLastCalledWith('cpu', 'context-lost');
    expect(gpu.disposed).toBe(true);
    expect(gpu.canvas.isConnected).toBe(false);
    const cpu = surfaces()[1];
    expect(cpu).toMatchObject({ kind: 'cpu', draws: 1 });
    // The old canvas no longer answers.
    gpu.canvas.dispatchEvent(new Event('webglcontextlost'));
    expect(surfaces()).toHaveLength(2);
    fill.dispose();
  });

  it('has no surface on a chart with no slot for one', () => {
    world.slot = false;
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
    });
    expect(fill.tier).toBe('none');
    expect(fill.reason).toBe('no-fill-slot');
    fill.redraw();
    fill.dispose();
  });
});

describe('painting', () => {
  it('redraws on every chart paint, and not an unchanged list', () => {
    let shapes = SHAPES;
    const fill = opened(chart, {
      shapes: () => shapes,
      look: () => LOOK,
    });
    const [s] = surfaces();
    expect(world.paint.size).toBe(1);
    world.paint.forEach((cb) => cb());
    expect(s.draws).toBe(1);
    shapes = [...SHAPES];
    world.paint.forEach((cb) => cb());
    expect(s.draws).toBe(2);
    fill.redraw();
    expect(s.draws).toBe(2);
    fill.dispose();
  });

  it('clears when there is nothing to fill', () => {
    let look: FillLook | null = LOOK;
    let shapes: FillShape[] = SHAPES;
    const fill = opened(chart, {
      shapes: () => shapes,
      look: () => look,
    });
    const [s] = surfaces();
    shapes = [];
    fill.redraw();
    expect(s).toMatchObject({ draws: 1, clears: 1 });
    look = null;
    fill.redraw();
    expect(s.clears).toBe(2);
    fill.dispose();
  });

  it('makes no WebGL context until there are marks to fill', () => {
    let shapes: FillShape[] = [];
    const fill = createPlotFill(chart, {
      shapes: () => shapes,
      look: () => LOOK,
    });
    flushFillOpens();
    expect(fill.tier).toBe('none');
    expect(surfaces()).toHaveLength(0);
    shapes = SHAPES;
    world.paint.forEach((cb) => cb());
    // Still none in the paint that first has marks: it opens on its own frame.
    expect(surfaces()).toHaveLength(0);
    flushFillOpens();
    expect(fill.tier).toBe('gpu');
    expect(surfaces()[0]).toMatchObject({ kind: 'gpu', draws: 1 });
    fill.dispose();
  });

  it('opens one context a frame, after the mount has painted', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
    // A frame, then the task after its paint.
    const frame = () => {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(1);
    };
    try {
      const fills = [0, 1, 2].map(() =>
        createPlotFill(chart, { shapes: () => SHAPES, look: () => LOOK })
      );
      expect(surfaces()).toHaveLength(0);
      frame();
      expect(surfaces()).toHaveLength(1);
      frame();
      expect(surfaces()).toHaveLength(2);
      // One disposed while it waits never opens.
      fills[2].dispose();
      frame();
      expect(surfaces()).toHaveLength(2);
      fills.forEach((f) => f.dispose());
    } finally {
      vi.useRealTimers();
    }
  });

  it("keeps opening the next charts' contexts after one open fails", () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
    const frame = () => {
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(1);
    };
    try {
      let broken = false;
      const fills = [
        createPlotFill(chart, {
          shapes: () => SHAPES,
          look: () => {
            if (broken) {
              throw new Error('torn down');
            }
            return LOOK;
          },
        }),
        createPlotFill(chart, { shapes: () => SHAPES, look: () => LOOK }),
      ];
      broken = true;
      expect(frame).toThrow('torn down');
      expect(surfaces()).toHaveLength(1);
      frame();
      expect(surfaces()).toHaveLength(2);
      broken = false;
      fills.forEach((f) => f.dispose());
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens WebGL in the paint itself when no entrance hides the wait', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'requestAnimationFrame'] });
    try {
      const now = createPlotFill(chart, {
        shapes: () => SHAPES,
        look: () => LOOK,
        immediate: () => true,
      });
      expect(surfaces()).toHaveLength(1);
      expect(now.tier).toBe('gpu');
      expect(surfaces()[0].draws).toBe(1);
      // One already waiting for its frame opens at the next paint once the
      // level stops hiding the wait.
      let immediate = false;
      const later = createPlotFill(chart, {
        shapes: () => SHAPES,
        look: () => LOOK,
        immediate: () => immediate,
      });
      expect(surfaces()).toHaveLength(1);
      immediate = true;
      later.redraw();
      expect(surfaces()).toHaveLength(2);
      expect(later.tier).toBe('gpu');
      // And it is out of the queue: the frame opens nothing more.
      vi.advanceTimersToNextFrame();
      vi.advanceTimersByTime(1);
      expect(surfaces()).toHaveLength(2);
      now.dispose();
      later.dispose();
    } finally {
      vi.useRealTimers();
    }
  });

  it('steps a reveal of many marks on the 2D canvas only', () => {
    const many = CHART_DESIGN.fillRules.cpuSteppedAbove + 1;
    const gpu = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
    });
    expect(gpu.steps(many)).toBe(false);
    gpu.dispose();
    const cpu = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
      renderer: 'cpu',
    });
    expect(cpu.steps(many)).toBe(true);
    expect(cpu.steps(many - 1)).toBe(false);
    cpu.dispose();
  });
});

describe('disposal', () => {
  it('leaves no canvas, listener or slot behind', () => {
    const fill = opened(chart, {
      shapes: () => SHAPES,
      look: () => LOOK,
    });
    const [s] = surfaces();
    const off = vi.spyOn(s.canvas, 'removeEventListener');
    fill.dispose();
    expect(s.disposed).toBe(true);
    expect(s.canvas.isConnected).toBe(false);
    expect(off).toHaveBeenCalledWith('webglcontextlost', expect.any(Function));
    expect(world.paint.size).toBe(0);
    expect(world.layerDisposed).toBe(1);
    // Nothing draws after, and a second disposal is harmless.
    fill.redraw();
    fill.dispose();
    expect(s.draws).toBe(1);
    expect(world.layerDisposed).toBe(1);
  });
});
