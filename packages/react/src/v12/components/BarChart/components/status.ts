/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A bar's status: read from the data only (a point's `kind`, or the chart's
// for a single series), never from a rise or a fall. Each status has a shape
// of its own, so color is never the only signal: a circle for success, a
// diamond for warning, a square for danger, as the status card's pips.

import type { ChartKind, ChartSeries } from '@carbon-labs/react-charts';
import type { BarMark, BarModel } from './model';
import type { BarLayout } from './types';

/** A status a bar can be in. */
export type BarStatus = Exclude<ChartKind, 'default'>;

/** Every status, in the order a key lists them. */
export const BAR_STATUSES: readonly BarStatus[] = [
  'success',
  'warning',
  'danger',
];

/** Each shape's corners, in units of its half size; a circle has none. */
const CORNERS: Record<BarStatus, readonly (readonly [number, number])[]> = {
  success: [],
  warning: [
    [0, -1.25],
    [1.25, 0],
    [0, 1.25],
    [-1.25, 0],
  ],
  danger: [
    [-0.9, -0.9],
    [0.9, -0.9],
    [0.9, 0.9],
    [-0.9, 0.9],
  ],
};

/**
 * A kind as a status: none for `default` or unset.
 *
 * @param kind The kind.
 * @returns The status.
 */
export const asStatus = (kind?: ChartKind): BarStatus | undefined =>
  kind === 'success' || kind === 'warning' || kind === 'danger'
    ? kind
    : undefined;

/**
 * A mark's status: its point's own, else the chart's, which is the measured
 * bars' of a chart of one series.
 *
 * @param model The model.
 * @param mark The mark.
 * @param kind The chart's kind.
 * @returns The status.
 */
export function markStatus(
  model: Pick<BarModel, 'series' | 'layout'>,
  mark: { point?: BarMark['point']; projected?: boolean },
  kind?: ChartKind
): BarStatus | undefined {
  const one = model.series.length < 2 || model.layout === 'single';
  return (
    asStatus(mark.point?.kind) ??
    (one && !mark.projected ? asStatus(kind) : undefined)
  );
}

/**
 * Whether any point of the series has a status of its own.
 *
 * @param series The series.
 * @returns Whether one does.
 */
export const hasStatus = (series: readonly ChartSeries[]): boolean =>
  series.some((s) => s.points.some((p) => asStatus(p.kind)));

/**
 * The statuses a chart shows, for its key: those of its shown series' points,
 * and the chart's own for a chart of one series.
 *
 * @param series The series plotted.
 * @param layout The layout.
 * @param kind The chart's kind.
 * @param hidden The ids of the series the legend hides.
 * @returns The statuses, in order.
 */
export function statusesOf(
  series: readonly ChartSeries[],
  layout: BarLayout,
  kind?: ChartKind,
  hidden?: ReadonlySet<string>
): BarStatus[] {
  const plotted = layout === 'single' ? series.slice(0, 1) : series;
  const found = new Set(
    plotted
      .filter((s) => !hidden?.has(s.id))
      .flatMap((s) => s.points.map((p) => asStatus(p.kind)))
  );
  // The chart's kind colors the measured bars that have none of their own.
  const measured = plotted[0]?.points.some(
    (p) => p.basis !== 'projected' && !asStatus(p.kind)
  );
  if (plotted.length === 1 && measured) {
    found.add(asStatus(kind));
  }
  return BAR_STATUSES.filter((status) => found.has(status));
}

/**
 * A status's shape as the canvas draws it, about a center: a circle, or a
 * polygon of its corners.
 *
 * @param status The status.
 * @param x The center across.
 * @param y The center down.
 * @param half Half the shape's size, px.
 * @returns The element's type and shape.
 */
export function statusShape(
  status: BarStatus,
  x: number,
  y: number,
  half: number
) {
  return CORNERS[status].length
    ? {
        type: 'polygon',
        shape: {
          points: CORNERS[status].map(([a, b]) => [x + a * half, y + b * half]),
        },
      }
    : { type: 'circle', shape: { cx: x, cy: y, r: half } };
}

/**
 * A status's key: its shape in its color, in the series key's box.
 *
 * @param status The status.
 * @param color Its color.
 * @param edge Its outline's color, where the fill alone is faint.
 * @returns The SVG.
 */
export function statusSvg(
  status: BarStatus,
  color: string,
  edge = 'none'
): string {
  const { shape } = statusShape(status, 7, 4, 3.5) as {
    shape: { points?: number[][]; r?: number };
  };
  const paint = `style="fill:${color};stroke:${edge}"`;
  const body = shape.points
    ? `<polygon points="${shape.points.join(' ')}" ${paint} />`
    : `<circle cx="7" cy="4" r="${shape.r}" ${paint} />`;
  return `<svg width="14" height="8" aria-hidden="true" data-status="${status}" style="vertical-align:middle;margin-inline-end:6px;overflow:visible">${body}</svg>`;
}
