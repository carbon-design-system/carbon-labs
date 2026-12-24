/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  chartColorVar,
  type ChartFormat,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import { useLatest } from '@carbon-labs/v12-motion';
import { useChartMotionLevel } from '@carbon-labs/v12-motion/charts';
import { dataStep } from './axis';
import type { AreaModel } from './model';
import { PLOT_PAD } from './option';
import {
  applyRangeKey,
  bucketFor,
  HANDLE_HIT,
  edgeAt,
  edgeKey,
  moveRange,
  rangeKey,
  setEdge,
  type RangeBounds,
} from './range';
import { seriesInk, timeText } from './text';
import type { AreaLabels, AreaRange } from './types';

/* ============================================================================
 * RangeBrush: the range selector under the plot. A strip with every shown
 * series drawn small across the whole time, and the range in view as a
 * window over it: drag the window to move it, drag an end to resize it,
 * press the strip to bring the window there. Every end lands on a bucket of
 * the zoom level for the range's width.
 *
 *   ends      each end is the Slider's thumb: a vertical pill (a 1px stroke
 *             round the card's surface) that doesn't grow on hover and is
 *             1px in a side under a press (pointer, key or touch), with the
 *             keyboard's ring (no ring after a pointer).
 *             Its hit area is 24px across and the strip's height, bigger
 *             than the pill; a press anywhere in it takes the end, the
 *             nearer one where two areas meet, and keeps the offset the
 *             press landed at, so nothing jumps under the pointer
 *   keys      the window: Left and Right move it a bucket, Shift with them
 *             widens or narrows it at its end, Page Up and Down move it its
 *             own width, Home and End take it to the ends. Each end, as a
 *             slider's thumb: Left and Right move it a bucket (Shift: ten),
 *             Page Up and Down ten, Home and End as far as it goes
 *   pointers  one at a time, by its pointer id, as the Slider takes one: a
 *             second press (another finger) is not heard while one is in
 *             hand, and another pointer's moves, release or cancel neither
 *             take the drag nor leave an end's active or press state behind
 *   a11y      the window and each end are sliders, read as times
 *             (`aria-valuetext`); the strip's drawing is decoration
 *   direction the strip stays left to right with the plot, and so do the
 *             arrows
 *   motion    a range change is the reader's own hand on the plot: the
 *             window and the plot land at once, at every level; the end's
 *             press eases on a motion token, and not at all under reduced
 *             motion
 * ========================================================================== */

export interface RangeBrushProps {
  model: AreaModel;
  /** The range in view. */
  view: readonly [number, number];
  onChange: (range: AreaRange) => void;
  theme: ChartTheme;
  format: ChartFormat;
  words: AreaLabels;
  /** How far in from the plot's left edge the data starts, px: the strip starts there too, so a time is at one x in both. */
  inset?: number;
}

/** The card's surface, over the strip outside the range. */
const SHADE = chartColorVar('surface');
/** The strip's drawing's height, px. */
const STRIP_HEIGHT = 28;
/** The overview's lines sit this far inside the strip, px. */
const STRIP_INSET = 4;

/** What the pointer in hand is doing, and which pointer it is: the others are not heard. */
type Drag = { id: number } & (
  | { kind: 'move'; x: number; from: AreaRange }
  /** An end in hand; `grab` is how far the press landed from its center, px. */
  | { kind: 'start' | 'end'; grab: number }
  /** Two ends on one spot: the first move says which. */
  | { kind: 'pending'; x: number }
);

type Edge = 'start' | 'end';

/** An end's `data-` name for its press state on the strip. */
const PRESS = { start: 'pressStart', end: 'pressEnd' } as const;

