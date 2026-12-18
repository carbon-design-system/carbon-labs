/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The dot lens: the pointer's place becomes one mark's slot in the engine's
// field; only the mark under it is in the field, it eases in and out on the
// design's tokens, and it is off for a finger, forced colors, reduced motion
// and level `none`. The engine is the real one; the page's clocks are
// stand-ins, so every frame is counted.

import { motionTokens } from '@carbon-labs/v12-motion';
import type { BandFillPulse, FillShape } from '@carbon-labs/v12-motion/gpu';
import { describe, expect, it } from 'vitest';
import { CHART_DESIGN } from '../index';
import {
  createLens,
  lensAllowed,
  lensTiming,
  type LensEnv,
  type LensEvent,
  type LensHost,
} from '../components/plot/lens';

/** Two dotted bars side by side, 40 px wide, 100 px tall, with a gap. */
const SHAPES: FillShape[] = [
  { kind: 'rect', x0: 10, y0: 20, x1: 50, y1: 120 },
  { kind: 'rect', x0: 70, y0: 20, x1: 110, y1: 120 },
];
const CLIP = [0, 0, 200, 140] as const;

/** A stand-in for the page: a clock, a frame loop and the media. */
function world() {
  const state = {
    time: 0,
    forced: false,
    frames: [] as (() => void)[],
    cancelled: 0,
  };
  const env: LensEnv = {
    now: () => state.time,
    frame: (cb) => state.frames.push(cb),
    cancel: () => {
      state.cancelled += 1;
      state.frames.length = 0;
    },
    forcedColors: () => state.forced,
  };
  /** Runs the frame loop to `ms` from now, one frame each 16.7 ms. */
  const run = (ms: number) => {
    const end = state.time + ms;
    while (state.time < end) {
      state.time = Math.min(end, state.time + 1000 / 60);
      const todo = state.frames.splice(0);
      todo.forEach((cb) => cb());
    }
  };
  return { state, env, run };
}

/** A stand-in host: its event layer, its marks, and the pulses it was handed. */
function host(marks: { texture?: boolean } = {}) {
  const handlers = new Map<string, Set<(e: LensEvent) => void>>();
  const draws: (BandFillPulse | null)[] = [];
  const shapes = SHAPES;
  const h: LensHost = {
    zr: {
      on: (name, fn) => {
        if (!handlers.has(name)) {
          handlers.set(name, new Set());
        }
        handlers.get(name)!.add(fn);
      },
      off: (name, fn) => {
        handlers.get(name)?.delete(fn);
      },
    },
    marks: () =>
      marks.texture === false ? null : { shapes, clip: CLIP, pitch: 3 },
    draw: (pulse) => {
      draws.push(pulse);
    },
  };
  const fire = (name: string, e: LensEvent = {}) =>
    handlers.get(name)?.forEach((fn) => fn(e));
  const count = () =>
    [...handlers.values()].reduce((sum, set) => sum + set.size, 0);
  return { h, draws, fire, count };
}

const at = (offsetX: number, offsetY: number, event?: LensEvent['event']) => ({
  offsetX,
  offsetY,
  event,
});
const strengthOf = (pulse: BandFillPulse | null | undefined, shape: number) =>
  pulse?.field?.slots.find((s) => s.shape === shape)?.strength ?? 0;
const last = (draws: (BandFillPulse | null)[]) => draws[draws.length - 1];

describe('the lens’s clocks', () => {
  // Catches a literal time or curve in place of the design's tokens: the
  // clocks must be exactly the tokens' own.
  it('reads every time from the design’s tokens', () => {
    const field = CHART_DESIGN.hover.field;
    const timing = lensTiming(field);
    expect(timing.inMs).toBe(motionTokens.duration[field.enter]);
    expect(timing.outMs).toBe(motionTokens.duration[field.leave]);
    expect(timing.followMs).toBe(motionTokens.duration[field.trail]);
    expect(field.enter).toBe('moderate-01');
    expect(field.leave).toBe('fast-02');
  });

  // Catches the lens moving with no ease at its ends: the curve is the
  // token's, 0 at the start and 1 at the end.
  it('eases from 0 to 1 on the token’s curve', () => {
    const timing = lensTiming(CHART_DESIGN.hover.field);
    expect(timing.inEase(0)).toBeCloseTo(0);
    expect(timing.inEase(1)).toBeCloseTo(1);
    expect(timing.inEase(0.5)).toBeGreaterThan(0.5);
  });
});

describe('where the lens is allowed', () => {
  // Catches the lens running at the reduced level or `none`, or while the
  // keyboard cursor or a tap's pin holds it.
  it('runs only at the full level, for a family that wants it, not held', () => {
    expect(lensAllowed(true, 'full', false)).toBe(true);
    expect(lensAllowed(true, 'reduced', false)).toBe(false);
    expect(lensAllowed(true, 'none', false)).toBe(false);
    expect(lensAllowed(true, 'full', true)).toBe(false);
    expect(lensAllowed(false, 'full', false)).toBe(false);
  });
});

