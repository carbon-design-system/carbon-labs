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
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
} from 'react';
import { assignRef, cx } from '@carbon-labs/react-util';
import { cardGridColumns, cardGridSpansLast, lengthToPx } from './columns';
import './card-grid.scss';

/* ============================================================================
 * CardGrid: cards in columns set from the grid's own width.
 *
 *   columns  the most columns of at least `minColumn` that fit its width
 *            (not the viewport's: a panel that pushes the page narrows it),
 *            at most `maxColumns`. A count that would leave one card alone
 *            on the last row takes fewer columns (`cardGridColumns`); at
 *            two, the last card spans the row
 *   rows     every card in a row is as tall as the row
 *   span     a child with `data-span="2"` takes that many columns, as many
 *            as the grid has at most (1 to 6)
 *   gap      a spacing step, `05` by default
 *   first    the columns are set before the first paint (a layout effect)
 *            and kept by a ResizeObserver; rendered on a server, or where
 *            it cannot measure, the grid is the CSS's auto-fit columns
 * ========================================================================== */

/** The spacing steps a gap takes: Carbon's `spacing-01` to `spacing-09`. */
export type CardGridGap =
  | '01'
  | '02'
  | '03'
  | '04'
  | '05'
  | '06'
  | '07'
  | '08'
  | '09';

export interface CardGridProps extends HTMLAttributes<HTMLDivElement> {
  /** The cards. */
  children?: ReactNode;
  /** The least width of a column: a number of px, or a string in `rem` or `px`. Default `20rem`. */
  minColumn?: number | string;
  /** The most columns. Default 4. */
  maxColumns?: number;
  /** The space between cards: a spacing step. Default `05`. */
  gap?: CardGridGap;
}

/** What a measure decides. */
interface Layout {
  columns: number;
  spansLast: boolean;
}

// useLayoutEffect warns during SSR on React 18; nothing runs there anyway.
const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/** The most columns a child's `data-span` is read for. */
const MAX_SPAN = 6;

/**
 * How many columns a child takes: its `data-span`, 1 by default.
 *
 * @param child The child.
 * @returns The span, 1 to 6.
 */
function spanOf(child: Element): number {
  const span = Math.floor(Number(child.getAttribute('data-span')));
  return span >= 1 ? Math.min(span, MAX_SPAN) : 1;
}

/**
 * The elements that take a place in the grid for one of its children: itself,
 * or, when it has no box of its own (`display: contents`, as a chart card's
 * theme zone and skeleton are), what it wraps. None when it is not shown.
 *
 * @param element The child.
 * @param wrappers Where the elements with no box are noted.
 * @returns The boxes, in order.
 */
function boxesOf(element: Element, wrappers: Set<Node>): Element[] {
  if (element.hasAttribute('hidden')) {
    return [];
  }
  const { display } = getComputedStyle(element);
  if (display === 'none') {
    return [];
  }
  if (display !== 'contents') {
    return [element];
  }
  wrappers.add(element);
  return Array.from(element.children).flatMap((child) =>
    boxesOf(child, wrappers)
  );
}

/**
 * The grid's content width, px.
 *
 * @param grid The grid.
 * @param style Its computed style.
 * @returns The width.
 */
function contentWidth(grid: HTMLElement, style: CSSStyleDeclaration): number {
  return (
    grid.clientWidth -
    (parseFloat(style.paddingLeft) || 0) -
    (parseFloat(style.paddingRight) || 0)
  );
}

/**
 * Cards in columns set from the grid's own width, every card as tall as its
 * row, and, with cards of one column each, no card alone on the last row.
 */
