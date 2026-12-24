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
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { StatusMark } from '@carbon-labs/react-feedback';
import { useSelectionList } from '@carbon-labs/react-selection-kit/list';
import { assignRef, cx } from '@carbon-labs/react-util';
import {
  attachRollover,
  useLatest,
  usePrefersReducedMotion,
} from '@carbon-labs/v12-motion';
import { chartColorVar } from './color';
import { CHART_DESIGN } from './design';
import { chartMotionLevel } from './motion';
import type { SeriesLegendState } from './legend';
import { swatchSvg, type SwatchOptions } from './swatch';
import './legend.scss';

/* ============================================================================
 * SeriesLegend: a chart's legend, as chips that show and hide a series or as
 * plain rows. Its state is `useSeriesLegend`'s, which the plot reads too.
 *
 *   chip      the series key drawn as its mark looks, the label in the
 *             card's caption style, an optional value
 *   focus     while one series is in focus (its chip pointed at or holding
 *             the keyboard's focus, or its marks pointed at in the plot) the
 *             other chips' content steps down to the legend's dim, and the
 *             focused series' key and marks take 1px more stroke, on the
 *             hover highlight's clock, with the marks
 *   hover     the rollover: a solid fill, its press and its release. No
 *             growth: a swept row would swell chip by chip. Keyboard focus
 *             takes the fill and the kit's ring, inside the chip
 *   on / off  a toggle button (`aria-pressed`). Off, the key is an outline
 *             in the series color and the content sits at the dim. It
 *             switches at once, at every motion level
 *   last      the last visible series stays: its chip is `aria-disabled`,
 *             and pointing at it still focuses its series
 *   keys      one tab stop for the group; the arrows move between chips,
 *             mirrored right to left; Home and End. Enter or Space toggles
 *   static    rows in a list, with no chips: nothing hides
 *   a11y      chips: a toolbar of toggle buttons, named by `label`. Rows: a
 *             named list
 *   reduced   the dim and the weight fade on the reduced clock, and the
 *             fill lands at once; at `none` all of it lands at once
 * ========================================================================== */

/** One series in the legend. */
export interface SeriesLegendItem {
  /** The series' id, as `useSeriesLegend` has it. */
  id: string;
  label: string;
  /** The chip's accessible name, when the label alone is not it: "Other, 4 series" for the label "Other (4)". Chips only; it starts with the label's word. */
  name?: string;
  /** A value after the label. */
  value?: ReactNode;
  /** The series key, as SVG: `swatchSvg`, or a chart's own key, which takes the focus's added stroke from `--cds-chart-swatch-weight`. It is written as markup: never pass text from data. */
  swatch: string;
  /** The series color, for the key's outline when the series is off. */
  color: string;
  /** The key's footprint: the band and line keys' 14 by 6 (default), or the bar key's 8 by 8. */
  area?: SwatchOptions['area'];
  /** A status of the series: its mark beside the label, named by `label`. `edge` outlines a mark, and its key, where the status color alone is faint. */
  status?: {
    kind: 'success' | 'warning' | 'danger';
    label: string;
    edge?: string;
  };
}

export interface SeriesLegendProps extends Omit<
  HTMLAttributes<HTMLElement>,
  'children'
> {
  /** The legend's state, from `useSeriesLegend`. */
  legend: SeriesLegendState;
  /** The series, in the order they are drawn. */
  items: readonly SeriesLegendItem[];
  /** The legend's name. Default "Series". */
  label?: string;
}

/** What the stylesheet reads: the dim, and the caption style outside a card. */
const VARS = {
  '--cds-chart-legend-off': CHART_DESIGN.legend.off,
  '--cds-chart-legend-size': `${CHART_DESIGN.type.sm.caption}px`,
  '--cds-chart-legend-line': `${CHART_DESIGN.type.sm.captionLine}px`,
  '--cds-chart-legend-tracking': `${CHART_DESIGN.tracking.caption}em`,
  '--cds-chart-legend-color': chartColorVar(CHART_DESIGN.color.text.caption),
  '--cds-chart-legend-value': chartColorVar(CHART_DESIGN.color.text.primary),
} as CSSProperties;

/** A chip's or a row's content: the key, the label and the value. */
function Content({ item, on }: { item: SeriesLegendItem; on: boolean }) {
  const edge = item.status?.edge;
  return (
    <span
      className={cx(
        'cds-chart-legend__content',
        edge && 'cds-chart-legend__content--edged'
      )}
      style={
        edge
          ? ({ '--cds-chart-legend-edge': edge } as CSSProperties)
          : undefined
      }>
      <span
        className="cds-chart-legend__key"
        aria-hidden="true"
        dangerouslySetInnerHTML={{
          __html: on
            ? item.swatch
            : swatchSvg('outline', item.color, { area: item.area }),
        }}
      />
      <span className="cds-chart-legend__label">
        {item.label}
        {item.status ? (
          <StatusMark
            kind={item.status.kind === 'danger' ? 'error' : item.status.kind}
            description={item.status.label}
            size={16}
            arriveAfter={null}
          />
        ) : null}
      </span>
      {item.value != null ? (
        <span className="cds-chart-legend__value">{item.value}</span>
      ) : null}
    </span>
  );
}

