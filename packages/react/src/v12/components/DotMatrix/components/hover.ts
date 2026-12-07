/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Which cell the pointer and the keyboard cursor are on. The plot's hover
// layer plugs in at `onMarkHover`: it shows the cell's tooltip and halo.
//
//   cell     the one nearest the pointer, so the grid has no dead gaps
//   cursor   `show`, from the keyboard cursor's `onMove`

import { useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { CHART_DESIGN } from '@carbon-labs/react-charts';
import type {
  ChartHoverSource,
  PlotChart,
} from '@carbon-labs/react-charts/plot';
import { useLatest } from '@carbon-labs/v12-motion';
import { cellNear, matrixGeom } from './geometry';
import type { CellAt, MatrixModel } from './model';

/** A cell: its row and column. */
export interface CellRef {
  row: number;
  column: number;
}

/** What put the hover on a cell. */
export type HoverSource = ChartHoverSource;

/**
 * The seam for the shared hover layer: a mark came under the pointer or the
 * cursor, or the hover left (null).
 */
export type MarkHoverHandler = (
  mark: CellAt | null,
  source: HoverSource
) => void;

/** What a plot's hover gives. */
export interface MatrixHover {
  /** Puts the hover on a cell, or takes it away. */
  show(cell: CellRef | null, source?: HoverSource): void;
  /** Tells the seam of the hovered cell again, for new data. */
  refresh(): void;
}

/** What the hover reads. */
export interface MatrixHoverInput {
  chart: PlotChart | null;
  /** The plot's element: the pointer is read on it. */
  element: RefObject<HTMLElement | null>;
  model: MatrixModel;
  /** Where the shared hover layer plugs in. */
  onMarkHover?: MarkHoverHandler;
}

const NOTHING: MatrixHover = { show() {}, refresh() {} };

/**
 * A matrix's hover.
 *
 * @param input The chart, its element, the model and the seam.
 * @returns `show`, for the keyboard cursor, and `refresh`.
 */
export function useMatrixHover({
  chart,
  element,
  model,
  onMarkHover,
}: MatrixHoverInput): MatrixHover {
  const live = useLatest({ model, onMarkHover });
  const api = useRef<MatrixHover>(NOTHING);

  useLayoutEffect(() => {
    const el = element.current;
    if (!chart || !el) {
      return;
    }
    // Each source's cell, held apart: the keyboard can claim the cell the
    // pointer is on, and the pointer leaving leaves the keyboard's.
    const hovered: Record<HoverSource, string | null> = {
      pointer: null,
      keyboard: null,
    };
    const ruleWidth = CHART_DESIGN.boundary.ruleWidth;

    const show = (cell: CellRef | null, source: HoverSource = 'keyboard') => {
      const key = cell ? `${cell.row}-${cell.column}` : null;
      const at = key ? live.current.model.byKey.get(key) : undefined;
      const next = at ? key : null;
      if (next === hovered[source] || chart.isDisposed()) {
        return;
      }
      hovered[source] = next;
      live.current.onMarkHover?.(at ?? null, source);
    };

    const point = (e: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      const m = live.current.model;
      const geom = matrixGeom(m, chart.getWidth(), ruleWidth);
      show(
        cellNear(geom, m, e.clientX - rect.left, e.clientY - rect.top),
        'pointer'
      );
    };
    const leave = () => show(null, 'pointer');
    el.addEventListener('pointermove', point);
    el.addEventListener('pointerdown', point);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);

    api.current = {
      show,
      refresh() {
        for (const source of ['pointer', 'keyboard'] as const) {
          const key = hovered[source];
          const at = key ? live.current.model.byKey.get(key) : null;
          if (key && !at) {
            show(null, source);
          } else if (at) {
            live.current.onMarkHover?.(at, source);
          }
        }
      },
    };

    return () => {
      el.removeEventListener('pointermove', point);
      el.removeEventListener('pointerdown', point);
      el.removeEventListener('pointerleave', leave);
      el.removeEventListener('pointercancel', leave);
      api.current = NOTHING;
    };
  }, [chart, element, live]);

  return useMemo(
    () => ({
      show: (cell, source) => api.current.show(cell, source),
      refresh: () => api.current.refresh(),
    }),
    []
  );
}