describe('the lens on the pointer', () => {
  // Catches the pointer's place going to the wrong mark, or to the pulse
  // without its own mark's slot.
  it('puts the mark under the pointer in the field, at the pointer', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    w.run(200);
    const pulse = last(s.draws)!;
    expect(pulse.field!.slots).toHaveLength(1);
    expect(pulse.field!.slots[0]).toMatchObject({ shape: 0, x: 30, y: 60 });
    expect(pulse.field!.push).toBe(CHART_DESIGN.hover.field.push);
    expect(pulse.field!.flat).toBe(CHART_DESIGN.hover.field.flat);
    expect(pulse.ripple).toBeNull();
  });

  // Catches a neighbor, or a gap, being pushed: only the mark under the
  // pointer is ever in the field.
  it('never puts a neighbor in the field', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(48, 60));
    w.run(200);
    expect(s.draws.length).toBeGreaterThan(0);
    for (const pulse of s.draws) {
      for (const slot of pulse?.field?.slots ?? []) {
        expect(slot.shape).toBe(0);
      }
    }
    // Over the gap: nothing new comes in.
    s.fire('mousemove', at(60, 60));
    w.run(400);
    expect(last(s.draws)).toBeNull();
  });

  // Catches the lens' reach being the design's maximum on every mark: it is
  // the mark's own size times `scale`, 64 at most.
  it('sizes the reach to the mark under the pointer', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    w.run(200);
    const radius = last(s.draws)!.field!.slots[0].radius;
    // 40 px wide times 1.5.
    expect(radius).toBeCloseTo(CHART_DESIGN.hover.field.scale * 40);
    expect(radius).toBeLessThanOrEqual(CHART_DESIGN.hover.field.radius);
  });

  // Catches an enter that is instant, or on the wrong token.
  it('eases in over the enter token', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    const ms = motionTokens.duration[CHART_DESIGN.hover.field.enter];
    w.run(ms / 2);
    const half = strengthOf(last(s.draws), 0);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    w.run(ms);
    expect(strengthOf(last(s.draws), 0)).toBe(1);
  });

  // Catches a leave that snaps, or one that never ends (a mark left pushed).
  it('eases out over the leave token, then rests with no pulse', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    w.run(300);
    expect(strengthOf(last(s.draws), 0)).toBe(1);
    s.fire('globalout');
    const out = motionTokens.duration[CHART_DESIGN.hover.field.leave];
    w.run(out / 2);
    const half = strengthOf(last(s.draws), 0);
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    w.run(out);
    expect(last(s.draws)).toBeNull();
    // And nothing keeps running.
    expect(w.state.frames).toHaveLength(0);
  });

  // Catches a warm move jumping: the mark left eases out while the next
  // eases in, both in the field at once.
  it('crossfades between two marks', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    w.run(300);
    s.fire('mousemove', at(90, 60));
    w.run(1000 / 60 + 20);
    const slots = last(s.draws)!.field!.slots;
    expect(slots.map((slot) => slot.shape).sort()).toEqual([0, 1]);
    const a = slots.find((slot) => slot.shape === 0)!.strength;
    const b = slots.find((slot) => slot.shape === 1)!.strength;
    expect(a).toBeLessThan(1);
    expect(a).toBeGreaterThan(0);
    expect(b).toBeGreaterThan(0);
    expect(b).toBeLessThan(1);
    w.run(400);
    const rest = last(s.draws)!.field!.slots;
    expect(rest).toHaveLength(1);
    expect(rest[0].shape).toBe(1);
  });
});

