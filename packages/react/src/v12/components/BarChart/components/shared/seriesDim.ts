/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A series legend's focus dim on a plot's drawn items: each item's elements
// take an opacity, written straight on what the chart drew, and the chart
// paints once. No option is set, so nothing moves and no clock starts; the
// fill, which repaints after every chart paint, reads its own dim from the
// legend. Call it on each of the legend's frames and after each option.

import { CHART_DESIGN } from '@carbon-labs/react-charts';
import type { PlotChart } from '@carbon-labs/react-charts/plot';

/** The chart library's internals, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped model
type Loose = any;

/**
 * A gray series' opacity from the legend's: at rest and in focus the same, and
 * on the same ease, down to the gray level in place of the legend's.
 *
 * @param dim The legend's opacity for the series.
 * @param level The gray chart's dim level (`--cds-chart-gray-dim`,
 *   bar-chart.scss); NaN where none is set.
 * @returns The opacity of its marks.
 */
export function grayDim(dim: number, level: number): number {
  return Number.isNaN(level)
    ? dim
    : 1 - ((1 - dim) * (1 - level)) / (1 - CHART_DESIGN.legend.dim);
}

/**
 * Sets each item's opacity in a series.
 *
 * @param chart The chart.
 * @param series The series' id.
 * @param opacity Each item's opacity, by its index and its id.
 */
export function dimSeriesItems(
  chart: PlotChart | null,
  series: string,
  opacity: (dataIndex: number, key: string) => number
): void {
  if (!chart || chart.isDisposed()) {
    return;
  }
  const model: Loose = (chart as Loose).getModel?.();
  const data: Loose = model
    ?.getSeries?.()
    .find((s: Loose) => s.id === series)
    ?.getData?.();
  const count: number = data?.count?.() ?? 0;
  let changed = false;
  for (let i = 0; i < count; i++) {
    const el: Loose = data.getItemGraphicEl?.(i);
    if (!el) {
      continue;
    }
    const value = opacity(i, String(data.getId?.(i) ?? i));
    el.traverse?.((part: Loose) => {
      if (part.style && part.style.opacity !== value) {
        part.style.opacity = value;
        part.markRedraw?.();
        changed = true;
      }
    });
  }
  if (changed) {
    (chart as Loose).getZr?.().refresh?.();
  }
}
