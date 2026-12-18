/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { useCallback, useEffect, useLayoutEffect, useState } from 'react';
import { watchMotion, type SnapSurface } from '@carbon-labs/v12-motion';
import { useLatest } from '@carbon-labs/react-selection-kit';

/* ============================================================================
 * The floating surface's presence, shared by Popover, Menu, the listbox
 * (ListboxSurface), DatePicker's calendar and NotificationsPanel. The motion is the snap surface's
 * (`useSnapSurface`, with the snap's fade standard, `snapFadeFor`); this is
 * only its lifecycle around React:
 *
 *   mount    mounted while open and while it leaves (`useFloatingMount`), so
 *            the exit plays before React drops it
 *   theme    portalled with its trigger's theme, kept while it leaves
 *            (`useKeptTheme`): dropping it mid-exit would repaint the surface in
 *            the page's theme
 *   open     on open, the surface's own `enter` (its snap from its cause);
 *            on close, `leave` (freeze what's on screen), the snap's close,
 *            then `onExited` once it has left — not when it was opened again
 *            first, nor when the effect was torn down (the `gone` guard)
 *   follow   while open it follows its trigger through scrolls and resizes:
 *            every scroll and resize in a frame comes down to ONE `reflow`, on
 *            the next animation frame (scroll events land before the frame's
 *            animation callbacks, so it is placed before that frame paints).
 *            Not once per captured scroll event, a forced layout each
 *   anchor   given what it is placed from (`follow.anchor`), it also follows
 *            that moving for any other reason: a re-render or a layout change
 *            (a DOM change outside its own layer, checked when the change
 *            lands, before that frame paints), a resize of the anchor
 *            (`ResizeObserver`, after layout, before paint), a CSS transition
 *            or animation (read once a frame while the anchor moves), a
 *            script animation (`element.animate`) on the anchor or an
 *            ancestor, found when following starts or on any of those, and
 *            read once a frame while it runs. It is placed on the frame the
 *            anchor moves on, in one step: no motion of its own to catch up.
 *            An anchor with no box (`display: none`, gone) is not placed
 *            from. Nothing runs while it is closed, and no frame loop while
 *            the anchor is still
 *   signal   a script animation started with nothing else changing raises
 *            nothing to find it by, so v12's motion helpers announce it
 *            (the seam's `watchMotion`): an element that holds the anchor,
 *            or comes before it in the document (its resize pushes what
 *            follows), starting to move keeps the anchor read once a frame
 *            until that motion settles. Wider than "holds the anchor" on
 *            purpose: it costs nothing unless the surface is open and
 *            something is moving
 *   settling `follow.settling`: while the surface's own motion runs (its
 *            snap in, its own layout change), a re-place waits for it, then
 *            places once, so a move during it isn't lost
 * ========================================================================== */

/**
 * The snap's close: back toward the origin it opened from. Shown open without a snap in, it has
 * none, so it folds back into its trigger (`source`, the cause the rule gives for no pointer),
 * the far edge traveling, rather than toward its own center from both sides.
 */
export function closeOptions(
  surface: Pick<SnapSurface, 'origin'>,
  source?: () => { x: number; y: number } | null
): { source: { x: number; y: number } } | undefined {
  if (surface.origin()) {
    return undefined;
  }
  const at = source?.();
  return at ? { source: at } : undefined;
}

/** Mounted while open and while it leaves: `exited` (stable) unmounts it. */
export function useFloatingMount(open: boolean): {
  present: boolean;
  exited: () => void;
} {
  const [present, setPresent] = useState(open);
  if (open && !present) {
    setPresent(true);
  }
  const exited = useCallback(() => setPresent(false), []);
  return { present, exited };
}

/** The trigger's theme while open (`live`, undefined when closed), kept while the surface leaves. */
export function useKeptTheme(live: string | null | undefined): string | null {
  const [kept, setKept] = useState<string | null>(null);
  if (live !== undefined && live !== kept) {
    setKept(live);
  }
  return live !== undefined ? live : kept;
}

/** What moved it: the page (a scroll, a resize), or only its anchor. */
export type FollowCause = 'page' | 'anchor';

export interface FloatingFollow {
  /**
   * Re-place it (and its shadow): at most once per frame, however many
   * scrolls and resizes came. `why`: `page` for a scroll or a resize (with or
   * without its anchor moving), `anchor` for its anchor moving on its own.
   */
  reflow: (why: FollowCause) => void;
  /** An event that isn't the page moving (its own content scrolling). */
  ignore?: (e: Event) => boolean;
  /** What it is placed from: while open, the anchor moving for any reason re-places it on that frame. */
  anchor?: () => Element | null;
  /** Its own layer: changes, transitions and animations inside it never move the anchor. */
  own?: () => Element | null;
  /** Its own motion running (its animations, or a promise of its end), which a re-place waits for; none: places at once. */
  settling?: () => Promise<unknown> | readonly Animation[] | null;
}

/** An element's box, client px: what a move or a resize changes. */
type Box = readonly [number, number, number, number];