describe('where the lens is off', () => {
  // Catches a finger driving the lens: a tap has no hover to answer.
  it('ignores a touch', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire(
      'mousemove',
      at(30, 60, { type: 'pointermove', pointerType: 'touch' })
    );
    s.fire('mousemove', at(30, 60, { type: 'touchmove' }));
    w.run(300);
    expect(s.draws).toHaveLength(0);
    // A pen or a mouse is a pointer.
    s.fire(
      'mousemove',
      at(30, 60, { type: 'pointermove', pointerType: 'pen' })
    );
    w.run(300);
    expect(strengthOf(last(s.draws), 0)).toBe(1);
  });

  // Catches the lens running under forced colors, which hold hover to the
  // system's own marks.
  it('is off in forced colors, and lets go of a lens already on', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    w.run(300);
    expect(last(s.draws)).not.toBeNull();
    w.state.forced = true;
    s.fire('mousemove', at(30, 61));
    expect(last(s.draws)).toBeNull();
    const draws = s.draws.length;
    s.fire('mousemove', at(30, 62));
    w.run(300);
    expect(s.draws).toHaveLength(draws);
  });

  // Catches reduced motion, level `none`, the keyboard cursor or a pin
  // leaving a mark pushed: each is `setEnabled(false)`, which hands the
  // surface null once and nothing after.
  it('hands the surface null when turned off, and nothing after', () => {
    const w = world();
    const s = host();
    const lens = createLens(s.h, CHART_DESIGN.hover.field, w.env)!;
    s.fire('mousemove', at(30, 60));
    w.run(300);
    lens.setEnabled(false);
    expect(last(s.draws)).toBeNull();
    expect(lens.pulse()).toBeNull();
    const draws = s.draws.length;
    s.fire('mousemove', at(32, 62));
    s.fire('globalout');
    w.run(500);
    expect(s.draws).toHaveLength(draws);
    // Back on: the pointer's next move starts it again.
    lens.setEnabled(true);
    s.fire('mousemove', at(32, 62));
    w.run(300);
    expect(strengthOf(last(s.draws), 0)).toBe(1);
  });

  // Catches a mark with no dot lattice (a solid mark, or a texture without
  // marks) taking a lens.
  it('moves nothing where the fill has no lattice marks', () => {
    const w = world();
    const s = host({ texture: false });
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    s.fire('mousemove', at(30, 60));
    w.run(300);
    expect(s.draws).toHaveLength(0);
  });

  // Catches the design's switch being ignored: off, nothing listens.
  it('listens to nothing when the design has it off', () => {
    const w = world();
    const s = host();
    const lens = createLens(
      s.h,
      { ...CHART_DESIGN.hover.field, on: false },
      w.env
    );
    expect(lens).toBeNull();
    expect(s.count()).toBe(0);
  });

  it('makes nothing without an event layer', () => {
    const w = world();
    const s = host();
    expect(
      createLens({ ...s.h, zr: null }, CHART_DESIGN.hover.field, w.env)
    ).toBeNull();
  });
});

describe('what the lens makes', () => {
  // Catches the lens making its field before the pointer first lands on a
  // dotted mark: over the gaps and the plot, no frame and no pulse.
  it('is lazy: nothing runs until a dotted mark is under the pointer', () => {
    const w = world();
    const s = host();
    const lens = createLens(s.h, CHART_DESIGN.hover.field, w.env)!;
    s.fire('mousemove', at(60, 60));
    s.fire('mousemove', at(150, 130));
    s.fire('globalout');
    w.run(300);
    expect(s.draws).toHaveLength(0);
    expect(w.state.frames).toHaveLength(0);
    expect(lens.pulse()).toBeNull();
  });

  // Catches a frame per pointer move: rapid moves share the one frame.
  it('asks for one frame however fast the pointer moves', () => {
    const w = world();
    const s = host();
    createLens(s.h, CHART_DESIGN.hover.field, w.env);
    for (let x = 12; x < 48; x += 2) {
      s.fire('mousemove', at(x, 60));
    }
    expect(w.state.frames).toHaveLength(1);
    w.run(300);
    expect(strengthOf(last(s.draws), 0)).toBe(1);
  });

  // Catches handlers and frames left after dispose: nothing listens, nothing
  // runs, and the surface is never drawn again.
  it('leaves nothing after dispose, mid-ease', () => {
    const w = world();
    const s = host();
    const lens = createLens(s.h, CHART_DESIGN.hover.field, w.env)!;
    expect(s.count()).toBe(2);
    s.fire('mousemove', at(30, 60));
    w.run(40);
    lens.dispose();
    expect(s.count()).toBe(0);
    expect(w.state.frames).toHaveLength(0);
    const draws = s.draws.length;
    s.fire('mousemove', at(30, 60));
    w.run(500);
    expect(s.draws).toHaveLength(draws);
    expect(lens.pulse()).toBeNull();
  });

  // Catches a slot left on a mark that is no longer the same one after the
  // data changes: the marks changing drops the field.
  it('drops the field when the marks change', () => {
    const w = world();
    const s = host();
    const lens = createLens(s.h, CHART_DESIGN.hover.field, w.env)!;
    s.fire('mousemove', at(30, 60));
    w.run(300);
    expect(lens.pulse()).not.toBeNull();
    lens.marksChanged();
    expect(lens.pulse()).toBeNull();
    expect(w.state.frames).toHaveLength(0);
    // The pointer's next move starts again on whichever mark is under it.
    s.fire('mousemove', at(90, 60));
    w.run(300);
    expect(last(s.draws)!.field!.slots[0].shape).toBe(1);
  });

  it('hands the paint the field as it is now', () => {
    const w = world();
    const s = host();
    const lens = createLens(s.h, CHART_DESIGN.hover.field, w.env)!;
    s.fire('mousemove', at(30, 60));
    w.run(1000 / 60);
    const pulse = lens.pulse();
    expect(pulse?.field?.slots[0].shape).toBe(0);
  });
});
