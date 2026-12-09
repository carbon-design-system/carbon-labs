/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Helpers for reading the chart library's live elements, for a plot that
// moves marks outside its renders (a hover's dim). The library doesn't type
// them.

import type { PlotChart } from '@carbon-labs/react-charts/plot';

/** The chart library's graphic elements and models, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped elements
export type Loose = any;

/**
 * The graphic element a series draws for one data item.
 *
 * @param chart The chart.
 * @param series The series' id.
 * @param index The item's index.
 * @returns The element, or null.
 */
export function itemElement(
  chart: PlotChart,
  series: string,
  index: number
): Loose | null {
  if (chart.isDisposed()) {
    return null;
  }
  const model: Loose = (chart as Loose).getModel?.();
  const found: Loose = model?.getSeries?.().find((s: Loose) => s.id === series);
  return found?.getData?.()?.getItemGraphicEl?.(index) ?? null;
}

/**
 * A named descendant of an element.
 *
 * @param el The element, usually an item's group.
 * @param name The child's name.
 * @returns The child, or null.
 */
export function childNamed(el: Loose, name: string): Loose | null {
  let hit: Loose = null;
  el?.traverse?.((child: Loose) => {
    if (!hit && child !== el && child.name === name) {
      hit = child;
    }
  });
  return hit;
}
