/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useLayoutEffect, useRef, useState } from 'react';
import {
  MULTI_BODY_CAP,
  SNAP_FRAME,
  createStillness,
  durationStepForDistance,
  motionTokens,
  placeOnAnchor,
  snapAnimations,
  snapClocks,
  snapFades,
  snapProfileFor,
  snapProfileOn,
  stepDown,
  usePrefersReducedMotion,
  useSnapSurface,
  type DurationToken,
  type MotionLevel,
  type StillnessMember,
} from '@carbon-labs/v12-motion';
import { linePipRadius } from '@carbon-labs/v12-motion/charts';
import {
  inverseTheme,
  themeZoneAt,
  writeZone,
} from '@carbon-labs/react-theme-zone';
import { cx, onThemeChange } from '@carbon-labs/react-util';
import { CHART_DESIGN } from '../design';
import { LINE_WIDTH } from '../lines';
import { chartCurve, chartMotionLevel, resolveChartMotion } from '../motion';
import type { ChartHover, ChartHoverTarget } from './hover';
import '@carbon-labs/react-selection-kit/scss/selection-kit.scss';
import './hover.scss';

/* ============================================================================
 * ChartHoverLayer: what a plot's hover draws over the marks. ChartHoverBand:
 * the wash it draws behind them. Both read `useChartHover`.
 *
 *   rule      a 1px hairline down the plot at the reading's time, one per
 *             multiple, on the ground's line step
 *   pip       a disc in the series color on each reading, cut out of the
 *             card by a ring of the ground; hollow when projected. By
 *             default it jumps to the next reading; `pips` brings motion
 *             back (below)
 *   band      a wash behind a slot or a cell, on the ground's quiet step: it
 *             fades in where it first lands, jumps between marks, and fades
 *             out a step faster
 *   tooltip   the lane Tooltip's surface (`.sel__tip`, in the theme opposite
 *             the card's), on the chart tooltip's snap: the first tooltip of
 *             a run snaps in from the reading; while the run is warm (one
 *             is up, or one left within the stillness window) the next
 *             appears in place with its text changed, box and text in one
 *             frame; the last snaps out with its text held until it has
 *             gone, so the box closes full and not as an empty pill; the
 *             rules and pips stay where they are and fade out with it, on
 *             the box's own exit (below)
 *   glide     opt-in (`glide`, off by default): while the run is warm the
 *             tooltip's box moves and resizes to the next reading, its text
 *             changes in the first frame and holds still in the moving box
 *             (never blank, half-swapped or reflowed: the box is never
 *             smaller than the text it holds, so it grows at once and shrinks
 *             on the clock), and the slid pips and rules travel with it, all
 *             on one clock per move: the step for the distance the box has
 *             left (`durationStepForDistance`, held to `MULTI_BODY_CAP`) on
 *             the hover's slide curve. A reading that comes while the box is
 *             moving starts from where it is, takes the step of what is left,
 *             and, as a body already in motion does not ease in from rest, the
 *             entrance's decelerating curve. The first tooltip and the last
 *             still snap in and out, and the exit keeps its text. Reduced and
 *             none: the box lands at once, the text and all. The glide is the
 *             same for every way onto a reading (pointer, keyboard cursor, a
 *             tap's pin, forced colors). A plot that draws and moves a mark
 *             itself, such as a column's band, reads the glide's clock (`clock`)
 *             and moves on it too; at reduced and none that mark lands at once
 *             with the box
 *   exit      the last tooltip's rules and pips (a plot whose pips are
 *             `still`; the `pop` and `slide` pips have their own exit, below;
 *             the rules `ChartHoverRules` lays under the marks fade the same
 *             way) hold their places and fade out with the box on its exit
 *             clock: the same time, the same hold and the same fade as the
 *             box's own opacity, read from the box's snap profile. A reading
 *             that comes back while they fade takes them, and the box, up
 *             again from the opacity they have, on the box's fade (no jump to
 *             full); a second exit starts from it. Between readings nothing
 *             changes: they jump, in place. Reduced: a fade in place on the
 *             reduced clock; none: they go at once. A change of props while
 *             they fade does not cut the fade short, and unmounting puts it
 *             away
 *   pips      `still` (default): the pip appears and jumps; it fades out with
 *             the box on the last exit (above). `pop`: it scales and fades in from its reading when a
 *             run opens (`fast-02`) and out a step faster; between readings it
 *             jumps. `slide`: `pop`, and between readings it slides on the
 *             glide's clock, with no pop while warm. Reduced: a fade on the
 *             reduced clock; none: at once
 *   place     above the reading, below when there is no room; fixed in the
 *             viewport (the top layer where there is one), so the card's
 *             edges don't cut it
 *   direction the plot stays left to right; the tooltip's text follows the
 *             page round the plot
 *   reduced   at the reduced level and `none`, the box appears and goes in one
 *             frame; the rules and pips appear with it, and fade out in place
 *             at reduced
 *   forced    the rule and the band in CanvasText, the pip in Highlight, the
 *             tooltip edged in CanvasText (hover.scss)
 * ========================================================================== */

/** One chart tooltip on screen at a time, page-wide: the run's warmth. */
const TOOLTIPS = createStillness();

/** A pip's radius: the family's line pip. */
const PIP_RADIUS = linePipRadius(LINE_WIDTH);

/** The least a pip is drawn at, px: below it the series color is not seen. */
const PIP_LEAST = 4;

/**
 * The diameter of a pip on a mark that is only `extent` px long where the pip
 * sits (a thin pill): the family's pip (8px) where the mark has room, about
 * half the mark where it has not, and never under 4px. The one place the
 * family's size is read from, so a mark's pip and the layer's agree.
 *
 * @param extent The mark's length along the value axis, px.
 * @returns The pip's diameter, px.
 */
