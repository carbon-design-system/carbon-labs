/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
} from 'react';
import {
  formatChartNumber,
  formatChartX,
  type ChartFormat,
  type ChartPoint,
} from '@carbon-labs/react-charts';
import { MULTI_BODY_CAP } from '@carbon-labs/react-disclosure';
import { Popover } from '@carbon-labs/react-popover';
import {
  StatusIndicator,
  type StatusIndicatorKind,
} from '@carbon-labs/react-status-indicator';
import {
  easingCss,
  motionTokens,
  playCue,
  useFeedbackMotion,
  type CueSeverity,
  useMotionLevelOn,
} from '@carbon-labs/v12-motion';
import { play, travelMs, useStatusMotion } from './motion';
import { Pip } from './Pip';
import type {
  StatusCardForecast,
  StatusCardKind,
  StatusCardStatus,
} from './types';

/** The lane's status icon for a standing, where it sits beside text. */
export const STANDING_MARK: Record<StatusCardKind, StatusIndicatorKind> = {
  success: 'success',
  warning: 'warning',
  danger: 'error',
};

/* ============================================================================
 * The forecast plot: the readings as a line, where they are heading as a
 * dotted line, and the limit they are read against. It reads left to right
 * in either direction.
 *
 *   line        the readings, in the measured ink
 *   projection  the projected points, dotted, in the standing's color (the
 *               warning color with its edge)
 *   limit       a dashed rule across the plot, its label above it
 *   pips        the standing at the latest reading, and at each earlier
 *               reading the card keeps (`marks`): a shape per status. A new
 *               reading leaves the earlier pips where they were
 *   crossing    where the projection meets the limit: the standing's pip, a
 *               rule down to the floor and a tag that says when
 *   surface     a press on a pip opens that reading in the lane's Popover,
 *               from the press: its standing as the lane's status icon and
 *               label (a pip is for the plot only), its time and value. One is open at a time; the pip again,
 *               Escape or a press elsewhere closes it. A press on another
 *               pip moves the open surface there, with no exit and entrance
 *   keys        one tab stop; Left and Right, Home and End move between the
 *               readings, and an open surface goes along; Enter or Space
 *               opens one, Escape closes it
 *   a11y        a group with a text alternative; each pip a button named by
 *               its status, value and time
 *   motion      once, as it mounts: the line draws from the start at a
 *               steady pace on the chart family's reveal clock, each pip
 *               pops as the line reaches it, then the projection fades in.
 *               A new reading is one move on one clock, by the line's travel
 *               and no slower than the cap for a move of several parts: the
 *               line extends from where it ends, the latest pip rides its
 *               end, the pip it leaves stays as that reading's, and the
 *               line draws over the old projection. As it lands the new
 *               projection takes its place and a new standing shows: the
 *               pip cuts to its shape and pops, the dots change color on a
 *               fade. A reading taken away draws the line back a step
 *               faster, the pip riding it; a pip it passes shrinks to half
 *               and is gone, and the projection comes back from under it. A pointed pip grows on the hover
 *               clock. Reduced: fades in place on the reduced clock, the
 *               grow at once. None: at once
 * ========================================================================== */

/** The cue each status plays. */
const SEVERITY: Record<StatusCardKind, CueSeverity> = {
  success: 'success',
  warning: 'warning',
  danger: 'error',
};

/** A reading with a pip. */
interface Reading {
  x: number;
  y: number;
  status: StatusCardStatus;
  detail?: string;
  label?: string;
}

/**
 * The right inset of a clip, as a share of the width: where the line ends
 * on screen, mid-move.
 *
 * @param el The clipped element.
 * @param width Its width, px.
 * @returns The inset, 0 to 100, or null when it has none.
 */
function liveInset(el: Element, width: number): number | null {
  const m = /inset\(\s*\S+\s+(-?[\d.]+)(px|%)/.exec(
    getComputedStyle(el).clipPath
  );
  if (!m) {
    return null;
  }
  return m[2] === '%' || !width ? Number(m[1]) : (Number(m[1]) / width) * 100;
}

/**
 * When an eased move has covered a share of its way, as a share of its time.
 *
 * @param ease The move's curve.
 * @param share The share of the way, 0 to 1.
 * @returns The share of the time.
 */
function timeAt(ease: (t: number) => number, share: number): number {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 20; i++) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < share) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return (lo + hi) / 2;
}

