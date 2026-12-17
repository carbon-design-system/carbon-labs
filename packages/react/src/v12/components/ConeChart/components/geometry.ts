/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Where each small multiple sits in the plot, and how a time and a value map
// into it. The plot is laid out on the small card's plot, 328 by 182: three
// multiples across on a 110 step, rows 88 apart, and in each the label at the
// top, the now rule from the plot's top to a little under the baseline. A
// larger plot scales that layout, so the marks, the DOM labels and the
// keyboard cursor all read the same function of the chart's size.

import { LINE_WIDTH } from '@carbon-labs/react-charts';
import { distanceTokens } from '@carbon-labs/v12-motion';

/** The small card's plot and one multiple's place in it, px. */
export const CONE_GRID = {
  plotWidth: 328,
  plotHeight: 182,
  panelWidth: 96,
  stepX: 110,
  stepY: 88,
  labelTop: 2,
  top: 14,
  baseline: 58,
  /** The now rule runs this far under the baseline. */
  ruleOvershoot: 3,
  columns: 3,
  /** The least rows the layout holds: a plot of fewer still has two. */
  rows: 2,
} as const;

/**
 * A multiple's marks, one size down from the line chart's: the line's width
 * and the draw-in's distances, scaled to the multiple's plot over a line
 * chart's small one (74px).
 */
const SMALL_PLOT = 74;
const SCALE = (CONE_GRID.baseline - CONE_GRID.top) / SMALL_PLOT;

/** What a multiple's marks measure, px. */
export const CONE_MARKS = {
  /** The measured line's stroke. */
  lineWidth: LINE_WIDTH * SCALE,
  /** How far a point rises into place as the line draws. */
  rise: distanceTokens.xs,
  /** The soft leading edge of the line as it draws. */
  soften: distanceTokens.sm,
} as const;

/** A multiple's box in the chart, px: its plot, from the top to the baseline. */
export interface PanelBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** The rule's far end, under the baseline. */
  ruleBottom: number;
}

/** How a time and a value land in a multiple's box. */
export interface PanelScale {
  box: PanelBox;
  x(time: number): number;
  y(value: number): number;
  /** The time at an x. */
  timeAt(x: number): number;
}

/**
 * How many rows of multiples a plot holds.
 *
 * @param count The multiples.
 * @returns The rows, at least the layout's two.
 */
export function rowsFor(count: number): number {
  return Math.max(CONE_GRID.rows, Math.ceil(count / CONE_GRID.columns));
}

/**
 * The scale from the layout's px to the chart's, along each axis.
 *
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @param count The multiples.
 * @returns The factors.
 */
function scaleTo(width: number, height: number, count: number) {
  const rows = rowsFor(count);
  return {
    sx: width / CONE_GRID.plotWidth,
    sy:
      height /
      (CONE_GRID.plotHeight + (rows - CONE_GRID.rows) * CONE_GRID.stepY),
  };
}

/**
 * A multiple's box.
 *
 * @param index The multiple, in reading order.
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @param count How many multiples there are.
 * @returns The box.
 */
export function panelBox(
  index: number,
  width: number,
  height: number,
  count: number
): PanelBox {
  const g = CONE_GRID;
  const { sx, sy } = scaleTo(width, height, count);
  const col = index % g.columns;
  const row = Math.floor(index / g.columns);
  const left = col * g.stepX * sx;
  return {
    left,
    right: left + g.panelWidth * sx,
    top: (row * g.stepY + g.top) * sy,
    bottom: (row * g.stepY + g.baseline) * sy,
    ruleBottom: (row * g.stepY + g.baseline + g.ruleOvershoot) * sy,
  };
}

/**
 * The multiple a point is over, by the multiple's cell: from its label to the
 * rule's end, and halfway into the gutters, so crossing a gutter moves the
 * pointer from one multiple to the next with no gap.
 *
 * @param x The point's x in the chart, px.
 * @param y The point's y, px.
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @param count How many multiples there are.
 * @returns The multiple's index, or -1.
 */
export function panelAt(
  x: number,
  y: number,
  width: number,
  height: number,
  count: number
): number {
  const g = CONE_GRID;
  const { sx, sy } = scaleTo(width, height, count);
  const col = Math.floor(x / (g.stepX * sx));
  const row = Math.floor(y / (g.stepY * sy));
  const index = row * g.columns + col;
  return x < 0 || y < 0 || col >= g.columns || index >= count ? -1 : index;
}

/**
 * A multiple's label's place, as shares of the plot (the label is DOM, so it
 * follows the plot's size without a measure).
 *
 * @param index The multiple.
 * @param count How many multiples there are.
 * @returns Its left and top, as CSS percentages.
 */
export function labelPlace(
  index: number,
  count: number
): { left: string; top: string } {
  const g = CONE_GRID;
  const rows = rowsFor(count);
  const total = g.plotHeight + (rows - g.rows) * g.stepY;
  const col = index % g.columns;
  const row = Math.floor(index / g.columns);
  const pct = (v: number, of: number) => `${+((v / of) * 100).toFixed(4)}%`;
  return {
    left: pct(col * g.stepX, g.plotWidth),
    top: pct(row * g.stepY + g.labelTop, total),
  };
}

/**
 * A multiple's scale for a time window and a value domain.
 *
 * @param box The multiple's box.
 * @param window The first and last time.
 * @param domain The lowest and highest value.
 * @returns The scale.
 */
export function panelScale(
  box: PanelBox,
  window: readonly [number, number],
  domain: readonly [number, number]
): PanelScale {
  const [t0, t1] = window;
  const [v0, v1] = domain;
  const spanT = t1 - t0 || 1;
  const spanV = v1 - v0 || 1;
  const width = box.right - box.left;
  const height = box.bottom - box.top;
  return {
    box,
    x: (time) => box.left + ((time - t0) / spanT) * width,
    y: (value) => box.bottom - ((value - v0) / spanV) * height,
    timeAt: (x) => t0 + ((x - box.left) / width) * spanT,
  };
}

/**
 * A 1px line on the pixel grid.
 *
 * @param v The coordinate.
 * @returns It, on a half pixel.
 */
export const crisp = (v: number): number => Math.round(v - 0.5) + 0.5;

/**
 * A multiple's cell as shares of the plot, for a layer laid over it (the
 * keyboard cursor): from its label's top to the rule's end.
 *
 * @param index The multiple.
 * @param count How many multiples there are.
 * @returns Its left, top, width and height, as CSS percentages.
 */
export function panelShare(
  index: number,
  count: number
): { left: string; top: string; width: string; height: string } {
  const g = CONE_GRID;
  const total = g.plotHeight + (rowsFor(count) - g.rows) * g.stepY;
  const col = index % g.columns;
  const row = Math.floor(index / g.columns);
  const pct = (v: number, of: number) => `${+((v / of) * 100).toFixed(4)}%`;
  return {
    left: pct(col * g.stepX, g.plotWidth),
    top: pct(row * g.stepY + g.top, total),
    width: pct(g.panelWidth, g.plotWidth),
    height: pct(g.baseline + g.ruleOvershoot - g.top, total),
  };
}
