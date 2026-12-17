/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The lens on a projected mark's dots: the pointer over a dotted mark pushes
// that mark's own dots out from it, a little, in a soft lens. A secondary,
// tactile answer under the lift and the pip, which carry the hover itself.
//
//   hit       the pointer's place against the marks the fill last drew: only
//             the mark under it moves, and only inside its own outline, so
//             a neighbor never does. Solid marks are never in that list
//   clock     the engine's field: the mark under the pointer eases in over
//             `enter`, and one the pointer left eases out over `leave`; on
//             a move from one mark to the next both run at once. Its center
//             trails the pointer by `trail`. Every time is a token
//   off       for the keyboard cursor, a tap, forced colors, reduced motion
//             and level `none`: the surface is handed no pulse
//   lazy      nothing is made until the pointer first lands on a dotted
//             mark; with the design's `hover.field.on` false, nothing at all
//
// The engine (`createPulseField`) lives with the fill surfaces; this file
// feeds it and reads it back.

import { motionTokens } from '@carbon-labs/v12-motion';
import {
  compileShapes,
  createPulseField,
  fieldRadiusFor,
  fieldShapeAt,
  latticePitch,
  type BandFillPulse,
  type CompiledShape,
  type FillShape,
  type PulseField,
} from '@carbon-labs/v12-motion/gpu';
import { CHART_DESIGN } from '../design';
import { chartCurve } from '../motion';

/** The design's lens: `hover.field`. */
export type LensDesign = (typeof CHART_DESIGN)['hover']['field'];

/** The least a lens reaches, in the lattice's pitches: a few dots. */
export const LENS_MIN_PITCHES = 3;

/** The marks the fill last drew, for the pointer's hit test. */
export interface LensMarks {
  shapes: readonly FillShape[];
  /** What the texture is clipped to, chart px. */
  clip: readonly [number, number, number, number];
  /** The texture's pitch, px. */
  pitch: number;
}

/** What the lens needs from the fill. */
export interface LensHost {
  /** The chart's event layer, or null where there is none. */
  zr: ZrEvents | null;
  /** The marks last drawn with a dot lattice, or null: none to move. */
  marks(): LensMarks | null;
  /** Hands the surface a pulse (null: none) and draws. */
  draw(pulse: BandFillPulse | null): void;
}

/** The event layer's two calls the lens uses. */
export interface ZrEvents {
  on(name: string, handler: (event: LensEvent) => void): void;
  off(name: string, handler: (event: LensEvent) => void): void;
}

/** A pointer event from the chart's event layer. */
export interface LensEvent {
  offsetX?: number;
  offsetY?: number;
  event?: { type?: string; pointerType?: string };
}

/** The clocks and the media the lens reads; the page's own by default. */
export interface LensEnv {
  now(): number;
  frame(callback: () => void): number;
  cancel(id: number): void;
  forcedColors(): boolean;
}

/** A plot's lens. */
export interface PlotLens {
  /** Turns it on or off: off lets every mark back to rest at once. */
  setEnabled(on: boolean): void;
  /**
   * The pulse to hand the surface with a paint: the field as it is now, or
   * null at rest.
   *
   * @returns The pulse.
   */
  pulse(): BandFillPulse | null;
  /** The marks drawn went away or changed in number: a mark's slot is no longer its own. */
  marksChanged(): void;
  dispose(): void;
}

/** The page's clocks and media. */
export const PAGE_ENV: LensEnv = {
  now: () => performance.now(),
  frame: (callback) => requestAnimationFrame(callback),
  cancel: (id) => cancelAnimationFrame(id),
  forcedColors: () =>
    typeof matchMedia === 'function' &&
    matchMedia('(forced-colors: active)').matches,
};

/**
 * The lens's clocks, from the design's tokens: never a literal time or curve.
 *
 * @param design The lens's design.
 * @returns The field's timing.
 */
export function lensTiming(design: LensDesign) {
  return {
    inMs: motionTokens.duration[design.enter],
    inEase: chartCurve(design.enterEasing).ease,
    outMs: motionTokens.duration[design.leave],
    outEase: chartCurve(design.leaveEasing).ease,
    followMs: motionTokens.duration[design.trail],
  };
}

