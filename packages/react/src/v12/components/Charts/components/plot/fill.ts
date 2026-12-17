/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The textured fill of a chart's projected marks, drawn outside the chart
// library on the motion seam's fill surfaces.
//
//   slot       one layer in the chart, above the grid and under the marks,
//              so the texture sits over gridlines and under every outline
//   surface    WebGL where the device has it; the same texture on a 2D
//              canvas where it doesn't, where a context can't be made, or
//              after a context is lost (it stays there: never a blank
//              plot, never a flicker back)
//   pixels     the surface's canvas is sized by the slot to the chart's own
//              canvases, at the chart's pixel ratio, so both share one
//              pixel grid at any ratio
//   paint      redrawn at the end of every chart paint, from the shapes the
//              chart just drew, so the texture is never a frame behind a
//              moving mark; `redraw` draws between paints
//
//   lens       a family may opt in to the dot field (`lens.ts`): the pointer
//              over a dotted mark pushes that mark's own dots out from it. The
//              surface is handed the field's pulse with every draw
//
// A list of marks returned again by identity, with the same look and size,
// is not drawn twice.

import {
  createFillLayer,
  getPlotRect,
  type FillLayer,
} from '@carbon-labs/v12-motion/charts';
import {
  createBandFill,
  createCpuBandFill,
  detectGpu,
  type BandFill,
  type BandFillParams,
  type BandFillPulse,
  type CpuBandFill,
  type FillShape,
} from '@carbon-labs/v12-motion/gpu';
import { CHART_DESIGN } from '../design';
import { createLens, type PlotLens } from './lens';
import type { PlotChart } from './runtime';

/** The surface a fill draws on; `none` when the chart has no slot for one. */
export type FillTier = 'gpu' | 'cpu' | 'none';

/** The texture's parameters, the clip aside. */
export type FillLook = Omit<BandFillParams, 'clip'>;

export interface PlotFillOptions {
  /**
   * The marks to fill this paint, chart px, or null for none. Read at every
   * paint: read live geometry here. The same array again means nothing
   * changed.
   */
  shapes: (chart: PlotChart) => readonly FillShape[] | null;
  /** The texture, read at every paint; null draws nothing. */
  look: (chart: PlotChart) => FillLook | null;
  /** What the texture is clipped to: the grid's plot (default) or the whole chart. */
  clip?: 'plot' | 'chart';
  /** `cpu` skips WebGL. Default `auto`. */
  renderer?: 'auto' | 'cpu';
  /** Called when the surface changes, with why it isn't WebGL. */
  onTier?: (tier: FillTier, reason: string) => void;
  /**
   * Opts the fill in to the dot field under the pointer. Read live: whether
   * it may run now (the motion level, the keyboard cursor, a tap's pin).
   * Left out, the fill's marks never move.
   */
  lens?: () => boolean;
}

/** A chart's fill. */
export interface PlotFill {
  readonly tier: FillTier;
  /** Why the surface isn't WebGL, when it isn't. */
  readonly reason: string;
  /** Draws now, outside a chart paint. */
  redraw(): void;
  /**
   * Whether a reveal of this many projected marks steps each mark in whole
   * on this surface: on the 2D canvas, past the family's count.
   */
  steps(projectedMarks: number): boolean;
  /** Reads `lens` again: it changed from allowed to not, or back. */
  refreshLens(): void;
  dispose(): void;
}

type Surface =
  | { tier: 'gpu'; fill: BandFill; canvas: HTMLCanvasElement }
  | { tier: 'cpu'; fill: CpuBandFill; canvas: HTMLCanvasElement };

/**
 * A fill for a chart.
 *
 * @param chart The chart.
 * @param options Its marks and texture.
 * @returns The fill.
 */
