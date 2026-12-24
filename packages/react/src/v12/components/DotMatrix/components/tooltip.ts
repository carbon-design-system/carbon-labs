/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The tooltip's content: the cell's row and column, its basis with a key
// drawn as the dot is, its value, and for a measured dot the range of its
// shade. The plot's hover layer writes it.

import {
  CHART_DESIGN,
  chartFill,
  resolveChartSkin,
  roleColor,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import {
  fillOutline,
  fitOutline,
  solidFillColor,
  type ChartHoverRow,
} from '@carbon-labs/react-charts/plot';
import { stepBand } from './shade';
import {
  cellName,
  MEASURED,
  measuredColor,
  writeValue,
  type CellAt,
  type MatrixModel,
} from './model';

/** The key's box, px. */
const KEY = 10;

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
 * A tooltip row's key, drawn as the dot is: a measured dot solid in its
 * shade; a projected dot as its solid under its dotted ring.
 *
 * @param at The cell.
 * @param model The model.
 * @param theme The theme the key sits in.
 * @param classic Whether the theme is a v11 one.
 * @returns An inline SVG.
 */
export function keySvg(
  at: CellAt,
  model: MatrixModel,
  theme: ChartTheme,
  classic?: boolean
): string {
  const mid = KEY / 2;
  let shapes: string;
  if (at.series === MEASURED) {
    shapes = `<circle cx="${mid}" cy="${mid}" r="${mid - 0.5}" fill="${measuredColor(model, at.cell, theme)}" />`;
  } else {
    const skin = resolveChartSkin(theme, undefined, classic);
    const ink = roleColor(skin, CHART_DESIGN.color.projected);
    const fill = chartFill('C3', theme === 'dark');
    const outline = fillOutline(fill, ink);
    const solid = fill.solid ? solidFillColor(fill, ink, skin.layer) : null;
    const width = outline ? outline.lineWidth : 0;
    const ringR = +(mid - width / 2).toFixed(3);
    const body = solid
      ? `<circle cx="${mid}" cy="${mid}" r="${outline ? ringR : mid - 1}" fill="${solid}" />`
      : outline
        ? ''
        : [
            [5, 2],
            [2, 5],
            [5, 5],
            [8, 5],
            [5, 8],
          ]
            .map(
              ([x, y]) => `<circle cx="${x}" cy="${y}" r="1" fill="${ink}" />`
            )
            .join('');
    let ring = '';
    if (outline) {
      const dash = fitOutline(outline, 2 * Math.PI * ringR);
      ring =
        `<circle cx="${mid}" cy="${mid}" r="${ringR}" fill="none" stroke="${outline.stroke}"` +
        ` stroke-width="${outline.lineWidth}"` +
        `${outline.lineCap === 'round' ? ' stroke-linecap="round"' : ''}` +
        `${dash ? ` stroke-dasharray="${dash.map((v) => +v.toFixed(3)).join(' ')}"` : ''} />`;
    }
    shapes = body + ring;
  }
  return `<svg width="${KEY}" height="${KEY}" aria-hidden="true" style="vertical-align:middle;margin:0 6px 2px 0">${shapes}</svg>`;
}

/** A cell's tooltip: its heading, its row and a note. */
export interface CellTip {
  heading: string;
  rows: ChartHoverRow[];
  note?: string;
}

/**
 * The tooltip's content for a cell: its name, its basis with its key and
 * its value, and for a measured dot the range of its shade.
 *
 * @param at The cell.
 * @param model The model.
 * @param card The card's theme.
 * @param classic Whether the theme is a v11 one.
 * @returns The heading, the row and the note.
 */
export function cellTip(
  at: CellAt,
  model: MatrixModel,
  card: ChartTheme,
  classic?: boolean
): CellTip {
  const measured = at.series === MEASURED;
  const band = measured
    ? stepBand(model.shade, model.shade.stepOf(at.cell.value), (v) =>
        writeValue(model, v)
      )
    : '';
  return {
    heading: cellName(model, at.cell),
    rows: [
      {
        swatch: keySvg(at, model, tooltipTheme(card), classic),
        label: measured ? 'Measured' : 'Projected',
        value: writeValue(model, at.cell.value),
      },
    ],
    note: band ? `Shade step ${band}` : undefined,
  };
}
