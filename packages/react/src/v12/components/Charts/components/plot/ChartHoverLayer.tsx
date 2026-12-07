/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { useLayoutEffect, useRef, useState } from 'react';
import {
  SNAP_FRAME,
  createStillness,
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
import { chartCurve, chartMotionLevel } from '../motion';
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
 *             card by a ring of the ground; hollow when projected. It jumps
 *             to the next reading, never glides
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
}

/** The rules, pips and tooltip of a plot's hover: lay it over the plot. */
export function ChartHoverLayer({ hover, className }: ChartHoverLayerProps) {
  const { target, plot } = hover;
  const tip = useRef<HTMLSpanElement>(null);
  const reduced = usePrefersReducedMotion();
  const level = useRef<MotionLevel>('full');
  // The last target, whose text the box keeps while it closes: the surface
  // clears it once it has hidden.
  const held = useRef<ChartHoverTarget | null>(null);
  const surface = useSnapSurface(tip, {
    profile: () => snapProfileFor('chartTooltip'),
    show: (el) => setVisible(el, true),
    hide: (el) => {
      setVisible(el, false);
      TOOLTIPS.gone(member.current);
      held.current = null;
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
      TOOLTIPS.leave(member.current);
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
    const was = up.current;
    up.current = key;
    if (was !== null) {
      // The run goes on: the tooltip moves with its text changed, in place.
      if (snapAnimations(el).length) {
        surface.set(true);
      }
      place(el);
      return;
    }
    level.current = levelAt(box, reduced);
    setDir(pageDirection(box));
    const still = TOOLTIPS.warm(member.current);
    TOOLTIPS.claim(member.current);
    if (still || level.current !== 'full') {
      surface.set(true);
      place(el);
      return;
    }
    surface.open({ cause: onScreen(box, anchorX, anchorY), place });
  }, [key, anchorX, anchorY, plot, reduced, surface]);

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
      }
    };
    window.addEventListener('scroll', again, { capture: true, passive: true });
    window.addEventListener('resize', again);
    return () => {
      window.removeEventListener('scroll', again, { capture: true });
      window.removeEventListener('resize', again);
    };
  }, [showing]);

  // Unmounting: nothing stays claimed.
  useLayoutEffect(() => {
    const self = member.current;
    return () => TOOLTIPS.gone(self);
  }, []);

  if (target) {
    held.current = target;
  }
  const content = target ?? held.current;
  const rules = target?.rules ?? [];
  const pips = target?.pips ?? [];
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
        className={cx(
          'sel__tip sel__tip--fixed cds-chart-hover__tip',
          !inverse && 'sel__tip--outline'
        )}>
        <span className="sel__tip-frame" {...SNAP_FRAME} />
        <span className="sel__tip-text">
          {content ? <HoverContent target={content} /> : null}
        </span>
      </span>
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
