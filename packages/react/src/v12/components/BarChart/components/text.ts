/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the bar chart says: each slot's label, a position in words for the
// keyboard cursor, the plot's summary for its name, and the tooltip's rows.

import {
  CHART_DESIGN,
  chartFill,
  chartStatusEdge,
  formatChartNumber,
  formatChartX,
  OTHER_WORD,
  roleColor,
  seriesName,
  swatchSvg,
  type ChartFormat,
  type ChartKind,
  type ChartSeries,
  type ChartSkin,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import {
  fillPitch,
  solidFillColor,
  type ChartHoverRow,
} from '@carbon-labs/react-charts/plot';
import { marksAt, type BarMark, type BarModel, netTotal } from './model';
import { fillKeyOf } from './option';
import { BAR_STATUSES, markStatus, statusSvg, asStatus } from './status';
import type { BarLabels } from './types';

/** The words a chart writes, in English. */
export const BAR_LABELS: BarLabels = {
  now: 'Now',
  projected: 'Projected',
  range: 'Likely range',
  target: 'Target',
  total: 'Total',
  success: 'Good',
  warning: 'Warning',
  danger: 'Critical',
  status: 'Status',
  basisNow: 'now',
  basisProjected: 'projected',
  span: (low, high) => `${low} to ${high}`,
  heading: (label, basis) => `${label} · ${basis}`,
  legend: (title) => `${title}, series`,
  empty: 'No data',
  other: OTHER_WORD,
  otherCount: (count) => `${count} series`,
};

/**
 * The words a chart writes: the given ones over the English.
 *
 * @param labels The given words.
 * @returns Every word.
 */
export function barLabels(labels?: Partial<BarLabels>): BarLabels {
  return labels ? { ...BAR_LABELS, ...labels } : BAR_LABELS;
}

/**
 * A series as it is read aloud: the group says how many series it holds.
 *
 * @param series The series.
 * @param words The words.
 * @returns The name.
 */
export function nameOf(
  series: ChartSeries | undefined,
  words: BarLabels
): string {
  return series ? seriesName(series, words.other, words.otherCount) : '';
}

/**
 * A slot's label: its category, or its x through the format.
 *
 * @param model The model.
 * @param slot The slot.
 * @param format The format.
 * @param categories The category labels.
 * @returns The label.
 */
export function slotLabel(
  model: BarModel,
  slot: number,
  format: ChartFormat,
  categories?: readonly string[]
): string {
  const x = model.slots[slot];
  if (x == null) {
    return '';
  }
  if (categories) {
    return categories[x] ?? String(x);
  }
  return formatChartX(x, format);
}

/** A number's text without its sign: a minus, or accounting's parentheses. */
const unsigned = (text: string) =>
  text.replace(/[-\u2212()\u061C\u200E\u200F]/g, '');

/**
 * A value through the format. One below zero that rounds to nothing is
 * written as zero, not "-0".
 *
 * @param value The value.
 * @param format The format.
 * @returns The text.
 */
export function valueText(value: number, format: ChartFormat): string {
  const write = (v: number) =>
    formatChartNumber(v, format.value, format.locale);
  const text = write(value);
  if (value > 0) {
    return text;
  }
  const zero = write(0);
  return unsigned(text) === unsigned(zero) ? zero : text;
}

/**
 * A mark's value in words: its value, or its range when it is drawn as one.
 *
 * @param mark The mark.
 * @param format The format.
 * @returns The text.
 */
function markValue(
  mark: BarMark,
  format: ChartFormat,
  words: BarLabels
): string {
  const { low, high, y } = mark.point;
  if (mark.shape === 'range') {
    // The point's own bounds: the mark's span stops at the domain's end.
    return words.span(
      valueText(low ?? y, format),
      valueText(high ?? y, format)
    );
  }
  return valueText(y, format);
}

/**
 * A keyboard position in words: the slot, the series, the value and its
 * basis.
 *
 * @param model The model.
 * @param slot The slot.
 * @param seriesId The series.
 * @param format The format.
 * @param words The words.
 * @param categories The category labels.
 * @param kind The chart's kind.
 * @returns The sentence.
 */
export function describePosition(
  model: BarModel,
  slot: number,
  seriesId: string,
  format: ChartFormat,
  words: BarLabels,
  categories?: readonly string[],
  kind?: ChartKind
): string {
  const label = slotLabel(model, slot, format, categories);
  const at = marksAt(model, slot).filter((m) => !m.twin);
  // At a slot where a projection continues a measured bar, the series' last
  // part names it: the projection, the latest the reader can reach.
  const own = at.filter((m) => m.seriesId === seriesId);
  const mark = own[own.length - 1] ?? at[0];
  if (!mark) {
    return label;
  }
  const series = nameOf(model.series[mark.series], words);
  const measuredPart = own.length > 1 ? own[0] : null;
  const parts = [
    label,
    series,
    measuredPart ? valueText(measuredPart.point.y, format) : '',
    markValue(mark, format, words),
  ];
  if (mark.projected) {
    parts.push(words.basisProjected);
  } else if (slot === model.split - 1) {
    parts.push(words.basisNow);
  }
  const status = markStatus(model, mark, kind);
  if (status) {
    parts.push(words[status]!);
  }
  const net = netTotal(model, slot);
  if (net != null) {
    parts.push(`${words.total} ${valueText(net, format)}`);
  }
  return parts.filter(Boolean).join(', ');
}

/**
 * The plot's accessible name: what the data shows, start to end.
 *
 * @param model The model.
 * @param format The format.
 * @param words The words.
 * @param categories The category labels.
 * @param kind The chart's kind.
 * @returns The sentence.
 */
export function plotSummary(
  model: BarModel,
  format: ChartFormat,
  words: BarLabels,
  categories?: readonly string[],
  kind?: ChartKind
): string {
  const label = (slot: number) => slotLabel(model, slot, format, categories);
  const sentences: string[] = [];
  for (const s of model.series) {
    const own = model.marks.filter((m) => m.seriesId === s.id && !m.twin);
    const measured = own.filter((m) => !m.projected);
    const projected = own.filter((m) => m.projected);
    if (measured.length) {
      const first = measured[0];
      const last = measured[measured.length - 1];
      sentences.push(
        `${nameOf(s, words)}, ${words.span(label(first.slot), label(last.slot))}: ${words.span(
          valueText(first.point.y, format),
          valueText(last.point.y, format)
        )}.`
      );
    }
    if (projected.length) {
      sentences.push(
        `${words.projected}: ${projected
          .map((m) => `${label(m.slot)} ${markValue(m, format, words)}`)
          .join(', ')}.`
      );
    }
  }
  const nets = model.slots.flatMap((_, slot) => {
    const net = netTotal(model, slot);
    return net == null ? [] : [`${label(slot)} ${valueText(net, format)}`];
  });
  if (nets.length) {
    sentences.push(`${words.total}: ${nets.join(', ')}.`);
  }
  if (model.reference) {
    sentences.push(
      `${model.reference.label}: ${valueText(model.reference.value, format)}.`
    );
  }
  sentences.push(...statusSentences(model, format, words, categories, kind));
  return sentences.join(' ');
}

/**
 * The statuses on the plot, a sentence each: the status and where it is. The
 * plot's name ends with them, its own summary or the caller's `label`.
 *
 * @param model The model.
 * @param format The format.
 * @param words The words.
 * @param categories The category labels.
 * @param kind The chart's kind.
 * @returns The sentences.
 */
export function statusSentences(
  model: BarModel,
  format: ChartFormat,
  words: BarLabels,
  categories?: readonly string[],
  kind?: ChartKind
): string[] {
  // The chart's kind alone is said once, not slot by slot.
  const own = model.marks.some((m) => asStatus(m.point.kind));
  return BAR_STATUSES.flatMap((status) => {
    const at = model.marks.filter((m) => markStatus(model, m, kind) === status);
    if (!at.length) {
      return [];
    }
    const slots = [
      ...new Set(at.map((m) => slotLabel(model, m.slot, format, categories))),
    ];
    return own ? `${words[status]}: ${slots.join(', ')}.` : `${words[status]}.`;
  });
}

/** The colors a tooltip's keys are drawn in. */
export interface TooltipInk {
  skin: ChartSkin;
  theme: ChartTheme;
  /** A series' measured color, or a mark's own where it has one. */
  measured: (series: number, mark?: BarMark) => string;
  /** A series' or a mark's projected texture color, where it has its own. */
  projected?: (series: number, mark?: BarMark) => string;
  /** The chart's kind, for a mark's status. */
  kind?: ChartKind;
  /** A color as the tooltip's key takes it (`chartKeyColor`); the card's colors without it. */
  keyed?: (color: string) => string;
}

/** A slot's tooltip: its heading and its rows. */
export interface BarTooltip {
  heading: string;
  rows: ChartHoverRow[];
}

/**
 * A slot's tooltip: its label and basis, then a row per mark and the
 * reference's row.
 *
 * @param model The model.
 * @param slot The slot.
 * @param format The format.
 * @param words The words.
 * @param ink The colors.
 * @param categories The category labels.
 * @returns The heading and the rows, or null for a slot with no marks.
 */
export function tooltipFor(
  model: BarModel,
  slot: number,
  format: ChartFormat,
  words: BarLabels,
  ink: TooltipInk,
  categories?: readonly string[]
): BarTooltip | null {
  const at = marksAt(model, slot).filter((m) => !m.twin);
  if (!at.length) {
    return null;
  }
  const { skin, theme, measured } = ink;
  // The theme the keys sit in: the tooltip's surface, not the card's.
  const surface =
    CHART_DESIGN.tooltip.contrast !== 'inverse'
      ? theme
      : theme === 'light'
        ? 'dark'
        : 'light';
  const keyed = ink.keyed ?? ((color: string) => color);
  const quiet = roleColor(skin, CHART_DESIGN.color.projected);
  const projectedInk = keyed(quiet);
  const fill = chartFill(fillKeyOf(model), theme === 'dark');
  const pitch = fillPitch(fill);
  // A slot's basis, where every mark in it shares one.
  const allProjected = at.every((m) => m.projected);
  const basis = allProjected
    ? words.basisProjected
    : slot === model.split - 1
      ? words.basisNow
      : '';
  const name = slotLabel(model, slot, format, categories);
  const head = basis ? words.heading(name, basis) : name;

  const rows: ChartHoverRow[] = [];
  for (const mark of at) {
    const series = model.series[mark.series]?.label ?? '';
    const status = markStatus(model, mark, ink.kind);
    // A status row is keyed by its shape and says its status in words.
    const key = (swatch: string) =>
      status
        ? statusSvg(
            status,
            roleColor(skin, CHART_DESIGN.color[status]),
            chartStatusEdge(status, surface, skin)?.stroke
          )
        : swatch;
    const said = (name: string) =>
      status ? [name, words[status]].filter(Boolean).join(' · ') : name;
    const { low, high } = mark.point;
    const range =
      low != null && high != null
        ? words.span(valueText(low, format), valueText(high, format))
        : null;
    if (!mark.projected) {
      rows.push({
        swatch: key(
          swatchSvg(
            mark.shape === 'pill' ? 'pill' : 'bar',
            keyed(measured(mark.series, mark))
          )
        ),
        label: said(series),
        value: valueText(mark.point.y, format),
      });
    } else if (mark.shape === 'range') {
      // The drawn mark is the range: that row takes its key, and the
      // value, not drawn, an empty one.
      rows.push({
        swatch: key(swatchSvg('none', projectedInk)),
        label: said(words.projected),
        value: valueText(mark.point.y, format),
      });
      if (range) {
        const own = ink.projected?.(mark.series, mark) ?? quiet;
        const drawn = keyed(own);
        rows.push({
          // A gray key's color is the tooltip's, unknown here: its body is
          // the ink at the tone's strength, over that surface.
          swatch: swatchSvg('solidBand', drawn, {
            ...(drawn === own
              ? {
                  fill: solidFillColor(fill, own, skin.layer) ?? undefined,
                }
              : { opacity: CHART_DESIGN.solidTone.strength }),
            pitch,
          }),
          label: words.range,
          value: range,
        });
      }
    } else {
      rows.push({
        swatch: key(
          swatchSvg(
            'dots',
            keyed(ink.projected?.(mark.series, mark) ?? quiet),
            { pitch, area: 'bar' }
          )
        ),
        label: said(model.series.length > 1 ? series : words.projected),
        value: valueText(mark.point.y, format),
      });
      if (range && model.layout === 'single') {
        rows.push({
          swatch: swatchSvg('none', projectedInk),
          label: words.range,
          value: range,
        });
      }
    }
  }
  const net = netTotal(model, slot);
  if (net != null) {
    rows.push({
      swatch: swatchSvg('none', projectedInk),
      label: words.total!,
      value: valueText(net, format),
    });
  }
  const target = model.target.find((t) => t.slot === slot);
  if (target) {
    rows.push({
      swatch: swatchSvg(
        'dashed',
        keyed(roleColor(skin, CHART_DESIGN.color.reference)),
        {
          dash: '2 2',
          width: 2,
        }
      ),
      label: words.target,
      value: valueText(target.value, format),
    });
  }
  if (model.reference) {
    const color = keyed(roleColor(skin, CHART_DESIGN.color.reference));
    rows.push({
      swatch: swatchSvg('dashed', color, { dash: '2 2', width: 2 }),
      label: model.reference.label,
      value: valueText(model.reference.value, format),
    });
  }
  return { heading: head, rows };
}
