/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  LAYOUT_EVENTS,
  attachStack as coreAttachStack,
  motionTokens,
  playContentSwap as coreContentSwap,
  playPaneContent as corePaneContent,
  type LayoutTransaction,
} from '@carbon-labs/motion-core';
import { withLevel } from './reduced-compat';

/* ============================================================================
 * The motion signal: an element is about to move or resize under a script
 * animation, until `settled`. A script animation (`element.animate`) raises
 * no event, so a surface placed from an element (a menu on its trigger)
 * can't see it start. This package's helpers announce it instead:
 *
 *   send     `signalMotion(el, settled)`: a bubbling, composed
 *            `cds-motion-signal` event on the moving element. With no one
 *            listening it costs one dispatch
 *   helpers  the seam's `playContentSwap`, `playPaneContent` and
 *            `attachStack` send it for the elements they move, settled when
 *            the animations they started end. A layout transaction
 *            (`beginLayout`, `animateLayout`, a reflow, the disclosure)
 *            already announces itself with carbon-motion's
 *            `layouttransactionstart`, and `watchMotion` reads that as the
 *            same signal. That event isn't composed: a transaction inside
 *            a shadow root isn't seen from outside it
 *   listen   `watchMotion(root, fn)`: both events, captured at `root`, until
 *            the returned stop. A floating surface listens only while it is
 *            open, and wakes its once-a-frame read until `settled`
 *   bounded  `settled` always settles: a helper's waits on running
 *            animations only (a paused one never finishes), at most twice
 *            the longest one's time left; and every signal a watcher gets
 *            settles by `SIGNAL_CAP_MS`, whatever promise it was sent with
 * ========================================================================== */
/** The signal's event type. */
export const MOTION_SIGNAL = 'cds-motion-signal';

/** The signal's detail: the motion has ended when `settled` settles. */
export interface MotionSignal {
  settled: Promise<unknown>;
}

/**
 * The longest a watcher waits on one signal: the longest duration token,
 * twice over, at the lab's slowest time scale (4x).
 */
const SIGNAL_CAP_MS = 8 * Math.max(...Object.values(motionTokens.duration));

/** Settles with `settled`, or after `ms`, whichever is first. */
function within(settled: Promise<unknown>, ms: number): Promise<unknown> {
  let timer = 0;
  const cap = new Promise<void>((done) => {
    timer = window.setTimeout(done, ms);
  });
  const end = (v?: unknown) => {
    window.clearTimeout(timer);
    return v;
  };
  return Promise.race([settled.then(end, end), cap]);
}

/** How many `watchMotion` subscribers there are; a stack observes only while any. */
let watchers = 0;
/** Each stack's observer switch, run when the first watcher comes or the last goes. */
const switches = new Set<() => void>();
const setWatchers = (n: number) => {
  const was = watchers > 0;
  watchers = n;
  if (was !== watchers > 0) {
    switches.forEach((sw) => sw());
  }
};

/** Tells anything placed from `el` (or from inside it) that `el` is moving or resizing until `settled`. */
export function signalMotion(
  el: Element | null | undefined,
  settled: Promise<unknown>
): void {
  if (!el || typeof CustomEvent === 'undefined') {
    return;
  }
  el.dispatchEvent(
    new CustomEvent<MotionSignal>(MOTION_SIGNAL, {
      bubbles: true,
      composed: true,
      detail: { settled },
    })
  );
}

/**
 * Calls `fn` with each element that starts moving or resizing under `root`
 * (a signal, or a layout transaction starting), and when it settles. Returns
 * the stop.
 */
export function watchMotion(
  root: Document | Element,
  fn: (moving: Element, settled: Promise<unknown>) => void
): () => void {
  const onSignal = (e: Event) => {
    const settled = (e as CustomEvent<MotionSignal | undefined>).detail
      ?.settled;
    if (e.target instanceof Element) {
      fn(e.target, within(Promise.resolve(settled), SIGNAL_CAP_MS));
    }
  };
  const onLayout = (e: Event) => {
    const tx = (e as CustomEvent<LayoutTransaction | undefined>).detail;
    if (e.target instanceof Element) {
      fn(e.target, within(Promise.resolve(tx?.finished), SIGNAL_CAP_MS));
    }
  };
  root.addEventListener(MOTION_SIGNAL, onSignal, true);
  root.addEventListener(LAYOUT_EVENTS.start, onLayout, true);
  setWatchers(watchers + 1);
  let stopped = false;
  return () => {
    if (stopped) {
      return;
    }
    stopped = true;
    root.removeEventListener(MOTION_SIGNAL, onSignal, true);
    root.removeEventListener(LAYOUT_EVENTS.start, onLayout, true);
    setWatchers(watchers - 1);
  };
}

