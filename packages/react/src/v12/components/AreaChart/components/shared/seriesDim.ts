/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A series legend's focus dim on a plot's drawn items: each item's elements
// take an opacity (and a line its focus weight), written straight on what the chart drew, and the chart
// paints once. No option is set, so nothing moves and no clock starts; the
// fill, which repaints after every chart paint, reads its own dim from the
// legend. Call it on each of the legend's frames and after each option.

import type { PlotChart } from '@carbon-labs/react-charts/plot';

/** The chart library's internals, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped model
type Loose = any;

/**
 * Sets each item's opacity in a series.
 *
 * @param chart The chart.
 * @param series The series' id.
 * @param opacity Each item's opacity, by its index and its id.
 * @param lineWidth Each item's stroke, by its index, for a line that takes
 *   the focus' added weight; left as drawn when not given.
 */
export function dimSeriesItems(
  chart: PlotChart | null,
  series: string,
  opacity: (dataIndex: number, key: string) => number,
  lineWidth?: (dataIndex: number) => number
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
    const width = lineWidth?.(i);
    el.traverse?.((part: Loose) => {
      if (!part.style) {
        return;
      }
      if (part.style.opacity !== value) {
        part.style.opacity = value;
        part.markRedraw?.();
        changed = true;
      }
      if (
        width != null &&
        part.type === 'polyline' &&
        part.style.lineWidth !== width
      ) {
        part.style.lineWidth = width;
        part.markRedraw?.();
        changed = true;
      }
    });
  }
  if (changed) {
    (chart as Loose).getZr?.().refresh?.();
  }
}
