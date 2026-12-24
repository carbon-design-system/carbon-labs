/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A data change is one event on one clock. The plot sets the clock (its travel
// step, from how far its marks move); the card's headline, the number and the
// delta that roll to their new values, takes it from the plot so the text and
// the marks land together. A plot gives its clock to the card it sits in
// through this port; outside a card, or in a card whose headline doesn't
// change, nothing listens.

import { createContext, useContext } from 'react';

/**
 * Gives the card the clock of the data change the plot is drawing.
 *
 * @param durationMs The change's duration, ms; none when nothing travels (the
 *   headline keeps its own clock).
 */
export type ChartClockPort = (durationMs: number | undefined) => void;

/** The card's end of the port. */
export const ChartClockContext = createContext<ChartClockPort | null>(null);

const NOBODY: ChartClockPort = () => {};

/**
 * The port to the card the plot sits in. Call it in a layout effect, after
 * the plot has set the change's clock, in the commit that draws the change:
 * the card reads it at the end of that commit, before anything is painted.
 *
 * @returns The port; one that does nothing outside a card.
 */
export function useChartClock(): ChartClockPort {
  return useContext(ChartClockContext) ?? NOBODY;
}