/** The stack's countdown: a timer bar, not a move. */
const STACK_TIMER = 'stack-timer';

/** The finite animations running (or about to) on `el`, or under it: a paused or finished one waits on nothing, a countdown moves nothing. */
function movesOn(el: Element, subtree = false): Animation[] {
  if (typeof el.getAnimations !== 'function') {
    return [];
  }
  return el
    .getAnimations({ subtree })
    .filter(
      (a) =>
        a.id !== STACK_TIMER &&
        (a.playState === 'running' || a.pending) &&
        a.effect?.getTiming().iterations !== Infinity
    );
}

/** An animation's time left, ms (its end on its own clock, at its rate). */
function leftOf(a: Animation): number {
  const effect = a.effect;
  const end = Number(
    typeof effect?.getComputedTiming === 'function'
      ? (effect.getComputedTiming().endTime ?? 0)
      : 0
  );
  const now = Number(a.currentTime ?? 0);
  return Math.max(0, (end - now) / Math.abs(a.playbackRate || 1));
}

/** When `moves` have all ended (or were canceled), at most twice the longest one's time left. */
function untilEnded(moves: Animation[]): Promise<unknown> {
  const longest = Math.max(0, ...moves.map(leftOf));
  return within(
    Promise.allSettled(moves.map((a) => a.finished)),
    2 * longest + motionTokens.duration['moderate-02']
  );
}

/** When the moves running on `el` now have ended. */
const settledOf = (el: Element) => untilEnded(movesOn(el));

/**
 * carbon-motion's `playContentSwap`, signaling the content it moves, and
 * taking the `reduced` it used to take (see `reduced-compat`).
 */
export const playContentSwap = (
  options: Parameters<typeof coreContentSwap>[0] & {
    /** @deprecated Pass `level`. */
    reduced?: boolean;
  }
): ReturnType<typeof coreContentSwap> => {
  const swap = coreContentSwap(
    withLevel(options, options.in ?? options.out ?? null)
  );
  for (const el of new Set([options.out, options.in])) {
    if (el) {
      signalMotion(el, settledOf(el));
    }
  }
  return swap;
};

/** carbon-motion's `playPaneContent`, signaling the pane content it moves. */
export const playPaneContent: typeof corePaneContent = (inner, ...rest) => {
  const run = corePaneContent(inner, ...rest);
  signalMotion(inner, settledOf(inner));
  return run;
};

/**
 * carbon-motion's `attachStack`, signaling the stack's root when its items
 * start to move: an arrival, a leave or a reflow called on it, and the
 * reflows it runs itself when an item comes, goes (checked as the change
 * lands) or resizes (checked on the next frame, so a frame late). It does
 * this only while something watches (`watchMotion`): with no watcher a stack
 * has no observer of its own and its calls check nothing.
 */
export const attachStack: typeof coreAttachStack = (root, options) => {
  const stack = coreAttachStack(root, options);
  const seen = new WeakSet<Animation>();
  const check = (also?: unknown) => {
    if (!watchers) {
      return;
    }
    const started = movesOn(root, true).filter((a) => !seen.has(a));
    started.forEach((a) => seen.add(a));
    if (started.length || also instanceof Promise) {
      const ends = [untilEnded(started)];
      if (also instanceof Promise) {
        ends.push(within(also, SIGNAL_CAP_MS));
      }
      signalMotion(root, Promise.allSettled(ends));
    }
  };
  let raf = 0;
  const changed =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          check();
          if (!raf && typeof requestAnimationFrame === 'function') {
            raf = requestAnimationFrame(() => {
              raf = 0;
              check();
            });
          }
        });
  let observing = false;
  const sw = () => {
    if (watchers > 0 && !observing) {
      changed?.observe(root, { childList: true, subtree: true });
      observing = true;
    } else if (!watchers && observing) {
      changed?.disconnect();
      observing = false;
    }
  };
  switches.add(sw);
  sw();
  /** A call that can start moves: signaled as it returns. */
  const moving =
    <A extends unknown[], R>(run: (...args: A) => R) =>
    (...args: A): R => {
      const out = run(...args);
      check(out);
      return out;
    };
  return {
    ...stack,
    arrive: moving(stack.arrive),
    leave: moving(stack.leave),
    reflow: moving(stack.reflow),
    destroy: () => {
      switches.delete(sw);
      changed?.disconnect();
      observing = false;
      if (raf) {
        cancelAnimationFrame(raf);
      }
      stack.destroy();
    },
  };
};