/** What a change of the latest reading leaves on screen while the line moves. */
interface Held {
  /** The reading the line moves from. */
  from: number;
  /** The longer line, while it draws back. */
  line: ChartPoint[] | null;
  /** The projection the line is drawing over. */
  projection: ChartPoint[] | null;
  /** The pips the line draws back past. */
  leaving: Reading[];
}

/** The readings, their projection and the limit, as a plot. */
export function ForecastPlot({
  forecast,
  format,
  name,
  unit,
}: {
  forecast: StatusCardForecast;
  format?: ChartFormat;
  /** What the plot shows: the card's title. */
  name: string;
  /** The metric's unit, after a value. */
  unit?: string;
}) {
  const points = forecast.points ?? [];
  const { limit, crossing, status } = forecast;
  const measured = points.filter((p) => p.basis !== 'projected');
  const now = forecast.now ?? measured[measured.length - 1]?.x ?? 0;
  const drawn = measured.filter((p) => p.x <= now);
  const projected = [
    ...drawn.slice(-1),
    ...points.filter((p) => p.basis === 'projected' && p.x > now),
  ];
  const x0 = points[0]?.x ?? 0;
  const x1 = points[points.length - 1]?.x ?? 1;
  const ys = [...points.map((p) => p.y), ...(limit ? [limit.value] : [])];
  const room = (Math.max(...ys) - Math.min(...ys)) * 0.12 || 1;
  const [lo, hi] = forecast.domain ?? [
    Math.min(...ys) - room,
    Math.max(...ys) + room,
  ];
  const px = (x: number) => ((x - x0) / (x1 - x0 || 1)) * 100;
  const py = (y: number) => (1 - (y - lo) / (hi - lo || 1)) * 100;
  const path = (pts: readonly ChartPoint[]) =>
    pts
      .map(
        (p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(3)} ${py(p.y).toFixed(3)}`
      )
      .join('');
  /** The line's value at x. */
  const yAt = (x: number): number => {
    const i = drawn.findIndex((p) => p.x >= x);
    if (i <= 0) {
      return (i === 0 ? drawn[0] : drawn[drawn.length - 1])?.y ?? 0;
    }
    const [a, b] = [drawn[i - 1], drawn[i]];
    return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  };
  const readings: Reading[] = [
    ...(forecast.marks ?? [])
      .filter((m) => m.x >= x0 && m.x < now)
      .map((m) => ({ ...m, y: yAt(m.x) })),
    {
      x: now,
      y: yAt(now),
      status,
      detail: forecast.detail,
      label: forecast.markLabel,
    },
  ];
  const n = (v: number) => formatChartNumber(v, format?.value, format?.locale);
  const value = (v: number) => (unit ? `${n(v)} ${unit}` : n(v));
  const time = (x: number) => formatChartX(x, format);
  const nameOf = (r: Reading) =>
    r.label ?? `${r.status.label}: ${value(r.y)} at ${time(r.x)}`;
  const summary =
    forecast.label ??
    [
      `${name} from ${time(x0)} to ${time(now)}, ${value(yAt(now))}`,
      limit ? `${limit.label} ${n(limit.value)}` : null,
      [status.label, forecast.detail].filter(Boolean).join(', '),
      crossing
        ? [crossing.label, crossing.detail].filter(Boolean).join(', ')
        : null,
    ]
      .filter(Boolean)
      .join('; ');

  const rootRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<SVGSVGElement>(null);
  const projectionRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<number, HTMLButtonElement>());
  const motionAt = useStatusMotion();
  const { level: family, timeScale } = useFeedbackMotion();
  // The level at the plot itself: a wrapper's `data-motion-level` lowers it.
  const { level: pageLevel } = useMotionLevelOn(
    () => projectionRef.current,
    family
  );
  /** The reading the line last ended at; null until the plot has mounted. */
  const shownNow = useRef<number | null>(null);

  // The roving tab stop, and the open reading with the press that opened it.
  const [active, setActive] = useState<number | null>(null);
  const [open, setOpen] = useState<{
    x: number;
    origin: { x: number; y: number } | null;
  } | null>(null);
  const tabStop = readings.some((r) => r.x === active) ? active : now;
  const opened = readings.find((r) => r.x === open?.x) ?? null;
  // The surface keeps its words while it leaves.
  const lastOpened = useRef<Reading | null>(null);
  if (opened) {
    lastOpened.current = opened;
  }
  const shownReading = opened ?? lastOpened.current;
  // The surface opens from one anchor, which sits on the open reading's pip:
  // a press on another pip moves the anchor, and the surface with it.
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  /** Whether the last press or key went to a pip: it moves the surface, it doesn't close it. */
  const pressedPip = useRef(false);
  const isOpen = opened !== null;
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const onDown = (e: PointerEvent) => {
      pressedPip.current =
        e.target instanceof Element &&
        e.target.closest('.cds-status-card__plot-pip') !== null &&
        rootRef.current?.contains(e.target) === true;
    };
    const onKey = () => {
      pressedPip.current = false;
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [isOpen]);
  const requestClose = () =>
    setTimeout(() => {
      if (pressedPip.current) {
        return;
      }
      setOpen(null);
      // Focus goes back to the reading's pip, unless it has gone elsewhere.
      const at = document.activeElement;
      if (!at || at === document.body || at.closest('[role="dialog"]')) {
        buttons.current.get(lastOpened.current?.x ?? now)?.focus();
      }
    }, 0);
  // Open on one pip and pressed on another: the surface is placed again, there.
  const openX = open?.x ?? null;
  const placedAt = useRef<number | null>(null);
  useLayoutEffect(() => {
    const was = placedAt.current;
    placedAt.current = openX;
    if (was !== null && openX !== null && was !== openX) {
      window.dispatchEvent(new Event('resize'));
    }
  }, [openX]);

  // What the last commit drew, for a move to start from.
  const last = useRef({ now, drawn, projected, readings });
  // A change of the latest reading: what leaves is held while the line moves.
  const [seenNow, setSeenNow] = useState(now);
  const [held, setHeld] = useState<Held | null>(null);
  if (seenNow !== now) {
    // eslint-disable-next-line react-hooks/refs -- read once, as the reading changes: what was drawn
    const was = last.current;
    setSeenNow(now);
    setHeld({
      from: was.now,
      line: now < was.now ? was.drawn : null,
      projection: now > was.now ? was.projected : null,
      leaving:
        now < was.now
          ? was.readings.slice(0, -1).filter((r) => r.x >= now)
          : [],
    });
  }
  // The standing the plot shows: a new one waits for the line to land.
  const [shownKind, setShownKind] = useState(status.kind);
  const landsIn = useRef(0);
  const latestRef = useRef<HTMLButtonElement | null>(null);
  const oldProjectionRef = useRef<SVGSVGElement>(null);
  const crossingRef = useRef<HTMLSpanElement>(null);

  /** How long the line takes between two readings, ms: by its travel, a step faster drawing back, no slower than the cap. */
  const moveMs = (width: number, from: number, to: number): number => {
    const travel = (Math.abs(px(to) - px(from)) / 100) * width;
    const cap = motionTokens.duration[MULTI_BODY_CAP];
    return timeScale * Math.min(travelMs(travel, to < from), cap);
  };

  /** A mark hidden, then popping from half its size. */
  const pop = (mark: Element | null, delay: number) => {
    play(mark, [{ opacity: 0 }, { opacity: 0 }], { duration: delay });
    play(mark, [{ transform: 'scale(0.5)' }, { transform: 'scale(1)' }], {
      duration: motionTokens.duration['fast-02'] * timeScale,
      delay,
      easing: easingCss('entrance-productive'),
      fill: 'backwards',
    });
  };

  // An earlier reading's pip arriving: with the entrance, or as the line
  // passes it. Where the latest pip just was, it is simply there. A pip
  // calls the one from the render it mounts in, before the line's own
  // effect below.
  const arrive = (x: number, mark: HTMLElement | null) => {
    // The plot's own ref isn't set yet as its pips mount.
    const root = mark?.closest('.cds-status-card__plot') ?? null;
    const { level, chart } = motionAt(root);
    const from = shownNow.current;
    if (!root || level === 'none' || from === x) {
      return;
    }
    if (level === 'reduced') {
      if (from !== null) {
        play(mark, [{ opacity: 0 }, { opacity: 1 }], {
          duration: chart.fade.durationMs * timeScale,
          easing: chart.fade.css,
        });
      }
      return;
    }
    pop(
      mark,
      from === null
        ? ((chart.measured.frontMs * px(x)) / 100) * timeScale
        : moveMs(root.clientWidth, from, now) *
            timeAt(
              chart.travel.ease,
              (px(x) - px(from)) / (px(now) - px(from) || 1)
            )
    );
  };

  // A pip the line draws back past: it shrinks to half and is gone, as the
  // line's end reaches it.
  const leave = (x: number, mark: HTMLElement | null) => {
    const root = mark?.closest('.cds-status-card__plot') ?? null;
    const { level, chart } = motionAt(root);
    const from = held?.from ?? now;
    if (!root || level === 'none' || x === now) {
      return;
    }
    if (level === 'reduced') {
      play(mark, [{ opacity: 1 }, { opacity: 0 }], {
        duration: chart.fade.durationMs * timeScale,
        easing: chart.fade.css,
        fill: 'forwards',
      });
      return;
    }
    play(
      mark,
      [
        { transform: 'scale(1)', opacity: 1 },
        { transform: 'scale(0.5)', opacity: 1, offset: 0.99 },
        { transform: 'scale(0.5)', opacity: 0 },
      ],
      {
        duration: motionTokens.duration['fast-01'] * timeScale,
        delay:
          moveMs(root.clientWidth, from, now) *
          timeAt(
            chart.travel.ease,
            (px(from) - px(x)) / (px(from) - px(now) || 1)
          ),
        easing: easingCss('exit-productive'),
        fill: 'forwards',
      }
    );
  };

  // A new standing at a reading already drawn: its pip pops in its new shape.
  const cue = (kind: StatusCardKind, mark: HTMLElement | null) => {
    if (motionAt(mark).level !== 'none') {
      playCue(mark, SEVERITY[kind], {
        level: pageLevel,
        timeScale,
        landed: false,
      });
    }
  };

  const lineKey = path(held?.line ?? drawn);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const line = lineRef.current;
    const projection = projectionRef.current;
    const latest = latestRef.current;
    const from = shownNow.current;
    const was = last.current;
    last.current = { now, drawn, projected, readings };
    landsIn.current = 0;
    if (!root || !line) {
      return;
    }
    const { level, chart } = motionAt(root);
    const box = line.getBoundingClientRect();
    const width = root.clientWidth;
    // Where the line's end and the latest pip are on screen, mid-move.
    const liveEnd =
      line.getAnimations().length > 0 ? liveInset(line, width) : null;
    const pip = latest?.getBoundingClientRect();
    const livePip =
      latest && pip && latest.getAnimations().length > 0 && box.height > 0
        ? ((pip.top + pip.height / 2 - box.top) / box.height) * 100
        : null;
    shownNow.current = now;
    if (from === now) {
      return;
    }
    const parts = [line, projection, oldProjectionRef.current, latest];
    parts.forEach((el) => el?.getAnimations().forEach((a) => a.cancel()));
    const settle = () => setHeld(null);
    if (level === 'none') {
      settle();
      return;
    }
    const fade = {
      duration: chart.fade.durationMs * timeScale,
      easing: chart.fade.css,
    };
    if (level === 'reduced') {
      play(from === null ? root : line, [{ opacity: 0 }, { opacity: 1 }], fade);
      if (from === null) {
        return;
      }
      play(projection, [{ opacity: 0 }, { opacity: 1 }], fade);
      play(latest, [{ opacity: 0 }, { opacity: 1 }], fade);
      const done = setTimeout(settle, fade.duration);
      return () => clearTimeout(done);
    }
    const end = (inset: number) => ({
      clipPath: `inset(-8px ${inset}% -8px -8px)`,
    });
    const start = (inset: number) => ({
      clipPath: `inset(-100px -100px -100px ${inset}%)`,
    });
    const mark = latest?.querySelector('.cds-status-card__plot-pip-mark');
    if (from === null) {
      // The entrance: the line draws at a steady pace, the latest pip pops
      // as it lands, then the projection fades in.
      const lands = ((chart.measured.frontMs * px(now)) / 100) * timeScale;
      play(line, [end(100), end(100 - px(now))], {
        duration: lands,
        easing: 'linear',
      });
      pop(mark ?? null, lands);
      play(projection, [{ opacity: 0 }, { opacity: 1 }], {
        duration: chart.projectedLine.durationMs * timeScale,
        delay: lands + chart.projected.staggerMs * timeScale,
        easing: chart.projectedLine.css,
        fill: 'backwards',
      });
      return;
    }
    // A new latest reading: one move on one clock. The line's end, the
    // latest pip riding it, and the projection's start all go together.
    const back = now < from;
    const lands = moveMs(width, from, now);
    const move = { duration: lands, easing: chart.travel.css };
    const at = liveEnd === null ? px(from) : 100 - liveEnd;
    landsIn.current = back ? 0 : lands;
    play(line, [end(100 - at), end(100 - px(now))], move);
    const span = Math.abs(px(now) - at) || 1;
    const route = (back ? [...was.drawn].reverse() : drawn).filter((p) =>
      back
        ? px(p.x) < at - 0.01 && p.x >= now
        : px(p.x) > at + 0.01 && p.x <= now
    );
    play(
      latest,
      [
        {
          insetInlineStart: `${at}%`,
          insetBlockStart: `${livePip ?? py(was.readings[was.readings.length - 1].y)}%`,
          offset: 0,
        },
        ...route.map((p) => ({
          insetInlineStart: `${px(p.x)}%`,
          insetBlockStart: `${py(p.y)}%`,
          offset: Math.min(1, Math.abs(px(p.x) - at) / span),
        })),
      ],
      move
    );
    if (back) {
      // The projection comes back from under the line as it draws back.
      play(projection, [start(at), start(px(now))], move);
    } else {
      // The line draws over the old projection; the new one takes its place
      // as the line lands, and the crossing fades in.
      play(oldProjectionRef.current, [start(at), start(px(now))], move);
      play(projection, [{ opacity: 0 }, { opacity: 0 }], { duration: lands });
      play(crossingRef.current, [{ opacity: 0 }, { opacity: 1 }], {
        duration: chart.projectedLine.durationMs * timeScale,
        delay: lands,
        easing: chart.projectedLine.css,
        fill: 'backwards',
      });
    }
    const done = setTimeout(
      settle,
      lands + (back ? motionTokens.duration['fast-01'] * timeScale : 0)
    );
    return () => clearTimeout(done);
    // The line's shape is in `lineKey`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [now, lineKey]);

  // A new standing shows as the line lands; at the same reading, at once.
  useLayoutEffect(() => {
    if (shownKind === status.kind) {
      return;
    }
    if (landsIn.current === 0) {
      setShownKind(status.kind);
      return;
    }
    const landed = setTimeout(() => setShownKind(status.kind), landsIn.current);
    return () => clearTimeout(landed);
    // It waits on the move the effect above just started.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.kind, now]);

  // The keys move between the readings; an open surface goes along.
  const focusReading = (r: Reading | undefined) => {
    if (r) {
      setActive(r.x);
      if (open) {
        // Focus leaving the surface for the next pip moves it, as a press does.
        pressedPip.current = true;
        setOpen({ x: r.x, origin: null });
      }
      buttons.current.get(r.x)?.focus();
    }
  };
  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
    if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(null);
      return;
    }
    const to =
      e.key === 'ArrowRight'
        ? readings[i + 1]
        : e.key === 'ArrowLeft'
          ? readings[i - 1]
          : e.key === 'Home'
            ? readings[0]
            : e.key === 'End'
              ? readings[readings.length - 1]
              : null;
    if (to !== null) {
      e.preventDefault();
      focusReading(to);
    }
  };
  // The crossing's tag goes after its rule while it fits the plot.
  const tagRef = useRef<HTMLSpanElement>(null);
  const [crossSide, setCrossSide] = useState<'end' | 'start'>('end');
  const crossAt = crossing ? px(crossing.x) : null;
  useLayoutEffect(() => {
    const root = rootRef.current;
    const tag = tagRef.current;
    if (root && tag && crossAt !== null) {
      const rule = (crossAt / 100) * root.clientWidth;
      setCrossSide(
        rule + 8 + tag.offsetWidth <= root.clientWidth ? 'end' : 'start'
      );
    }
  }, [crossAt, crossing?.label, crossing?.detail]);

  const ticks = forecast.ticks ?? [x0, x1];
  return (
    <div
      ref={rootRef}
      className="cds-status-card__plot"
      role="group"
      aria-label={summary}
      data-status={shownKind}>
      <div className="cds-status-card__plot-area">
        {limit ? (
          <>
            <span
              className="cds-status-card__plot-limit"
              style={{ insetBlockStart: `${py(limit.value)}%` }}
            />
            <span
              className="cds-status-card__plot-limit-label"
              aria-hidden="true"
              style={{ insetBlockStart: `${py(limit.value)}%` }}>
              {limit.label} {n(limit.value)}
            </span>
          </>
        ) : null}
        <svg
          ref={lineRef}
          className="cds-status-card__plot-line"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
          focusable="false"
          style={{ clipPath: `inset(-8px ${100 - px(now)}% -8px -8px)` }}>
          <path d={lineKey} />
        </svg>
        {held?.projection ? (
          <svg
            ref={oldProjectionRef}
            className="cds-status-card__plot-projection"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false">
            <path
              className="cds-status-card__plot-dots-edge"
              d={path(held.projection)}
            />
            <path
              className="cds-status-card__plot-dots"
              d={path(held.projection)}
            />
          </svg>
        ) : null}
        <div ref={projectionRef} className="cds-status-card__plot-projection">
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
            focusable="false">
            <path
              className="cds-status-card__plot-dots-edge"
              d={path(projected)}
            />
            <path className="cds-status-card__plot-dots" d={path(projected)} />
          </svg>
          {crossing && limit ? (
            <span
              ref={crossingRef}
              className="cds-status-card__plot-crossing"
              data-side={crossSide}
              aria-hidden="true"
              style={{
                insetInlineStart: `${px(crossing.x)}%`,
                insetBlockStart: `${py(limit.value)}%`,
              }}>
              <span className="cds-status-card__plot-crossing-rule" />
              <Pip kind={shownKind} />
              <span ref={tagRef} className="cds-status-card__plot-crossing-tag">
                <span>{crossing.label}</span>
                {crossing.detail ? <strong>{crossing.detail}</strong> : null}
              </span>
            </span>
          ) : null}
        </div>
        {(held?.leaving ?? [])
          .filter((l) => !readings.some((r) => r.x === l.x && r.x !== now))
          .map((r) => (
            <PlotPip
              key={r.x}
              x={r.x}
              kind={r.status.kind}
              name={nameOf(r)}
              left={px(r.x)}
              top={py(r.y)}
              leaving
              leave={leave}
              cue={cue}
            />
          ))}
        {readings.map((r, i) => {
          const latest = i === readings.length - 1;
          return (
            <PlotPip
              key={latest ? 'latest' : r.x}
              x={r.x}
              kind={latest ? shownKind : r.status.kind}
              name={nameOf(r)}
              left={px(r.x)}
              top={py(r.y)}
              tabStop={r.x === tabStop}
              open={open?.x === r.x}
              arrive={latest ? undefined : arrive}
              cue={cue}
              register={(el) => {
                if (latest) {
                  latestRef.current = el;
                }
                if (el) {
                  buttons.current.set(r.x, el);
                } else {
                  buttons.current.delete(r.x);
                }
              }}
              onFocus={() => setActive(r.x)}
              onKeyDown={(e) => onKeyDown(e, i)}
              onClick={(e) => {
                setActive(r.x);
                setOpen((o) =>
                  o?.x === r.x
                    ? null
                    : {
                        x: r.x,
                        origin:
                          e.detail > 0 ? { x: e.clientX, y: e.clientY } : null,
                      }
                );
              }}
            />
          );
        })}
      </div>
      <div className="cds-status-card__plot-axis" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t} style={{ insetInlineStart: `${px(t)}%` }}>
            {time(t)}
          </span>
        ))}
      </div>
      {shownReading ? (
        <span
          ref={setAnchor}
          className="cds-status-card__plot-anchor"
          style={{
            insetInlineStart: `${px(shownReading.x)}%`,
            insetBlockStart: `calc((100% - 1.25rem) * ${py(shownReading.y) / 100})`,
          }}
        />
      ) : null}
      <Popover
        open={isOpen && anchor !== null}
        anchor={anchor}
        origin={open?.origin}
        label={shownReading ? nameOf(shownReading) : name}
        variant="inverse"
        align="top"
        onRequestClose={requestClose}>
        {shownReading ? (
          <div className="cds-status-card__reading">
            <p className="cds-status-card__reading-title">
              <StatusIndicator
                kind={STANDING_MARK[shownReading.status.kind]}
                label={shownReading.status.label}
                size="md"
              />
              <span className="cds-status-card__reading-time">
                {time(shownReading.x)}
              </span>
            </p>
            <p className="cds-status-card__reading-value">
              {value(shownReading.y)}
            </p>
            {shownReading.detail ? <p>{shownReading.detail}</p> : null}
          </div>
        ) : null}
      </Popover>
    </div>
  );
}

/** A reading's pip on the line: a button that opens the reading. */
function PlotPip({
  x,
  kind,
  name,
  left,
  top,
  tabStop = false,
  open = false,
  leaving = false,
  arrive,
  leave,
  cue,
  register,
  ...handlers
}: {
  x: number;
  kind: StatusCardKind;
  name: string;
  left: number;
  top: number;
  tabStop?: boolean;
  open?: boolean;
  /** The line is drawing back past it: it is on its way out, and no longer a control. */
  leaving?: boolean;
  arrive?: (x: number, mark: HTMLElement | null) => void;
  leave?: (x: number, mark: HTMLElement | null) => void;
  cue: (kind: StatusCardKind, mark: HTMLElement | null) => void;
  register?: (el: HTMLButtonElement | null) => void;
} & Pick<
  ButtonHTMLAttributes<HTMLButtonElement>,
  'onFocus' | 'onKeyDown' | 'onClick'
>) {
  const markRef = useRef<HTMLSpanElement>(null);
  const shown = useRef<StatusCardKind | null>(null);
  useLayoutEffect(() => {
    const was = shown.current;
    shown.current = kind;
    if (was === null) {
      arrive?.(x, markRef.current);
    } else if (was !== kind) {
      cue(kind, markRef.current);
    }
    // A new kind, not a new place: the latest pip keeps its mark as it rides.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  useLayoutEffect(() => {
    if (leaving) {
      leave?.(x, markRef.current);
    }
    // Once, as it starts to leave.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaving]);
  return (
    <button
      ref={register}
      type="button"
      className="cds-status-card__plot-pip"
      data-open={open ? '' : undefined}
      aria-label={name}
      aria-haspopup="dialog"
      aria-expanded={open}
      aria-hidden={leaving || undefined}
      disabled={leaving}
      tabIndex={tabStop ? 0 : -1}
      style={{ insetInlineStart: `${left}%`, insetBlockStart: `${top}%` }}
      {...handlers}>
      <span ref={markRef} className="cds-status-card__plot-pip-mark">
        <Pip kind={kind} />
      </span>
    </button>
  );
}
