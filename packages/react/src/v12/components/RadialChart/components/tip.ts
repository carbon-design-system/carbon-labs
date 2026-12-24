/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the plot's hover layer shows for a ring or its limit's tick: the
// tooltip, at the ring's tip or the tick: the ring's name,
// its value now, its projected value, and where it stands against the
// limit; or, for the tick, the limit and the headroom left.

import {
  formatChartNumber,
  swatchSvg,
  type ChartFormat,
  type SwatchOptions,
} from '@carbon-labs/react-charts';
import type {
  ChartHoverRow,
  ChartHoverTarget,
} from '@carbon-labs/react-charts/plot';
import { angleOf, polar, tickAt, type RadialLayout } from './geometry';
import type { RadialData } from './radial-plot';
import type { RadialLabels } from './types';

/** A mark in hover: a ring's arc, or its limit's tick. */
export interface RadialMark {
  kind: 'ring' | 'limit';
  /** The ring's index, outer first. */
  index: number;
}

/** A tooltip: its heading and its rows. */
export interface RadialTip {
  heading: string;
  rows: ChartHoverRow[];
}

/**
 * A ring's or its limit's tooltip.
 *
 * @param data The rings and the limit.
 * @param mark The mark.
 * @param words The words.
 * @param format How values are written.
 * @param ink Each ring's color in the tooltip's theme, for its key.
 * @param edges Each ring's key's edge there, where its color alone is faint.
 * @returns The heading and the rows, or null for no such mark.
 */
export function radialTip(
  data: RadialData,
  mark: RadialMark,
  words: RadialLabels,
  format: ChartFormat,
  ink: readonly string[],
  edges: readonly SwatchOptions['edge'][] = []
): RadialTip | null {
  const ring = data.rings[mark.index];
  const { threshold } = data;
  if (!ring) {
    return null;
  }
  const fmt = (v: number) => formatChartNumber(v, format.value, format.locale);
  if (mark.kind === 'limit') {
    if (!threshold) {
      return null;
    }
    return {
      heading: threshold.label,
      rows: [
        { label: words.limit, value: fmt(threshold.value) },
        {
          label: words.headroom,
          value: fmt(Math.max(0, threshold.value - ring.value)),
        },
      ],
    };
  }
  const rows: ChartHoverRow[] = [
    {
      swatch: swatchSvg('bar', ink[mark.index] ?? ink[0], {
        area: 'bar',
        edge: edges[mark.index],
      }),
      label: words.now,
      value: fmt(ring.value),
    },
  ];
  if (ring.projected != null && ring.projected > ring.value) {
    rows.push({ label: words.projected, value: fmt(ring.projected) });
  }
  if (threshold) {
    const peak = ring.projected ?? ring.value;
    rows.push({
      label: threshold.label,
      value: peak >= threshold.value ? words.reached : fmt(threshold.value),
    });
  }
  return { heading: ring.label, rows };
}

/**
 * What the plot's hover shows for a mark: the tooltip at the ring's tip, or
 * at the limit's tick. No pip: the ring itself takes the series' emphasis.
 *
 * @param data The rings and the limit.
 * @param mark The mark.
 * @param layout Where the rings are drawn.
 * @param words The words.
 * @param format How values are written.
 * @param ink Each ring's color on the card, and its key's unless `keyInk` is given.
 * @param keyInk Each ring's color in the tooltip's theme, for its key.
 * @param keyEdges Each ring's key's edge there.
 * @returns The target, or null.
 */
export function radialTarget(
  data: RadialData,
  mark: RadialMark,
  layout: RadialLayout,
  words: RadialLabels,
  format: ChartFormat,
  ink: readonly string[],
  keyInk: readonly string[] = ink,
  keyEdges?: readonly SwatchOptions['edge'][]
): ChartHoverTarget | null {
  const tip = radialTip(data, mark, words, format, keyInk, keyEdges);
  const ring = data.rings[mark.index];
  const band = layout.rings[mark.index];
  if (!tip || !ring || !band) {
    return null;
  }
  if (mark.kind === 'limit' && data.threshold) {
    const tick = tickAt(band, angleOf(data.threshold.value, ring.max, layout));
    return {
      id: `limit:${mark.index}`,
      anchor: { x: tick.x2, y: tick.y2 },
      ...tip,
    };
  }
  const [x, y] = polar(
    band,
    angleOf(ring.value, ring.max, layout),
    (band.r0 + band.r1) / 2
  );
  return {
    id: `ring:${mark.index}`,
    anchor: { x, y },
    ...tip,
  };
}
