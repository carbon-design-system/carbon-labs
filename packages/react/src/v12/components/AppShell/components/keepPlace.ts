/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/*
 * The person's place in the page while the shell's room for its side panel
 * changes (AppShell.tsx). The page is laid out at a new width, so what's above
 * the row they pressed restacks and the row would leave the view: the row is
 * kept where it was by moving the scroll by what it moved.
 *
 *   what     what they last pressed or focused in the page, while it is in
 *            view; else what has focus; else, scrolled, the first thing at
 *            the top of the view (the browser's own scroll anchoring, which a
 *            margin on an ancestor of the content turns off)
 *   when     read before each change, never carried from an earlier one
 *   scrolls  inside a scroller in the page, that one first and then those
 *            round it, the page's last, with what's left
 *   yields   to the person (a wheel, a touch, a press, a key) and to any
 *            other scroll (focus returning, the app's own): that is kept, or
 *            the hold lets go
 *   leaving  what goes `inert` in the page or stops being rendered (a section
 *            sliding out) is let go: following it would scroll what takes its
 *            place
 */

import { holdScrollAnchoring } from '@carbon-labs/react-util';

/** Frames with nothing to correct, the move landed, before the hold lets go: what re-lays itself out at the new width has by then. */
const STILL_FRAMES = 3;
/** What stands for a press on something inside it. */
const PRESSABLE =
  'a[href],button,input,select,textarea,summary,[role="row"],tr,li';

export interface PlaceParts {
  /** The page's content (`main`). */
  main: HTMLElement;
  /** What the shell's page scrolls in: its own scroller, else the document's. */
  scroller: HTMLElement;
}

export interface PlaceKeeper {
  /** What the person pressed or focused in the page. */
  note(target: EventTarget | null): void;
  /** Before the page changes: what to keep and where it is. */
  record(): void;
  /** Right before the room changes: if the page has scrolled since `record` (focus returning), what it shows now is kept. Records if nothing is held. */
  check(): void;
  /** Right after: back to its place, and held there while `moving` says the page still is. */
  keep(moving: () => boolean): void;
  /** Lets go where it is. */
  release(): void;
}

/** One of the scrolls round what is held. */
interface Level {
  scroller: HTMLElement;
  /** The held element's top from this scroller's view, laid out (no slide in it), px. */
  want: number;
  /** The scroll as last read or set. */
  at: number;
  letGo: () => void;
}

interface Held {
  el: Element;
  /** Nearest first, out to the page's. */
  levels: Level[];
}

const isPage = (el: Element) => el === el.ownerDocument.documentElement;

/** The scroller's view, in the window. */
function viewOf(scroller: HTMLElement): { top: number; bottom: number } {
  if (isPage(scroller)) {
    return { top: 0, bottom: window.innerHeight };
  }
  return scroller.getBoundingClientRect();
}

/** The nearest thing round `el` that scrolls, up to the page's scroller. */
function scrollerOf(el: Element, page: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p && p !== page; p = p.parentElement) {
    if (
      p.scrollHeight > p.clientHeight + 1 &&
      /(auto|scroll|overlay)/.test(getComputedStyle(p).overflowY)
    ) {
      return p;
    }
  }
  return page;
}

/** Its top from the scroller's view where it is laid out: what a slide in flight adds (`translate`) taken off. */
function topOf(el: Element, scroller: HTMLElement): number {
  let y = el.getBoundingClientRect().top;
  for (
    let a: Element | null = el;
    a && a !== scroller && !isPage(a);
    a = a.parentElement
  ) {
    const by = getComputedStyle(a).translate?.split(' ')[1];
    if (by?.endsWith('px')) {
      y -= parseFloat(by);
    }
  }
  return y - viewOf(scroller).top;
}

const pinned = (position: string) =>
  position === 'fixed' || position === 'sticky';

/** Whether anything from `el` up to `top` (not included) is stuck in place. */
function stuck(el: Element, top: Element): boolean {
  for (let a: Element | null = el; a && a !== top; a = a.parentElement) {
    if (pinned(getComputedStyle(a).position)) {
      return true;
    }
  }
  return false;
}

/** The scrollers round `el`, nearest first, out to the page's; short of it where one is stuck in place, which the next can't move. */
function scrollersOf(el: Element, page: HTMLElement): HTMLElement[] {
  let own = scrollerOf(el, page);
  const all = [own];
  while (own !== page) {
    const next = scrollerOf(own, page);
    if (stuck(own, next)) {
      break;
    }
    own = next;
    all.push(own);
  }
  return all;
}

/**
 * No longer there to keep: out of the page, on its way out (`inert`, itself or
 * inside `main`; round the shell it is a dialog's) or not rendered.
 */
function gone(el: Element, main: Element): boolean {
  const inert = el.closest('[inert]');
  if (!el.isConnected || (inert && inert !== main && main.contains(inert))) {
    return true;
  }
  const { width, height } = el.getBoundingClientRect();
  return width === 0 && height === 0;
}

/** Whether the scroll can hold `el`: in the page, in view, smaller than the view and not stuck to it. */
function keepable(el: Element, { main, scroller }: PlaceParts): boolean {
  if (gone(el, main) || el === main || !main.contains(el)) {
    return false;
  }
  const around = scrollersOf(el, scroller);
  const own = around[0]!;
  if (stuck(el, own)) {
    return false;
  }
  const box = el.getBoundingClientRect();
  const { top, bottom } = viewOf(own);
  return (
    box.height > 0 &&
    box.height <= bottom - top &&
    around.every((s) => {
      const view = viewOf(s);
      return box.bottom > view.top && box.top < view.bottom;
    })
  );
}