/** Null when it has no box: not in the document, or not rendered (`display: none`). */
function boxOf(el: Element | null | undefined): Box | null {
  if (!el?.isConnected || el.getClientRects().length === 0) {
    return null;
  }
  const r = el.getBoundingClientRect();
  return [r.left, r.top, r.width, r.height];
}

function sameBox(a: Box | null, b: Box | null): boolean {
  return a === b || (!!a && !!b && a.every((v, i) => v === b[i]));
}

/**
 * Frames the anchor is read for after it was last seen moving, or after
 * something that could move it: a transition easing in moves less than a
 * layout px on its first frame.
 */
const STILL_FRAMES = 2;

/** Its own animations that are still to end: running or about to (a finished or paused one waits on nothing). */
function stillRunning(own: readonly Animation[]): Animation[] {
  return own.filter((a) => a.playState === 'running' || a.pending);
}

/** Keyframe keys that never move or resize a box. */
const PAINT_ONLY =
  /^(?:offset|composite|easing|computedOffset|opacity|color|boxShadow|filter|fill|stroke|visibility)$|^background|Color$/;

/**
 * An animation running now that can move a box: on the document's clock (a
 * scroll-driven one never ends, and moves with the scroll the page already
 * follows), finite, and animating more than paint.
 */
function canMove(a: Animation): boolean {
  if (a.playState !== 'running' && !a.pending) {
    return false;
  }
  if (
    typeof DocumentTimeline !== 'undefined' &&
    !(a.timeline instanceof DocumentTimeline)
  ) {
    return false;
  }
  const effect = a.effect as KeyframeEffect | null;
  if (!effect || effect.getTiming().iterations === Infinity) {
    return false;
  }
  return effect
    .getKeyframes()
    .some((k) => Object.keys(k).some((key) => !PAINT_ONLY.test(key)));
}

/** Whether a running animation on the element or an ancestor can move it (`element.animate` raises no event). */
function animated(el: Element | null): boolean {
  for (let n = el; n; n = n.parentElement) {
    if (
      typeof n.getAnimations === 'function' &&
      n.getAnimations().some(canMove)
    ) {
      return true;
    }
  }
  return false;
}

/** Whether `moving` moving or resizing can move `anchor`: it holds the anchor, or comes before it in the document. */
function canPush(moving: Element, anchor: Element | null): boolean {
  return (
    !!anchor &&
    (moving.contains(anchor) ||
      !!(
        moving.compareDocumentPosition(anchor) &
        Node.DOCUMENT_POSITION_FOLLOWING
      ))
  );
}

/** CSS motion that can move the anchor while nothing in the DOM changes. */
const CSS_MOTION = [
  'transitionrun',
  'transitionstart',
  'transitionend',
  'transitioncancel',
  'animationstart',
  'animationend',
  'animationcancel',
] as const;

export interface FloatingPresenceOptions {
  open: boolean;
  /** False: in flow (an inline menu), nothing to open, close or follow. Default true. */
  enabled?: boolean;
  /** Opening: the snap from its cause (`surface.open(…)`), focus, and the rest. */
  enter: () => void;
  /** Closing, before the snap's close: freeze what's on screen. Returning false: nothing leaves (never shown). */
  leave?: () => boolean | void;
  /**
   * Its trigger's center, client px: where it folds back to when it was shown open without a snap
   * in (no origin of its own). Without it, that fold closes toward its own center.
   */
  source?: () => { x: number; y: number } | null;
  /** The close has started (a soft edge to play with it). */
  leaving?: () => void;
  /** It has left (the snap's close resolved true, and this close is still the current one). */
  onExited: () => void;
  /** While open it follows its trigger. */
  follow?: FloatingFollow | null;
}

/**
 * The floating surface's open, close and follow, around its snap surface
 * (`useSnapSurface`). Run it in the surface's body, after `useSnapSurface`.
 */
