/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The tooltip's content: the multiple's name and the time, then the reading
// with its key drawn as the line is, or the range with its key drawn as the
// cone is, a solid band under two dotted edges. The plot's hover layer
// writes it.

import {
  CHART_DESIGN,
  chartFill,
  chartStatusEdge,
  resolveChartSkin,
  roleColor,
  swatchSvg,
  type ChartTheme,
  type SwatchOptions,
} from '@carbon-labs/react-charts';
import {
  solidFillColor,
  fillOutline,
  type ChartHoverRow,
} from '@carbon-labs/react-charts/plot';
import { CONE_MARKS } from './geometry';
import {
  coneAt,
  writeRange,
  writeTime,
  writeValue,
  type ConeModel,
  type Region,
  statusWord,
  shownKind,
} from './model';

/**
 * The theme the tooltip's surface is in: the opposite of the card's when the
 * tooltip is the inverse surface, the card's own when it matches.
 *
 * @param card The card's theme.
 * @returns The tooltip's.
 */
export function tooltipTheme(card: ChartTheme): ChartTheme {
  return CHART_DESIGN.tooltip.contrast === 'inverse'
    ? card === 'light'
      ? 'dark'
      : 'light'
    : card;
}

/**
 * The colors a multiple draws in a theme: its line's ink and its cone's.
 *
 * @param kind The multiple's kind.
 * @param theme The theme.
 * @param classic Whether the theme is a v11 one.
 * @returns The two colors, and the skin's card color.
 */
export function regionInks(
  kind: Region['kind'],
  theme: ChartTheme,
  classic?: boolean
) {
  const skin = resolveChartSkin(theme, undefined, classic);
  const shown = shownKind(kind, classic);
  const status = shown === 'default' ? null : shown;
  return {
    line: roleColor(skin, CHART_DESIGN.color[status ?? 'measured']),
    cone: roleColor(skin, CHART_DESIGN.color[status ?? 'projected']),
    layer: skin.layer,
  };
}

/**
 * The cone's key in a theme: the solid under the cone's dotted edges.
 *
 * @param ink The cone's color.
 * @param layer The card's color under the plot.
 * @param theme The theme the key sits in.
 * @param edge The key's edge there, where its color alone is faint.
 * @returns An inline SVG.
 */
export function coneKey(
  ink: string,
  layer: string,
  theme: ChartTheme,
  edge?: SwatchOptions['edge']
): string {
  const fill = chartFill('C5', theme === 'dark');
  const outline = fillOutline(fill, ink);
  return swatchSvg('solidBand', ink, {
    mark: outline ? +outline.lineWidth.toFixed(3) : 0.01,
    pitch: outline?.lineDash?.[1],
    fill: solidFillColor(fill, ink, layer),
    edge,
  });
}

/** A time's tooltip on a multiple: its heading, a note and its row. */
export interface ConeTip {
  heading: string;
  note?: string;
  rows: ChartHoverRow[];
}

/**
 * The tooltip's content for a time on a multiple: its name and the time, a
 * note when it needs attention, then the reading with its key drawn as the
 * line is, or the range with its key drawn as the cone is.
 *
 * @param model The model.
 * @param index The multiple.
 * @param t The time.
 * @param card The card's theme.
 * @param classic Whether the theme is a v11 one.
 * @returns The heading, the note and the row, or null for no multiple.
 */
export function coneTip(
  model: ConeModel,
  index: number,
  t: number,
  card: ChartTheme,
  classic?: boolean
): ConeTip | null {
  const region = model.regions[index];
  if (!region) {
    return null;
  }
  const theme = tooltipTheme(card);
  const ink = regionInks(region.kind, theme, classic);
  const edge = chartStatusEdge(shownKind(region.kind, classic), theme, {
    classic,
  });
  const measured = t <= region.now.t;
  const words = model.words();
  const heading = `${region.label} · ${writeTime(model, t)}`;
  const note = statusWord(shownKind(region.kind, classic), words);
  if (measured) {
    const reading = region.measured.find((r) => r.t === t) ?? region.now;
    return {
      heading,
      note,
      rows: [
        {
          swatch: swatchSvg('solid', ink.line, {
            width: +CONE_MARKS.lineWidth.toFixed(2),
            edge,
          }),
          label: words.measured,
          value: writeValue(model, reading.v),
        },
      ],
    };
  }
  const range = coneAt(region, t);
  return {
    heading,
    note,
    rows: [
      {
        swatch: coneKey(ink.cone, ink.layer, theme, edge),
        label: words.projected,
        value: writeRange(model, range.low, range.high),
      },
    ],
  };
}
