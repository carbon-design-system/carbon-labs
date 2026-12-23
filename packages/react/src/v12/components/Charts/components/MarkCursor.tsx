/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type HTMLAttributes,
  type KeyboardEvent,
} from 'react';
import { useSelectionList } from '@carbon-labs/react-selection-kit/list';
import { assignRef, cx, useAnnouncer } from '@carbon-labs/react-util';
import {
  durationStepForDistance,
  motionTokens,
  useLatest,
  usePrefersReducedMotion,
} from '@carbon-labs/v12-motion';
import { CHART_DESIGN } from './design';
import type { SeriesLegendSeries, SeriesLegendState } from './legend';
import { chartCurve, chartMotionLevel } from './motion';
import './cursor.scss';

/* ============================================================================
 * MarkCursor: the keyboard's way into a plot. It lies over the plot, takes
 * no pointer, and draws only its own focus indicator; the plot shows what
 * the cursor is on (`onMove`).
 *
 *   a11y      a listbox with one option per x position, on the selection
 *             list model: one tab stop, real focus on the option, each named
 *             by `describe` (the x label, the series, the value). The series
 *             changes under a held focus, so that change is announced
 *   keys      Left and Right along x, Home and End to its ends; Up and Down
 *             between the visible series at that x; Escape puts the cursor
 *             away and keeps the focus
 *   focus     entering, the cursor is where it last was, or at the start
 *   direction the plot stays left to right in a right-to-left page, and so
 *             do Left and Right
 *   legend    with a legend's state, hidden series are skipped and the
 *             cursor's series is the one in focus
 *   motion    the indicator appears at once. Between columns it moves from
 *             where it is, its duration from the distance left, never
 *             longer than the plot's hover slide
 *   reduced   the indicator lands at once, at the reduced level and `none`
 * ========================================================================== */

/** Where the cursor is: an x position and a series. */
export interface MarkCursorPosition {
  /** The x position, from 0. */
  index: number;
  seriesId: string;
}

/** A column's span along x, as shares of the plot's width from its left. */
export interface MarkCursorColumn {
  start: number;
  end: number;
}

export interface MarkCursorProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> {
  /** The plot's name, for the list of its positions. */
  label: string;
  /** How many x positions the plot has. */
  columns: number;
  /** The plot's series, in the legend's order. */
  series: readonly SeriesLegendSeries[];
  /** A position in words: its x label, its series and its value. */
  describe: (position: MarkCursorPosition) => string;
  /** The cursor moved, or left (null). Show the position's band and tooltip here. */
  onMove?: (position: MarkCursorPosition | null) => void;
  /** The legend's state: its hidden series are skipped, and the cursor's series takes its focus. */
  legend?: SeriesLegendState;
  /** Each column's span. Default: equal columns across the plot. */
  columnAt?: (index: number) => MarkCursorColumn;
}

/** A share as a percentage, at four places at most. */
const percent = (share: number) => `${+(share * 100).toFixed(4)}%`;

/** A column as its inline position and size. */
const span = ({ start, end }: MarkCursorColumn) => ({
  insetInlineStart: percent(start),
  inlineSize: percent(end - start),
});

