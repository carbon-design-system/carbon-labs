/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { durationStepForDistance, motionTokens } from '@carbon-labs/v12-motion';

/* The push's geometry and clocks (SidePanel.tsx, `push`): the page beside a
 * panel makes room for it, a relayout played once.
 *
 *   offset   the page's visible edge, past its own margin, is the panel's
 *            visible width plus the gap, at every frame the panel shows; the
 *            page moves its whole room, from its own margin and back to it,
 *            on one eased curve with no step at either end
 *   reveal   the panel's leading edge rides the gap beyond the page's
 *            (`revealKeys`): both travel the room, its width plus the gap, on
 *            the one clock and curve, from the same frame; the panel is cut at
 *            its resting box, so it shows once the page has moved the gap and
 *            closing is gone as the page comes within the gap of its rest.
 *            The panel never moves: its frame and clip are keyed on the
 *            page's progress, so the gap holds exactly on every frame
 *   held     the page takes its final layout once, as the move starts: its
 *            box holds the wider of the two, its content is laid out at the
 *            final width inside it (padding on the panel's side), and its
 *            window (`[data-side-panel-window]`, else the page) is clipped
 *            on that side so its edge follows the panel's (`heldMove`)
 *   flip     what moved in that relayout slides from where it was drawn to
 *            its new place, by a compositor translate on the same clock and
 *            curve (`flipFirst`, `flipPlay`); what kept its place stays, and
 *            text that rewraps does so once, at the start
 *   clock    the panel's width clock and curve, whole, from where the page
 *            is: the snap turns the panel's width on its whole clock from
 *            where it is, so a turn mid-open turns the page with it
 *   resize   a new size while open: the panel's width and the page's margin
 *            move together on one clock, the step of the width's travel
 *            (`durationStepForDistance`), on the panel's curve
 */

/** A clock as played: ms (slow motion included) and its CSS curve. */
export interface PushClock {
  ms: number;
  easing: string;
}

/** One move of the page's margin. */
export interface PushStep {
  /** The margin it moves from, px. */
  from: number;
  /** The margin it moves to on the clock, px. */
  to: number;
  /** The margin it settles on once that move lands: `to` open, its own closed. */
  settle: number;
  ms: number;
  easing: string;
}

/**
 * The page's next move, from `live`, its margin as drawn now: to the panel's
 * room (`open`: `base` plus its `width` plus the `gap`) or back to `base`,
 * its own margin (`closed`), on `clock`, the panel's width clock for this
 * phase, played whole. `reveal` is how much of the gap the page moves on the
 * clock: SidePanel passes the whole gap, so the page eases from its own
 * margin and back to it with no step. A smaller one would have the page take
 * the rest at once, as an open starts and as a close lands.
 */
export function pushStep({
  to,
  live,
  base,
  width,
  gap,
  reveal = 0,
  clock,
}: {
  to: 'open' | 'closed';
  live: number;
  base: number;
  width: number;
  gap: number;
  reveal?: number;
  clock: PushClock;
}): PushStep {
  // What the page would take at once: none when it reveals the whole gap.
  const held = Math.max(0, gap - reveal);
  if (to === 'open') {
    const end = base + width + gap;
    return {
      from: Math.max(live, base + held),
      to: end,
      settle: end,
      ms: clock.ms,
      easing: clock.easing,
    };
  }
  // Never further out while closing: a page already nearer its own margin goes straight there.
  return {
    from: live,
    to: base + Math.min(held, Math.max(0, live - base)),
    settle: base,
    ms: clock.ms,
    easing: clock.easing,
  };
}

/**
 * A new size while open: one clock for the panel's width and the page, the
 * step of the width's travel (`durationStepForDistance`), times `timeScale`,
 * on `easing`, the panel's width curve.
 */
export function resizeClock(
  fromWidth: number,
  toWidth: number,
  easing: string,
  timeScale = 1
): PushClock {
  const step = durationStepForDistance(Math.abs(toWidth - fromWidth));
  return { ms: motionTokens.duration[step] * timeScale, easing };
}

