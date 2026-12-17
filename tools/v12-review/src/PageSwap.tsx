/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A page change: the library's page change (`playPageChange`), the page shown
// receding as the new one comes up, on one clock. Both pages are in the
// document while it runs: the page going out, inert and hidden from
// assistive technology, is drawn where it was read (fixed at the place the
// page had on screen, so a scrolled window shows no jump), and the new page
// sits in the flow at the top, the window already there. The old page is
// removed when the change is done.
// Going from or to the root page is a deeper step (the page change's block
// travel, dimmed and blurred); a change between two pages beside each other
// moves along the inline axis, with no dim or blur. The way, forward or back,
// follows the pages' order.
// A change during a run stops it and goes on from the page shown (the page
// that was going out is dropped); a change back to the page going out stops
// the run and keeps that page, the window back where it was read.
// The motion level is the app's (`data-motion-level`): at `reduced` the pages
// fade, at `none` the change lands at once. The clock pick reaches the page
// change through the motion tokens, as it does every other motion.
// What a page puts outside it (its floating settings button) learns that the
// page is going out (`PageLeavingContext`).

import React, { createContext, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  playPageChange,
  usePrefersReducedMotion,
} from '@carbon-labs/v12-motion';
import type { MotionLevel } from '@carbon-labs/v12-motion';

interface Page {
  id: string;
  node: ReactNode;
}

/** Where the page going out was on screen when it was read. */
interface Place {
  top: number;
  left: number;
  width: number;
}

/** A change under way: the page going out, and how the pages move. */
interface Run {
  leaving: Page & { place: Place; scrollY: number };
  direction: 'forward' | 'back';
  /** A deeper step (to or from the root page), not a move between siblings. */
  deeper: boolean;
}

interface Swap extends Page {
  run: Run | null;
  /** Where the window goes with the change (a new object each time it is to go). */
  scroll: { y: number } | null;
}

/** Whether the page round it is going out. */
export const PageLeavingContext = createContext(false);

/** Sets a page's `inert`: a page kept from going out is the same element, so it is cleared. */
function inertRef(inert: boolean) {
  return (el: HTMLDivElement | null) => {
    if (el) {
      el.inert = inert;
    }
  };
}

/**
 * Takes the window to `scroll.y` before the pages' own effects read it (it
 * comes before them in the tree). A page going out misses the scroll to the
 * top: its header, which collapsed as the page scrolled, would otherwise
 * expand while the page fades.
 */
function ScrollTo({ scroll }: { scroll: { y: number } | null }) {
  useLayoutEffect(() => {
    if (!scroll || window.scrollY === scroll.y) {
      return;
    }
    if (scroll.y === 0) {
      hushScroll();
    }
    window.scrollTo({ top: scroll.y, behavior: 'instant' });
  }, [scroll]);
  return null;
}

/** The hush in force: one at a time, so a later reader's scroll is never kept back. */
let hush: (() => void) | null = null;

/** Keeps the window's next scroll event from what listens on the window. */
function hushScroll() {
  hush?.();
  const quiet = (event: Event) => {
    event.stopImmediatePropagation();
    stop();
  };
  // Gone with its one scroll, or soon after if the scroll never comes.
  const timer = setTimeout(() => stop(), 250);
  const stop = () => {
    clearTimeout(timer);
    window.removeEventListener('scroll', quiet, true);
    if (hush === stop) {
      hush = null;
    }
  };
  hush = stop;
  window.addEventListener('scroll', quiet, true);
}

/** Where the page going out is drawn: fixed, at the place it had on screen. */
function where(place?: Place): CSSProperties | undefined {
  return (
    place && {
      position: 'fixed',
      top: place.top,
      left: place.left,
      width: place.width,
    }
  );
}

/** The motion level the app set, else what the system's reduced motion says. */
function levelOf(el: Element, reduced: boolean): MotionLevel {
  const set = el
    .closest('[data-motion-level]')
    ?.getAttribute('data-motion-level');
  return set === 'full' || set === 'reduced' || set === 'none'
    ? set
    : reduced
      ? 'reduced'
      : 'full';
}

