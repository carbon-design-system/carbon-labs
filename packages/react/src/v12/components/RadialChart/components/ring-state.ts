/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A ring's state against the limit, and the color it is drawn in: the
// palette's while it is well under the limit, the status colors near it and
// past it. Color is never the only cue: the tick, the arc's end against it,
// the limit's label, the legend's value and the tooltip say the same.

import {
  oklchToHex,
  type ChartSkin,
  type Oklch,
} from '@carbon-labs/react-charts';

/** A ring's state: under the limit, near it, or at it and past it. */
export type RingState = 'under' | 'near' | 'over';

/** Where "near" starts, as a share of the limit. The boundary is near. */
export const NEAR_SHARE = 0.8;

/**
 * The warning's edge on a light card, in OKLCH: Carbon's yellow-50 (#b28600),
 * a step lighter than the status pip's edge. The warning yellow is under 3:1
 * on a light card, and the edge brings the arc's outline to 3:1. A dark card
 * needs none.
 */
export const WARNING_EDGE: Oklch = { l: 0.645, c: 0.1322, h: 85.25 };

/** The edge's stroke width, px. */
export const WARNING_EDGE_WIDTH = 1.5;

/**
 * A ring's state against the limit.
 *
 * @param value The ring's measured value.
 * @param limit The limit's value; none, or not above 0, leaves every ring under.
 * @returns `over` at or past the limit, `near` from `NEAR_SHARE` of it, else `under`.
 */
export function ringState(value: number, limit: number | undefined): RingState {
  if (limit == null || !Number.isFinite(limit) || limit <= 0) {
    return 'under';
  }
  if (value >= limit) {
    return 'over';
  }
  // A small tolerance keeps 56 of 70 near: 70 * 0.8 is 56.00000000000001.
  return value / limit >= NEAR_SHARE - 1e-9 ? 'near' : 'under';
}

/**
 * A ring's color: the palette's under the limit, the card's warning color
 * near it, and its error color at and past it.
 *
 * @param palette The ring's palette color.
 * @param state The ring's state.
 * @param skin The card's skin, for its status colors.
 * @returns The color.
 */
export function ringInk(
  palette: string,
  state: RingState,
  skin: Pick<ChartSkin, 'warning' | 'danger'>
): string {
  if (state === 'under') {
    return palette;
  }
  return state === 'near' ? skin.warning : skin.danger;
}

/**
 * The stroke a ring's measured arc takes: the warning edge on a light card
 * while the ring is near the limit, none else.
 *
 * @param state The ring's state.
 * @param theme The card's theme.
 * @returns The stroke's style, or an empty one.
 */
export function ringEdge(
  state: RingState,
  theme: 'light' | 'dark'
): { stroke?: string; lineWidth?: number } {
  return state === 'near' && theme === 'light'
    ? { stroke: oklchToHex(WARNING_EDGE), lineWidth: WARNING_EDGE_WIDTH }
    : {};
}
