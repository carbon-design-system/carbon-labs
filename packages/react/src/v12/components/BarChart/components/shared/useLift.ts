/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The lift of a hovered slot's bars (`hoverMark.ts`), on the plot's canvas.
// The measured bars' (and a solid projected bar's) fills are written straight
// on what the chart drew, as the legend's dim is, and the chart paints once:
// no option is set, so nothing moves and no clock starts. A projected bar's
// dots read the lift from the fill's color hook (`current`), which repaints
// after every chart paint.
//
//   enter    the first slot in hover eases in over the highlight's step
//            (`moderate-01`, the band's), the next jumps at once, as the
//            band and the pip do; leaving eases out a step faster
//   reduced  at the reduced level and `none`, one frame each way

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type MutableRefObject,
} from 'react';
import {
  motionTokens,
  stepDown,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import { CHART_DESIGN, chartCurve } from '@carbon-labs/react-charts';
import type { PlotChart } from '@carbon-labs/react-charts/plot';
import type { BarMark, BarModel } from '../model';
import { liftColor, mixColor } from './hoverMark';

/** The chart library's internals, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped elements
type Loose = any;

/** A mark's colors at rest: what the chart drew it in. */
export interface LiftColors {
  measured: string;
  ink: string;
  fill: string | null;
}

/** What the lift is doing now. */
export interface LiftState {
  /** The slot lifted, or null. */
  slot: number | null;
  /** How far it has stepped, 0 to 1. */
  amount: number;
}

/**
 * A mark's color partway to its hover step.
 *
 * @param color The color at rest, `#rrggbb`.
 * @param surface The surface under it, `#rrggbb`.
 * @param amount How far, 0 to 1.
 * @param size The mark's size, px.
 * @returns The color.
 */
export function liftedColor(
  color: string,
  surface: string,
  amount: number,
  size = 0
): string {
  return amount <= 0
    ? color
    : mixColor(color, liftColor(color, surface, size), amount);
}

/** A part's size, px: the root of its area, as the rollover reads a surface. */
function sizeOf(part: Loose): number {
  const { width, height } = part?.shape ?? {};
  return width > 0 && height > 0 ? Math.sqrt(width * height) : 0;
}

/**
 * Writes the lift on the chart's bars: each of the slot's measured (and
 * solid) fills a step on, every other at its rest color.
 *
 * @param chart The chart.
 * @param series The bars' series id.
 * @param model The model.
 * @param state The lift.
 * @param colors A mark's colors at rest.
 * @param surface The card's surface, `#rrggbb`.
 */
export function paintLift(
  chart: PlotChart | null,
  series: string,
  model: BarModel,
  state: LiftState,
  colors: (mark: BarMark) => LiftColors | null,
  surface: string
): void {
  if (!chart || chart.isDisposed()) {
    return;
  }
  const data: Loose = (chart as Loose)
    .getModel?.()
    ?.getSeries?.()
    .find((s: Loose) => s.id === series)
    ?.getData?.();
  const count: number = data?.count?.() ?? 0;
  for (let i = 0; i < count; i++) {
    const el: Loose = data.getItemGraphicEl?.(i);
    const mark = model.marks[i];
    const rest = mark ? colors(mark) : null;
    if (!el || !mark || !rest) {
      continue;
    }
    const amount = state.slot === mark.slot ? state.amount : 0;
    // A projected mark's measured bar is empty (it waits to land): skip it.
    const paints: [Loose, string | null][] = [
      [el.childAt?.(0), mark.projected ? null : rest.measured],
      [el.childAt?.(1), mark.projected && rest.fill != null ? rest.fill : null],
    ];
    for (const [part, color] of paints) {
      if (!part?.style || color == null) {
        continue;
      }
      const next = liftedColor(color, surface, amount, sizeOf(part));
      if (part.style.fill !== next) {
        part.style.fill = next;
        part.markRedraw?.();
      }
    }
  }
  (chart as Loose).getZr?.().refresh?.();
}

/** What `useLift` takes. */
export interface LiftOptions {
  chart: PlotChart | null;
  series: string;
  model: BarModel;
  level: MotionLevel;
  /** The slot in hover, or null. */
  slot: number | null;
  /** The lift's state, read live by the fill's color hook. */
  state: MutableRefObject<LiftState>;
  /** A mark's colors at rest, or null before the plot has its colors. */
  colors: (mark: BarMark) => LiftColors | null;
  /** The card's surface, `#rrggbb`. */
  surface: () => string;
}

/**
 * Drives the lift: eases it in and out and repaints it after each option.
 *
 * @param options The chart, the model, the slot in hover and the colors.
 * @returns A repaint, for a change the lift doesn't know of.
 */
export function useLift({
  chart,
  series,
  model,
  level,
  slot,
  state,
  colors,
  surface,
}: LiftOptions): { repaint: () => void } {
  const latest = useRef({ model, colors, surface, chart, series });
  latest.current = { model, colors, surface, chart, series };
  const frame = useRef<number | null>(null);

  const repaint = useCallback(() => {
    const { model, colors, surface, chart, series } = latest.current;
    paintLift(chart, series, model, state.current, colors, surface());
  }, [state]);

  const cancel = () => {
    if (frame.current != null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
  };

  useLayoutEffect(() => {
    const live = state.current;
    const entering = slot != null;
    if (entering) {
      live.slot = slot;
    }
    const to = entering ? 1 : 0;
    const full =
      level === 'full' && typeof requestAnimationFrame === 'function';
    cancel();
    if (!full || live.amount === to) {
      live.amount = to;
      if (!entering) {
        live.slot = null;
      }
      repaint();
      return;
    }
    // The first slot eases in; a slot after it, with the lift already on,
    // lands at once.
    const { highlight, highlightEasing } = CHART_DESIGN.hover.l1q;
    const ms =
      motionTokens.duration[entering ? highlight : stepDown(highlight)];
    const ease = chartCurve(highlightEasing).ease;
    const from = live.amount;
    const start = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / Math.max(1, ms));
      live.amount = from + (to - from) * ease(k);
      if (k >= 1) {
        live.amount = to;
        if (!entering) {
          live.slot = null;
        }
        frame.current = null;
      } else {
        frame.current = requestAnimationFrame(step);
      }
      repaint();
    };
    frame.current = requestAnimationFrame(step);
    return cancel;
    // The lift follows the slot and the level; `repaint` and `state` are stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slot, level, repaint, state]);

  // A new option redraws the bars at rest: the lift goes back on them.
  useLayoutEffect(() => {
    if (state.current.slot != null || state.current.amount > 0) {
      repaint();
    }
  });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => cancel, []);

  return { repaint };
}
