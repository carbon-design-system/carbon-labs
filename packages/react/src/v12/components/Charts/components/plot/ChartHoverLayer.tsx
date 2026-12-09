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
  snapProfileFor,
  stepDown,
  usePrefersReducedMotion,
  useSnapSurface,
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
 *             gone, so the box closes full and not as an empty pill (the
 *             rules and pips go with the pointer, as they always have)
 *   glide     opt-in (`glide`, off by default): while the run is warm the
 *             tooltip's box moves and resizes to the next reading, its text
 *             leaves and the next comes in (out over the first half, in over
 *             the second), and a slid pip travels with it, all on one clock
 *             per move: the step for the distance the box has left
 *             (`durationStepForDistance`, held to `MULTI_BODY_CAP`) on the
 *             hover's slide curve. A move that turns the box round mid-move
 *             starts from where it is and takes the step of what is left.
 *             The first tooltip and the last still snap in and out, and the
 *             exit keeps its text. Reduced: the box lands at once and the
 *             text crosses over on the reduced fade; none: at once
 *   pips      `still` (default): the pip appears, jumps and goes with the
 *             pointer. `pop`: it scales and fades in from its reading when a
 *             run opens (`fast-02`) and out a step faster; between readings it
 *             jumps. `slide`: `pop`, and between readings it slides on the
 *             glide's clock, with no pop while warm. Reduced: a fade on the
 *             reduced clock; none: at once
 *   place     above the reading, below when there is no room; fixed in the
 *             viewport (the top layer where there is one), so the card's
 *             edges don't cut it
 *   direction the plot stays left to right; the tooltip's text follows the
 *             page round the plot
 *   reduced   at the reduced level and `none`, everything appears and goes
 *             in one frame
 *   forced    the rule and the band in CanvasText, the pip in Highlight, the
 *             tooltip edged in CanvasText (hover.scss)
 * ========================================================================== */

/** One chart tooltip on screen at a time, page-wide: the run's warmth. */
const TOOLTIPS = createStillness();

/** A pip's radius: the family's line pip. */
const PIP_RADIUS = linePipRadius(LINE_WIDTH);

/** How a plot's pips move: not at all, popping in and out, or sliding between readings too. */
export type ChartPipMotion = 'still' | 'pop' | 'slide';

/** The animations' ids: the box's glide, the text's swap and a pip's move, so each can be found and stopped. */
const GLIDE_ID = 'chart-hover-glide';
const SWAP_ID = 'chart-hover-swap';
const PIP_ID = 'chart-hover-pip';

/** A pip pops in over this step and out a step faster; it starts this share of its size. */
const PIP_IN = 'fast-02';
const PIP_FROM = 0.4;

/** The glide's curve: the hover's slide. */
const glideCurve = () => chartCurve(CHART_DESIGN.hover.slideEasing).css;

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
}