/** A length as computed (`px`, or `rem` where it is not registered), px; null when it can't be read. */
function lengthPx(value: string): number | null {
  const v = value.trim();
  const n = parseFloat(v);
  if (!Number.isFinite(n)) {
    return null;
  }
  if (v.endsWith('rem')) {
    const root =
      parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    return n * root;
  }
  return v.endsWith('px') || n === 0 ? n : null;
}

/**
 * The gap the page keeps from a panel's visible edge as it pushes, px: its
 * `--cds-side-panel-push-gap` (its frame's gap, unless what places it sets
 * another), else its distance from the edge on its side.
 */
export function pushGapOf(el: HTMLElement, side: 'start' | 'end'): number {
  const cs = getComputedStyle(el);
  const gap = lengthPx(cs.getPropertyValue('--cds-side-panel-push-gap'));
  if (gap != null) {
    return gap;
  }
  return (
    parseFloat(side === 'end' ? cs.insetInlineEnd : cs.insetInlineStart) || 0
  );
}

/** One held move: the page's margin while it moves (`box`, the wider of the two), the padding that lays its content out at the final width, and its window's clip on the panel's side, from and to, px. */
export interface HeldMove {
  box: number;
  pad: number;
  clipFrom: number;
  clipTo: number;
}

/** A step, held: the box the wider of where it starts, where it goes and where it settles. */
export function heldMove(
  step: { from: number; settle: number },
  to: number
): HeldMove {
  const box = Math.min(step.from, to, step.settle);
  return {
    box,
    pad: step.settle - box,
    clipFrom: step.from - box,
    clipTo: to - box,
  };
}

/** A window's clip on one side, px from that edge, rounded as its box is. */
export function clipOn(right: boolean, px: number, radius: string): string {
  const r = radius && radius !== '0px' ? ` round ${radius}` : '';
  return right
    ? `inset(0px ${px}px 0px 0px${r})`
    : `inset(0px 0px 0px ${px}px${r})`;
}

/** A window's live clip on one side, px (0 when it has none). */
export function clipOf(el: Element, right: boolean): number {
  const m = getComputedStyle(el).clipPath.match(
    /^inset\(([^)]*?)(?:\s+round[^)]*)?\)$/
  );
  if (!m) {
    return 0;
  }
  const [t = 0, r = t, , l = r] = (m[1] ?? '')
    .trim()
    .split(/\s+/)
    .map((v) => parseFloat(v) || 0);
  return right ? r : l;
}

/** At most this many elements slide in one relayout; past it, the rest move with what holds them. */
const FLIP_LIMIT = 400;
/** And no deeper than this below the window. */
const FLIP_DEPTH = 12;

/**
 * What may slide in a relayout, outermost first, with where each is drawn
 * now (its live box, a running slide included): the window's element
 * descendants that lay out as boxes.
 */
export function flipFirst(root: Element): Map<HTMLElement, DOMRect> {
  const first = new Map<HTMLElement, DOMRect>();
  let level: Element[] = [...root.children];
  for (let depth = 0; depth < FLIP_DEPTH && level.length; depth++) {
    const next: Element[] = [];
    for (const el of level) {
      if (first.size >= FLIP_LIMIT) {
        return first;
      }
      if (!(el instanceof HTMLElement)) {
        continue;
      }
      const display = getComputedStyle(el).display;
      if (display === 'none') {
        continue;
      }
      if (display !== 'contents' && display !== 'inline') {
        first.set(el, el.getBoundingClientRect());
      }
      next.push(...el.children);
    }
    level = next;
  }
  return first;
}

/**
 * Slides what moved from where it was drawn (`first`) to where the new
 * layout puts it, each by its own move less what holds it carries, on one
 * timing. Returns the slides.
 */