export function createPlotFill(
  chart: PlotChart,
  options: PlotFillOptions
): PlotFill {
  const layer: FillLayer | null = createFillLayer(chart);
  let surface: Surface | null = null;
  let reason = layer ? '' : 'no-fill-slot';
  let drawn: {
    shapes: readonly FillShape[];
    key: string;
    params: BandFillParams;
  } | null = null;
  let disposed = false;
  let lens: PlotLens | null = null;

  const tierOf = (): FillTier => surface?.tier ?? 'none';
  const report = () => options.onTier?.(tierOf(), reason);

  const close = () => {
    if (!surface) {
      return;
    }
    surface.canvas.removeEventListener('webglcontextlost', onLost);
    surface.fill.dispose();
    surface.canvas.remove();
    surface = null;
    drawn = null;
  };

  /**
   * A new canvas in the slot: a canvas keeps its first context for life.
   *
   * @param host The slot's element.
   * @returns The canvas.
   */
  const canvasIn = (host: HTMLElement): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    host.appendChild(canvas);
    return canvas;
  };

  const openCpu = (why: string) => {
    close();
    reason = why;
    if (!layer) {
      return;
    }
    const canvas = canvasIn(layer.host);
    const fill = createCpuBandFill(canvas);
    if (fill) {
      surface = { tier: 'cpu', fill, canvas };
    } else {
      canvas.remove();
      reason = 'no-2d-context';
    }
  };

  const openGpu = (): boolean => {
    if (!layer) {
      return false;
    }
    const canvas = canvasIn(layer.host);
    // @carbon-explore chart-projected-fill — A projected value's mark is filled with a texture of dots in the series color, or a solid in its tone under a dotted outline, so a projection reads apart from a measurement without a second hue. TBD
    const fill = createBandFill(canvas);
    if (!fill) {
      canvas.remove();
      return false;
    }
    canvas.addEventListener('webglcontextlost', onLost);
    surface = { tier: 'gpu', fill, canvas };
    return true;
  };

  const sync = () => {
    if (disposed || !layer || !surface || chart.isDisposed()) {
      return;
    }
    if (surface.tier === 'gpu' && surface.fill.lost) {
      return;
    }
    const { fill, canvas } = surface;
    const frame = layer.frame();
    const before = [canvas.width, canvas.height];
    layer.fitCanvas(canvas);
    fill.setFrame({
      originX: 0,
      originY: 0,
      cssWidth: frame.backingWidth / frame.dpr,
      cssHeight: frame.backingHeight / frame.dpr,
      dpr: frame.dpr,
    });
    const look = options.look(chart);
    const shapes = look ? options.shapes(chart) : null;
    if (!look || !shapes?.length) {
      drawn = null;
      lens?.marksChanged();
      fill.clear();
      return;
    }
    const params: BandFillParams = { ...look, clip: clipOf() };
    const key = `${frame.backingWidth}x${frame.backingHeight}@${frame.dpr}|${JSON.stringify(params)}`;
    // Sizing a canvas clears it: an unchanged list still draws after one.
    const sized = canvas.width !== before[0] || canvas.height !== before[1];
    if (drawn?.shapes === shapes && drawn.key === key && !sized) {
      return;
    }
    if (drawn && drawn.shapes.length !== shapes.length) {
      lens?.marksChanged();
    }
    fill.setParams(params);
    fill.setShape({ kind: 'shapes', shapes });
    if (lens) {
      fill.setPulse(lens.pulse());
    }
    fill.draw();
    drawn = { shapes, key, params };
  };

  /** The marks the lens may move: a lattice's, as last drawn. */
  const lensMarks = () => {
    if (
      !drawn ||
      (drawn.params.texture !== 'dots' && drawn.params.texture !== 'cells')
    ) {
      return null;
    }
    return {
      shapes: drawn.shapes,
      clip: drawn.params.clip,
      pitch: drawn.params.pitch,
    };
  };

  const drawLens = (pulse: BandFillPulse | null) => {
    if (disposed || !surface || chart.isDisposed()) {
      return;
    }
    if (surface.tier === 'gpu' && surface.fill.lost) {
      return;
    }
    surface.fill.setPulse(pulse);
    surface.fill.draw();
  };

  const clipOf = (): BandFillParams['clip'] => {
    const whole: BandFillParams['clip'] = [
      0,
      0,
      chart.getWidth(),
      chart.getHeight(),
    ];
    if (options.clip === 'chart') {
      return whole;
    }
    try {
      const r = getPlotRect(chart, { quiet: true });
      return r.width > 0 && r.height > 0
        ? [r.x, r.y, r.x + r.width, r.y + r.height]
        : whole;
    } catch {
      return whole;
    }
  };

  /** A lost context: the 2D canvas takes over, for the fill's life. */
  function onLost(): void {
    if (disposed) {
      return;
    }
    openCpu('context-lost');
    report();
    sync();
  }

  if (layer) {
    const gpu = detectGpu();
    if (options.renderer === 'cpu') {
      openCpu('forced');
    } else if (gpu.tier !== 1 || !openGpu()) {
      openCpu(gpu.reason ?? 'no-webgl2');
    }
  }
  const offPaint = layer?.onPaint(sync);
  report();
  if (layer && surface && options.lens && !chart.isDisposed()) {
    lens = createLens({
      zr: chart.getZr?.() ?? null,
      marks: lensMarks,
      draw: drawLens,
    });
    lens?.setEnabled(options.lens());
  }
  sync();

  return {
    get tier() {
      return tierOf();
    },
    get reason() {
      return reason;
    },
    redraw: sync,
    refreshLens() {
      lens?.setEnabled(!!options.lens?.());
    },
    steps: (projectedMarks) =>
      tierOf() === 'cpu' &&
      projectedMarks > CHART_DESIGN.fillRules.cpuSteppedAbove,
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      offPaint?.();
      lens?.dispose();
      lens = null;
      close();
      layer?.dispose();
    },
  };
}