export const CardGrid = forwardRef<HTMLDivElement, CardGridProps>(
  function CardGrid(
    {
      children,
      minColumn = '20rem',
      maxColumns = 4,
      gap = '05',
      className,
      style,
      ...rest
    },
    ref
  ) {
    const grid = useRef<HTMLDivElement | null>(null);
    // What the grid is set to now. Written to the element itself, not held in
    // state: a width that moves the count renders nothing again.
    const layout = useRef<Layout | null>(null);
    // The elements in the grid with no box of their own: what changes inside
    // one changes what the grid lays out.
    const wrappers = useRef<Set<Node>>(new Set());
    // The box marked to take the row, to unmark when another does.
    const marked = useRef<Element | null>(null);
    const mark = useCallback((box: Element | null) => {
      if (marked.current !== box) {
        marked.current?.removeAttribute('data-card-grid-last');
        marked.current = box;
      }
      box?.toggleAttribute('data-card-grid-last', true);
    }, []);

    const measure = useCallback(() => {
      const el = grid.current;
      if (!el) {
        return;
      }
      const css = getComputedStyle(el);
      const width = contentWidth(el, css);
      const root = parseFloat(
        getComputedStyle(document.documentElement).fontSize
      );
      const least = lengthToPx(minColumn, root || 16);
      // A length that is not px or rem is not measured: the CSS's columns.
      if (least == null) {
        layout.current = null;
        el.removeAttribute('data-columns');
        el.removeAttribute('data-span-last');
        el.style.removeProperty('--cds-card-grid-columns');
        mark(null);
        return;
      }
      // Not laid out (hidden): what it was set to stands until there is a
      // width to measure.
      if (!(width > 0)) {
        return;
      }
      wrappers.current = new Set();
      const boxes = Array.from(el.children).flatMap((child) =>
        boxesOf(child, wrappers.current)
      );
      const spans = boxes.map(spanOf);
      // The places the cards take in a grid of `columns`: a card takes no
      // more than all of them, as the CSS gives it the row.
      const places = (columns: number) =>
        spans.reduce((sum, span) => sum + Math.min(span, columns), 0);
      const options = {
        minColumn: least,
        maxColumns,
        gap: parseFloat(css.columnGap) || 0,
      };
      // The places depend on the columns, so from the most there could be,
      // take the first count that the rule keeps for its own places.
      let columns = Math.max(
        1,
        Math.min(Math.floor(maxColumns) || 1, places(MAX_SPAN))
      );
      while (
        columns > 1 &&
        cardGridColumns(width, places(columns), {
          ...options,
          maxColumns: columns,
        }) !== columns
      ) {
        columns--;
      }
      const spansLast =
        cardGridSpansLast(columns, places(columns)) &&
        spans[spans.length - 1] === 1;
      // The last card shown, marked for the CSS to give it the row (a hidden
      // one after it does not count, and a card can be replaced). The box
      // itself: a wrapper with none cannot take a row.
      mark(spansLast ? (boxes[boxes.length - 1] ?? null) : null);
      // The same answer is no change: a width that moves within one count of
      // columns writes nothing.
      const was = layout.current;
      if (was && was.columns === columns && was.spansLast === spansLast) {
        return;
      }
      layout.current = { columns, spansLast };
      el.setAttribute('data-columns', String(columns));
      el.style.setProperty('--cds-card-grid-columns', String(columns));
      if (spansLast) {
        el.setAttribute('data-span-last', '');
      } else {
        el.removeAttribute('data-span-last');
      }
    }, [mark, minColumn, maxColumns]);

    // Before the first paint, and again when what the answer depends on
    // changes.
    useIsomorphicLayoutEffect(measure, [measure, gap, children]);

    // Kept from then on: the grid's own width, and the cards in it.
    useEffect(() => {
      const el = grid.current;
      if (!el) {
        return;
      }
      // A width is answered in the next frame: a new count changes the grid's
      // height, and doing that inside the observer's callback makes the browser
      // report a window `error` (a loop) for whatever watches a box round it.
      let frame = 0;
      const resize =
        typeof ResizeObserver === 'undefined'
          ? null
          : new ResizeObserver(() => {
              cancelAnimationFrame(frame);
              frame = requestAnimationFrame(measure);
            });
      resize?.observe(el);
      // The cards that come and go (the grid's own children, and those of a
      // child with no box: what happens inside a card is not its business),
      // and a card's `data-span` or `hidden` (any depth of attribute, but only
      // those two). One `observe`: a second on the same element would replace
      // the first.
      const mutate =
        typeof MutationObserver === 'undefined'
          ? null
          : new MutationObserver((records) => {
              const changed = records.some(
                (record) =>
                  record.type === 'attributes' ||
                  record.target === el ||
                  wrappers.current.has(record.target)
              );
              if (changed) {
                measure();
              }
            });
      mutate?.observe(el, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-span', 'hidden'],
      });
      return () => {
        cancelAnimationFrame(frame);
        resize?.disconnect();
        mutate?.disconnect();
      };
    }, [measure]);

    const setRef = useCallback(
      (node: HTMLDivElement | null) => {
        grid.current = node;
        assignRef(ref, node);
      },
      [ref]
    );

    // A bare number in a string is px too, as it is measured: CSS takes no
    // length without its unit.
    const min =
      typeof minColumn === 'number' || /^\s*\d*\.?\d+\s*$/.test(minColumn)
        ? `${Number(minColumn)}px`
        : minColumn;
    return (
      <div
        {...rest}
        ref={setRef}
        className={cx(
          'cds-card-grid',
          gap !== '05' && `cds-card-grid--gap-${gap}`,
          className
        )}
        style={{ '--cds-card-grid-min': min, ...style } as CSSProperties}>
        {children}
      </div>
    );
  }
);
CardGrid.displayName = 'CardGrid';
