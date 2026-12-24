/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useLayoutEffect, useRef } from 'react';
import {
  motionTokens,
  toEasing,
  cubicBezier,
  useMotionLevelOn,
} from '@carbon-labs/v12-motion';
import { rollParts, type RollPart } from './rollParts';
import './roll-text.scss';

/* ============================================================================
 * RollText — a short text that rolls to its next value, in and out through
 * clips as big number counter does. A component behavior of its own: any value that
 * steps through a list (a slider's step, a status word, a count's label).
 * ============================================================================
 *
 *   only what  when the text changes by a few characters, only those
 *   changed    characters move, not the whole word. The
 *              characters the old and new text share stay still, and each
 *              part that differs rolls in a window of its own: change →
 *              changes rolls in the "s"; 1 item → 2 items rolls 1 → 2 and
 *              brings in the "s", " item" still; 12 → 13 rolls the 2. Which
 *              parts stay is `rollParts` (rollParts.ts): word by word, part of
 *              the text stays only when every change is an inflection (a word
 *              gains or loses an ending, exactly, case included: item → items,
 *              start → started), a number (its figures stay by place only with
 *              as many digits) or words only added or removed. Anything else
 *              is a conceptual change and rolls the whole text: a negation
 *              added or removed (1 item selected → 1 item not selected), any
 *              other word swapped (Selected → Unselected, on → off, Low →
 *              High, Agree → agree). At least half the text must stay or the
 *              whole text rolls
 *   in, out    a character only added (or only removed) rolls in (or out)
 *              through its own window, which opens from nothing (or closes to
 *              nothing): the same roll, direction, blur and clock as any other
 *              part, so the change is one motion. The window opens before the
 *              text arrives and closes after it has left (below), so it is
 *              out, then in, in space as in time. What follows the window
 *              slides along with its width, on the same clock
 *   clip       each part that changes sits in a window its own size; the old
 *              text leaves through one edge as the new one enters through the
 *              other, both on one strip, a gap apart (a quarter line; Big
 *              Number Counter's reel pitch), so they never touch mid-roll
 *   direction  `vertical` (default): a rise rolls up (the new text enters from
 *              below), a fall rolls down. `horizontal`, left and right: a rise
 *              moves left (the new text enters from the right), a fall right
 *   blur       while it moves, a motion blur along the roll, not a soft edge:
 *              vertical for up and down, horizontal for left and right. An SVG
 *              Gaussian on one axis (`stdDeviation="0 N"`; CSS `blur()` is
 *              round), two strengths (0.6, 1.4px) defined once in the page and
 *              stepped through on the moving texts' `filter` with the roll's
 *              speed: none, light, strong at the middle (where the ease is
 *              fastest), light, none. At rest there is no filter at all, so
 *              the glyphs are crisp and nothing is filtered; a roll that
 *              interrupts one already moving starts strong and settles. The
 *              window clips with a hard edge (the blur softens what crosses
 *              it). `continuous` takes the blur from the speed instead: none
 *              for a move slower than 3px a frame (a single step's, a slow
 *              run's), up to 2.4px at 9px a frame and over (a held stepper at
 *              full speed), held through the move and easing off as it lands
 *   timing     big number counter's productive reel: moderate-01 (160ms) on the
 *              productive standard ease (`durationMs` takes the clock from
 *              the event the roll belongs to, a chart's data change, so the
 *              text and the plot move as one: the same ease, its duration); a roll that interrupts one already
 *              moving carries on at speed, on the productive entrance ease.
 *              Every window, and its size, runs on that one clock: a window
 *              grows in the first 40% (the arriving text has room) and shrinks
 *              in the last 40% (the leaving text is mostly out)
 *   interrupt  a new value mid-roll carries on from where the text is, never
 *              leaving a window empty, even on quick big jumps. If the new
 *              change keeps the same still parts (10%
 *              → 20% → 30%, the "0%" still), each window carries on by the
 *              rule below. If not, the text as it is on screen leaves as a
 *              whole and the new text rolls in whole, and the text keeps
 *              rolling whole until it lands. The rule in a window: going the
 *              same way, if the arriving text is still in the first half of
 *              its travel, the new value takes its place there and carries on
 *              in on the rest of the clock (no new text queues behind it), and
 *              the text leaving is retimed to that clock, so the two stay a
 *              pitch apart; once it is more than halfway in, it leaves as the
 *              new one comes in a gap behind it. So a fast drag through many
 *              steps is one steady roll whose label keeps updating, with at
 *              most two texts on the strip, always a pitch apart: the window is
 *              never less than about three quarters full (measured).
 *              Turning round, the arriving text leaves the way it
 *              came
 *   continuous `continuous` (opt-in; a held stepper's run): a roll that starts
 *              while another runs carries on from where the text is at the
 *              speed it has, its easing starting at that speed and ending on
 *              the entrance ease's own end, instead of restarting the
 *              entrance ease. A run of values is one motion; the last one
 *              lands as any roll does. A carry (129 → 130) keeps rolling only
 *              what changes, the still parts still, instead of the whole
 *              text. Without it, nothing changes
 *   rest       once it lands, the text is one plain run again (the windows go)
 *   reduced    the text swaps in place
 *
 * `tone="ai"` takes the AI color (IBM blue), and the text leaving keeps the
 * tone it came with. A change of tone rolls the whole text (it's a different kind
 * of value).
 *
 * The text is drawn by the component itself (React renders the empty host),
 * so a change can split it, roll its parts and join it again in place.
 * ========================================================================== */

