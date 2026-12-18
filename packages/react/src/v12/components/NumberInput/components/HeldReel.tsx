/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useId, useLayoutEffect, useRef } from 'react';
import { evaluateCurve } from '@carbon-labs/v12-motion';

/* ============================================================================
 * HeldReel — a held stepper's last digit as one strip of figures that moves
 * at the run's speed, instead of a roll per step.
 * ============================================================================
 *
 *   strip     the digits, a pitch apart (the line and a quarter, RollText's),
 *             in a window the line's height and a little room, with the roll's
 *             soft edge (number-input.scss). Rising, the strip moves up;
 *             falling, down
 *   speed     the run's own: the field passes the repeat's rate (steps a
 *             millisecond; a step's figures from the first). After each
 *             step the strip takes the speed that covers the figures still
 *             to go over `TRAIL` steps' time at that rate, eased over
 *             `RATE_EASE`: it settles a little over a step behind the value
 *             and moves at the run's rate from the first repeat on, its speed
 *             changing only as the run speeds up, never ahead of the value
 *   center    faster than about a figure a frame, the strip shows each figure
 *             centered in the window (a strip that moves a figure or more a
 *             frame only aliases), blending in from `CENTER`
 *   blur      a vertical Gaussian on the strip, centered on each figure,
 *             growing with the speed: none up to 3px a frame, 2.4px from 9px
 *   release   `rate` turns null: the strip lands on the value from its speed,
 *             on `settleMs` and `settleEase` (an ease whose start keeps the
 *             speed). Too fast to stop within the figures left, it runs on
 *             whole turns of ten and lands on the same figure
 * ========================================================================== */

/** The strip's speed eases to a new one over this long, ms. */
const RATE_EASE = 40;
/** Each step's speed covers the figures to go over this many steps' time, so the strip trails
 * the value by about that many steps and never catches it before the next comes. */
const TRAIL = 1.25;
/** Speeds, figures a frame, where the centered figure blends in (from, to). */
const CENTER = [0.7, 1];
/** The blur: none to `from` px a frame, `max` px at `to` and over. */
const BLUR = { from: 3, to: 9, max: 2.4 };
const FRAME = 1000 / 60;

type Bezier = [number, number, number, number];

export interface HeldReelProps {
  /** The figure shown when the run began. */
  from: string;
  /** The figure the value has now. */
  digit: string;
  /** 1 rising, -1 falling. */
  dir: 1 | -1;
  /** The run's rate, steps a millisecond; null once the run is over. */
  rate: number | null;
  /** The landing's clock, ms. */
  settleMs: number;
  /** The landing's ease, whose end it takes. */
  settleEase: Bezier;
  /** Called once the strip has landed. */
  onSettled: () => void;
}

const figure = (d0: number, u: number) => (((d0 + u) % 10) + 10) % 10;