/** The range selector under an area chart's plot. */
export function RangeBrush({
  model,
  view,
  onChange,
  theme,
  format,
  words,
  inset = 0,
}: RangeBrushProps) {
  const track = useRef<HTMLDivElement>(null);
  const level = useChartMotionLevel(track);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) {
      return;
    }
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const [lo, hi] = model.extent;
  const span = Math.max(1, hi - lo);
  const step = dataStep(model);
  const bounds: RangeBounds = {
    extent: model.extent,
    bucket: bucketFor(step, view[1] - view[0], width),
    least: step,
  };
  const x = (t: number) => ((t - lo) / span) * width;
  const timeAt = (px: number) => lo + (px / Math.max(1, width)) * span;

  const live = useLatest({ view, bounds, onChange });
  const drag = useRef<Drag | null>(null);
  const send = useCallback(
    (next: AreaRange) => {
      const { view: v, onChange: change } = live.current;
      if (next[0] !== v[0] || next[1] !== v[1]) {
        change(next);
      }
    },
    [live]
  );
  const left = x(view[0]);
  const right = x(view[1]);
  const pointerX = (e: PointerEvent) =>
    e.clientX - (track.current?.getBoundingClientRect().left ?? 0);

  // The strip's state for the ends, as the Slider keeps its own: written
  // straight on the strip so a drag re-renders nothing but the range.
  const setData = (name: string, value: string | null) => {
    const el = track.current;
    if (!el) {
      return;
    }
    if (value === null) {
      delete el.dataset[name];
    } else {
      el.dataset[name] = value;
    }
  };
  const handleOf = (edge: Edge) =>
    track.current?.querySelector<HTMLElement>(`[data-part="${edge}"]`);
  /** Holds an end: the one in hand is drawn over the other, and the press is its own. */
  const grabEdge = (edge: Edge, touch: boolean) => {
    setData('active', edge);
    setData(PRESS[edge], touch ? 'inset' : 'pointer');
    if (!touch) {
      setData('hover', edge);
    }
    handleOf(edge)?.focus({ preventScroll: true });
    // A script focus can inherit "visible" from an earlier key: it's the pointer.
    setData('input', 'pointer');
  };
  const letGo = () => {
    drag.current = null;
    setData('active', null);
    setData(PRESS.start, null);
    setData(PRESS.end, null);
  };

  const onPointerDown = (e: PointerEvent<HTMLElement>) => {
    // One pointer at a time, as the Slider takes one: a second press (another
    // finger, another button) is not heard while one is in hand.
    if (e.button !== 0 || drag.current) {
      return;
    }
    const id = e.pointerId;
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-part]'
    );
    const part = target?.dataset.part;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const px = pointerX(e);
    const touch = e.pointerType === 'touch';
    // An end's hit area is bigger than the end: a press in it is the end's.
    // (The end's own box is its hit area: a press that lands on it is its, too.)
    const hit =
      edgeAt(px, left, right) ??
      (part === 'start' || part === 'end' ? { edge: part, tie: false } : null);
    let focus: HTMLElement | null | undefined = target;
    if (hit) {
      const at = hit.edge === 'start' ? left : right;
      const near = Math.abs(px - at) <= HANDLE_HIT / 2;
      if (hit.tie) {
        drag.current = { id, kind: 'pending', x: px };
        setData(PRESS.end, touch ? 'inset' : 'pointer');
        focus = handleOf('end');
      } else {
        drag.current = { id, kind: hit.edge, grab: near ? px - at : 0 };
        grabEdge(hit.edge, touch);
        focus = null;
      }
    } else if (part === 'window') {
      drag.current = { id, kind: 'move', x: px, from: view };
    } else {
      // The strip: the window comes to the press, centered on it.
      const half = (view[1] - view[0]) / 2;
      const next = moveRange(view, timeAt(px) - half - view[0], bounds);
      send(next);
      drag.current = { id, kind: 'move', x: px, from: next };
    }
    // Cancelling the press keeps the page from selecting text or starting a
    // native drag, and with it the press's own focus: so the part pressed
    // takes focus here, and the arrow keys then nudge it.
    e.preventDefault();
    focus?.focus({ preventScroll: true });
    if (drag.current?.kind === 'pending') {
      setData('input', 'pointer');
    }
  };
  const onPointerMove = (e: PointerEvent<HTMLElement>) => {
    const px = pointerX(e);
    const d = drag.current;
    if (d && e.pointerId !== d.id) {
      return;
    }
    if (!d) {
      // The hover is the hit area's, so it agrees with the press on which
      // end a pointer between two would take. Touch has none.
      if (e.pointerType !== 'touch') {
        const hit = edgeAt(px, left, right);
        setData('hover', hit ? hit.edge : null);
      }
      return;
    }
    const { view: v, bounds: b } = live.current;
    if (d.kind === 'pending') {
      // Two ends on one spot: the way the pointer goes says which it is.
      if (Math.abs(px - d.x) < 1) {
        return;
      }
      const edge: Edge = px < d.x ? 'start' : 'end';
      const touch = e.pointerType === 'touch';
      setData(PRESS.end, null);
      grabEdge(edge, touch);
      drag.current = {
        id: d.id,
        kind: edge,
        grab: d.x - (edge === 'start' ? left : right),
      };
      send(setEdge(v, edge, timeAt(px - drag.current.grab), b));
    } else if (d.kind === 'move') {
      send(moveRange(d.from, ((px - d.x) / Math.max(1, width)) * span, b));
    } else {
      // The end keeps the offset the press landed at: no jump under the pointer.
      send(setEdge(v, d.kind, timeAt(px - d.grab), b));
    }
  };
  /** The pointer in hand lets go; another pointer's end, cancel or lost capture is not its. */
  const onPointerEnd = (e: PointerEvent<HTMLElement>) => {
    if (drag.current && e.pointerId !== drag.current.id) {
      return;
    }
    letGo();
  };
  const onPointerLeave = () => {
    if (!drag.current) {
      setData('hover', null);
    }
  };

  const onWindowKey = (e: KeyboardEvent<HTMLElement>) => {
    const edit = rangeKey(e.key, e.shiftKey, bounds.bucket, view[1] - view[0]);
    if (!edit) {
      return;
    }
    e.preventDefault();
    send(applyRangeKey(view, edit, bounds));
  };
  const onEdgeKey = (edge: Edge) => (e: KeyboardEvent<HTMLElement>) => {
    const next = edgeKey(view, edge, e.key, e.shiftKey, bounds);
    if (!next) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    // A key presses the end with no hover: it goes 1px in until the key
    // comes up, and the keyboard's ring shows.
    setData(PRESS[edge], 'inset');
    setData('input', null);
    send(next);
  };
  // The keyboard's ring shows for a focus that came by key (Tab), not after a pointer.
  const onEdgeFocus = (e: FocusEvent<HTMLElement>) => {
    try {
      if (e.currentTarget.matches(':focus-visible')) {
        setData('input', null);
      }
    } catch {
      // No :focus-visible here: the ring keeps its last say.
    }
  };
  const onEdgeKeyUp = (edge: Edge) => () => {
    if (!drag.current) {
      setData(PRESS[edge], null);
    }
  };

  const spanText = words.span(
    timeText(view[0], format),
    timeText(view[1], format)
  );
  const count = model.series.length;
  const yOf = (v: number) => {
    const [d0, d1] = model.domain;
    const k = d1 === d0 ? 0 : (v - d0) / (d1 - d0);
    return STRIP_INSET + (1 - k) * (STRIP_HEIGHT - 2 * STRIP_INSET);
  };
  const path = (pts: readonly { x: number; y: number }[]) =>
    pts.map((p) => `${x(p.x).toFixed(1)},${yOf(p.y).toFixed(1)}`).join(' ');
  const whole = view[0] <= lo && view[1] >= hi;
  // An end's box is 24px across (its hit area) and its pill 9px, centered on
  // a whole pixel's middle so the 1px stroke and the center land on whole
  // pixels: the start on the window's left border, the end on its right.
  const handleAt = (edge: Edge) =>
    edge === 'start' ? Math.round(left) + 0.5 : Math.round(right) - 0.5;

  return (
    <div
      className="cds-area-chart__range"
      dir="ltr"
      style={
        {
          paddingInlineStart: PLOT_PAD.left + inset,
          paddingInlineEnd: PLOT_PAD.right,
          // The surface inside an end's stroke and between it and its ring.
          '--cds-area-range-surface': SHADE,
        } as CSSProperties
      }>
      <div
        ref={track}
        className="cds-area-chart__range-track"
        data-whole={whole ? '' : undefined}
        data-level={level}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerLeave={onPointerLeave}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onLostPointerCapture={onPointerEnd}>
        {width > 0 ? (
          <svg
            className="cds-area-chart__range-overview"
            width={width}
            height={STRIP_HEIGHT}
            aria-hidden="true">
            {model.lines.map((line) => {
              const ink = seriesInk(
                theme,
                count,
                line.index,
                !!line.grouped,
                model.category
              );
              return (
                <g key={line.id}>
                  <polyline
                    points={path(line.measured)}
                    fill="none"
                    stroke={ink.line}
                    strokeWidth={1}
                  />
                  {model.projects ? (
                    <polyline
                      points={path(line.projected)}
                      fill="none"
                      stroke={ink.projected}
                      strokeWidth={1.5}
                      strokeDasharray="0 3"
                      strokeLinecap="round"
                    />
                  ) : null}
                </g>
              );
            })}
          </svg>
        ) : null}
        <span
          className="cds-area-chart__range-shade"
          aria-hidden="true"
          style={{
            backgroundColor: SHADE,
            insetInlineStart: 0,
            inlineSize: Math.max(0, left),
          }}
        />
        <span
          className="cds-area-chart__range-shade"
          aria-hidden="true"
          style={{
            backgroundColor: SHADE,
            insetInlineStart: right,
            inlineSize: Math.max(0, width - right),
          }}
        />
        <span
          className="cds-area-chart__range-window"
          data-part="window"
          role="slider"
          tabIndex={0}
          aria-label={words.range}
          aria-valuemin={lo}
          aria-valuemax={hi}
          aria-valuenow={view[0]}
          aria-valuetext={spanText}
          onKeyDown={onWindowKey}
          style={{
            insetInlineStart: left,
            inlineSize: Math.max(0, right - left),
          }}
        />
        <span
          className="cds-area-chart__range-handle"
          style={{ insetInlineStart: handleAt('start') }}
          data-part="start"
          data-edge="start"
          role="slider"
          tabIndex={0}
          aria-label={words.rangeStart}
          aria-valuemin={lo}
          aria-valuemax={view[1]}
          aria-valuenow={view[0]}
          aria-valuetext={timeText(view[0], format)}
          onKeyDown={onEdgeKey('start')}
          onKeyUp={onEdgeKeyUp('start')}
          onBlur={onEdgeKeyUp('start')}
          onFocus={onEdgeFocus}
        />
        <span
          className="cds-area-chart__range-handle"
          style={{ insetInlineStart: handleAt('end') }}
          data-part="end"
          data-edge="end"
          role="slider"
          tabIndex={0}
          aria-label={words.rangeEnd}
          aria-valuemin={view[0]}
          aria-valuemax={hi}
          aria-valuenow={view[1]}
          aria-valuetext={timeText(view[1], format)}
          onKeyDown={onEdgeKey('end')}
          onKeyUp={onEdgeKeyUp('end')}
          onBlur={onEdgeKeyUp('end')}
          onFocus={onEdgeFocus}
        />
      </div>
    </div>
  );
}