// Read when used, so a token draft reaches them.
const rollMs = () => motionTokens.duration['moderate-01'];
const curve = (name: 'standard' | 'entrance') =>
  cubicBezier(toEasing({ name, mode: 'productive' }));
const curvePoints = (name: 'standard' | 'entrance'): Bezier =>
  toEasing({ name, mode: 'productive' }) as Bezier;

/** A cubic Bézier easing's control points (x1, y1, x2, y2). */
type Bezier = [number, number, number, number];
const bez = (a: number, b: number, t: number) =>
  3 * a * (1 - t) ** 2 * t + 3 * b * (1 - t) * t ** 2 + t ** 3;
const bezD = (a: number, b: number, t: number) =>
  3 * a * (1 - t) ** 2 + 6 * (b - a) * (1 - t) * t + 3 * (1 - b) * t ** 2;
/** The easing's slope (output over input) at input `x`, 0 to 1. */
function slopeAt([x1, y1, x2, y2]: Bezier, x: number): number {
  let t = Math.min(Math.max(x, 0), 1);
  for (let i = 0; i < 8; i++) {
    const d = bezD(x1, x2, t);
    if (Math.abs(d) < 1e-6) break;
    t = Math.min(Math.max(t - (bez(x1, x2, t) - x) / d, 0), 1);
  }
  const dx = bezD(x1, x2, t);
  return dx < 1e-6 ? 0 : bezD(y1, y2, t) / dx;
}
/**
 * `continuous`: the easing that carries a roll on at the speed it has now. It starts at the
 * slope `s` (the current speed over the new segment's average) and lands on the entrance
 * ease's own end, so a run of steps is one motion and the last one settles as any roll does.
 */
function carryOn(s: number): Bezier {
  const [, , x2, y2] = curvePoints('entrance');
  const slope = Math.min(Math.max(s, 0), 3);
  return [1 / 3, slope / 3, x2, y2];
}
/** The gap between the two texts on the strip, as a share of the line (big number counter's `PITCH_GAP`). */
const PITCH_GAP = 0.25;

/** The motion blur's filters: one axis each, two strengths (px), defined once per page. */
const BLUR = [0.6, 1.4];
/**
 * `continuous`: the blur follows the roll's speed, px a frame (60fps) along the roll, from a
 * move's average: none up to `from` (a single step's roll and a slow run's), rising through
 * `steps` (px) to the last at `to` and over (a held stepper at full speed).
 */
