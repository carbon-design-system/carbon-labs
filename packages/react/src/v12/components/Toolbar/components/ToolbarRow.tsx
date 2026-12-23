/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useEffect,
  useLayoutEffect,
  useRef,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
} from 'react';
import { KitDefaults } from '@carbon-labs/react-kit-defaults';
import { cx } from '@carbon-labs/react-util';
import './toolbar-row.scss';

/* ============================================================================
 * ToolbarRow: a row of controls over a table, a grid or a list: what narrows
 * it at the start, what acts on it at the end.
 *
 *   size   xs (24) / sm (32, default): what the controls in it take when they
 *          have no `size` of their own, through `KitDefaults controlSize`
 *   wrap   a narrow row is two lines, each group starting at the start edge;
 *          a search field alone on its line fills it
 *
 * Layout only: no role, no roving tab stop (that is `Toolbar`), no motion.
 * ========================================================================== */

export interface ToolbarRowProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children'
> {
  /** At the start: search, filters, a view switch. */
  start?: ReactNode;
  /** At the end: the actions. */
  end?: ReactNode;
  /** The controls' size where they have none of their own: `xs` (24px) or `sm` (32px, default). */
  size?: 'xs' | 'sm';
}

// useLayoutEffect warns during SSR on React 18; nothing runs there anyway.
const useIsomorphicLayoutEffect =
  typeof window !== 'undefined' ? useLayoutEffect : useEffect;

/**
 * Marks the row (`data-wrapped`) while its end is on a line under its start,
 * which a stylesheet can't tell. Nothing the mark styles moves a line break.
 */
function useWrappedMark(end: RefObject<HTMLDivElement | null>, both: boolean) {
  useIsomorphicLayoutEffect(() => {
    const last = end.current;
    const row = last?.parentElement;
    const first = last?.previousElementSibling as HTMLElement | null;
    if (!both || !last || !row || !first) {
      return;
    }
    const mark = () =>
      row.toggleAttribute(
        'data-wrapped',
        // Under all of the start: on one line the two are centered on it.
        last.offsetTop > first.offsetTop &&
          last.offsetTop >= first.offsetTop + first.offsetHeight
      );
    mark();
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(mark);
    [row, first, last].forEach((box) => observer?.observe(box));
    return () => {
      observer?.disconnect();
      row.removeAttribute('data-wrapped');
    };
  }, [end, both]);
}

/** A wrapping row of controls, `start` and `end`, at one size. */
export const ToolbarRow = forwardRef<HTMLDivElement, ToolbarRowProps>(
  function ToolbarRow({ start, end, size = 'sm', className, ...rest }, ref) {
    const hasStart = start != null && start !== false;
    const hasEnd = end != null && end !== false;
    const endBox = useRef<HTMLDivElement>(null);
    useWrappedMark(endBox, hasStart && hasEnd);
    return (
      <div {...rest} ref={ref} className={cx('cds-toolbar-row', className)}>
        <KitDefaults controlSize={size}>
          {hasStart && <div className="cds-toolbar-row__start">{start}</div>}
          {hasEnd && (
            <div ref={endBox} className="cds-toolbar-row__end">
              {end}
            </div>
          )}
        </KitDefaults>
      </div>
    );
  }
);
ToolbarRow.displayName = 'ToolbarRow';
