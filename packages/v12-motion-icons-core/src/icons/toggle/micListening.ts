/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  defineLoop,
  geoStill,
  toggleIcon,
  type Shapes,
  type ToggleFrameIn,
} from '../../engine';
import { ENTRANCE } from '../../ease';
import { roundedRectPath } from '../../geometry';
import { EVENODD, lerp } from '../../paint';
import { motionTokens } from '../../tokens';
import { CMicrophone, micOut } from './micVoiceMode';

// ── Microphone ⇄ listening: dictation that answers the voice ────────────────
//
// A click turns the microphone into three solid pills that rise and fall
// with the voice, a wave running through them left to right. Out, then in:
// the microphone leaves completely before the pills arrive.
//
// Off → listening, fast-02 then moderate-02 (p linear, the first third the
// microphone's):
//  - The microphone leaves as Microphone ⇄ voice mode's does (micOut): the
//    stand trims away and the capsule drops to a dot of radius 2, gone at
//    the cut.
//  - Three dots on y 16 at x 6, 16 and 26. The center one starts at the
//    microphone's last dot (radius 2); the pair beside it grows in from
//    nothing one frame (16ms) later.
//  - Each dot then stretches to its pill (entrance ease): 4 wide and 10
//    tall, all three the same, one baseline. The rest height is snapped
//    per size so the ends land on whole pixels at 2x: 10 at 16 and 32,
//    9.6 at 20, 10.67 at 24.
// Listening → off plays the same backwards on fast-02 in all, so it gets out
// of the way: the pills fold first, then the microphone is back.
//
// While listening, once the pills land, the loop's weight eases in over
// slow-01. With a live level (the binding's `level`, 0 to 1, read each
// frame, rising on fast-00 and falling on fast-01) the pills stretch with
// it, up to 30 tall, a quiet voice already well up the way and speech
// near the top. A crest runs through them left to right each
// cycle, so the voice reads as a wave going through; the level holds them
// most of the way up between crests too. In silence, and with no level,
// they hold still at rest.
//
// Off hovers as Microphone; listening holds still on hover. Under reduced
// motion the change lands at once and the pills hold still at rest.

/** The microphone's share of the change: it leaves on fast-02, the pills arrive on moderate-02. */
const MIC = motionTokens.duration.fast02;
const PILLS = motionTokens.duration.moderate02;
const CUT = MIC / (MIC + PILLS);
/** The change, in and out (out on fast-02 in all, its two parts in the same shares). */
const IN = (MIC + PILLS) / 1000;
const OUT = motionTokens.duration.fast02 / 1000;
/** The microphone's frames (micOut: gone at 12). */
const MIC_FRAMES = 12;

/** The pills, left to right: [x, step out from the center (the arrival's stagger)]. */
const PILL_X: readonly (readonly [number, number])[] = [
  [6, 1],
  [16, 0],
  [26, 1],
];
/** A pill's half width: 4 wide, the microphone's last dot. */
const HALF_W = 2;
/** A pill's half height at rest (10 tall, all three), and at full level (30 tall). */
const REST = 5;
const LOUD = 15;

/**
 * The rest half height at a size: REST, moved to the nearest half pixel there, so the ends
 * (about the middle, a whole pixel at every size) land on whole pixels at 2x.
 */
function restHalf(size = 32): number {
  const px = size / 32;
  return Math.round(REST * px * 2) / (px * 2);
}
/** The pair beside the center sets off one frame (16ms) after it, as a share of the pills' part. */
const STAGGER = 16 / PILLS;
/** The share of a pill's part spent growing in as a dot. */
const DOT_SHARE = 0.3;
/** The crest reaches each pill this share of a cycle after the one to its left. */
const LAG = 0.16;
/** Between crests a pill keeps this share of its reach. */
const TROUGH = 0.45;
/** The level's gain past a floor (below it, silence): a quiet voice (0.1) already reaches nearly half the way, speech (0.3) nine tenths, and a raised voice (0.38) all of it. */
const FLOOR = 0.03;
const GAIN = 1.7;
const CURVE = 0.5;
/** The loop's cycle (one crest through the pills), and the weight's ease in once the pills land. */
const CYCLE = 0.8;
const LOOP_RAMP = motionTokens.duration.slow01 / 1000;

const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

/** A solid pill about (x, 16), half height `h` (a dot while `h` is its half width). */
function pillD(x: number, w: number, h: number): string {
  return w <= 1e-3 ? '' : roundedRectPath(x - w, 16 - h, x + w, 16 + h, w);
}

/** How far the `i`th pill from the left reaches toward full height: none with no level. */
function reach(i: number, l: number, v: number | undefined): number {
  if (v === undefined || v <= FLOOR) {
    return 0;
  }
  const crest = (1 - Math.cos(2 * Math.PI * (l - LAG * i))) / 2;
  return clamp01(GAIN * (v - FLOOR) ** CURVE) * (TROUGH + (1 - TROUGH) * crest);
}

/** The pills at q (0 to 1 through their part), loop time l, weight w, level v and size. */
function pills(
  q: number,
  l: number,
  w: number,
  v: number | undefined,
  size?: number
): string {
  const rest = restHalf(size);
  return PILL_X.map(([x, k], i) => {
    const u = clamp01((q - STAGGER * k) / (1 - STAGGER));
    if (u < DOT_SHARE) {
      const r = lerp(k ? 0 : HALF_W, HALF_W, ENTRANCE(u / DOT_SHARE));
      return pillD(x, r, r);
    }
    const e = ENTRANCE((u - DOT_SHARE) / (1 - DOT_SHARE));
    const half = lerp(rest, LOUD, w * reach(i, l, v));
    return pillD(x, HALF_W, lerp(HALF_W, half, e));
  }).join('');
}

/** Microphone ⇄ listening at hover h, change p (linear), loop time l, weight w, level v and size. */
function shapes(
  { h, p, l = 0, w = 0, v }: ToggleFrameIn,
  size?: number
): Shapes {
  if (p >= CUT) {
    return {
      stand: { d: '' },
      pill: { d: '', ...EVENODD },
      pills: { d: pills((p - CUT) / (1 - CUT), l, w, v, size) },
    };
  }
  const mic = micOut(h, (p / CUT) * MIC_FRAMES);
  return {
    stand: { d: mic.stand },
    pill: { d: mic.pill, ...EVENODD },
    pills: { d: '' },
  };
}

const LINEAR = [0, 0, 1, 1] as const;

/**
 * Microphone ⇄ listening: Carbon's microphone (`off`) and three solid pills
 * (`listening`, toggled). The microphone shrinks to a dot, then three dots
 * stretch into pills that rise and fall with the voice (`level`), a wave
 * running through them left to right.
 */
export const MicrophoneListeningToggleSpec = /* @__PURE__ */ toggleIcon<
  'off' | 'listening'
>('MicrophoneListeningToggle', {
  states: ['off', 'listening'],
  statics: [
    CMicrophone,
    /* @__PURE__ */ geoStill('Listening', (_f, size) =>
      shapes({ h: 0, p: 1, e: 0 }, size)
    ),
  ],
  geo: shapes,
  change: (on, _f, tween) =>
    tween('p', on ? 1 : 0, { duration: on ? IN : OUT, ease: LINEAR }),
  loop: /* @__PURE__ */ defineLoop({
    cycle: CYCLE,
    delay: IN,
    ramp: LOOP_RAMP,
    level: true,
  }),
});