const SPEED_BLUR = { from: 3, to: 9, steps: [0.8, 1.6, 2.4] };
const FILTERS_ID = 'cds-roll-blur';
function ensureBlurFilters() {
  if (typeof document === 'undefined' || document.getElementById(FILTERS_ID))
    return;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.id = FILTERS_ID;
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', '0');
  svg.setAttribute('height', '0');
  svg.style.position = 'absolute';
  for (const axis of ['y', 'x'] as const) {
    const sets = [
      ['', BLUR],
      ['s', SPEED_BLUR.steps],
    ] as const;
    for (const [set, strengths] of sets)
      strengths.forEach((n, i) => {
        const f = document.createElementNS(ns, 'filter');
        f.id = `${FILTERS_ID}-${axis}${set}${i + 1}`;
        // Room for the blur along its axis.
        const box =
          axis === 'y'
            ? { x: '0', y: '-50%', width: '100%', height: '200%' }
            : { x: '-25%', y: '0', width: '150%', height: '100%' };
        for (const [k, v] of Object.entries(box)) f.setAttribute(k, v);
        f.setAttribute('color-interpolation-filters', 'sRGB');
        const g = document.createElementNS(ns, 'feGaussianBlur');
        g.setAttribute('stdDeviation', axis === 'y' ? `0 ${n}` : `${n} 0`);
        f.appendChild(g);
        svg.appendChild(f);
      });
  }
  document.body.appendChild(svg);
}
/**
 * `continuous`: the blur for a move at `speed` px per ms, held through most of the move and
 * easing off as it lands (its carry-on ease slows to a stop), or none for a slow one.
 */
const speedBlurFrames = (axis: 'x' | 'y', speed: number): Keyframe[] | null => {
  const { from, to, steps } = SPEED_BLUR;
  const share = (speed * (1000 / 60) - from) / (to - from);
  if (share <= 0) return null;
  const i = Math.min(Math.ceil(share * steps.length), steps.length);
  const f = (n: number, offset: number) => ({
    filter: n ? `url(#${FILTERS_ID}-${axis}s${n})` : 'none',
    offset,
  });
  return [f(i, 0), f(i, 0.5), f(Math.ceil(i / 2), 0.8), f(0, 1)];
};
/** The blur's steps over a roll: with the standard ease (fastest mid-roll), or the entrance ease (fastest at the start). */
const blurFrames = (axis: 'x' | 'y', entrance: boolean): Keyframe[] => {
  const f = (i: 0 | 1 | 2, offset: number) => ({
    filter: i ? `url(#${FILTERS_ID}-${axis}${i})` : 'none',
    offset,
  });
  return entrance
    ? [f(2, 0), f(2, 0.35), f(1, 0.65), f(0, 1)]
    : [f(0, 0), f(1, 0.12), f(2, 0.3), f(2, 0.62), f(1, 0.82), f(0, 1)];
};

/** A window a changing part rolls in: its text now, the text leaving, the roll in flight (its direction and the strip's pitch), and its width as last laid out. */
interface Win {
  el: HTMLSpanElement;
  cur: HTMLSpanElement;
  ghost: HTMLSpanElement | null;
  roll: { dir: number; pitch: number } | null;
  w: number;
  /** The arriving text's move under way: its offsets, clock and easing (so its speed can be read). */
  seg?: { from: number; to: number; ms: number; ease: Bezier; anim: Animation };
}

/** The text mid-change: its parts and the windows of those that change. */
interface Line {
  parts: RollPart[];
  wins: Win[];
}

/** A roll's settings, shared by every window of one change. */
interface Roll {
  dir: number;
  ms: number;
  across: boolean;
  tone: string | undefined;
  /** It carries on a motion already under way (the text as it is on screen, leaving as a whole). */
  moving: boolean;
  /** Called as each motion ends: the text joins up once nothing moves. */
  settle: () => void;
  /** A roll that starts while one runs carries on from its position at its speed. */
  continuous: boolean;
  /** `continuous`, a fresh change mid-roll: the speed the text had as it froze, px per ms. */
  carried?: number;
}

const span = (className: string, text: string | Node, tone?: string) => {
  const s = document.createElement('span');
  s.className = className;
  s.append(text);
  if (tone) s.dataset.tone = tone;
  return s;
};

/** The still parts' shape: their texts in order, and where the windows are. */
const shape = (parts: RollPart[]) =>
  parts.map((p) => ('still' in p ? p.still : null)).join('\u0000|');

/** A move's speed at `elapsed` ms, px per ms (signed along the roll). */
const segSpeed = (seg: NonNullable<Win['seg']>, elapsed: number) =>
  ((seg.to - seg.from) / seg.ms) * slopeAt(seg.ease, elapsed / seg.ms);

/**
 * A copy of the text as it is on screen right now: each moving part held where it is, at its
 * width and blur, so it can leave as a whole.
 */