export function fitPip(extent: number): number {
  return Math.max(PIP_LEAST, Math.min(2 * PIP_RADIUS, extent / 2));
}

/** How a plot's pips move: not at all, popping in and out, or sliding between readings too. */
export type ChartPipMotion = 'still' | 'pop' | 'slide';

/** The animations' ids: the box's glide, the text's swap and a pip's move, so each can be found and stopped. */
const GLIDE_ID = 'chart-hover-glide';
const SWAP_ID = 'chart-hover-swap';
const RULE_ID = 'chart-hover-rule';
const PIP_ID = 'chart-hover-pip';
/** The last exit's fade of a rule or a pip, and the climb back when a reading returns mid-fade. */
const EXIT_ID = 'chart-hover-exit';
const RETURN_ID = 'chart-hover-return';

/** A pip pops in over this step and out a step faster; it starts this share of its size. */
const PIP_IN = 'fast-02';
const PIP_FROM = 0.4;

/** The glide's curve: the hover's slide. */
const glideCurve = () => chartCurve(CHART_DESIGN.hover.slideEasing).css;

/**
 * The curve of a glide that turns a box already in motion: it does not ease
 * in from rest, it carries on and slows to the new reading (the entrance's
 * curve), so a run of readings is followed and not trailed.
 */
const carryCurve = () =>
  chartCurve({ name: 'entrance', mode: 'productive' }).css;

/**
 * A move that turns one already in hand starts a frame in. An animation shows
 * its first frame at its start, so a reading that came every frame, each
 * turning the move before, would start every move at its first frame and the
 * box would not leave its place until the pointer stopped. Starting a frame
 * in, each turn is a frame further on.
 */
const CARRY_LEAD: DurationToken = 'frame';

/**
 * How the text changes in a glide: `now` in the first frame, in place (the
 * box moves, the text holds still in it, whole); `cross` fades the leaving
 * text out as the next fades in, over the glide's clock.
 */
type SwapMode = 'now' | 'cross';
const SWAP_MODE: SwapMode = 'now';

/**
 * The glide's clock for a move: the step for the distance the box has left,
 * held to the cap a body of several parts takes.
 *
 * @param distance The distance left, px.
 * @returns The time, ms.
 */
export function glideMs(distance: number): number {
  return Math.min(
    motionTokens.duration[durationStepForDistance(distance)],
    motionTokens.duration[MULTI_BODY_CAP]
  );
}

/**
 * The clock of the glide a layer just began, for what the plot draws that
 * goes with the box (a column's band): the same time, the same curve and the
 * same lead-in, so the box and what moves with it arrive together. The layer
 * clears it each time its reading changes and writes it only when it glides,
 * so a plot that finds it empty puts its mark where it goes without travel.
 */
export interface ChartGlideClock {
  /** The glide's time, ms. */
  ms: number;
  /** Its curve, as CSS. */
  easing: string;
  /** How far in the move starts, ms: a move that turns one in hand starts a frame in. */
  lead: number;
}

/** The box's exit clock, ms: the whole exit, and the fade at its end. */
export interface ExitClock {
  ms: number;
  fade: number;
}

/** The animations a layer has running, so that unmounting can put them away. */
type Live = Set<Animation>;

/**
 * Keeps an animation in a layer's set while it runs.
 *
 * @param a The animation.
 * @param live The layer's set.
 * @returns The animation.
 */
function keep(a: Animation, live: Live): Animation {
  live.add(a);
  const gone = () => {
    live.delete(a);
  };
  a.finished.then(gone, gone);
  return a;
}

/**
 * Fades elements out, from the opacity each has: on the box's own curve at
 * the full level (it holds its opacity, then falls linearly over the box's
 * fade, the same frames), on the reduced clock at reduced.
 *
 * @param nodes The elements.
 * @param l The motion level (not `none`).
 * @param clock The box's exit clock (used at full).
 * @param live The layer's running animations.
 * @returns The animations, one per element.
 */
function fadeNodes(
  nodes: HTMLElement[],
  l: MotionLevel,
  clock: ExitClock,
  live: Live
): Animation[] {
  const reducedFade = resolveChartMotion('reduced').fade;
  return nodes.map((node) => {
    const o0 = opacityOf(node);
    animationsOf(node, EXIT_ID).forEach((a) => a.cancel());
    animationsOf(node, RETURN_ID).forEach((a) => a.cancel());
    if (l !== 'full') {
      return keep(
        node.animate([{ opacity: o0 }, { opacity: 0 }], {
          id: EXIT_ID,
          duration: reducedFade.durationMs,
          easing: reducedFade.css,
          fill: 'forwards',
        }),
        live
      );
    }
    const tail = clock.fade * o0;
    const hold = clock.ms > 0 ? 1 - tail / clock.ms : 0;
    return keep(
      node.animate(
        hold > 0
          ? [
              { opacity: o0, offset: 0 },
              { opacity: o0, offset: hold },
              { opacity: 0, offset: 1 },
            ]
          : [{ opacity: o0 }, { opacity: 0 }],
        {
          id: EXIT_ID,
          duration: clock.ms,
          easing: 'linear',
          fill: 'forwards',
        }
      ),
      live
    );
  });
}

/**
 * Takes an element back up to full from the opacity it has, on the box's fade
 * at the full level and the reduced fade at reduced: a reading that returns
 * while the last one fades out, with no flash to full.
 *
 * @param node The element.
 * @param from Its opacity now.
 * @param l The motion level (not `none`).
 * @param clock The box's exit clock (used at full).
 * @param live The layer's running animations.
 */