/** The first thing at the top of the view, as scroll anchoring picks it: the first child wholly below the edge, else into the one across it. */
function atTop(
  el: Element,
  view: { top: number; bottom: number }
): Element | null {
  for (const child of el.children) {
    if (child.hasAttribute('inert')) {
      continue;
    }
    const { display, position } = getComputedStyle(child);
    if (display === 'none' || position === 'absolute' || pinned(position)) {
      continue;
    }
    if (display === 'contents') {
      const inner = atTop(child, view);
      if (inner) {
        return inner;
      }
      continue;
    }
    const box = child.getBoundingClientRect();
    if (box.height <= 0 || box.bottom <= view.top || box.top >= view.bottom) {
      continue;
    }
    return box.top >= view.top ? child : (atTop(child, view) ?? child);
  }
  return null;
}

export function createPlaceKeeper(parts: () => PlaceParts | null): PlaceKeeper {
  let pressed: Element | null = null;
  let held: Held | null = null;
  let raf = 0;
  let watch: ResizeObserver | null = null;

  const release = () => {
    cancelAnimationFrame(raf);
    watch?.disconnect();
    watch = null;
    for (const type of INPUT) {
      window.removeEventListener(type, release, true);
    }
    held?.levels.forEach((l) => l.letGo());
    held = null;
  };

  const hold = (el: Element, page: HTMLElement) => {
    release();
    held = {
      el,
      levels: scrollersOf(el, page).map((scroller) => ({
        scroller,
        want: topOf(el, scroller),
        at: scroller.scrollTop,
        letGo: holdScrollAnchoring(scroller),
      })),
    };
  };

  const pick = (at: PlaceParts): Element | null => {
    for (const el of [pressed, document.activeElement]) {
      if (el && keepable(el, at)) {
        return el;
      }
    }
    return at.scroller.scrollTop > 0
      ? atTop(at.main, viewOf(at.scroller))
      : null;
  };

  const record = () => {
    release();
    const at = parts();
    const el = at && pick(at);
    if (at && el) {
      hold(el, at.scroller);
    }
  };

  /** Scrolled since it was last read or set, by however little. */
  const scrolled = ({ scroller, at }: Level) =>
    Math.abs(scroller.scrollTop - at) >= 0.5;

  /**
   * A scroll that isn't this one's, nor the browser holding it inside a page
   * that got shorter. A smooth one starts within a pixel, and writing over
   * it would stop it.
   */
  const theirs = ({ levels }: Held) =>
    levels.some((level) => {
      const { scroller, at } = level;
      const end = scroller.scrollHeight - scroller.clientHeight;
      return (
        scrolled(level) && !(at > end + 0.5 && scroller.scrollTop >= end - 1)
      );
    });

  /** Puts it back; true when a scroll had to move. */
  const correct = ({ el, levels }: Held) => {
    let moved = false;
    for (const level of levels) {
      const { scroller, want, at } = level;
      const off = topOf(el, scroller) - want;
      if (Math.abs(off) >= 0.5) {
        scrollByNow(scroller, off);
      }
      level.at = scroller.scrollTop;
      moved = moved || Math.abs(level.at - at) >= 1;
    }
    return moved;
  };

  return {
    note(target) {
      if (!(target instanceof Element)) {
        return;
      }
      const at = parts();
      if (at?.main.contains(target) && target !== at.main) {
        pressed = target.closest(PRESSABLE) ?? target;
      }
    },
    record,
    check() {
      if (!held) {
        record();
        return;
      }
      if (!held.levels.some(scrolled)) {
        return;
      }
      const at = parts();
      const focus = document.activeElement;
      if (at && focus && keepable(focus, at)) {
        hold(focus, at.scroller);
      } else if (at && keepable(held.el, at)) {
        hold(held.el, at.scroller);
      } else {
        record();
      }
    },
    keep(moving) {
      const h = held;
      const at = parts();
      if (!h || !at || gone(h.el, at.main)) {
        release();
        return;
      }
      cancelAnimationFrame(raf);
      watch?.disconnect();
      correct(h);
      let still = 0;
      const step = () => {
        if (held !== h || gone(h.el, at.main) || theirs(h)) {
          release();
          return;
        }
        still = correct(h) || moving() ? 0 : still + 1;
        if (still >= STILL_FRAMES) {
          release();
          return;
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
      // What re-lays itself out as its box changes is put right in the same frame.
      if (typeof ResizeObserver !== 'undefined') {
        watch = new ResizeObserver(() => {
          if (held === h && !gone(h.el, at.main) && !theirs(h)) {
            correct(h);
          }
        });
        watch.observe(at.main);
      }
      for (const type of INPUT) {
        window.addEventListener(type, release, {
          capture: true,
          passive: true,
        });
      }
    },
    release,
  };
}

/**
 * Scrolls at once: under `scroll-behavior: smooth` a `scrollTop` write is
 * animated, so the kept row would be seen to travel.
 */
function scrollByNow(scroller: HTMLElement, by: number) {
  const behavior = scroller.style.scrollBehavior;
  scroller.style.scrollBehavior = 'auto';
  scroller.scrollTop += by;
  scroller.style.scrollBehavior = behavior;
}

/** The person doing something: the hold lets go. */
const INPUT = ['wheel', 'touchstart', 'pointerdown', 'keydown'] as const;