export function HeldReel({
  from,
  digit,
  dir,
  rate,
  settleMs,
  settleEase,
  onSettled,
}: HeldReelProps) {
  const filterId = `cds-reel${useId().replace(/[^a-zA-Z0-9-]/g, '')}`;
  const win = useRef<HTMLSpanElement>(null);
  const strip = useRef<HTMLSpanElement>(null);
  const blur = useRef<SVGFEGaussianBlurElement>(null);
  const d0 = Number(from) || 0;
  // The strip's state, in figures from `from` (signed: up is +).
  const s = useRef({
    pos: 0,
    target: 0,
    step: 1,
    delta: 1,
    fresh: true,
    goal: 0,
    v: 0,
    rs: rate ?? 0,
    last: from,
    rate,
    settle: null as null | {
      t0: number;
      from: number;
      to: number;
      ms: number;
      ease: Bezier;
    },
    done: false,
  });
  const props = useRef({ settleMs, settleEase, onSettled });
  props.current = { settleMs, settleEase, onSettled };

  // A new value: the target moves by the figures between, the way the run goes.
  const st = s.current;
  if (digit !== st.last) {
    const a = Number(st.last) || 0;
    const b = Number(digit) || 0;
    const d = dir > 0 ? (b - a + 10) % 10 : -((a - b + 10) % 10);
    if (st.target === 0 && st.pos === 0) {
      st.step = Math.abs(d) || 1;
      st.rs = ((rate ?? 0) * st.step) / TRAIL;
    }
    st.target += d;
    st.delta = Math.abs(d) || st.step;
    st.fresh = true;
    st.last = digit;
  }
  st.rate = rate;

  useLayoutEffect(() => {
    const el = strip.current;
    const w = win.current;
    if (!el || !w) return;
    const near = Array.from(el.children) as HTMLSpanElement[];
    const line = (near[1]?.offsetHeight || 16) * 1.25;
    let raf = 0;
    let prev = performance.now();
    let shown = NaN;
    const draw = (pos: number, v: number) => {
      // Faster than about a figure a frame, each figure centered.
      const upf = Math.abs(v) * FRAME;
      const q = Math.min(
        Math.max((upf - CENTER[0]) / (CENTER[1] - CENTER[0]), 0),
        1
      );
      const disp = pos + (Math.round(pos) - pos) * q;
      const base = Math.floor(disp);
      const f = disp - base;
      if (base !== shown) {
        shown = base;
        near[0].textContent = String(figure(d0, base - 1));
        near[1].textContent = String(figure(d0, base));
        near[2].textContent = String(figure(d0, base + 1));
      }
      el.style.transform = `translateY(${(-f * line).toFixed(2)}px)`;
      const px = upf * line;
      const sd =
        Math.min(Math.max((px - BLUR.from) / (BLUR.to - BLUR.from), 0), 1) *
        BLUR.max;
      blur.current?.setAttribute('stdDeviation', `0 ${sd.toFixed(2)}`);
      el.style.filter = sd > 0.05 ? `url(#${filterId})` : 'none';
    };
    const frame = (now: number) => {
      const dt = Math.min(now - prev, 50);
      prev = now;
      const t = s.current;
      if (t.rate !== null && !t.settle) {
        // Held: after each step, the speed that reaches the value as the next step comes
        // (the figures to go over the step's time at the run's rate), held to the next.
        if (t.fresh) {
          const left = Math.max((t.target - t.pos) * dir, 0);
          t.goal = (t.rate * t.step * left) / (t.delta * TRAIL);
          t.fresh = false;
        }
        t.rs += (t.goal - t.rs) * (1 - Math.exp(-dt / RATE_EASE));
        const v = t.rs * dir;
        t.pos += v * dt;
        if ((t.pos - t.target) * dir > 0) t.pos = t.target;
        t.v = v;
      } else if (!t.settle) {
        // The run is over: land from the speed it has, whole turns on if too fast.
        const { settleMs: ms, settleEase: ease } = props.current;
        const left = (t.target - t.pos) * dir;
        const reach = (Math.abs(t.v) * ms) / 2.5;
        const turns = Math.max(0, Math.round((reach - left) / 10));
        const to = t.target + dir * 10 * turns;
        const dist = (to - t.pos) * dir;
        const slope = dist > 1e-3 ? (Math.abs(t.v) * ms) / dist : 0;
        const x1 = slope > 3 ? 1 / slope : 1 / 3;
        t.settle = {
          t0: now - dt,
          from: t.pos,
          to,
          ms,
          ease: [x1, slope * x1, ease[2], ease[3]],
        };
      }
      if (t.settle) {
        const { t0, from: a, to, ms, ease } = t.settle;
        const k = Math.min((now - t0) / ms, 1);
        const pos = a + (to - a) * evaluateCurve(ease, k);
        t.v = (pos - t.pos) / Math.max(dt, 1);
        t.pos = pos;
        if (k >= 1) {
          t.v = 0;
          draw(to, 0);
          if (!t.done) {
            t.done = true;
            props.current.onSettled();
          }
          return;
        }
      }
      draw(t.pos, t.v);
      raf = requestAnimationFrame(frame);
    };
    s.current.v = s.current.rs * dir;
    draw(0, s.current.v);
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // One loop for the reel's life: its inputs are read from refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <span ref={win} className="cds-number-input__reel">
      <svg
        className="cds-number-input__reel-filter"
        aria-hidden="true"
        width="0"
        height="0">
        <filter
          id={filterId}
          x="0"
          y="-150%"
          width="100%"
          height="400%"
          colorInterpolationFilters="sRGB">
          <feGaussianBlur ref={blur} stdDeviation="0 0" />
        </filter>
      </svg>
      <span ref={strip} className="cds-number-input__reel-strip">
        <span className="cds-number-input__reel-figure" data-near="before">
          {figure(d0, -1)}
        </span>
        <span className="cds-number-input__reel-figure">{from}</span>
        <span className="cds-number-input__reel-figure" data-near="after">
          {figure(d0, 1)}
        </span>
      </span>
    </span>
  );
}