function climbNode(
  node: HTMLElement,
  from: number,
  l: MotionLevel,
  clock: ExitClock,
  live: Live
): void {
  if (from >= 1 || l === 'none' || typeof node.animate !== 'function') {
    return;
  }
  const reducedFade = resolveChartMotion('reduced').fade;
  keep(
    node.animate([{ opacity: from }, { opacity: 1 }], {
      id: RETURN_ID,
      duration: l === 'full' ? clock.fade : reducedFade.durationMs,
      easing: l === 'full' ? 'linear' : reducedFade.css,
    }),
    live
  );
}

/**
 * The clock the box's own exit takes: its length, and how much of the end of
 * it the opacity falls over (the box holds its opacity, then fades; the
 * snap's rule, from its profile).
 *
 * @param el The tooltip (none: the profile's own clock, which a layer that
 *   has no box, the rules under the marks, reads).
 * @param origin Where the box opened from.
 * @returns The clock, ms: the whole exit, and the fade at its end.
 */
export function boxExitClock(
  el: HTMLElement | null,
  origin: { x: number; y: number } | null
): ExitClock {
  const profile = snapProfileFor('chartTooltip');
  const at = origin ?? undefined;
  const ms = snapClocks(snapProfileOn(profile, el, at), 'out').ms;
  const token = snapFades(profile, el, at).out;
  return { ms, fade: Math.min(ms, token ? motionTokens.duration[token] : ms) };
}

/**
 * An element's opacity now, 0 to 1 (1 where it can't be read).
 *
 * @param el The element.
 * @returns The opacity.
 */
function opacityOf(el: Element): number {
  const v = parseFloat(getComputedStyle(el).opacity);
  return Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 1;
}

/** A box in the viewport, px. */
interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * The animations on an element and what is in it with an id.
 *
 * @param el The element.
 * @param id The id.
 * @returns The animations.
 */
function animationsOf(el: Element, id: string): Animation[] {
  return typeof el.getAnimations === 'function'
    ? el.getAnimations({ subtree: true }).filter((a) => a.id === id)
    : [];
}

/**
 * A pip's current shift from where it is laid, px: what an animation of its
 * `translate` is at.
 *
 * @param el The pip.
 * @returns The shift.
 */
function shiftOf(el: Element): { x: number; y: number } {
  const [x = 0, y = 0] = (getComputedStyle(el).translate || '')
    .split(' ')
    .map((v) => parseFloat(v) || 0);
  return { x, y };
}

/**
 * The page's direction round a plot: past every box held left to right
 * for the plot itself.
 *
 * @param el An element in the plot.
 * @returns The direction.
 */
export function pageDirection(el: Element | null): 'ltr' | 'rtl' {
  let node: Element | null = el;
  while (node) {
    const forced = node.closest('[dir="ltr"]');
    if (!forced) {
      break;
    }
    node = forced.parentElement;
  }
  const from =
    node ?? (typeof document === 'undefined' ? null : document.documentElement);
  if (!from) {
    return 'ltr';
  }
  const set = from.closest('[dir]')?.getAttribute('dir');
  if (set === 'rtl' || set === 'ltr') {
    return set;
  }
  return getComputedStyle(from).direction === 'rtl' ? 'rtl' : 'ltr';
}

/**
 * The motion level at an element, with the system's setting.
 *
 * @param el The element.
 * @param reduced Whether the system asks for reduced motion.
 * @returns The level.
 */
function levelAt(el: Element | null, reduced: boolean): MotionLevel {
  return chartMotionLevel(el, reduced);
}

/**
 * Shows or hides a fixed tooltip, in the top layer where there is one.
 *
 * @param el The tooltip.
 * @param on Whether it shows.
 */
function setVisible(el: HTMLElement, on: boolean): void {
  el.hidden = !on;
  if (typeof el.showPopover !== 'function' || !el.isConnected) {
    return;
  }
  let open = false;
  try {
    open = el.matches(':popover-open');
  } catch {
    // A browser that can't match the state: ask the popover anyway.
    open = !on;
  }
  try {
    if (on && !open) {
      el.showPopover();
    } else if (!on && open) {
      el.hidePopover();
    }
  } catch {
    // Already in the state asked for.
  }
}

/**
 * A point in the plot's px, in the viewport: through any scale on the
 * plot or round it (a card zooming in, a panel scaled as it opens).
 *
 * @param box The plot's element.
 * @param x The point's x in the plot, px.
 * @param y Its y.
 * @returns The point in the viewport.
 */
function onScreen(
  box: HTMLElement,
  x: number,
  y: number
): { x: number; y: number } {
  const r = box.getBoundingClientRect();
  const sx = box.offsetWidth > 0 ? r.width / box.offsetWidth : 1;
  const sy = box.offsetHeight > 0 ? r.height / box.offsetHeight : 1;
  return { x: r.left + x * sx, y: r.top + y * sy };
}

export interface ChartHoverLayerProps {
  /** The plot's hover. */
  hover: ChartHover;
  className?: string;
  /**
   * Draws the rules here, over the marks (default). A plot that draws them
   * under its marks sets it off and lays `ChartHoverRules` there.
   */
  rules?: boolean;
  /**
   * Glide: while a run is warm, the tooltip's box moves and resizes to the
   * next reading and its text swaps, on one clock, in place of appearing
   * there. Off by default.
   */
  glide?: boolean;
  /** How the pips move (`still` by default; see the file's notes). */
  pips?: ChartPipMotion;
  /**
   * Where the layer writes the clock of each glide, for a mark the plot
   * draws and moves itself (a column's band); read it in the same commit,
   * after the layer's own effect.
   */
  clock?: { current: ChartGlideClock | null };
}

