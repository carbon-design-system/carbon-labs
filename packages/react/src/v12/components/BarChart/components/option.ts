/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart's option for the chart library: one value grid whose x axis
// is the plot's own px, and four custom series.
//
//   hover      one invisible column per slot, the only series the pointer
//              reaches: the plot's hover layer shows its slot
//   bars       each mark as a group: its measured shape, the shape the
//              projected fill paints, and its outline when the look has one
//   rule       the rule between measured and projected
//   reference  the labeled value across the plot, as round dots
//
// Every item is keyed by its mark's key, so a data change is a diff: a mark
// that stays travels, a new one enters on its slot of the front, a gone one
// leaves. Times are the reveal's; nothing here writes one.

import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import {
  CHART_DESIGN,
  chartFill,
  measuredRamp,
  paletteOther,
  paletteSeriesByMark,
  roleColor,
  type ChartFamilyId,
  type ChartFill,
  type ChartKind,
  type ChartSkin,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import {
  enterFrom,
  fillOutline,
  fillPitch,
  fitOutline,
  roundRectPerimeter,
  solidFillColor,
  type PlotContext,
  type PlotOption,
} from '@carbon-labs/react-charts/plot';
import { sweepClock } from './entrance';
import { ruleBetween, slotGeometry, slotPlace } from './shared/slots';
import {
  valueShare,
  type BarMark,
  type BarModel,
  type BarShape,
} from './model';
import type { BarLayout, BarOrientation } from './types';

/** The chart library's render callback arguments, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

/** The series ids. */
export const SERIES = {
  hover: 'hover',
  bars: 'bars',
  rule: 'rule',
  reference: 'reference',
  target: 'target',
} as const;

/** Each shape's share of its slot. */
const SHARE: Record<BarShape, number> = { bar: 0.7, pill: 0.68, range: 0.6 };
/** A group's share of its slot, and each bar's share of its part of the group. */
const GROUP = { share: 0.72, bar: 0.85 };
/** The clear space between stacked segments, px. */
const STACK_GAP = 2;
/** A segment under this many px has no gap before it: the gap would be most of it. */
const GAP_MIN = 6;
/** How far a target's tick reaches past its bar on each side, px. */
const TARGET_REACH = 3;
/** A pill's height and a range's corners, px. */
export const PILL = { height: 8, radius: 4 };
const RANGE_RADIUS = 5;
/** A projected bar under this many dot pitches is a solid, not a row of dots. */
const SHORT_PITCHES = 2;
/** The sliver a lifting mark opens from, px. */
const LIFT_FROM = 3;

/** The plot's insets, px: room over the bars for the rule's label, and under them for the x labels. */
export const PLOT_INSET = { top: 20, bottom: 24 } as const;

/** A horizontal plot's insets, px: the rows run from top to bottom between them. */
export const ROW_INSET = { top: 4, bottom: 4 } as const;

/** The grid's place in the plot, px: where the slots and the value axis run. */
export interface BarFrame {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The grid's insets: under and over a vertical plot, room for its labels; to
 * the left of a horizontal one, its category column, and to the right, room
 * for the values at the bars' ends.
 *
 * @param model The model.
 * @param column A horizontal plot's category column, px.
 * @param values A horizontal plot's room for its values, px.
 * @returns The insets.
 */
export function barFrame(model: BarModel, column = 0, values = 0): BarFrame {
  return model.orientation === 'horizontal'
    ? { left: column, right: values, ...ROW_INSET }
    : { left: 0, right: 0, ...PLOT_INSET };
}

/**
 * The length the slots run along, px: the plot's width, or for a horizontal
 * plot its height between the insets.
 *
 * @param model The model.
 * @param width The plot's width.
 * @param height The plot's height.
 * @param frame The insets.
 * @returns The length, and where it starts.
 */
export function slotAxis(
  model: BarModel,
  width: number,
  height: number,
  frame: BarFrame
): { start: number; length: number } {
  return model.orientation === 'horizontal'
    ? {
        start: frame.top,
        length: Math.max(0, height - frame.top - frame.bottom),
      }
    : { start: 0, length: width };
}

/** How a model draws, in the bar chart's own words. */
export type BarLook =
  | 'value'
  | 'range'
  | 'grouped'
  | 'stacked'
  | 'rows'
  | 'stackedRows';

/**
 * How a model draws: its layout, orientation and projection as one look.
 *
 * @param model The model.
 * @returns The look.
 */
export function lookOf(model: BarModel): BarLook {
  if (model.orientation === 'horizontal') {
    return model.layout === 'stacked' ? 'stackedRows' : 'rows';
  }
  if (model.layout === 'grouped' || model.layout === 'stacked') {
    return model.layout;
  }
  return model.projection === 'range' ? 'range' : 'value';
}

/**
 * Each look's key in the family's design tables, which hold the fill and the
 * hover per look. The one place the bar chart names those keys.
 */
const DESIGN_KEY: Record<BarLook, ChartFamilyId> = {
  value: 'C2',
  range: 'C4',
  grouped: 'C6',
  stacked: 'C7',
  rows: 'C10',
  stackedRows: 'C10s',
};

/**
 * A model's key in the family's design tables: its fill and its hover.
 *
 * @param model The model.
 * @returns The key.
 */
export function fillKeyOf(model: BarModel): ChartFamilyId {
  return DESIGN_KEY[lookOf(model)];
}

/**
 * The projected marks' fill in a theme.
 *
 * @param model The model.
 * @param theme The theme.
 * @returns The fill.
 */
export function fillOf(model: BarModel, theme: ChartTheme): ChartFill {
  return chartFill(fillKeyOf(model), theme === 'dark');
}

/**
 * The measured marks' color: the role's for a kind, else the measured ramp's
 * ink, or its lightest step for pills beside ranges.
 *
 * @param model The model.
 * @param kind The role.
 * @param skin The colors.
 * @param theme The theme.
 * @returns The color.
 */
export function measuredColor(
  model: BarModel,
  kind: ChartKind | undefined,
  skin: ChartSkin,
  theme: ChartTheme,
  series = 0
): string {
  const { color } = CHART_DESIGN;
  const one = model.series.length < 2 || model.layout === 'single';
  if (one && (kind === 'danger' || kind === 'success' || kind === 'warning')) {
    return roleColor(skin, color[kind]);
  }
  if (model.projection === 'range') {
    const ramp = measuredRamp(theme);
    return ramp[ramp.length - 1];
  }
  // Each series a step of the measured ramp, from the ink out, or a hue.
  return seriesInk(
    huedSeries(model.layout, model.orientation, model.series.length),
    theme,
    model.series.length,
    series,
    !!model.series[series]?.grouped
  );
}

/**
 * Whether each series takes a hue of the palette, measured and projected
 * alike, in place of a step of the measured ramp: horizontal segments,
 * where the projected parts of every series sit side by side, and any
 * layout with more series than the ramp has steps, where the ramp would
 * give two series one color.
 *
 * @param layout The layout.
 * @param orientation The orientation.
 * @param count How many series are plotted.
 * @returns Whether it does.
 */
export function huedSeries(
  layout: BarLayout | undefined,
  orientation: BarOrientation | undefined,
  count = 0
): boolean {
  return (
    (layout === 'stacked' && orientation === 'horizontal') ||
    ((layout ?? 'single') !== 'single' && count > measuredRamp('light').length)
  );
}

/**
 * A series' color, as its measured marks and its legend key draw it.
 *
 * @param hued Whether the series take the palette's hues.
 * @param theme The theme.
 * @param count How many series.
 * @param series The series.
 * @param other Whether it is the series grouped past the ninth: the palette's
 *   neutral, not a slot.
 * @returns The color.
 */
export function seriesInk(
  hued: boolean,
  theme: ChartTheme,
  count: number,
  series: number,
  other = false
): string {
  if (other) {
    return paletteOther(theme);
  }
  if (hued) {
    return paletteSeriesByMark(theme, count).large[series];
  }
  const ramp = measuredRamp(theme);
  return ramp[Math.min(series, ramp.length - 1)];
}

/**
 * A mark's span along the value axis, px, before any gap between stacked
 * segments.
 *
 * @param model The model.
 * @param mark The mark.
 * @param length The value axis' length, px.
 * @returns The span.
 */
export function markSpan(
  model: BarModel,
  mark: Pick<BarMark, 'lo' | 'hi'>,
  length: number
): number {
  return (
    Math.abs(valueShare(model, mark.hi) - valueShare(model, mark.lo)) * length
  );
}

/**
 * Whether a projected bar is too short for its dots: under two pitches of the
 * fill it is a row or two of stray dashes, so it is drawn as a solid in the
 * fill's tone.
 *
 * @param model The model.
 * @param mark The mark.
 * @param length The value axis' length, px.
 * @param fill The fill.
 * @returns Whether it is.
 */
export function shortProjected(
  model: BarModel,
  mark: Pick<BarMark, 'lo' | 'hi' | 'projected' | 'shape'>,
  length: number,
  fill: ChartFill
): boolean {
  return (
    mark.projected &&
    mark.shape === 'bar' &&
    !fill.solid &&
    markSpan(model, mark, length) < SHORT_PITCHES * fillPitch(fill)
  );
}

/**
 * The color of a projected mark's texture: its series' hue where the series
 * take hues, else the projected role's.
 *
 * @param model The model.
 * @param mark The mark.
 * @param skin The colors.
 * @param theme The theme.
 * @returns The color.
 */
export function projectedInk(
  model: BarModel,
  mark: Pick<BarMark, 'series'>,
  skin: ChartSkin,
  theme: ChartTheme
): string {
  return huedSeries(model.layout, model.orientation, model.series.length)
    ? seriesInk(
        true,
        theme,
        model.series.length,
        mark.series,
        !!model.series[mark.series]?.grouped
      )
    : roleColor(skin, CHART_DESIGN.color.projected);
}

/** What colors a mark: its measured bar, its projected texture and its solid. */
export interface MarkColors {
  /** The measured bar's fill. */
  measured: string;
  /** The color of the projected texture (the dots). */
  ink: string;
  /**
   * The solid a projected mark is drawn in: the range's fill, or the tone
   * of a bar too short for dots. Null where it is dots or measured.
   */
  fill: string | null;
}

/**
 * A mark's colors in a theme.
 *
 * @param model The model.
 * @param mark The mark.
 * @param kind The role.
 * @param skin The colors.
 * @param theme The theme.
 * @param fill The fill.
 * @param length The value axis' length, px.
 * @returns The colors.
 */
export function markColors(
  model: BarModel,
  mark: BarMark,
  kind: ChartKind | undefined,
  skin: ChartSkin,
  theme: ChartTheme,
  fill: ChartFill,
  length: number
): MarkColors {
  const projected = roleColor(skin, CHART_DESIGN.color.projected);
  const ink = projectedInk(model, mark, skin, theme);
  let solid: string | null = null;
  if (mark.projected) {
    if (fill.solid) {
      solid = solidFillColor(fill, projected, skin.layer);
    } else if (shortProjected(model, mark, length, fill)) {
      solid = solidFillColor(fill, ink, skin.layer);
    }
  }
  return {
    measured: measuredColor(model, kind, skin, theme, mark.series),
    ink,
    fill: solid,
  };
}

/**
 * The slots across a plot width, on the fill's pitch.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill.
 * @returns The geometry.
 */
export function barSlots(model: BarModel, width: number, fill: ChartFill) {
  return slotGeometry(width, model.slots.length, fillPitch(fill));
}

/**
 * A mark's place across the plot.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill.
 * @param mark The mark.
 * @returns Its left and width, px.
 */
export function markPlace(
  model: BarModel,
  width: number,
  fill: ChartFill,
  mark: Pick<BarMark, 'slot' | 'shape'> & { seriesId?: string }
): { left: number; width: number } {
  const pitch = fillPitch(fill);
  const g = barSlots(model, width, fill);
  if (model.layout !== 'grouped' || mark.seriesId == null) {
    const { start, size } = slotPlace(g, mark.slot, SHARE[mark.shape], pitch);
    return { left: start, width: size };
  }
  // Grouped: the group takes its share of the slot, and each shown series
  // an even part of the group, its bar a share of that part.
  const group = slotPlace(g, mark.slot, GROUP.share, pitch);
  const n = Math.max(1, model.visible.length);
  const k = Math.max(
    0,
    model.visible.findIndex((s) => s.id === mark.seriesId)
  );
  const part = slotGeometry(group.size, n, pitch);
  const bar = slotPlace(part, k, GROUP.bar, pitch);
  return { left: group.start + bar.start, width: bar.size };
}

/**
 * The rule's center across the plot, px, or null with nothing projected.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill.
 * @returns The center.
 */
export function ruleX(
  model: BarModel,
  width: number,
  fill: ChartFill
): number | null {
  if (model.split < 1) {
    return null;
  }
  // The last mark before the rule and the first after it.
  const at = (slot: number, last: boolean) => {
    const own = model.marks.filter((m) => m.slot === slot);
    return (last ? own[own.length - 1] : own[0]) ?? { slot, shape: 'bar' };
  };
  const before = markPlace(model, width, fill, at(model.split - 1, true));
  const after = markPlace(model, width, fill, at(model.split, false));
  return ruleBetween(
    { start: before.left, size: before.width },
    { start: after.left, size: after.width },
    CHART_DESIGN.boundary.ruleWidth
  );
}

/** What the option builder takes besides the model and the plot's context. */
export interface BarOptionInput {
  kind?: ChartKind;
  /** The grid's insets: `barFrame`. */
  frame: BarFrame;
}

/**
 * The chart's option.
 *
 * @param model The model.
 * @param context The plot's colors and clocks.
 * @param input The role and the grid's insets.
 * @returns The option.
 */
export function barOption(
  model: BarModel,
  context: PlotContext,
  { kind, frame }: BarOptionInput
): PlotOption {
  const horizontal = model.orientation === 'horizontal';
  const { skin, theme, reveal } = context;
  const { slots, marks, domain, ticks, landed } = model;
  const [low, high] = domain;
  const fill = fillOf(model, theme);
  const projected = roleColor(skin, CHART_DESIGN.color.projected);
  const outline = fillOutline(fill, projected);
  const solid = fill.solid;
  const { ruleDash, ruleWidth, forecast } = CHART_DESIGN.boundary;
  /** A value's place on the value axis, px. */
  const at = (api: Loose, value: number): number =>
    horizontal
      ? (api.coord([value, 0]) as number[])[0]
      : (api.coord([0, value]) as number[])[1];
  /** The slots' axis: its start and length, px. */
  const axisOf = (api: Loose) =>
    slotAxis(model, api.getWidth(), api.getHeight(), frame);
  /** The value axis' length, px. */
  const valueLength = (api: Loose): number =>
    horizontal
      ? Math.max(0, api.getWidth() - frame.left - frame.right)
      : Math.max(0, api.getHeight() - frame.top - frame.bottom);

  /** A mark's box, px: its place across the slots and its span on the values. */
  const boxOf = (mark: BarMark, api: Loose) => {
    const axis = axisOf(api);
    const place = markPlace(model, axis.length, fill, mark);
    const across = { start: axis.start + place.left, size: place.width };
    // A segment on another keeps the stack's gap before it, unless it is
    // too short to spare it.
    const gap = !mark.stacked
      ? 0
      : Math.abs(at(api, mark.hi) - at(api, mark.lo)) < GAP_MIN
        ? 0
        : STACK_GAP;
    if (horizontal) {
      const from = at(api, mark.lo) + gap;
      const to = at(api, mark.hi);
      return {
        x: from,
        y: across.start,
        width: Math.max(0, to - from),
        height: across.size,
        r: mark.shape === 'range' ? RANGE_RADIUS : 0,
      };
    }
    const top = at(api, mark.hi);
    const bottom = at(api, mark.lo) - gap;
    if (mark.shape === 'pill') {
      const middle = (top + bottom) / 2;
      return {
        x: across.start,
        y: middle - PILL.height / 2,
        width: across.size,
        height: PILL.height,
        r: PILL.radius,
      };
    }
    return {
      x: across.start,
      y: top,
      width: across.size,
      height: Math.max(0, bottom - top),
      r: mark.shape === 'range' ? RANGE_RADIUS : 0,
    };
  };

  const renderBar = (params: Loose, api: Loose) => {
    const mark = marks[params.dataIndex];
    if (!mark) {
      return null;
    }
    const b = boxOf(mark, api);
    // The group sits at the mark's slot, so a mark that changes slot
    // travels; its shape is its span on the values.
    const place = horizontal ? b.y + b.height / 2 : b.x + b.width / 2;
    const box = horizontal
      ? { x: b.x, y: -b.height / 2, width: b.width, height: b.height }
      : { x: -b.width / 2, y: b.y, width: b.width, height: b.height };
    const r = Math.min(b.r, b.width / 2, b.height / 2);
    const phase = mark.projected ? 'projected' : 'measured';
    const lifts = mark.shape !== 'bar';
    // A lifting mark opens in place from a sliver about its own middle,
    // invisible until its turn; a bar grows from the baseline.
    const open = Math.min(LIFT_FROM, horizontal ? box.width : box.height);
    const from = lifts
      ? {
          shape: horizontal
            ? { ...box, x: box.x + (box.width - open) / 2, width: open }
            : { ...box, y: box.y + (box.height - open) / 2, height: open },
          ...enterFrom.fade(),
        }
      : horizontal
        ? {
            shape: mark.fromHigh
              ? { ...box, x: box.x + box.width, width: 0 }
              : { ...box, width: 0 },
          }
        : mark.fromHigh
          ? { shape: { ...box, height: 0 } }
          : enterFrom.rectFromBottom(box);
    // Where a bar grows from: its baseline end.
    const floor = horizontal
      ? mark.fromHigh
        ? { ...box, x: box.x + box.width, width: 0 }
        : { ...box, width: 0 }
      : mark.fromHigh
        ? { ...box, height: 0 }
        : { ...box, y: box.y + box.height, height: 0 };
    const inset = outline ? outline.lineWidth / 2 : 0;
    const edge = {
      x: box.x + inset,
      y: box.y + inset,
      width: Math.max(0, box.width - 2 * inset),
      height: Math.max(0, box.height - 2 * inset),
      r: Math.max(0, r - inset),
    };
    const isLanded = landed.has(mark.key);
    const showsFill = mark.projected || isLanded;
    // A projected bar shorter than the dots' pitch is a solid, not a dash.
    const short = shortProjected(model, mark, valueLength(api), fill);
    const colors = markColors(
      model,
      mark,
      kind,
      skin,
      theme,
      fill,
      valueLength(api)
    );
    return {
      type: 'group',
      ...(horizontal ? { y: place } : { x: place }),
      transition: [horizontal ? 'y' : 'x'],
      updateAnimation: reveal.travel(),
      children: [
        // The measured mark. A projected bar keeps an empty one at its
        // baseline, to grow when its value is measured.
        {
          type: 'rect',
          invisible: mark.projected,
          shape: mark.projected ? { ...floor, r } : { ...box, r },
          style: { fill: colors.measured },
          transition: ['shape'],
          updateAnimation: isLanded
            ? reveal.enter('measured', mark.key)
            : reveal.travel(),
          enterFrom: mark.projected ? undefined : from,
          enterAnimation: reveal.enter('measured', mark.key),
        },
        // What the fill paints: read live, so the texture follows the mark.
        {
          type: 'rect',
          name: 'fill',
          invisible: !showsFill,
          shape: solid ? edge : { ...box, r },
          style: { fill: colors.fill ?? 'transparent' },
          transition: ['shape'],
          updateAnimation: reveal.travel(),
          enterFrom: lifts ? from : enterFrom.fade(),
          enterAnimation: reveal.enter(
            phase,
            mark.key,
            lifts ? 'move' : 'dissolve'
          ),
        },
        {
          type: 'rect',
          invisible: !mark.projected || !outline || short,
          shape: edge,
          style: outline
            ? {
                ...outline,
                fill: 'none',
                lineDash: fitOutline(
                  outline,
                  roundRectPerimeter(edge.width, edge.height, edge.r)
                ),
              }
            : { fill: 'none' },
          transition: ['shape'],
          updateAnimation: reveal.travel(),
          enterFrom: lifts ? from : enterFrom.fade(),
          enterAnimation: reveal.enter(
            phase,
            mark.key,
            lifts ? 'move' : 'dissolve'
          ),
        },
      ],
    };
  };

  const renderHover = (params: Loose, api: Loose) => {
    const axis = axisOf(api);
    const g = barSlots(model, axis.length, fill);
    if (horizontal) {
      // A row: the whole plot's width, its label and value included.
      return {
        type: 'rect',
        shape: {
          x: 0,
          y: axis.start + g.offset + params.dataIndex * g.span,
          width: api.getWidth(),
          height: g.span,
        },
        style: { fill: 'transparent' },
      };
    }
    const top = at(api, high);
    const base = at(api, low);
    return {
      type: 'rect',
      shape: {
        x: g.offset + params.dataIndex * g.span,
        y: top - PLOT_INSET.top,
        width: g.span,
        height: base - top + PLOT_INSET.top,
      },
      style: { fill: 'transparent' },
    };
  };

  const renderRule = (_params: Loose, api: Loose) => {
    const x = horizontal ? null : ruleX(model, api.getWidth(), fill);
    if (x == null) {
      return null;
    }
    const top = (api.coord([0, high]) as number[])[1];
    const base = (api.coord([0, low]) as number[])[1];
    return {
      type: 'line',
      x,
      transition: ['x'],
      updateAnimation: reveal.travel(),
      shape: { x1: 0, y1: top - PLOT_INSET.top, x2: 0, y2: base },
      style: {
        stroke: roleColor(skin, CHART_DESIGN.color.rule),
        lineWidth: ruleWidth,
        lineDash: [...ruleDash],
      },
      enterFrom: { shape: { y2: top - PLOT_INSET.top } },
      enterAnimation: reveal.ruleEnter(),
    };
  };

  /** The clock of what comes in with a slot: its first bar's. */
  const slotClock = (slot: number) => {
    const first = marks.find((m) => m.slot === slot);
    return first
      ? reveal.enter(first.projected ? 'projected' : 'measured', first.key)
      : reveal.ruleEnter();
  };

  const renderTarget = (params: Loose, api: Loose) => {
    const t = model.target[params.dataIndex];
    if (!t || horizontal) {
      return null;
    }
    const { left, width } = markPlace(model, api.getWidth(), fill, {
      slot: t.slot,
      shape: 'bar',
    });
    const y = Math.round((api.coord([0, t.value]) as number[])[1]);
    return {
      type: 'line',
      y,
      transition: ['y'],
      updateAnimation: reveal.travel(),
      shape: {
        x1: left - TARGET_REACH,
        y1: 0,
        x2: left + width + TARGET_REACH,
        y2: 0,
      },
      style: {
        stroke: roleColor(skin, CHART_DESIGN.color.reference),
        lineWidth: forecast.width,
        lineDash: [...forecast.dash],
        lineCap: forecast.cap,
      },
      // Each tick comes in with its bar.
      enterFrom: { style: { opacity: 0 } },
      enterAnimation: slotClock(t.slot),
    };
  };

  const reference = model.reference;
  const renderReference = (_params: Loose, api: Loose) => {
    if (!reference) {
      return null;
    }
    const p = Math.round(at(api, reference.value));
    // Across the plot: along x for vertical bars, down y for horizontal ones.
    const across = horizontal
      ? {
          x: p,
          transition: ['x'],
          shape: { x1: 0, y1: 0, x2: 0, y2: api.getHeight() },
        }
      : {
          y: p,
          transition: ['y'],
          shape: { x1: 0, y1: 0, x2: api.getWidth(), y2: 0 },
        };
    return {
      type: 'line',
      ...across,
      updateAnimation: reveal.travel(),
      style: {
        stroke: roleColor(skin, CHART_DESIGN.color.reference),
        lineWidth: forecast.width,
        lineDash: [...forecast.dash],
        lineCap: forecast.cap,
      },
      // It sweeps along the front, left to right, or top to bottom.
      enterFrom: { shape: horizontal ? { y2: 0 } : { x2: 0 } },
      enterAnimation: sweepClock(reveal),
    };
  };

  const valueAxis = {
    type: 'value',
    min: low,
    max: high,
    interval: ticks.length > 1 ? ticks[1] - ticks[0] : undefined,
    zlevel: CHART_ZLEVEL.base,
    axisLine: { show: false },
    axisTick: { show: false },
    axisLabel: { show: false },
    splitLine: {
      show: true,
      lineStyle: {
        color: roleColor(skin, CHART_DESIGN.color.grid),
        width: 1,
      },
    },
  };
  const slotAxisOption = {
    type: 'value',
    min: 0,
    max: 1,
    show: false,
    zlevel: CHART_ZLEVEL.base,
  };

  return {
    backgroundColor: 'transparent',
    grid: { ...frame, zlevel: CHART_ZLEVEL.base },
    xAxis: horizontal ? valueAxis : slotAxisOption,
    yAxis: horizontal ? slotAxisOption : valueAxis,
    series: [
      {
        id: SERIES.hover,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.base,
        clip: false,
        animation: false,
        data: slots.map((x, i) => ({ id: `slot:${x}`, value: [i, low] })),
        renderItem: renderHover,
      },
      {
        id: SERIES.bars,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.data,
        silent: true,
        data: marks.map((m) => ({ id: m.key, value: [m.slot, m.hi] })),
        renderItem: renderBar,
      },
      {
        id: SERIES.rule,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.data,
        z: 3,
        silent: true,
        clip: false,
        data: model.split > 0 ? [[model.split, low]] : [],
        renderItem: renderRule,
      },
      {
        id: SERIES.reference,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.data,
        z: 4,
        silent: true,
        clip: false,
        data: reference ? [[0, reference.value]] : [],
        renderItem: renderReference,
      },
      {
        id: SERIES.target,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.data,
        z: 4,
        silent: true,
        clip: false,
        data: model.target.map((t) => ({
          id: `target:${model.slots[t.slot]}`,
          value: [t.slot, t.value],
        })),
        renderItem: renderTarget,
      },
    ],
  } as PlotOption;
}