export function PageSwap({
  id,
  order = [],
  children,
}: {
  id: string;
  /** The pages in the order they come, the root page first: it sets the way (forward or back) and which steps are deeper. */
  order?: readonly string[];
  children: ReactNode;
}) {
  const reduced = !!usePrefersReducedMotion();
  const host = useRef<HTMLDivElement>(null);
  const [swap, setSwap] = useState<Swap>({
    id,
    node: children,
    run: null,
    scroll: null,
  });
  // A new page: the one shown leaves, as it is drawn now (its place read
  // before the change lands); a change during a run goes on from the page
  // shown, the page that was going out is dropped. Back to the page going
  // out, the run stops and it stays, the window back where it was read: the
  // same element, so never two pages of one id.
  if (swap.id !== id && swap.run?.leaving.id === id) {
    setSwap({
      id,
      node: children,
      run: null,
      scroll: { y: swap.run.leaving.scrollY },
    });
  } else if (swap.id !== id) {
    const rank = (page: string) => {
      const at = order.indexOf(page);
      return at < 0 ? order.length : at;
    };
    const box = host.current?.getBoundingClientRect();
    setSwap({
      id,
      node: children,
      run: {
        leaving: {
          id: swap.id,
          node: swap.node,
          place: {
            top: box?.top ?? 0,
            left: box?.left ?? 0,
            width: box?.width ?? 0,
          },
          scrollY: window.scrollY,
        },
        direction: rank(id) > rank(swap.id) ? 'forward' : 'back',
        deeper: order.length > 0 && (id === order[0] || swap.id === order[0]),
      },
      scroll: { y: 0 },
    });
  } else if (swap.node !== children) {
    setSwap({ ...swap, node: children });
  }
  const { run } = swap;

  // The change: the page change plays (the window is at the top for the new
  // page by now: `ScrollTo`); when it is done (or the level is `none`), the
  // old page goes.
  useLayoutEffect(() => {
    const [out, page] = Array.from(host.current?.children ?? []) as [
      HTMLElement | undefined,
      HTMLElement | undefined,
    ];
    if (!run || !out || !page) {
      return;
    }
    let stopped = false;
    const land = () => {
      if (!stopped) {
        setSwap((s) => (s.run === run ? { ...s, run: null } : s));
      }
    };
    const level = levelOf(page, reduced);
    if (level === 'none') {
      land();
      return;
    }
    const play = playPageChange(out, page, {
      direction: run.direction,
      travel: run.deeper ? 'block' : 'inline',
      // Dim and blur say a step is deeper, not a move between siblings; the
      // surface under the pages stays, so only the pages dim.
      dim: run.deeper,
      blur: run.deeper,
      frame: null,
      level,
    });
    play.done.then(land, land);
    return () => {
      // A run stopped before it ended: the page it held is as it was.
      stopped = true;
      play.outAnimation.cancel();
      play.inAnimation.cancel();
      play.frameAnimation?.cancel();
    };
  }, [run, reduced]);

  // One keyed list, so a page that changes its part (the page shown going
  // out, the page going out kept) is the same element, not a copy.
  const leaving = run?.leaving;
  const pages = [
    ...(leaving ? [{ ...leaving, going: true }] : []),
    { id: swap.id, node: swap.node, going: false },
  ];
  return (
    <div ref={host} className="v12r-swap">
      <ScrollTo scroll={swap.scroll} />
      {pages.map((page) => (
        <div
          key={page.id}
          className={
            page.going
              ? 'v12r-swap__page v12r-swap__page--leaving'
              : 'v12r-swap__page'
          }
          style={page.going ? where(leaving?.place) : undefined}
          aria-hidden={page.going || undefined}
          ref={inertRef(page.going)}>
          <PageLeavingContext.Provider value={page.going}>
            {page.node}
          </PageLeavingContext.Provider>
        </div>
      ))}
    </div>
  );
}