/** The rules, pips and tooltip of a plot's hover: lay it over the plot. */
export function ChartHoverLayer({
  hover,
  className,
  rules: drawRules = true,
  glide = false,
  pips: pipMode = 'still',
}: ChartHoverLayerProps) {
  const { target, plot } = hover;
  const tip = useRef<HTMLSpanElement>(null);
  const textEl = useRef<HTMLSpanElement>(null);
  const ghostEl = useRef<HTMLSpanElement>(null);
  const pipEls = useRef<(HTMLSpanElement | null)[]>([]);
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

  /**
   * The glide: the box from where it is (a move in hand included) to where it
   * is laid, its text out and in, and the slid pips, on one clock.
   *
   * @param el The tooltip.
   * @param from Where the box was, and its size.
   * @param next The target's pips.
   */
  const glideTo = (
    el: HTMLElement,
    from: Box,
    next: readonly { x: number; y: number }[]
  ) => {
    const text = textEl.current;
    const ghost = ghostEl.current;
    const l = level.current;
    // The text in the box takes the clock's second half, the one leaving the first.
    const swap = (ms: number, halves: boolean) => {
      if (!text || !ghost || ms <= 0 || typeof text.animate !== 'function') {
        return;
      }
      const easing = glideCurve();
      const out = halves ? ms / 2 : ms;
      const shown = parseFloat(getComputedStyle(text).opacity);
      const starts = Number.isFinite(shown) ? shown : 1;
      animationsOf(ghost, SWAP_ID).forEach((a) => a.cancel());
      animationsOf(text, SWAP_ID).forEach((a) => a.cancel());
      ghost.animate([{ opacity: starts }, { opacity: 0 }], {
        id: SWAP_ID,
        duration: out,
        easing,
      });
      text.animate([{ opacity: 0 }, { opacity: 1 }], {
        id: SWAP_ID,
        duration: out,
        delay: halves ? ms - out : 0,
        easing,
        fill: 'backwards',
      });
    };
    if (l === 'none') {
      return;
    }
    if (l === 'reduced') {
      // No travel: the box is where it goes, and the text crosses over on
      // the reduced fade.
      swap(resolveChartMotion('reduced').fade.durationMs, false);
      return;
    }
    const to = el.getBoundingClientRect();
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    const ms = glideMs(Math.hypot(dx, dy));
    const easing = glideCurve();
    const grew =
      Math.abs(from.w - el.offsetWidth) > 0.5 ||
      Math.abs(from.h - el.offsetHeight) > 0.5;
    if (typeof el.animate === 'function' && (dx || dy || grew)) {
      el.dataset.gliding = '';
      const box = el.animate(
        {
          translate: [`${dx}px ${dy}px`, '0px 0px'],
          width: [`${from.w}px`, `${el.offsetWidth}px`],
          height: [`${from.h}px`, `${el.offsetHeight}px`],
        },
        { id: GLIDE_ID, duration: ms, easing }
      );
      // The box is clipped to itself while it moves, so no text shows outside it.
      const done = () => {
        if (!animationsOf(el, GLIDE_ID).length) {
          delete el.dataset.gliding;
        }
      };
      box.finished.then(done, done);
    }
    swap(ms, true);
    if (pipMode === 'slide') {
      const was = laid.current;
      livePips().forEach((pip, i) => {
        const a = was[i];
        const b = next[i];
        if (!a || !b || typeof pip.animate !== 'function') {
          return;
        }
        const now = shiftOf(pip);
        const sx = a.x - b.x + now.x;
        const sy = a.y - b.y + now.y;
        animationsOf(pip, PIP_ID).forEach((m) => m.cancel());
        if (Math.abs(sx) > 0.25 || Math.abs(sy) > 0.25) {
          pip.animate(
            { translate: [`${sx}px ${sy}px`, '0px 0px'] },
            { id: PIP_ID, duration: ms, easing }
          );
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
    if (!el) {
      return;
    }
    if (key === null || anchorX == null || anchorY == null || !box) {
      if (up.current === null) {
        return;
      }
      up.current = null;
      animationsOf(el, GLIDE_ID).forEach((a) => a.cancel());
      // The text that is held is whole while the box closes: a swap that was
      // part way through is put away, not left faded or blank.
      animationsOf(el, SWAP_ID).forEach((a) => a.cancel());
      delete el.dataset.gliding;
      TOOLTIPS.leave(member.current);
      popOut();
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
    const remember = () => {
      laid.current = next.map((p) => ({ x: p.x, y: p.y }));
      settled.current = {
        x: parseFloat(el.style.left) || 0,
        y: parseFloat(el.style.top) || 0,
        w: el.offsetWidth,
        h: el.offsetHeight,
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
      if (from) {
        glideTo(el, from, next);
      }
      remember();
      return;
    }
    level.current = levelAt(box, reduced);
    setDir(pageDirection(box));
    showPips();
    const still = TOOLTIPS.warm(member.current);
    TOOLTIPS.claim(member.current);
    if (still || level.current !== 'full') {
      surface.set(true);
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

  // Unmounting: nothing stays claimed.
  useLayoutEffect(() => {
    const self = member.current;
    return () => TOOLTIPS.gone(self);
  }, []);

  if (target) {
    held.current = target;
  }
  // The reading the text in the box came from, shown as the leaving text: the
  // one committed before this render's, kept until the next change. Written
  // in the layout effect below, not in render.
  const leaving =
    glide && target && shown.current && shown.current.id !== target.id
      ? shown.current
      : left.current;
  const content = target ?? held.current;
  const rules = drawRules ? (target?.rules ?? []) : [];
  // Where pips move, they stay drawn while they go out.
  const pips = (pipMode === 'still' ? target : content)?.pips ?? [];
  return (
    // Hidden from assistive technology: the keyboard cursor names each
    // position itself, so the tooltip would only say it twice.
    <div className={cx('cds-chart-hover', className)} aria-hidden="true">
      {rules.map((r, i) => (
        <span
          key={`rule:${i}`}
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
            left: p.x - PIP_RADIUS,
            top: p.y - PIP_RADIUS,
            width: 2 * PIP_RADIUS,
            height: 2 * PIP_RADIUS,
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
        {glide ? (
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
 * keeps its step off whatever is behind it.
 */
export function ChartHoverRules({ hover, className }: ChartHoverRulesProps) {
  const rules = hover.target?.rules ?? [];
  return (
    <div
      className={cx('cds-chart-hover', 'cds-chart-hover--under', className)}
      aria-hidden="true">
      {rules.map((r, i) => (
        <span
          key={`rule:${i}`}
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