export function useFloatingPresence(
  surface: SnapSurface,
  o: FloatingPresenceOptions
): void {
  const { open, enabled = true } = o;
  const latest = useLatest(o);

  useLayoutEffect(() => {
    if (!enabled) {
      return;
    }
    const l = latest.current;
    if (open) {
      l.enter();
      return;
    }
    if (l.leave?.() === false) {
      return;
    }
    let gone = false;
    const done = surface.close(closeOptions(surface, l.source));
    l.leaving?.();
    void done.then((left) => {
      if (left && !gone) {
        latest.current.onExited();
      }
    });
    return () => {
      gone = true;
    };
    // On open / close only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const following = enabled && !!o.follow;
  useEffect(() => {
    if (!open || !following) {
      return;
    }
    const follow = () => latest.current.follow;
    const tracking = !!follow()?.anchor;
    let raf = 0;
    // Torn down: a motion settling later wakes nothing.
    let live = true;
    // Signaled motions that can move the anchor and haven't settled.
    let held = 0;
    // A re-place waiting for its own motion to end, and why it was asked for.
    let waiting = false;
    let waitingWhy: FollowCause = 'anchor';
    // A scroll or resize since the last frame.
    let scrolled = false;
    // Frames left to read the anchor for; the loop stops at 0.
    let watch = 0;
    let resizes: ResizeObserver | undefined;
    // The anchor read last, and its box then.
    let observed: Element | null = null;
    let last: Box | null = null;
    /** Whether the anchor's box changed since it was last read (another anchor counts as a move). */
    const shifted = () => {
      const el = follow()?.anchor?.() ?? null;
      if (el !== observed) {
        resizes?.disconnect();
        if (el) {
          resizes?.observe(el);
        }
        observed = el;
      }
      const now = boxOf(el);
      // No box (hidden, gone): nothing to place from, so not a move. Its box
      // coming back is one.
      const moved = !!now && !sameBox(now, last);
      last = now;
      return moved;
    };
    /** Re-places it now, or once its own motion (`settling`) has ended. */
    const replace = (why: FollowCause) => {
      const f = follow();
      const own = f?.settling?.() ?? null;
      const running = Array.isArray(own) ? stillRunning(own) : null;
      const busy = running
        ? running.length
          ? Promise.allSettled(running.map((a) => a.finished))
          : null
        : (own as Promise<unknown> | null);
      if (!busy) {
        f?.reflow(why);
        return;
      }
      // A scroll while it waits wins: the re-place after says so.
      if (why === 'page') {
        waitingWhy = 'page';
      }
      if (waiting) {
        return;
      }
      waiting = true;
      const after = () => {
        waiting = false;
        const was = waitingWhy;
        waitingWhy = 'anchor';
        if (live) {
          replace(was === 'page' ? 'page' : why);
        }
      };
      void busy.then(after, after);
    };
    const frame = () => {
      raf = 0;
      const moved = tracking && shifted();
      if (moved) {
        watch = STILL_FRAMES;
      } else if (watch > 0) {
        watch -= 1;
      }
      // Still for now, but a signaled motion hasn't settled, or a script
      // animation is running on it: go on reading.
      if (!watch && tracking && (held > 0 || animated(observed))) {
        watch = STILL_FRAMES;
      }
      // An anchor with no box is not placed from (it would land in a corner).
      if ((scrolled || moved) && !(tracking && observed && !last)) {
        replace(scrolled ? 'page' : 'anchor');
      }
      scrolled = false;
      if (watch > 0) {
        raf = requestAnimationFrame(frame);
      }
    };
    const nextFrame = () => {
      if (!raf) {
        raf = requestAnimationFrame(frame);
      }
    };
    /** Something that could move the anchor: read it on the next frames. */
    const wake = () => {
      watch = STILL_FRAMES;
      nextFrame();
    };
    const reflow = (e: Event) => {
      if (follow()?.ignore?.(e)) {
        return;
      }
      scrolled = true;
      nextFrame();
    };
    const isOwn = (n: EventTarget | null) =>
      n instanceof Node && !!follow()?.own?.()?.contains(n);
    /**
     * Read as it lands, before this frame paints: a DOM change (also one made
     * in another frame callback) or a resize. A move goes on being read once
     * a frame while it lasts.
     */
    const check = () => {
      if (shifted()) {
        replace('anchor');
        wake();
      } else if (animated(observed)) {
        // A change that started a script animation: it moves from the next frame.
        wake();
      }
    };
    const onMotion = (e: Event) => {
      if (!isOwn(e.target)) {
        wake();
      }
    };
    /** A helper's motion starting (the seam's signal): read until it settles. */
    const onSignal = (moving: Element, settled: Promise<unknown>) => {
      if (isOwn(moving) || !canPush(moving, follow()?.anchor?.() ?? null)) {
        return;
      }
      held += 1;
      wake();
      const done = () => {
        held -= 1;
        // Its last frame: read once more, where it came to rest.
        if (live) {
          wake();
        }
      };
      void settled.then(done, done);
    };
    window.addEventListener('resize', reflow);
    window.addEventListener('scroll', reflow, { passive: true, capture: true });
    const doc = follow()?.anchor?.()?.ownerDocument ?? document;
    let mutations: MutationObserver | undefined;
    let stopSignals: (() => void) | undefined;
    if (tracking) {
      if (typeof ResizeObserver !== 'undefined') {
        resizes = new ResizeObserver(check);
      }
      if (typeof MutationObserver !== 'undefined') {
        mutations = new MutationObserver((records) => {
          if (records.some((r) => !isOwn(r.target))) {
            check();
          }
        });
        mutations.observe(doc.documentElement, {
          subtree: true,
          childList: true,
          attributes: true,
          characterData: true,
        });
      }
      CSS_MOTION.forEach((t) => doc.addEventListener(t, onMotion, true));
      stopSignals = watchMotion(doc, onSignal);
      // Where it was placed from as it opened; it may still be settling, or
      // moving under a script animation (read while it runs).
      shifted();
      wake();
    }
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      stopSignals?.();
      mutations?.disconnect();
      resizes?.disconnect();
      if (tracking) {
        CSS_MOTION.forEach((t) => doc.removeEventListener(t, onMotion, true));
      }
      window.removeEventListener('resize', reflow);
      window.removeEventListener('scroll', reflow, { capture: true });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the follow reads through `latest`
  }, [open, following]);
}