export function flipPlay(
  first: Map<HTMLElement, DOMRect>,
  timing: KeyframeAnimationOptions
): Animation[] {
  const carried = new Map<Element, { x: number; y: number }>();
  const carry = (el: Element | null) => {
    for (let p = el; p; p = p.parentElement) {
      const c = carried.get(p);
      if (c) {
        return c;
      }
    }
    return { x: 0, y: 0 };
  };
  // Every new place read before any slide starts: a slide moves what's inside it.
  const placed = [...first]
    .filter(([el]) => el.isConnected)
    .map(([el, was]) => ({ el, was, now: el.getBoundingClientRect() }));
  const slides: Animation[] = [];
  for (const { el, was, now } of placed) {
    const total = { x: was.left - now.left, y: was.top - now.top };
    const held = carry(el.parentElement);
    const x = total.x - held.x;
    const y = total.y - held.y;
    if (Math.abs(x) < 0.5 && Math.abs(y) < 0.5) {
      carried.set(el, held);
      continue;
    }
    carried.set(el, total);
    slides.push(
      el.animate([{ translate: `${x}px ${y}px` }, { translate: '0px 0px' }], {
        ...timing,
        composite: 'add',
      })
    );
  }
  return slides;
}

/** Where the panel's leading edge is cut, px in from its resting edge on the page's side, at a point of the page's move, 0 to 1. */
export interface RevealKey {
  offset: number;
  inset: number;
}

/** What `keysOnPage` needs of a keyframe: its offset as computed. */
type Placed = Keyframe & { computedOffset?: number };

/**
 * The panel's reveal on the page's move (`from` to `to`, its offsets past its
 * own margin, px): its leading edge the `gap` beyond the page's at every
 * point, cut at its resting box, `width` px. Its visible width is the page's
 * offset less the gap, held at none and at its width past them; as
 * keyframes on the page's own progress (its offsets), the corners where it
 * starts and stops showing exact, so an animation on the page's clock and
 * curve draws it frame for frame with the page.
 */
export function revealKeys({
  from,
  to,
  gap,
  width,
  corners = [],
}: {
  from: number;
  to: number;
  gap: number;
  width: number;
  /** More visible widths to key exactly (a guard's), px. */
  corners?: number[];
}): RevealKey[] {
  const shown = (p: number) =>
    Math.min(width, Math.max(0, from + (to - from) * p - gap));
  const at = [0, 1];
  if (Math.abs(to - from) > 1e-6) {
    // Where the page's offset less the gap reaches none, the whole width and any corner asked for.
    for (const w of [0, width, ...corners]) {
      const p = (w + gap - from) / (to - from);
      if (p > 0 && p < 1) {
        at.push(p);
      }
    }
  }
  return [...new Set(at)]
    .sort((a, b) => a - b)
    .map((offset) => ({ offset, inset: width - shown(offset) }));
}

/**
 * Keyframes the snap sampled on its own time (its soft edge), moved onto the
 * page's progress: each at the point of the page's move (`from` to `to`, its
 * offsets past its own margin, px) where the panel's leading edge is where
 * that keyframe drew it (`leadAt`, its inset from its resting edge on the
 * page's side, px, at the keyframe's offset), the first and last held to the
 * ends. Between them both are linear in that edge, so an animation on the
 * page's clock and curve draws them with it.
 */
export function keysOnPage(
  keys: Placed[],
  leadAt: (offset: number) => number,
  {
    from,
    to,
    gap,
    width,
  }: { from: number; to: number; gap: number; width: number }
): Keyframe[] {
  if (!keys.length || Math.abs(to - from) < 1e-6) {
    return keys;
  }
  const placed = keys.map((k, i) => ({
    k,
    p:
      (width +
        gap -
        leadAt(
          Number(
            k.computedOffset ?? k.offset ?? i / Math.max(1, keys.length - 1)
          )
        ) -
        from) /
      (to - from),
  }));
  const inner = placed.filter(({ p }) => p > 0 && p < 1);
  const first =
    [...placed].reverse().find(({ p }) => p <= 0) ?? inner[0] ?? placed[0];
  const last = placed.find(({ p }) => p >= 1) ?? inner.at(-1) ?? placed.at(-1);
  if (!first || !last) {
    return keys;
  }
  const key = ({ k }: { k: Placed }, offset: number): Keyframe => {
    const { computedOffset: _c, offset: _o, ...rest } = k;
    return { ...rest, offset };
  };
  return [key(first, 0), ...inner.map((x) => key(x, x.p)), key(last, 1)];
}
