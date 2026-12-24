/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the area chart says and how its keys look: the words, each time and
// value as text, a position in words for the keyboard cursor, the plot's
// summary for its name, the tooltip, and the series keys.

import {
  formatChartNumber,
  formatChartX,
  OTHER_WORD,
  PALETTE_NEUTRALS,
  paletteColor,
  paletteOther,
  paletteSeriesByMark,
  seriesName,
  swatchSvg,
  type ChartFormat,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import type { ChartHoverRow } from '@carbon-labs/react-charts/plot';
import { valueAt, valuesAt, type AreaLine, type AreaModel } from './model';
import type { AreaLabels } from './types';

/** The words a chart writes, in English. */
export const AREA_LABELS: AreaLabels = {
  now: 'Now',
  projected: 'Projected',
  basisProjected: 'projected',
  heading: (time, basis) => `${time} · ${basis}`,
  span: (start, end) => `${start} to ${end}`,
  legend: (title) => `${title}, series`,
  other: OTHER_WORD,
  otherCount: (count) => `${count} series`,
  range: 'Time range',
  rangeStart: 'Start of range',
  rangeEnd: 'End of range',
  empty: 'No data',
};

/**
 * The words a chart writes: the given ones over the English.
 *
 * @param labels The given words.
 * @returns Every word.
 */
export function areaLabels(labels?: Partial<AreaLabels>): AreaLabels {
  return labels ? { ...AREA_LABELS, ...labels } : AREA_LABELS;
}

/** The measured wash's alpha under its line. */
export const WASH_ALPHA = 0.12;

/**
 * A projected area's alpha, flat from its dotted line to the baseline. Low,
 * so the areas of many series laid over each other stay apart: the ten drawn
 * cover about half of what is under them where all of them overlap.
 */
export const PROJECTED_ALPHA = 0.07;

/** A series' colors: its line, its wash and its projected line. */
export interface AreaInk {
  line: string;
  wash: string;
  projected: string;
}

/** The most series neutral shades tell apart where lines cross. */
const NEUTRAL_SERIES = 2;

/**
 * Whether a model's series draw in neutrals.
 *
 * @param model The model.
 * @returns Whether they do.
 */
export const neutralLines = (
  model: Pick<AreaModel, 'series' | 'category'>
): boolean => !model.category && model.series.length <= NEUTRAL_SERIES;

/**
 * A series' colors. One or two series take neutral shades, unless the hues
 * are asked for: the first the ink, the second the lightest that holds a
 * small mark's contrast. Else the palette's hue for its place, the line and
 * the projected line on the small marks' tier (2px marks), the wash on the
 * large marks' tier. The series grouped past the ninth (Other) takes the
 * palette's neutral in all three, in place of a slot.
 *
 * @param theme The theme.
 * @param count How many series in all.
 * @param index The series' place.
 * @param other Whether it is the grouped series.
 * @param category Whether the hues are asked for.
 * @returns The colors.
 */
export function seriesInk(
  theme: ChartTheme,
  count: number,
  index: number,
  other = false,
  category = false
): AreaInk {
  if (other || (!category && count <= NEUTRAL_SERIES)) {
    const { small } = PALETTE_NEUTRALS[theme];
    const neutral = other
      ? paletteOther(theme)
      : paletteColor(small[index === 0 ? 0 : small.length - 1]);
    return { line: neutral, wash: neutral, projected: neutral };
  }
  const { large, small } = paletteSeriesByMark(theme, Math.max(1, count));
  return { line: small[index], wash: large[index], projected: small[index] };
}

/**
 * A series' key: its line over its wash, as the mark looks, or its line
 * alone when there is no wash. The line takes the legend's focus weight.
 *
 * @param ink The series' colors.
 * @param wash Whether the series has a wash under its line.
 * @returns The SVG.
 */
export function areaSwatch(ink: AreaInk, wash = true): string {
  const weight = 'calc(2px + var(--cds-chart-swatch-weight, 0px))';
  // Alone, the line sits at the key's middle; over a wash, at its top.
  const y = wash ? 3 : 4;
  return (
    '<svg width="14" height="8" aria-hidden="true" style="vertical-align:middle;margin:0 6px 2px 0;overflow:visible">' +
    (wash
      ? `<rect x="0" y="3" width="14" height="5" fill="${ink.wash}" fill-opacity="${WASH_ALPHA * 2}" />`
      : '') +
    `<line x1="0" y1="${y}" x2="14" y2="${y}" stroke="${ink.line}" stroke-width="2" style="stroke-width:${weight}" />` +
    '</svg>'
  );
}

/**
 * What a projected key draws: four whole dots on the area's fill (`area`), or
 * only the dotted line (`dots`). The tooltip's rows for a projected time use
 * it; changing `PROJECTED_KEY` is the whole switch.
 */
export type ProjectedKey = 'area' | 'dots';

/** The projected key in use: only the dotted line, as the measured rows' key is only the line. */
export const PROJECTED_KEY: ProjectedKey = 'dots';

/** A projected key's dots: whole ones, the measured line's width, four to the key's 14px. */
const KEY_DOT = { r: 1, pitch: 4, count: 4 } as const;

/**
 * A series' key for a projected time, as the mark looks: round dots the
 * measured line's width, a pitch apart, four of them whole across the key,
 * either on the flat low-alpha fill that runs down from them (`area`) or
 * alone (`dots`). The dots take the legend's focus weight as an outline in
 * their own color.
 *
 * @param ink The series' colors.
 * @param kind What the key draws.
 * @returns The SVG.
 */
export function areaProjectedSwatch(
  ink: AreaInk,
  kind: ProjectedKey = PROJECTED_KEY
): string {
  const { r, pitch, count } = KEY_DOT;
  const y = kind === 'area' ? 2 : 4;
  const dots = Array.from({ length: count }, (_, i) => {
    const x = r + i * pitch;
    return `<circle cx="${x}" cy="${y}" r="${r}" />`;
  }).join('');
  const fill =
    kind === 'area'
      ? `<rect x="0" y="${y}" width="14" height="${8 - y}" fill="${ink.wash}" fill-opacity="${PROJECTED_ALPHA * 3}" />`
      : '';
  return (
    '<svg width="14" height="8" aria-hidden="true" style="vertical-align:middle;margin-block-end:var(--cds-chart-swatch-margin-block-end,2px);margin-inline-end:var(--cds-chart-swatch-margin-inline-end,6px);overflow:visible">' +
    fill +
    `<g fill="${ink.projected}" stroke="${ink.projected}" stroke-width="0" style="stroke-width:var(--cds-chart-swatch-weight, 0px)">${dots}</g>` +
    '</svg>'
  );
}

/**
 * A series as it is read aloud: the group says how many series it holds.
 *
 * @param line The series' line.
 * @param words The words.
 * @returns The name.
 */
export function nameOf(
  line: Pick<AreaLine, 'label' | 'grouped'>,
  words: AreaLabels
): string {
  return seriesName(line, words.other, words.otherCount);
}

/**
 * A time through the format.
 *
 * @param x The time.
 * @param format The format.
 * @returns The text.
 */
export function timeText(x: number, format: ChartFormat): string {
  return formatChartX(x, format);
}

/**
 * A value through the format.
 *
 * @param value The value.
 * @param format The format.
 * @returns The text.
 */
export function valueText(value: number, format: ChartFormat): string {
  return formatChartNumber(value, format.value, format.locale);
}

/**
 * A slot's heading: its time, and its basis when it is projected.
 *
 * @param model The model.
 * @param x The slot's time.
 * @param format The format.
 * @param words The words.
 * @returns The heading.
 */
export function slotHeading(
  model: AreaModel,
  x: number,
  format: ChartFormat,
  words: AreaLabels
): string {
  const time = timeText(x, format);
  return x > model.now ? words.heading(time, words.basisProjected) : time;
}

/**
 * A keyboard position in words: the time, the series, its value and its
 * basis.
 *
 * @param model The model.
 * @param x The slot's time.
 * @param seriesId The series.
 * @param format The format.
 * @param words The words.
 * @returns The sentence.
 */
export function describePosition(
  model: AreaModel,
  x: number,
  seriesId: string,
  format: ChartFormat,
  words: AreaLabels
): string {
  const line =
    model.lines.find((l) => l.id === seriesId) ?? model.lines[0] ?? null;
  const time = timeText(x, format);
  if (!line) {
    return time;
  }
  const value = valueAt(line.points, x);
  return [
    time,
    nameOf(line, words),
    value == null ? '' : valueText(value, format),
    x > model.now ? words.basisProjected : '',
  ]
    .filter(Boolean)
    .join(', ');
}

/**
 * The plot's accessible name: each series from its first time to now, then
 * where it is projected to.
 *
 * @param model The model.
 * @param format The format.
 * @param words The words.
 * @returns The sentence.
 */
export function plotSummary(
  model: AreaModel,
  format: ChartFormat,
  words: AreaLabels
): string {
  const [first, last] = model.extent;
  const sentences: string[] = [];
  for (const line of model.lines) {
    const from = valueAt(line.points, first) ?? 0;
    const to = valueAt(line.points, model.now) ?? 0;
    sentences.push(
      `${nameOf(line, words)}, ${words.span(timeText(first, format), timeText(model.now, format))}: ${words.span(
        valueText(from, format),
        valueText(to, format)
      )}.`
    );
    if (model.projects) {
      const end = valueAt(line.points, last) ?? 0;
      sentences.push(
        `${words.projected}: ${timeText(last, format)} ${valueText(end, format)}.`
      );
    }
  }
  for (const region of model.regions) {
    sentences.push(
      `${region.label}: ${words.span(timeText(region.from, format), timeText(region.to, format))}.`
    );
  }
  return sentences.join(' ');
}

/** A slot's tooltip: its heading and its rows. */
export interface AreaTooltip {
  heading: string;
  rows: ChartHoverRow[];
}

/**
 * A slot's tooltip: its time and basis, then a row per shown series with
 * its key and value.
 *
 * @param model The model.
 * @param x The slot's time.
 * @param format The format.
 * @param words The words.
 * @param theme The theme the series' colors are picked for: the card's.
 * @param keyed A key's color as the tooltip's surface takes it (`chartKeyColor`).
 * @returns The heading and the rows.
 */
export function tooltipFor(
  model: AreaModel,
  x: number,
  format: ChartFormat,
  words: AreaLabels,
  theme: ChartTheme,
  keyed: (color: string) => string = (color) => color
): AreaTooltip {
  const projected = x > model.now;
  const count = model.series.length;
  const rows: ChartHoverRow[] = valuesAt(model, x).map(({ line, value }) => {
    const ink = seriesInk(
      theme,
      count,
      line.index,
      !!line.grouped,
      model.category
    );
    return {
      swatch: projected
        ? areaProjectedSwatch({ ...ink, projected: keyed(ink.projected) })
        : swatchSvg('solid', keyed(ink.line)),
      label: line.label,
      value: valueText(value, format),
    };
  });
  return { heading: slotHeading(model, x, format, words), rows };
}