/** The rules, pips and tooltip of a plot's hover: lay it over the plot. */
export function ChartHoverLayer({
  hover,
  className,
  rules: drawRules = true,
  glide = false,
  pips: pipMode = 'still',
  clock,
}: ChartHoverLayerProps) {
  const { target, plot } = hover;
  const tip = useRef<HTMLSpanElement>(null);
  const textEl = useRef<HTMLSpanElement>(null);
  const ghostEl = useRef<HTMLSpanElement>(null);
  const pipEls = useRef<(HTMLSpanElement | null)[]>([]);
  const ruleEls = useRef<(HTMLSpanElement | null)[]>([]);
  // The last reading, whose rules and pips stay drawn (where they were) while
  // they fade out with the box; cleared once they have gone.
  const linger = useRef<ChartHoverTarget | null>(null);
  // Which exit's fade is the live one: a reading that returns ends it.
  const exitSeq = useRef(0);
  // Whether a fade is running now, and the animations the layer has running
  // (put away at unmount), and whether it is mounted (no state set after).
  const fadeLive = useRef(false);
  const live = useRef<Live>(new Set());
  const mounted = useRef(true);
  const [, redraw] = useState(0);
  const reduced = usePrefersReducedMotion();
  const level = useRef<MotionLevel>('full');
  // The last target, whose text the box keeps while it closes: the surface
  // clears it once it has hidden.
  const held = useRef<ChartHoverTarget | null>(null);
  // The target the text came from before this one: the text that leaves in a glide.
  const left = useRef<ChartHoverTarget | null>(null);
  // The target committed last, so the next change knows what it leaves.
  const shown = useRef<ChartHoverTarget | null>(null);
  // Where the box last settled (viewport px), and where each pip was laid (plot px).
  const settled = useRef<Box | null>(null);
  const laid = useRef<{ x: number; y: number }[]>([]);
  // Where each rule was laid (px in the plot), for the rules that travel.
  const ruleLaid = useRef<number[]>([]);
  /** The rules the plot draws under its marks (`ChartHoverRules`), which travel with this layer's glide. */
  const underRules = () =>
    plot.current
      ? [
          ...plot.current.querySelectorAll<HTMLElement>(
            '.cds-chart-hover--under .cds-chart-hover__rule'
          ),
        ]
      : [];
  const surface = useSnapSurface(tip, {
    profile: () => snapProfileFor('chartTooltip'),
    show: (el) => setVisible(el, true),
    hide: (el) => {
      setVisible(el, false);
      TOOLTIPS.gone(member.current);
      held.current = null;
      shown.current = null;
    },
  });
  // The tooltip in the theme opposite the card's, as the lane Tooltip's is
  // (the toggletip's fill), following a theme change round it; the card's
  // own to match. The rule is the selection kit's `applyTipTheme`, written
  // here so the plot's entry doesn't load the whole kit for three lines.
  const inverse = CHART_DESIGN.tooltip.contrast === 'inverse';
  useLayoutEffect(() => {
    const el = tip.current;
    if (!inverse || !el) {
      return;
    }
    const apply = () =>
      writeZone(el, inverseTheme(themeZoneAt(el.parentElement)));
    apply();
    return onThemeChange(el, apply);
  }, [inverse]);

  // The run's member: another chart's tooltip coming up puts this one away.
  const member = useRef<StillnessMember>({ warms: () => true, kill() {} });
  member.current.kill = () => {
    up.current = null;
    surface.set(false);
  };

  // A manual popover, so it rises to the top layer: a transformed, filtered
  // or contained ancestor (a side panel, a tearsheet) can't misplace or clip
  // it. Where there is no top layer it stays fixed in the viewport.
  useLayoutEffect(() => {
    const el = tip.current;
    if (el && typeof el.showPopover === 'function') {
      el.setAttribute('popover', 'manual');
    }
  }, []);

  // What the tooltip was showing, how it is placed, and which way it reads.
  const up = useRef<string | null>(null);
  const placed = useRef<((node: HTMLElement) => void) | null>(null);
  const [dir, setDir] = useState<'ltr' | 'rtl'>('ltr');
  const key = target?.id ?? null;
  const anchorX = target?.anchor.x;
  const anchorY = target?.anchor.y;

  /** The pips' elements now drawn. */
  const livePips = () =>
    pipEls.current.filter((el): el is HTMLSpanElement => !!el);

  /** Lets the pips be seen again after a close hid them, and stops what is on them. */
  const showPips = () => {
    for (const el of livePips()) {
      animationsOf(el, PIP_ID).forEach((a) => a.cancel());
      el.style.visibility = '';
    }
  };

  /** The rules and pips that fade with the last exit: the rules, and the pips where they are still. */
  const fading = () => [
    ...ruleEls.current.filter((el): el is HTMLSpanElement => !!el),
    ...(pipMode === 'still' ? livePips() : []),
  ];

  /** Draws the rules and pips no more, once they have gone. */
  const clearLinger = () => {
    if (!mounted.current || linger.current === null) {
      return;
    }
    linger.current = null;
    redraw((n) => n + 1);
  };

  /**
   * The last exit: the rules and pips fade out where they are, on the box's
   * exit clock (its hold and its fade, the same frames), on the reduced clock
   * at reduced, and not at all at none, where they go at once.
   *
   * @param el The tooltip.
   */
  const fadeAway = (el: HTMLElement) => {
    const seq = ++exitSeq.current;
    const l = level.current;
    const nodes = fading().filter((n) => typeof n.animate === 'function');
    if (l === 'none' || !nodes.length) {
      fadeLive.current = false;
      clearLinger();
      return;
    }
    fadeLive.current = true;
    const runs = fadeNodes(
      nodes,
      l,
      boxExitClock(el, surface.origin()),
      live.current
    );
    const done = () => {
      if (seq !== exitSeq.current) {
        return;
      }
      fadeLive.current = false;
      if (up.current === null) {
        clearLinger();
      }
    };
    Promise.all(runs.map((a) => a.finished)).then(done, done);
  };

  /**
   * A reading comes back while the rules and pips fade: they climb from the
   * opacity they have, with no flash to full.
   *
   * @param el The tooltip.
   */
  const bringBack = (el: HTMLElement) => {
    exitSeq.current++;
    fadeLive.current = false;
    const l = level.current;
    for (const node of fading()) {
      const going = animationsOf(node, EXIT_ID);
      if (!going.length) {
        continue;
      }
      const o = opacityOf(node);
      going.forEach((a) => a.cancel());
      climbNode(node, o, l, boxExitClock(el, surface.origin()), live.current);
    }
    // Pips that pop out on their own exit (`pop`, `slide`) climb from the
    // opacity they have too; `showPips` then puts the pop away. Only a pop
    // still running is a mid-exit: one that has finished leaves its fill
    // (opacity 0) on the pip, and a reading that returns then appears as it
    // always did.
    if (pipMode !== 'still') {
      for (const node of livePips()) {
        if (
          animationsOf(node, PIP_ID).some(
            (a) => a.playState !== 'finished' && a.playState !== 'idle'
          )
        ) {
          climbNode(
            node,
            opacityOf(node),
            l,
            boxExitClock(el, surface.origin()),
            live.current
          );
        }
      }
    }
  };

  /**
   * The glide: the box from where it is (a move in hand included) to where it
   * is laid, the slid pips and rules, and the text, on one clock.
   *
   * @param el The tooltip.
   * @param from Where the box was, and its size.
   * @param next The target's pips and the rules' places.
   * @param carry A move was in hand: the box is turned from where it is.
   */
  const glideTo = (
    el: HTMLElement,
    from: Box,
    next: { pips: readonly { x: number; y: number }[]; rules: number[] },
    carry: boolean
  ) => {
    const text = textEl.current;
    const ghost = ghostEl.current;
    const l = level.current;
    // The text that leaves fades out as the next fades in (`cross`); in `now`
    // it has changed in the commit and nothing is animated.
    const swap = (ms: number) => {
      if (!text) {
        return;
      }
      animationsOf(text, SWAP_ID).forEach((a) => a.cancel());
      if (ghost) {
        animationsOf(ghost, SWAP_ID).forEach((a) => a.cancel());
      }
      if (
        SWAP_MODE !== 'cross' ||
        !ghost ||
        ms <= 0 ||
        typeof text.animate !== 'function'
      ) {
        return;
      }
      const easing = glideCurve();
      const shown = parseFloat(getComputedStyle(text).opacity);
      const starts = Number.isFinite(shown) ? shown : 1;
      ghost.animate([{ opacity: starts }, { opacity: 0 }], {
        id: SWAP_ID,
        duration: ms,
        easing,
      });
      text.animate([{ opacity: 0 }, { opacity: 1 }], {
        id: SWAP_ID,
        duration: ms,
        easing,
        fill: 'backwards',
      });
    };
    if (l === 'none') {
      return;
    }
    if (l === 'reduced') {
      // No travel: the box is where it goes and the text is the next's.
      swap(resolveChartMotion('reduced').fade.durationMs);
      return;
    }
    /** Starts a turned move a frame in. */
    const lead = (a: Animation) => {
      if (carry) {
        a.currentTime = motionTokens.duration[CARRY_LEAD];
      }
    };
    const to = el.getBoundingClientRect();
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    const ms = glideMs(Math.hypot(dx, dy));
    // A box already in motion carries on and slows; one from rest eases in.
    const easing = carry ? carryCurve() : glideCurve();
    if (clock) {
      clock.current = {
        ms,
        easing,
        lead: carry ? motionTokens.duration[CARRY_LEAD] : 0,
      };
    }
    // The box is never smaller than the text it holds: it grows at once to
    // the larger of the two and shrinks to the new one on the clock.
    const wide = Math.max(from.w, el.offsetWidth);
    const high = Math.max(from.h, el.offsetHeight);
    const grew =
      Math.abs(wide - el.offsetWidth) > 0.5 ||
      Math.abs(high - el.offsetHeight) > 0.5;
    if (typeof el.animate === 'function' && (dx || dy || grew)) {
      el.dataset.gliding = '';
      const box = el.animate(
        {
          translate: [`${dx}px ${dy}px`, '0px 0px'],
          width: [`${wide}px`, `${el.offsetWidth}px`],
          height: [`${high}px`, `${el.offsetHeight}px`],
        },
        { id: GLIDE_ID, duration: ms, easing }
      );
      lead(box);
      // The box is clipped to itself while it moves, so no text shows outside it.
      const done = () => {
        if (!animationsOf(el, GLIDE_ID).length) {
          delete el.dataset.gliding;
        }
      };
      box.finished.then(done, done);
    }
    swap(ms);
    /** Slides an element from where it was laid to where it is, on the box's clock. */
    const slide = (
      node: HTMLElement,
      id: string,
      a: { x: number; y: number },
      b: { x: number; y: number }
    ) => {
      const now = shiftOf(node);
      const sx = a.x - b.x + now.x;
      const sy = a.y - b.y + now.y;
      animationsOf(node, id).forEach((m) => m.cancel());
      if (Math.abs(sx) > 0.25 || Math.abs(sy) > 0.25) {
        lead(
          node.animate(
            { translate: [`${sx}px ${sy}px`, '0px 0px'] },
            { id, duration: ms, easing }
          )
        );
      }
    };
    if (pipMode === 'slide') {
      const was = laid.current;
      livePips().forEach((pip, i) => {
        const a = was[i];
        const b = next.pips[i];
        if (a && b && typeof pip.animate === 'function') {
          slide(pip, PIP_ID, a, b);
        }
      });
    }
    // The rules are the reading's: they travel with its pips and its box.
    const wasRules = ruleLaid.current;
    for (const nodes of [ruleEls.current, underRules()]) {
      nodes.forEach((rule, i) => {
        const a = wasRules[i];
        const b = next.rules[i];
        if (
          rule &&
          a != null &&
          b != null &&
          typeof rule.animate === 'function'
        ) {
          slide(rule, RULE_ID, { x: a, y: 0 }, { x: b, y: 0 });
        }
      });
    }
  };

  /**
   * The pips come in as a run opens: scale and fade in from the reading, a
   * fade at the reduced level, at once at none.
   */
  const popIn = () => {
    const l = level.current;
    if (pipMode === 'still' || l === 'none') {
      return;
    }
    for (const el of livePips()) {
      if (typeof el.animate !== 'function') {
        continue;
      }
      if (l === 'reduced') {
        el.animate([{ opacity: 0 }, { opacity: 1 }], {
          id: PIP_ID,
          duration: resolveChartMotion('reduced').fade.durationMs,
          easing: resolveChartMotion('reduced').fade.css,
        });
      } else {
        el.animate(
          [
            { scale: String(PIP_FROM), opacity: 0 },
            { scale: '1', opacity: 1 },
          ],
          {
            id: PIP_ID,
            duration: motionTokens.duration[PIP_IN],
            easing: chartCurve({ name: 'entrance', mode: 'productive' }).css,
          }
        );
      }
    }
  };

  /** The pips go as the run closes: out a step faster than they came in, and hidden once gone. */
  const popOut = () => {
    const l = level.current;
    if (pipMode === 'still') {
      return;
    }
    for (const el of livePips()) {
      animationsOf(el, PIP_ID).forEach((a) => a.cancel());
      if (l === 'none' || typeof el.animate !== 'function') {
        el.style.visibility = 'hidden';
        continue;
      }
      const full = l === 'full';
      const gone = el.animate(
        full
          ? [
              { scale: '1', opacity: 1 },
              { scale: String(PIP_FROM), opacity: 0 },
            ]
          : [{ opacity: 1 }, { opacity: 0 }],
        {
          id: PIP_ID,
          duration: full
            ? motionTokens.duration[stepDown(PIP_IN)]
            : resolveChartMotion('reduced').fade.durationMs,
          easing: full
            ? chartCurve({ name: 'exit', mode: 'productive' }).css
            : resolveChartMotion('reduced').fade.css,
          fill: 'forwards',
        }
      );
      const hide = () => {
        if (up.current === null) {
          el.style.visibility = 'hidden';
        }
      };
      gone.finished.then(hide, () => {});
    }
  };

  useLayoutEffect(() => {
    const el = tip.current;
    const box = plot.current;
    if (clock) {
      clock.current = null;
    }
    if (!el) {
      return;
    }
    if (key === null || anchorX == null || anchorY == null || !box) {
      if (up.current === null) {
        // Closed already: a fade in hand runs on (a change to `reduced`,
        // `glide`, `pips`, the plot or the surface does not cut it short).
        if (!fadeLive.current) {
          clearLinger();
        }
        return;
      }
      up.current = null;
      animationsOf(el, GLIDE_ID).forEach((a) => a.cancel());
      for (const rule of [...ruleEls.current, ...underRules()]) {
        if (rule) {
          animationsOf(rule, RULE_ID).forEach((a) => a.cancel());
        }
      }
      // The text that is held is whole while the box closes: a swap that was
      // part way through is put away, not left faded or blank.
      animationsOf(el, SWAP_ID).forEach((a) => a.cancel());
      animationsOf(el, RETURN_ID).forEach((a) => a.cancel());
      delete el.dataset.gliding;
      TOOLTIPS.leave(member.current);
      popOut();
      fadeAway(el);
      if (level.current === 'full') {
        void surface.close();
      } else {
        surface.set(false);
      }
      return;
    }
    const place = (node: HTMLElement) => {
      const { x, y } = onScreen(box, anchorX, anchorY);
      const at = new DOMRect(
        x - PIP_RADIUS,
        y - PIP_RADIUS,
        2 * PIP_RADIUS,
        2 * PIP_RADIUS
      );
      const p = placeOnAnchor(
        at,
        { w: node.offsetWidth, h: node.offsetHeight },
        'top'
      );
      node.style.left = `${p.left}px`;
      node.style.top = `${p.top}px`;
    };
    placed.current = place;
    // Where the box is, if it is mid-move, and where it last settled if not:
    // read before anything is changed.
    const moving = animationsOf(el, GLIDE_ID).length > 0;
    const rect = el.getBoundingClientRect();
    const was = up.current;
    up.current = key;
    const next = target?.pips ?? [];
    const nextRules = (target?.rules ?? []).map((r) => Math.round(r.x - 0.5));
    /**
     * Notes where the box is laid and how big it is at rest. A glide's
     * animation holds the box at its first frame's size (the larger of the
     * two) until it ends, so a size read after `glideTo` is not the resting
     * one: the glide's caller passes the size it read before animating.
     */
    const remember = (size?: { w: number; h: number }) => {
      laid.current = next.map((p) => ({ x: p.x, y: p.y }));
      ruleLaid.current = nextRules;
      settled.current = {
        x: parseFloat(el.style.left) || 0,
        y: parseFloat(el.style.top) || 0,
        w: size?.w ?? el.offsetWidth,
        h: size?.h ?? el.offsetHeight,
      };
    };
    if (was !== null) {
      // The run goes on: the tooltip moves with its text changed, in place.
      if (snapAnimations(el).length) {
        surface.set(true);
      }
      if (!glide) {
        place(el);
        remember();
        return;
      }
      const old = settled.current;
      const from: Box | null = moving
        ? { x: rect.x, y: rect.y, w: rect.width, h: rect.height }
        : old;
      animationsOf(el, GLIDE_ID).forEach((a) => a.cancel());
      place(el);
      // The resting size, read before the glide animates the box's size.
      const resting = { w: el.offsetWidth, h: el.offsetHeight };
      if (from) {
        glideTo(el, from, { pips: next, rules: nextRules }, moving);
      }
      remember(resting);
      return;
    }
    level.current = levelAt(box, reduced);
    setDir(pageDirection(box));
    bringBack(el);
    showPips();
    const still = TOOLTIPS.warm(member.current);
    TOOLTIPS.claim(member.current);
    // A box that is closing has the opacity it has: it climbs from there on
    // the same clock as the rules and pips, not a jump to full.
    const boxFrom =
      level.current === 'full' && surface.leaving() ? opacityOf(el) : 1;
    if (still || level.current !== 'full') {
      surface.set(true);
      climbNode(
        el,
        boxFrom,
        level.current,
        boxExitClock(el, surface.origin()),
        live.current
      );
      place(el);
      remember();
      if (!still) {
        popIn();
      }
      return;
    }
    surface.open({ cause: onScreen(box, anchorX, anchorY), place });
    remember();
    popIn();
    // The target's pips and the text are read through the target itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, anchorX, anchorY, plot, reduced, surface, glide, pipMode]);

  // While it shows, a scroll or a resize places it again at its reading.
  const showing = key !== null;
  useLayoutEffect(() => {
    if (!showing || typeof window === 'undefined') {
      return;
    }
    const again = () => {
      const el = tip.current;
      if (el && placed.current && !el.hidden) {
        placed.current(el);
        // The next glide starts from where the box is now, not from where
        // it was laid before the page moved under it. The laid position is
        // always current (the glide animates a translate, not left and top);
        // the size is read only at rest, because a running glide animates it.
        const running = animationsOf(el, GLIDE_ID).length > 0;
        const was = settled.current;
        settled.current = {
          x: parseFloat(el.style.left) || 0,
          y: parseFloat(el.style.top) || 0,
          w: running && was ? was.w : el.offsetWidth,
          h: running && was ? was.h : el.offsetHeight,
        };
      }
    };
    window.addEventListener('scroll', again, { capture: true, passive: true });
    window.addEventListener('resize', again);
    return () => {
      window.removeEventListener('scroll', again, { capture: true });
      window.removeEventListener('resize', again);
    };
  }, [showing]);

  // What this commit shows: the next change leaves it.
  useLayoutEffect(() => {
    if (!target) {
      return;
    }
    if (glide && shown.current && shown.current.id !== target.id) {
      left.current = shown.current;
    }
    shown.current = target;
  });

  // Unmounting: nothing stays claimed, nothing keeps running, and nothing
  // sets state after.
  useLayoutEffect(() => {
    const self = member.current;
    const running = live.current;
    mounted.current = true;
    return () => {
      mounted.current = false;
      exitSeq.current++;
      running.forEach((a) => a.cancel());
      running.clear();
      TOOLTIPS.gone(self);
    };
  }, []);

  if (target) {
    held.current = target;
    linger.current = target;
  }
  // The reading the text in the box came from, shown as the leaving text: the
  // one committed before this render's, kept until the next change. Written
  // in the layout effect below, not in render.
  const leaving =
    glide && target && shown.current && shown.current.id !== target.id
      ? shown.current
      : left.current;
  const content = target ?? held.current;
  // The last reading's rules and pips stay drawn, where they were, while they fade out.
  const drawn = target ?? linger.current;
  const rules = drawRules ? (drawn?.rules ?? []) : [];
  // Where pips move, they stay drawn while they go out.
  const pips = (pipMode === 'still' ? drawn : content)?.pips ?? [];
  return (
    // Hidden from assistive technology: the keyboard cursor names each
    // position itself, so the tooltip would only say it twice.
    <div className={cx('cds-chart-hover', className)} aria-hidden="true">
      {rules.map((r, i) => (
        <span
          key={`rule:${i}`}
          ref={(node) => {
            ruleEls.current[i] = node;
          }}
          className="cds-chart-hover__rule"
          style={{
            left: Math.round(r.x - 0.5),
            top: r.top,
            height: Math.max(0, r.bottom - r.top),
          }}
        />
      ))}
      {pips.map((p, i) => (
        <span
          key={`pip:${i}`}
          ref={(node) => {
            pipEls.current[i] = node;
          }}
          className="cds-chart-hover__pip"
          data-projected={p.projected ? '' : undefined}
          style={{
            left: p.x - (p.size ?? 2 * PIP_RADIUS) / 2,
            top: p.y - (p.size ?? 2 * PIP_RADIUS) / 2,
            width: p.size ?? 2 * PIP_RADIUS,
            height: p.size ?? 2 * PIP_RADIUS,
            color: p.color,
          }}
        />
      ))}
      <span
        ref={tip}
        dir={dir}
        hidden
        data-glide={glide ? '' : undefined}
        className={cx(
          'sel__tip sel__tip--fixed cds-chart-hover__tip',
          !inverse && 'sel__tip--outline'
        )}>
        <span className="sel__tip-frame" {...SNAP_FRAME} />
        <span ref={textEl} className="sel__tip-text">
          {content ? <HoverContent target={content} /> : null}
        </span>
        {glide && SWAP_MODE === 'cross' ? (
          <span
            ref={ghostEl}
            className="cds-chart-hover__ghost"
            aria-hidden="true">
            {leaving ? <HoverContent target={leaving} /> : null}
          </span>
        ) : null}
      </span>
    </div>
  );
}

export interface ChartHoverRulesProps {
  /** The plot's hover. */
  hover: ChartHover;
  className?: string;
}

/**
 * The hover's rules, for a plot that draws them under its marks: lay it
 * under the plot's canvas, with `ChartHoverLayer`'s `rules` off. The marks'
 * own fills then lie over the rule as they do over the ground, so the rule
 * keeps its step off whatever is behind it. On the last exit the rules stay
 * where they are and fade with the box on its exit clock (the layer's own
 * rules do the same), and a reading that returns mid-fade takes them up from
 * the opacity they have.
 */
export function ChartHoverRules({ hover, className }: ChartHoverRulesProps) {
  const target = hover.target;
  const key = target?.id ?? null;
  const root = useRef<HTMLDivElement>(null);
  const ruleEls = useRef<(HTMLSpanElement | null)[]>([]);
  const reduced = usePrefersReducedMotion();
  // The last reading, whose rules stay drawn while they fade out with the
  // box (the layer's own exit); and what the layer keeps for the fade.
  const linger = useRef<ChartHoverTarget | null>(null);
  const shown = useRef(false);
  const exitSeq = useRef(0);
  const live = useRef<Live>(new Set());
  const mounted = useRef(true);
  const [, redraw] = useState(0);

  useLayoutEffect(() => {
    const el = root.current;
    const running = live.current;
    mounted.current = true;
    const nodes = () =>
      ruleEls.current.filter((n): n is HTMLSpanElement => !!n);
    const clear = () => {
      if (mounted.current && linger.current !== null) {
        linger.current = null;
        redraw((n) => n + 1);
      }
    };
    const l = levelAt(el, reduced);
    const clock = boxExitClock(null, null);
    if (key !== null) {
      if (!shown.current) {
        // A reading that returns while the last one fades climbs from the
        // opacity the rules have.
        shown.current = true;
        exitSeq.current++;
        for (const node of nodes()) {
          const going = animationsOf(node, EXIT_ID);
          if (going.length) {
            const o = opacityOf(node);
            going.forEach((a) => a.cancel());
            climbNode(node, o, l, clock, running);
          }
        }
      }
    } else if (shown.current) {
      // The last exit: the rules fade out where they are, on the box's clock.
      shown.current = false;
      const seq = ++exitSeq.current;
      const fading = nodes().filter((n) => typeof n.animate === 'function');
      if (l === 'none' || !fading.length) {
        clear();
      } else {
        const done = () => {
          if (seq === exitSeq.current) {
            clear();
          }
        };
        Promise.all(
          fadeNodes(fading, l, clock, running).map((a) => a.finished)
        ).then(done, done);
      }
    }
    // A change to `reduced` while a fade runs does not cut it short: only a
    // change of reading does anything.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  useLayoutEffect(() => {
    const running = live.current;
    return () => {
      mounted.current = false;
      exitSeq.current++;
      running.forEach((a) => a.cancel());
      running.clear();
    };
  }, []);

  if (target) {
    linger.current = target;
  }
  const rules = (target ?? linger.current)?.rules ?? [];
  return (
    <div
      ref={root}
      className={cx('cds-chart-hover', 'cds-chart-hover--under', className)}
      aria-hidden="true">
      {rules.map((r, i) => (
        <span
          key={`rule:${i}`}
          ref={(node) => {
            ruleEls.current[i] = node;
          }}
          className="cds-chart-hover__rule"
          style={{
            left: Math.round(r.x - 0.5),
            top: r.top,
            height: Math.max(0, r.bottom - r.top),
          }}
        />
      ))}
    </div>
  );
}

/** A tooltip's content: the heading, a note, then a row per value. */
function HoverContent({ target }: { target: ChartHoverTarget }) {
  return (
    <>
      <strong className="cds-chart-hover__heading">{target.heading}</strong>
      {target.note ? (
        <span className="cds-chart-hover__note">{target.note}</span>
      ) : null}
      {target.rows.length ? (
        <span className="cds-chart-hover__rows">
          {target.rows.map((row, i) => (
            <span key={i} className="cds-chart-hover__row">
              <span className="cds-chart-hover__label">
                {row.swatch ? (
                  <span
                    className="cds-chart-hover__key"
                    // The key is `swatchSvg`'s markup, never text from data.
                    dangerouslySetInnerHTML={{ __html: row.swatch }}
                  />
                ) : null}
                {row.label}
              </span>
              <span className="cds-chart-hover__value">{row.value}</span>
            </span>
          ))}
        </span>
      ) : null}
    </>
  );
}

export interface ChartHoverBandProps {
  /** The plot's hover. */
  hover: ChartHover;
  className?: string;
}

/** The wash behind a hovered slot or cell: lay it under the plot's canvas. */
export function ChartHoverBand({ hover, className }: ChartHoverBandProps) {
  const band = hover.target?.band ?? null;
  const el = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const on = useRef(false);
  const fade = useRef<Animation | null>(null);
  const shown = !!band;

  useLayoutEffect(() => {
    const node = el.current;
    if (!node || shown === on.current) {
      return;
    }
    on.current = shown;
    fade.current?.cancel();
    node.style.opacity = shown ? '1' : '0';
    if (
      typeof node.animate !== 'function' ||
      levelAt(node, reduced) !== 'full'
    ) {
      return;
    }
    const { highlight, highlightEasing } = CHART_DESIGN.hover.l1q;
    fade.current = node.animate(
      shown
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 1 }, { opacity: 0 }],
      {
        duration:
          motionTokens.duration[shown ? highlight : stepDown(highlight)],
        easing: chartCurve(highlightEasing).css,
      }
    );
  }, [shown, reduced]);
  useLayoutEffect(() => () => fade.current?.cancel(), []);

  // The last place stays while it fades out.
  const last = useRef(band);
  if (band) {
    last.current = band;
  }
  const at = band ?? last.current;
  return (
    <span
      ref={el}
      className={cx('cds-chart-hover__band', className)}
      data-round={at?.round ? '' : undefined}
      data-ring={at?.ring ? '' : undefined}
      aria-hidden="true"
      style={
        at
          ? {
              left: at.left,
              top: at.top,
              width: at.width,
              height: at.height,
            }
          : undefined
      }
    />
  );
}
