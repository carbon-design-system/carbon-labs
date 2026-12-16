/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The seam where the family's shared hover and tooltip layer plugs in: the
// plot tells `onMarkHover` which mark the pointer is on, and when it leaves.
// The plot's hover layer shows the mark's tooltip and pip.

import { useEffect } from 'react';
import type { PlotChart } from '@carbon-labs/react-charts/plot';
import type { Loose } from './shared/chart-items';

/** A mark the pointer is on. */
export interface MarkHover {
  /** A ring's arc, or its limit's tick. */
  kind: 'ring' | 'limit';
  /** The ring's index, outer first. */
  index: number;
  /** The ring's key. */
  key: string;
}

/** Hears the mark under the pointer, or null when it leaves the marks. */
export type OnMarkHover = (hover: MarkHover | null) => void;

/**
 * Reports the pointer's marks.
 *
 * @param chart The chart, once mounted.
 * @param keys Each ring's key.
 * @param onMarkHover Told on every change.
 */
export function useMarkHover(
  chart: PlotChart | null,
  keys: readonly string[],
  onMarkHover: OnMarkHover
): void {
  useEffect(() => {
    if (!chart || chart.isDisposed()) {
      return;
    }
    const over = (p: Loose) => {
      const kind =
        p?.seriesId === 'rings'
          ? 'ring'
          : p?.seriesId === 'limit'
            ? 'limit'
            : null;
      const key = keys[p?.dataIndex];
      onMarkHover(kind && key ? { kind, index: p.dataIndex, key } : null);
    };
    const out = () => onMarkHover(null);
    chart.on('mouseover', over);
    // A tap's click: the library sends no new mouseover for the mark it is
    // already on, so a tap on a ring whose tooltip was let go shows it again.
    chart.on('click', over);
    chart.on('mouseout', out);
    chart.on('globalout', out);
    return () => {
      if (!chart.isDisposed()) {
        chart.off('mouseover', over);
        chart.off('click', over);
        chart.off('mouseout', out);
        chart.off('globalout', out);
      }
    };
  }, [chart, keys, onMarkHover]);
}