/** A plot's keyboard cursor: one tab stop, and a roving position over its marks. */
export const MarkCursor = forwardRef<HTMLDivElement, MarkCursorProps>(
  function MarkCursor(
    {
      label,
      columns,
      series,
      describe,
      onMove,
      legend,
      columnAt,
      className,
      onKeyDown,
      onFocus,
      onBlur,
      ...rest
    },
    ref
  ) {
    const reduced = usePrefersReducedMotion();
    const root = useRef<HTMLDivElement | null>(null);
    const ring = useRef<HTMLSpanElement>(null);
    const options = useRef<(HTMLDivElement | null)[]>([]);
    // The last position stays when the cursor is put away, for its return.
    const [index, setIndex] = useState(-1);
    const [seriesId, setSeriesId] = useState<string | null>(null);
    const [on, setOn] = useState(false);
    const { announce, clear, regions } = useAnnouncer();

    const visible = legend
      ? series.filter((s) => !legend.hidden.has(s.id))
      : series;
    const current = visible.find((s) => s.id === seriesId) ?? visible[0];
    const at = Math.min(index, columns - 1);
    const shown = on && at >= 0 && !!current;
    const column = useCallback(
      (i: number): MarkCursorColumn =>
        columnAt?.(i) ?? { start: i / columns, end: (i + 1) / columns },
      [columnAt, columns]
    );

    // The plot and the legend hear of each move, and of the cursor leaving.
    const latest = useLatest({ onMove, legend });
    const told = useRef<string | null>(null);
    const movedTo = shown ? at : -1;
    const movedOn = shown && current ? current.id : null;
    useEffect(() => {
      const key = movedOn === null ? null : `${movedTo}:${movedOn}`;
      if (key === told.current) {
        return;
      }
      told.current = key;
      latest.current.onMove?.(
        movedOn === null ? null : { index: movedTo, seriesId: movedOn }
      );
      latest.current.legend?.point(movedOn);
    }, [movedTo, movedOn, latest]);

    // A listbox along x: its tab stop, its option semantics and its keys.
    // Under the plot's `dir="ltr"` Left and Right follow the plot.
    const list = useSelectionList({
      role: 'listbox',
      orientation: 'horizontal',
      selected: at,
      count: columns,
      isDisabled: () => false,
      wrap: false,
      focus: (i) => options.current[i]?.focus(),
      select: (i) => {
        // The focus moves to an option that names itself.
        clear();
        setIndex(i);
        setOn(true);
      },
    });

    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e);
      const option = (e.target as Element).closest<HTMLElement>(
        '[role="option"]'
      );
      if (
        !option ||
        !current ||
        e.defaultPrevented ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey
      ) {
        return;
      }
      const from = Number(option.dataset.index);
      if (e.key === 'Escape') {
        // Only the cursor's own Escape: with it away, the key goes on.
        if (on) {
          e.preventDefault();
          e.stopPropagation();
          clear();
          setOn(false);
        }
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const step = e.key === 'ArrowDown' ? 1 : -1;
        const next =
          visible[
            Math.min(
              visible.length - 1,
              Math.max(0, visible.indexOf(current) + step)
            )
          ];
        setSeriesId(next.id);
        setIndex(from);
        setOn(true);
        // The focus stays on its option: its new name is said here.
        announce(describe({ index: from, seriesId: next.id }));
        return;
      }
      list.onKeyDown(e, from);
    };

    const handleFocus = (e: FocusEvent<HTMLDivElement>) => {
      onFocus?.(e);
      const option = (e.target as Element).closest<HTMLElement>(
        '[role="option"]'
      );
      if (option) {
        setIndex(Number(option.dataset.index));
        setOn(true);
      }
    };

    const handleBlur = (e: FocusEvent<HTMLDivElement>) => {
      onBlur?.(e);
      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
        clear();
        setOn(false);
      }
    };

    // The indicator: placed at once when it appears; after that it moves
    // from where it is drawn, a turn mid-move included.
    const placed = useRef(false);
    const move = useRef<Animation | null>(null);
    useLayoutEffect(() => {
      const el = ring.current;
      if (!el || movedTo < 0) {
        move.current?.cancel();
        placed.current = false;
        return;
      }
      const before = placed.current ? el.getBoundingClientRect() : null;
      move.current?.cancel();
      Object.assign(el.style, span(column(movedTo)));
      placed.current = true;
      if (
        !before ||
        typeof el.animate !== 'function' ||
        chartMotionLevel(root.current, reduced) !== 'full'
      ) {
        return;
      }
      const after = el.getBoundingClientRect();
      const travel = before.left - after.left;
      if (!travel && before.width === after.width) {
        return;
      }
      const { slide, slideEasing } = CHART_DESIGN.hover;
      move.current = el.animate(
        [
          {
            transform: `translateX(${travel}px)`,
            inlineSize: `${before.width}px`,
          },
          { transform: 'translateX(0)', inlineSize: `${after.width}px` },
        ],
        {
          duration: Math.min(
            motionTokens.duration[durationStepForDistance(travel)],
            motionTokens.duration[slide]
          ),
          easing: chartCurve(slideEasing).css,
        }
      );
    }, [movedTo, column, reduced]);

    const setRoot = useCallback(
      (el: HTMLDivElement | null) => {
        root.current = el;
        assignRef(ref, el);
      },
      [ref]
    );

    if (!current || columns < 1) {
      return null;
    }

    return (
      <div
        {...rest}
        ref={setRoot}
        // The plot's axes run left to right in either direction.
        dir="ltr"
        className={cx('cds-chart-cursor', className)}
        onKeyDown={handleKeyDown}
        onFocus={handleFocus}
        onBlur={handleBlur}>
        <div
          {...list.listProps}
          aria-label={label}
          className="cds-chart-cursor__columns">
          {Array.from({ length: columns }, (_, i) => (
            <div
              key={i}
              {...list.itemProps(i, {
                selected: i === at,
                tabStop: i === list.tabStop,
              })}
              ref={(el) => {
                options.current[i] = el;
              }}
              aria-label={describe({ index: i, seriesId: current.id })}
              className="cds-chart-cursor__column"
              style={span(column(i))}
            />
          ))}
        </div>
        <span
          ref={ring}
          className="cds-chart-cursor__ring"
          data-shown={shown ? '' : undefined}
          aria-hidden="true"
        />
        {regions}
      </div>
    );
  }
);
MarkCursor.displayName = 'MarkCursor';
