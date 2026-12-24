/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/*
 * The shell's held push (AppShell `panelPush="held"`), as carbon-motion's side
 * panel pattern plays it: the panel plays its own opening on its snap profile,
 * and the page beside it makes room without reflowing on the way.
 *
 *   held     the page lays out once, at its final width, and holds still;
 *            the workspace is a window whose edge moves with the panel's (a
 *            clip), so nothing in the page moves or rewraps while it plays
 *   clock    the panel's own width clock and curve (`snapAxisClock` on the
 *            profile it opens on), in and out, so the page's edge and the
 *            panel's land on the same frame
 *   turn     from where the edge is drawn now (its margin and its clip)
 *   at once  reduced or none: the room is there, or gone
 *   room     none where the page would keep less than 20rem beside the panel:
 *            it lies over the page
 */

import { snapAxisClock, type MotionLevel } from '@carbon-labs/v12-motion';
import {
  sidePanelDefaultExit,
  sidePanelProfile,
  type SidePanelProps,
} from '@carbon-labs/react-side-panel';

/** The narrowest page the shell leaves beside a pushing panel, rem (app-shell.scss, `$_page-min`). */
const PAGE_MIN_REM = 20;

export interface HeldPushParts {
  /** Main's column, which makes the room. */
  col: HTMLElement;
  /** The panel as the shell placed it; null once it has gone. */
  panel: HTMLElement | null;
}

export interface HeldPushOptions {
  open: boolean;
  props: Partial<SidePanelProps>;
  /** The panel's frame as the shell gave it. */
  frame: NonNullable<SidePanelProps['frame']>;
  level: MotionLevel;
  timeScale: number;
  /** Play the move (at `full`); false places the room at once. */
  animate: boolean;
}

export interface HeldPush {
  /** Makes the room, or gives it back. */
  set(parts: HeldPushParts, options: HeldPushOptions): void;
  /** Lets go of everything it put on the page. */
  clear(): void;
  /** Its edge is moving. */
  moving(): boolean;
}

/** A rounded clip on one side of the window. */
const clipSide = (right: boolean, px: number, radius: string) =>
  right
    ? `inset(0px ${px}px 0px 0px round ${radius})`
    : `inset(0px 0px 0px ${px}px round ${radius})`;

/** The window's live clip on that side, px (0 with none). */
function clipOf(win: HTMLElement, right: boolean): number {
  const m = /^inset\(([^)]*?)(?:\s+round[^)]*)?\)$/.exec(
    getComputedStyle(win).clipPath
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

/**
 * The room the page makes, as SidePanel's push takes it: the panel's width and
 * the gap the page keeps from it (`--cds-side-panel-push-gap`, a registered
 * length, so read in px). None where the page would keep less than 20rem of
 * what its column has with no room made (`full`, px).
 */
function roomOf(panel: HTMLElement, full: number): number {
  const gap =
    parseFloat(
      getComputedStyle(panel).getPropertyValue('--cds-side-panel-push-gap')
    ) || 0;
  const room = panel.offsetWidth + gap;
  const rem =
    parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  return full - room < PAGE_MIN_REM * rem ? 0 : room;
}

export function createHeldPush(): HeldPush {
  let anim: Animation | null = null;
  // The mat round the window, moving with its edge (`data-side-panel-mat`).
  let mat: Animation | null = null;
  // What it has its styles on.
  let held: {
    col: HTMLElement;
    win: HTMLElement;
    page: HTMLElement;
    prop: 'marginInlineEnd' | 'marginInlineStart';
  } | null = null;

  /** Its move canceled, the page unpinned and unclipped; the margin stays. */
  const unpin = () => {
    anim?.cancel();
    anim = null;
    mat?.cancel();
    mat = null;
    if (held) {
      held.win.style.clipPath = '';
      held.page.style.flex = '';
      held.page.style.inlineSize = '';
      held.page.style.marginInlineStart = '';
    }
  };

  return {
    set({ col, panel }, options) {
      const { open, props, frame, level, timeScale, animate } = options;
      const win = col.querySelector<HTMLElement>(
        ':scope > [data-side-panel-window]'
      );
      const page = win?.firstElementChild;
      // A panel already gone gives back the side the room was made on.
      const start = panel
        ? props.placement === 'start'
        : held?.prop === 'marginInlineStart';
      const prop = start ? 'marginInlineStart' : 'marginInlineEnd';
      if (!win || !(page instanceof HTMLElement)) {
        return;
      }
      const right = start === (getComputedStyle(col).direction === 'rtl');
      const margin = parseFloat(col.style[prop]) || 0;
      // Where the page's edge is drawn now: its margin and its window's clip.
      const live = margin + clipOf(win, right);
      unpin();
      held = { col, win, page, prop };
      const target =
        open && panel && frame !== 'floating'
          ? roomOf(panel, col.getBoundingClientRect().width + margin)
          : 0;
      const settle = () => {
        unpin();
        col.style[prop] = target ? `${target}px` : '';
      };
      if (
        !animate ||
        level !== 'full' ||
        !panel ||
        Math.abs(target - live) < 0.5
      ) {
        settle();
        return;
      }
      // The page's box the wider of the two for the move, the page laid out
      // once at its final width, the window's edge on the panel's clock.
      const box = Math.min(live, target);
      col.style[prop] = box ? `${box}px` : '';
      const natural = page.offsetWidth;
      page.style.flex = 'none';
      page.style.inlineSize = `${natural - (target - box)}px`;
      if (start) {
        page.style.marginInlineStart = `${target - box}px`;
      }
      const radius =
        getComputedStyle(win)[
          right ? 'borderTopRightRadius' : 'borderTopLeftRadius'
        ] || '0px';
      const clock = snapAxisClock(
        sidePanelProfile(
          frame,
          props.exit ?? sidePanelDefaultExit(frame),
          panel,
          frame === 'inset' || !!props.includeOverlay
        ),
        panel,
        { x: right ? panel.offsetWidth : 0, y: panel.offsetHeight / 2 },
        'x',
        open ? 'in' : 'out',
        { curve: 'surface' }
      );
      const timing: KeyframeAnimationOptions = {
        duration: clock.ms * timeScale,
        easing: clock.easing,
        fill: 'forwards',
      };
      anim = win.animate(
        [
          { clipPath: clipSide(right, live - box, radius) },
          { clipPath: clipSide(right, target - box, radius) },
        ],
        timing
      );
      // The window's corners on the page are the mat's (the clip's own are out of sight).
      let moving: Animation | null = null;
      if (col.hasAttribute('data-side-panel-mat')) {
        const end = right ? 'marginRight' : 'marginLeft';
        moving = col.animate(
          [{ [end]: `${live - box}px` }, { [end]: `${target - box}px` }],
          { ...timing, pseudoElement: '::before' }
        );
      }
      mat = moving;
      // The clip canceled from outside (a class edge): the mat goes with it.
      void anim.finished.then(settle, () => moving?.cancel());
    },
    clear() {
      unpin();
      if (held) {
        held.col.style[held.prop] = '';
        held = null;
      }
    },
    moving: () => anim != null,
  };
}