/** A chart's legend: chips that show and hide a series, or plain rows. */
export const SeriesLegend = forwardRef<HTMLElement, SeriesLegendProps>(
  function SeriesLegend(
    { legend, items, label = 'Series', className, style, onKeyDown, ...rest },
    ref
  ) {
    const { legendProps, hidden } = legend;
    const chips = useRef<(HTMLButtonElement | null)[]>([]);
    // The chip the keyboard last focused holds the group's tab stop.
    const [active, setActive] = useState(0);
    // The chip under the pointer, and the one with the keyboard's focus.
    const pointed = useRef<{ hover: string | null; key: string | null }>({
      hover: null,
      key: null,
    });
    const point = (next: Partial<typeof pointed.current>) => {
      Object.assign(pointed.current, next);
      legendProps.onChipFocus(pointed.current.hover ?? pointed.current.key);
    };

    // A legend that goes away holds no series in focus.
    useEffect(() => () => legendProps.onChipFocus(null), [legendProps]);

    // The chips' hover, press and release: the kit's rollover, at the
    // legend's motion level.
    const root = useRef<HTMLElement | null>(null);
    const reduced = useLatest(usePrefersReducedMotion());
    const chipsMode = legend.mode === 'chips';
    useEffect(() => {
      const el = root.current;
      if (!el || !chipsMode) {
        return;
      }
      return attachRollover(el, {
        selector: '.cds-chart-legend__chip',
        // The Tag's hover and press (legend.scss), not matched lightness.
        colors: 'tokens',
        level: () => chartMotionLevel(el, reduced.current),
      });
    }, [chipsMode, reduced]);

    const setRoot = useCallback(
      (el: HTMLElement | null) => {
        root.current = el;
        legendProps.ref(el);
        assignRef(ref, el);
      },
      [legendProps, ref]
    );

    // The selection list model's tab stop and keys. Its roles (tabs, radios,
    // options) are not a toggle button's, so none of its ARIA is spread: the
    // group is a toolbar and each chip keeps `aria-pressed`.
    const list = useSelectionList({
      role: 'radiogroup',
      orientation: 'horizontal',
      selected: active,
      count: items.length,
      // The last visible chip stays in the arrows' path.
      isDisabled: () => false,
      wrap: false,
      activation: 'manual',
      focus: (i) => chips.current[i]?.focus(),
      select: () => {},
    });

    const vars = { ...VARS, ...style } as CSSProperties;

    if (legend.mode !== 'chips') {
      return (
        <ul
          {...(rest as HTMLAttributes<HTMLUListElement>)}
          ref={setRoot}
          aria-label={label}
          className={cx(
            'cds-chart-legend',
            'cds-chart-legend--static',
            className
          )}
          style={vars}
          onKeyDown={onKeyDown}>
          {items.map((item) => (
            <li key={item.id} className="cds-chart-legend__row">
              <Content item={item} on />
            </li>
          ))}
        </ul>
      );
    }

    const visible = items.filter((item) => !hidden.has(item.id)).length;
    const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(e);
      const chip = (e.target as Element).closest<HTMLElement>('[data-index]');
      // A key with a modifier is the browser's, or the page's.
      if (chip && !(e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey)) {
        list.onKeyDown(e, Number(chip.dataset.index));
      }
    };

    return (
      <div
        {...(rest as HTMLAttributes<HTMLDivElement>)}
        ref={setRoot}
        role="toolbar"
        aria-label={label}
        className={cx('cds-chart-legend', 'cds-chart-legend--chips', className)}
        style={vars}
        onKeyDown={handleKeyDown}>
        {items.map((item, i) => {
          const on = !hidden.has(item.id);
          const last = on && visible <= 1;
          return (
            <button
              key={item.id}
              ref={(el) => {
                chips.current[i] = el;
                legendProps.chipRef(item.id)(el);
              }}
              type="button"
              className="cds-chart-legend__chip"
              aria-pressed={on}
              aria-label={item.name}
              aria-disabled={last || undefined}
              tabIndex={i === list.tabStop ? 0 : -1}
              data-index={i}
              onClick={() => {
                if (!last) {
                  legend.toggle(item.id);
                }
              }}
              onPointerEnter={(e) => {
                // A touch leaves no pointer resting on the chip.
                if (e.pointerType !== 'touch') {
                  point({ hover: item.id });
                }
              }}
              onPointerLeave={() => {
                if (pointed.current.hover === item.id) {
                  point({ hover: null });
                }
              }}
              onFocus={(e) => {
                setActive(i);
                // A click's focus does not hold the series in focus.
                if (e.currentTarget.matches(':focus-visible')) {
                  point({ key: item.id });
                }
              }}
              onBlur={() => {
                if (pointed.current.key === item.id) {
                  point({ key: null });
                }
              }}>
              <Content item={item} on={on} />
            </button>
          );
        })}
      </div>
    );
  }
);
SeriesLegend.displayName = 'SeriesLegend';