function freeze(host: HTMLElement) {
  const copy = span('cds-roll__frozen', '');
  const hold = (from: Element, to: Element) => {
    if (from.getAnimations().length && to instanceof HTMLElement) {
      const s = getComputedStyle(from);
      to.style.transform = s.transform;
      to.style.width = s.width;
      to.style.filter = s.filter;
    }
    Array.from(from.children).forEach((c, i) => hold(c, to.children[i]));
  };
  for (const child of Array.from(host.children)) {
    const c = child.cloneNode(true) as Element;
    hold(child, c);
    copy.append(c);
  }
  return copy;
}

/** Rolls one window to its next text (`to`), from wherever it is. */
function rollWindow(win: Win, to: string, r: Roll) {
  const { el: h, cur: c } = win;
  const { across, dir, ms } = r;
  // Where the text now in the window is (mid-roll if a roll is running), and the window's width now.
  const m = new DOMMatrixReadOnly(getComputedStyle(c).transform);
  const from = across ? m.m41 : m.m42;
  // (A horizontal window at an end of the text has room on its outer side: its content width is the text's.)
  const hs = getComputedStyle(h);
  const room = across
    ? parseFloat(hs.paddingLeft) + parseFloat(hs.paddingRight)
    : 0;
  const fromW = h.getAnimations().length
    ? h.getBoundingClientRect().width - room
    : win.w;
  const rolling = win.roll !== null && c.getAnimations().length > 0;
  // A fresh roll eases in and out (standard); one that interrupts a roll is already moving, so
  // it carries on at speed (entrance: no ease-in), or each new value would stall the text.
  const running = rolling || r.moving;
  let ease: Bezier = curvePoints(running ? 'entrance' : 'standard');
  let easing = curve(running ? 'entrance' : 'standard');
  // `continuous`: the arriving text's speed now, px per ms (0 when it isn't moving), so the
  // next move can start at it rather than at the entrance ease's own speed.
  const seg = win.seg;
  const elapsed = Number(seg?.anim.currentTime ?? NaN);
  const speed =
    r.continuous && rolling && seg && elapsed < seg.ms
      ? segSpeed(seg, elapsed)
      : r.continuous && r.moving
        ? (r.carried ?? 0)
        : 0;
  /** Picks the carry-on easing for a move from `a` to `b` over `duration`, when it continues one. */
  const carry = (a: number, b: number, duration: number) => {
    if (!speed || b === a || Math.sign(speed) !== Math.sign(b - a)) return;
    ease = carryOn((speed * duration) / (b - a));
    easing = cubicBezier(ease);
  };
  const track = (anim: Animation, a: number, b: number, duration: number) => {
    win.seg = { from: a, to: b, ms: duration, ease, anim };
  };
  const translate = (v: number) =>
    across ? `translateX(${v}px)` : `translateY(${v}px)`;
  // The motion blur along the roll, on the moving texts, with their speed: `continuous` from the
  // move's average speed over its `distance`, else in steps with the ease.
  const blur = (
    el: Element,
    duration: number,
    entrance: boolean,
    distance: number
  ) => {
    const axis = across ? 'x' : 'y';
    const frames = r.continuous
      ? speedBlurFrames(axis, Math.abs(distance) / duration)
      : blurFrames(axis, entrance);
    if (frames) el.animate(frames, { duration });
  };
  const leave = (
    g: HTMLSpanElement,
    frames: Keyframe[],
    duration: number,
    entrance: boolean,
    distance: number
  ) => {
    const out = g.animate(frames, { duration, easing, fill: 'forwards' });
    out.onfinish = () => {
      g.remove();
      if (win.ghost === g) win.ghost = null;
      r.settle();
    };
    blur(g, duration, entrance, distance);
  };

  if (
    rolling &&
    win.roll!.dir === dir &&
    Math.abs(from) > win.roll!.pitch / 2
  ) {
    // Still in the first half of its travel: the new value takes its place and carries on in,
    // and the text leaving is retimed to the same clock, so the two stay a pitch apart and the
    // window always holds one or both (on its own clock the leaving text would go early and
    // leave the window empty on fast runs).
    const pitch = win.roll!.pitch;
    c.textContent = to;
    if (r.tone) c.dataset.tone = r.tone;
    const toW = c.getBoundingClientRect().width;
    win.w = toW;
    for (const a of c.getAnimations()) a.cancel();
    for (const a of h.getAnimations()) a.cancel();
    const rest = (Math.abs(from) / pitch) * ms;
    carry(from, 0, rest);
    const move = c.animate(
      [{ transform: translate(from) }, { transform: translate(0) }],
      { duration: rest, easing }
    );
    move.onfinish = r.settle;
    track(move, from, 0, rest);
    h.animate([{ width: `${fromW}px` }, { width: `${toW}px` }], {
      duration: rest,
      easing,
    });
    blur(c, rest, true, from);
    const g = win.ghost;
    if (g) {
      for (const a of g.getAnimations()) a.cancel();
      leave(
        g,
        [
          { transform: translate(from - dir * pitch) },
          { transform: translate(-dir * pitch) },
        ],
        rest,
        true,
        from
      );
    }
    return;
  }

  for (const a of c.getAnimations()) a.cancel();
  for (const a of h.getAnimations()) a.cancel();
  win.ghost?.remove();

  // The text leaving moves out of the window's text into a ghost (keeping its tone); the new text takes its place.
  const g = span('cds-roll__ghost', '', c.dataset.tone);
  g.append(...Array.from(c.childNodes));
  g.setAttribute('aria-hidden', 'true');
  h.appendChild(g);
  win.ghost = g;
  c.textContent = to;
  if (r.tone) c.dataset.tone = r.tone;
  else delete c.dataset.tone;
  const toW = c.getBoundingClientRect().width;
  win.w = toW;

  const pitch = across
    ? Math.max(fromW, toW) + c.offsetHeight * PITCH_GAP
    : c.offsetHeight * (1 + PITCH_GAP);
  win.roll = { dir, pitch };
  carry(from + dir * pitch, 0, ms);
  // The leaving text goes out through the far edge (a pitch past it) from wherever it is; the
  // new one starts a pitch behind it, so the two travel the same distance, a gap apart, in step.
  leave(
    g,
    [{ transform: translate(from) }, { transform: translate(-dir * pitch) }],
    ms,
    running,
    from + dir * pitch
  );
  const inn = c.animate(
    [{ transform: translate(from + dir * pitch) }, { transform: translate(0) }],
    { duration: ms, easing }
  );
  inn.onfinish = () => {
    if (c.getAnimations().length === 0) win.roll = null;
    r.settle();
  };
  track(inn, from + dir * pitch, 0, ms);
  blur(c, ms, running, from + dir * pitch);
  // The window grows early (the arriving text has room as it comes in) and shrinks late (the
  // leaving text is mostly out before its edge closes in), so neither is cropped mid-roll.
  if (Math.abs(toW - fromW) > 0.5) {
    const frames =
      toW > fromW
        ? [
            { width: `${fromW}px` },
            { width: `${toW}px`, offset: 0.4 },
            { width: `${toW}px` },
          ]
        : [
            { width: `${fromW}px` },
            { width: `${fromW}px`, offset: 0.6 },
            { width: `${toW}px` },
          ];
    h.animate(frames, { duration: ms, easing }).onfinish = r.settle;
  }
}

