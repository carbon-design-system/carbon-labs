/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Which slot the pointer and the keyboard cursor are on. The plot's hover
// layer plugs in at `onMarkHover`: it draws the rule, the pips and the
// tooltip, and settles which source wins.
//
//   pointer   the chart's `mouseover` on a hover column (and a tap's
//             `click`), `globalout` as it leaves
//   keyboard  `onCursorMove`, from MarkCursor

import { useCallback, useEffect } from 'react';
import type { MarkCursorPosition } from '@carbon-labs/react-charts';
import type {
  ChartHoverSource,
  PlotChart,
} from '@carbon-labs/react-charts/plot';
import { useLatest } from '@carbon-labs/v12-motion';

/** What put the hover on a slot. */
export type HoverSource = ChartHoverSource;

/**
 * The seam for the shared hover layer: a slot came under the pointer or the
 * cursor (its index among the hover slots, and the series the cursor is on),
 * or the hover left (null).
 */
export type MarkHoverHandler = (
  mark: { slot: number; seriesId?: string } | null,
  source: HoverSource
) => void;

/** What the hover reads. */
export interface SlotHoverInput {
  chart: PlotChart | null;
  /** The hover columns' series id. */
  series: string;
  onMarkHover?: MarkHoverHandler;
}

/** What a plot's hover gives. */
export interface SlotHover {
  /** Give this to MarkCursor's `onMove`. */
  onCursorMove: (position: MarkCursorPosition | null) => void;
}

/**
 * A plot's hover over its slots.
 *
 * @param input The chart, its hover series and the seam.
 * @returns The cursor's handler.
 */
export function useSlotHover({
  chart,
  series,
  onMarkHover,
}: SlotHoverInput): SlotHover {
  const seam = useLatest(onMarkHover);

  useEffect(() => {
    if (!chart) {
      return;
    }
    type Event = { seriesId?: string; dataIndex?: number };
    const over = (e: Event) => {
      if (e.seriesId === series && e.dataIndex != null) {
        seam.current?.({ slot: e.dataIndex }, 'pointer');
      }
    };
    const out = () => seam.current?.(null, 'pointer');
    chart.on('mouseover', over);
    chart.on('click', over);
    chart.on('globalout', out);
    return () => {
      if (!chart.isDisposed()) {
        chart.off('mouseover', over);
        chart.off('click', over);
        chart.off('globalout', out);
      }
    };
  }, [chart, series, seam]);

  const onCursorMove = useCallback(
    (position: MarkCursorPosition | null) =>
      seam.current?.(
        position ? { slot: position.index, seriesId: position.seriesId } : null,
        'keyboard'
      ),
    [seam]
  );

  return { onCursorMove };
}