/**
 * Whether the lens may run at all now: the family wants one, the motion
 * level is full, and nothing (the keyboard cursor, a tap's pin) says not.
 *
 * @param wanted The family wants a lens.
 * @param level The motion level at the plot.
 * @param off The family says not now.
 * @returns Whether it may.
 */
export function lensAllowed(
  wanted: boolean,
  level: string,
  off: boolean
): boolean {
  return wanted && level === 'full' && !off;
}

/** Whether the event is a finger's: a touch has no hover to answer. */
function touched(e: LensEvent): boolean {
  const kind = e.event;
  return (
    kind?.pointerType === 'touch' ||
    (typeof kind?.type === 'string' && kind.type.startsWith('touch'))
  );
}

/**
 * A lens on a fill.
 *
 * @param host The fill's marks and surface.
 * @param design The lens's design: `hover.field`.
 * @param env The clocks and media.
 * @returns The lens, or null where the design has it off or there is no
 *   event layer to hear the pointer on.
 */
export function createLens(
  host: LensHost,
  design: LensDesign = CHART_DESIGN.hover.field,
  env: LensEnv = PAGE_ENV
): PlotLens | null {
  const zr = host.zr;
  if (!design.on || !zr) {
    return null;
  }
  const timing = lensTiming(design);
  let field: PulseField | null = null;
  let enabled = true;
  let frame = 0;
  /** Whether the surface holds a pulse that isn't null. */
  let held = false;
  let cache: { shapes: readonly FillShape[]; list: CompiledShape[] } | null =
    null;

  const listOf = (shapes: readonly FillShape[]): CompiledShape[] => {
    if (!cache || cache.shapes !== shapes) {
      cache = { shapes, list: compileShapes(shapes) };
    }
    return cache.list;
  };

  const current = (now: number): BandFillPulse | null => {
    const slots = field?.slots(now) ?? [];
    return slots.length
      ? {
          push: 0,
          width: 1,
          ripple: null,
          field: {
            push: design.push,
            radius: design.radius,
            flat: design.flat,
            slots,
          },
        }
      : null;
  };

  const stop = () => {
    if (frame) {
      env.cancel(frame);
      frame = 0;
    }
  };

  const step = () => {
    frame = 0;
    if (!enabled || !field) {
      return;
    }
    const now = env.now();
    const pulse = current(now);
    held = pulse !== null;
    host.draw(pulse);
    if (field.active(now)) {
      frame = env.frame(step);
    }
  };

  const ask = () => {
    if (!frame) {
      frame = env.frame(step);
    }
  };

  /** Every mark back to rest, now. */
  const rest = () => {
    stop();
    field?.reset();
    if (held) {
      held = false;
      host.draw(null);
    }
  };

  const onMove = (e: LensEvent) => {
    if (!enabled || touched(e)) {
      return;
    }
    if (env.forcedColors()) {
      rest();
      return;
    }
    const marks = host.marks();
    const x = e.offsetX;
    const y = e.offsetY;
    if (!marks || x == null || y == null) {
      return;
    }
    const list = listOf(marks.shapes);
    const shape = fieldShapeAt(list, marks.clip, x, y);
    if (!field) {
      if (shape === null) {
        return;
      }
      field = createPulseField(timing);
    }
    const radius =
      shape !== null && design.scale > 0
        ? fieldRadiusFor(list[shape], x, {
            scale: design.scale,
            min: LENS_MIN_PITCHES * latticePitch(marks.pitch),
            max: design.radius,
          })
        : undefined;
    if (field.pointer(x, y, shape, env.now(), radius)) {
      ask();
    }
  };

  const onOut = () => {
    if (!field || !enabled) {
      return;
    }
    field.leave(env.now());
    ask();
  };

  zr.on('mousemove', onMove);
  zr.on('globalout', onOut);

  return {
    setEnabled(on) {
      if (on === enabled) {
        return;
      }
      enabled = on;
      if (!on) {
        rest();
      }
    },
    pulse() {
      if (!enabled || !field) {
        return null;
      }
      const pulse = current(env.now());
      held = pulse !== null;
      return pulse;
    },
    marksChanged() {
      // The paint that follows draws: no draw of its own here.
      stop();
      field?.reset();
      held = false;
      cache = null;
    },
    dispose() {
      stop();
      zr.off('mousemove', onMove);
      zr.off('globalout', onOut);
      field = null;
      cache = null;
      held = false;
      enabled = false;
    },
  };
}