export interface RollTextProps {
  /** The text to show; a new value rolls in. */
  text: string;
  /** The value's order (a step's index): a rise rolls up (or left), a fall rolls down (or right). */
  order: number;
  /** `ai` takes the AI color (IBM blue); the text leaving keeps the tone it came with. */
  tone?: 'ai';
  /** `vertical` (default) or `horizontal`. */
  direction?: 'vertical' | 'horizontal';
  /** Multiplies the duration (slow motion). */
  timeScale?: number;
  /**
   * The roll's duration in ms; the `moderate-01` step by default.
   *
   * A roll that is one part of a larger event takes that event's clock (a chart's data change),
   * so every part of the event runs on one clock. Read when the text changes, so a new value in
   * the middle of a roll doesn't retime it. Not a number above zero: the default.
   */
  durationMs?: number;
  /**
   * A roll that starts while another runs carries on from where the text is at the speed it
   * has, instead of restarting the entrance ease, so a quick run of values (a held stepper)
   * is one motion. Default false.
   */
  continuous?: boolean;
  className?: string;
}

export function RollText({
  text,
  order,
  tone,
  direction = 'vertical',
  timeScale = 1,
  durationMs,
  continuous = false,
  className,
}: RollTextProps) {
  const host = useRef<HTMLSpanElement>(null);
  const prev = useRef({ text, order, tone });
  /** The text mid-change (null at rest, when it is one plain run). */
  const line = useRef<Line | null>(null);
  const reduced = useMotionLevelOn(host).level !== 'full';
  const across = direction === 'horizontal';
  // The caller's clock, read when the text changes (a clock of its own is no reason to roll again).
  const clock = useRef(durationMs);
  clock.current = durationMs;

  useLayoutEffect(() => {
    if (!reduced) ensureBlurFilters();
  }, [reduced]);

  useLayoutEffect(() => {
    const h = host.current;
    if (!h) return;
    const p = prev.current;
    prev.current = { text, order, tone };
    // At rest: one plain run of the text as it is now.
    const rest = () => {
      // Only a change in flight has motion to stop; asking otherwise (each
      // mount) costs a style pass of the page.
      if (line.current)
        for (const a of h.getAnimations({ subtree: true })) a.cancel();
      h.replaceChildren(
        span('cds-roll__still', prev.current.text, prev.current.tone)
      );
      line.current = null;
    };
    if (reduced || (p.text === text && !line.current)) {
      rest();
      return;
    }
    if (p.text === text) return;

    const r: Roll = {
      dir: order >= p.order ? 1 : -1,
      ms:
        (clock.current != null &&
        Number.isFinite(clock.current) &&
        clock.current > 0
          ? clock.current
          : rollMs()) * timeScale,
      across,
      tone,
      moving: false,
      continuous,
      settle: () => {
        if (host.current !== h || line.current === null) return;
        if (
          h
            .getAnimations({ subtree: true })
            .some((a) => a.playState === 'running')
        )
          return;
        rest();
      },
    };
    const whole: RollPart[] = [{ from: p.text, to: text }];
    const now = line.current;
    // Rolling as a whole, it stays whole until it lands; a change of tone rolls whole.
    const wholeNow =
      now !== null && now.parts.length === 1 && 'from' in now.parts[0];
    // `continuous` never stays whole: each step rolls only what changes.
    const parts =
      (wholeNow && !continuous) || p.tone !== tone
        ? whole
        : rollParts(p.text, text, continuous);

    if (now && shape(now.parts) === shape(parts)) {
      // Mid-change, with the same still parts: each window carries on from where it is.
      // (A window already on its way to its text carries on as it is.)
      let i = 0;
      for (const part of parts) {
        if (!('to' in part)) continue;
        const win = now.wins[i++];
        if (win.cur.textContent !== part.to) rollWindow(win, part.to, r);
      }
      now.parts = parts;
      return;
    }

    // A fresh change: the still parts as they are, and a window for each part that changes,
    // holding its old text until it rolls. Mid-change with other still parts, the text as it is
    // on screen leaves as a whole. `continuous` (a held run) keeps rolling only what changes, a
    // carry (129 → 130) included: the new parts from the last value, at the speed the text had.
    const keepParts = !!now && continuous;
    const next = now && !keepParts ? whole : parts;
    // `continuous`: the fastest window's speed now, so the new windows carry on at it.
    if (keepParts)
      r.carried = now.wins.reduce((v, w) => {
        const t = Number(w.seg?.anim.currentTime ?? NaN);
        const s =
          w.seg && t < w.seg.ms && w.cur.getAnimations().length
            ? segSpeed(w.seg, t)
            : 0;
        return Math.abs(s) > Math.abs(v) ? s : v;
      }, 0);
    const frozen = now && !keepParts ? freeze(h) : null;
    r.moving = frozen !== null || keepParts;
    const frozenW = now ? h.getBoundingClientRect().width : 0;
    for (const a of h.getAnimations({ subtree: true })) a.cancel();
    const wins: Win[] = [];
    h.replaceChildren(
      ...next.map((part) => {
        if ('still' in part) return span('cds-roll__still', part.still, tone);
        const cur = span('cds-roll__cur', frozen ?? part.from, p.tone);
        const win: Win = {
          el: span('cds-roll__win', cur),
          cur,
          ghost: null,
          roll: null,
          w: 0,
        };
        wins.push(win);
        return win.el;
      })
    );
    for (const win of wins)
      win.w = frozen ? frozenW : win.cur.getBoundingClientRect().width;
    line.current = { parts: next, wins };
    let i = 0;
    for (const part of next)
      if ('to' in part) rollWindow(wins[i++], part.to, r);
  }, [text, order, tone, reduced, timeScale, across, continuous]);

  return (
    <span
      ref={host}
      className={['cds-roll', across && 'cds-roll--horizontal', className]
        .filter(Boolean)
        .join(' ')}
    />
  );
}
