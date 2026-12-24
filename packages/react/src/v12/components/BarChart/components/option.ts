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
//   reference  the labeled value across the plot, as round dots: behind the
//              bars, which draw the dots that cross them, on a ring of the
//              surface over a textured one (a v11 theme draws one line over
//              everything)
//
// Every item is keyed by its mark's key, so a data change is a diff: a mark
// that stays travels, a new one enters on its slot of the front, a gone one
// leaves. Times are the reveal's; nothing here writes one.

import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import {
  CHART_DESIGN,
  chartStatusEdge,
  chartFill,
  contrastRatio,
  measuredRamp,
  neutralSteps,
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
  asStatus,
  hasStatus,
  markStatus,
  statusShape,
  type BarStatus,
} from './status';
import {
  hasProjected,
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
  grid: 'grid',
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
/** A status shape's half size, px, and the surface ring round it. */
const STATUS_MARK = { min: 3, max: 4, halo: 2 };
/** How far past the domain's end a row's status shape may reach, px. */
const STATUS_ROOM = 7;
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

/** A mark as far as its color is concerned. */
type InkMark = Pick<BarMark, 'series'> & Partial<BarMark>;

/**
 * Whether each bar takes the hue of its category: one series over named
 * categories, with the hues asked for.
 *
 * @param model The model.
 * @returns Whether it does.
 */
const byCategory = (model: BarModel): boolean =>
  model.category && model.categorical;

/**
 * Whether a model's series take the palette's hues.
 *
 * @param model The model.
 * @param skin The colors: in a v11 theme, horizontal stacks take hues with or
 *   without a projection.
 * @returns Whether they do.
 */
export const modelHued = (model: BarModel, skin?: ChartSkin): boolean =>
  huedSeries(model.layout, model.orientation, model.series.length, {
    category: model.category,
    projected: skin?.classic || hasProjected(model.series),
  });

/**
 * A mark's own color, where it has one: its status's, else its category's
 * hue.
 *
 * @param model The model.
 * @param mark The mark.
 * @param status The mark's status.
 * @param skin The colors.
 * @param theme The theme.
 * @returns The color, or undefined.
 */
function ownColor(
  model: BarModel,
  mark: InkMark | undefined,
  status: BarStatus | undefined,
  skin: ChartSkin,
  theme: ChartTheme
): string | undefined {
  if (status) {
    return roleColor(skin, CHART_DESIGN.color[status]);
  }
  if (byCategory(model) && mark?.slot != null) {
    // A hue stays with its category; a chart with a status leaves out the
    // hue that reads as an error.
    const at = model.slots[mark.slot];
    return paletteSeriesByMark(theme, model.slots.length, {
      showsStatus: hasStatus(model.series),
    }).large[Math.max(0, Math.floor(at)) % model.slots.length];
  }
  return undefined;
}

/**
 * The measured marks' color: the status's for a kind, else the measured
 * ramp's ink (or its lightest step for pills beside ranges), or a hue where
 * the series or categories take them.
 *
 * @param model The model.
 * @param kind The chart's role.
 * @param skin The colors.
 * @param theme The theme.
 * @param series The series.
 * @param mark The mark, for its point's own status and its category.
 * @returns The color.
 */
export function measuredColor(
  model: BarModel,
  kind: ChartKind | undefined,
  skin: ChartSkin,
  theme: ChartTheme,
  series = 0,
  mark?: Pick<BarMark, 'point' | 'slot'>
): string {
  const own = ownColor(
    model,
    mark && { ...mark, series },
    markStatus(model, { point: mark?.point }, kind),
    skin,
    theme
  );
  if (own) {
    return own;
  }
  const hued = modelHued(model, skin);
  // Beside ranges the pills are all one gray. v12 keeps the hues where they
  // alone tell the series apart; a v11 theme doesn't.
  if (model.projection === 'range' && (!hued || skin.classic)) {
    const ramp = measuredRamp(theme);
    return ramp[ramp.length - 1];
  }
  // Each series a step of the measured ramp, from the ink out, or a hue.
  return seriesInk(
    hued,
    theme,
    model.series.length,
    series,
    !!model.series[series]?.grouped,
    {
      stepped: stepped(model.layout, skin.classic),
      showsStatus: hasStatus(model.series),
    }
  );
}

/**
 * Whether neutral series, grouped or stacked, take the steps set further apart
 * than the measured ramp's, Other the step of its place. A v11 theme keeps the
 * ramp.
 *
 * @param layout The layout.
 * @param classic Whether the theme is a v11 one.
 * @returns Whether they do.
 */
export const stepped = (
  layout: BarLayout | undefined,
  classic?: boolean
): boolean => (layout ?? 'single') !== 'single' && !classic;

/**
 * Whether each series takes a hue of the palette, measured and projected
 * alike, in place of a step of the measured ramp: where the caller asks for
 * the hues; horizontal segments with a projection, where the projected parts
 * of every series sit side by side; and any layout with more series than the
 * ramp has steps, where the ramp would give two series one color.
 *
 * @param layout The layout.
 * @param orientation The orientation.
 * @param count How many series are plotted.
 * @param options Whether the hues are asked for, and whether the data is projected.
 * @returns Whether it does.
 */
export function huedSeries(
  layout: BarLayout | undefined,
  orientation: BarOrientation | undefined,
  count = 0,
  {
    category = false,
    projected = true,
  }: { category?: boolean; projected?: boolean } = {}
): boolean {
  return (
    category ||
    (layout === 'stacked' && orientation === 'horizontal' && projected) ||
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
 * @param options Whether neutrals take the stepped set, and whether the chart
 *   shows a status (no hue then reads as one).
 * @returns The color.
 */
export function seriesInk(
  hued: boolean,
  theme: ChartTheme,
  count: number,
  series: number,
  other = false,
  {
    stepped = false,
    showsStatus = false,
  }: { stepped?: boolean; showsStatus?: boolean } = {}
): string {
  // Stepped neutrals keep their step for Other too: its own neutral sits too
  // near theirs.
  if (other && (hued || !stepped)) {
    return paletteOther(theme);
  }
  if (hued) {
    return paletteSeriesByMark(theme, count, { showsStatus }).large[series];
  }
  const ramp = stepped ? neutralSteps(theme) : measuredRamp(theme);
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
 * The color of a projected mark's texture: its status's, else its category's
 * or series' hue where they take hues, else the projected role's.
 *
 * @param model The model.
 * @param mark The mark.
 * @param skin The colors.
 * @param theme The theme.
 * @returns The color.
 */
export function projectedInk(
  model: BarModel,
  mark: InkMark,
  skin: ChartSkin,
  theme: ChartTheme
): string {
  const own = ownColor(model, mark, asStatus(mark.point?.kind), skin, theme);
  if (own) {
    return own;
  }
  return modelHued(model, skin)
    ? seriesInk(
        true,
        theme,
        model.series.length,
        mark.series,
        !!model.series[mark.series]?.grouped,
        { showsStatus: hasStatus(model.series) }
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
      const tone =
        asStatus(mark.point.kind) || byCategory(model) ? ink : projected;
      solid = solidFillColor(fill, tone, skin.layer);
    } else if (shortProjected(model, mark, length, fill)) {
      solid = solidFillColor(fill, ink, skin.layer);
    }
  }
  return {
    measured: measuredColor(model, kind, skin, theme, mark.series, mark),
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
 * A bar's status shape in its box: its center and half size. In a stack it
 * sits just inside its own segment, so the next one neither covers nor claims
 * it; elsewhere it is centered on the bar's far end.
 *
 * A bar too short to hold it has it just past the far end of its column,
 * where nothing is between them but short segments with shapes of their own:
 * under any other it stays on its segment. A longer bar's shape that would
 * touch the reference's line goes deeper into the bar.
 *
 * No shape crosses the line to find room, which would read as a value over
 * it. Short of the line, one that doesn't fit between its column's end and
 * the line stays on its bar, slid back off the line as far as the bar's
 * middle. Over a line the column has passed, it goes on beyond it.
 *
 * No shape goes past the canvas, or so far that a row's value would pass the
 * card: without that room it stays on its segment. Of several past a column,
 * the outermost go first, so their order holds.
 *
 * @param model The model.
 * @param mark The mark.
 * @param box The mark's box.
 * @param toPx A value's place on the value axis, px.
 * @param kind The chart's kind.
 * @returns The center and half size, px.
 */
function statusAt(
  model: BarModel,
  mark: BarMark,
  box: { x: number; y: number; width: number; height: number },
  toPx: (value: number) => number,
  kind?: ChartKind
): { x: number; y: number; half: number } {
  const horizontal = model.orientation === 'horizontal';
  const half = Math.max(
    STATUS_MARK.min,
    Math.min(STATUS_MARK.max, (horizontal ? box.height : box.width) / 2)
  );
  const room = half + STATUS_MARK.halo;
  const end = mark.fromHigh ? 1 : 0;
  const inset =
    model.layout === 'stacked'
      ? Math.min(room, (horizontal ? box.width : box.height) / 2)
      : 0;
  let x = horizontal
    ? box.x + box.width * (1 - end) + (end ? inset : -inset)
    : box.x + box.width / 2;
  let y = horizontal
    ? box.y + box.height / 2
    : box.y + box.height * end + (end ? -inset : inset);
  const short = (m: BarMark) =>
    m.shape === 'bar' && Math.abs(toPx(m.hi) - toPx(m.lo)) < 2 * room;
  // Outward from the baseline, in px: its direction, each segment's far end
  // and the reference's line.
  const away = (horizontal ? 1 : -1) * (end ? -1 : 1);
  const far = (m: BarMark) => away * toPx(end ? m.lo : m.hi);
  const line = model.reference ? away * toPx(model.reference.value) : NaN;
  // A diamond reaches a quarter past its half size.
  const clear = 1.25 * half + STATUS_MARK.halo + 2;
  const column = model.marks.filter(
    (m) =>
      m.slot === mark.slot &&
      m.fromHigh === mark.fromHigh &&
      (model.layout !== 'grouped' || m.seriesId === mark.seriesId)
  );
  /** Whether every segment past `m` is one that `allows`. */
  const under = (m: BarMark, allows: (n: BarMark) => boolean) =>
    column.every((n) => far(n) <= far(m) || allows(n));
  const marked = (m: BarMark) => short(m) && !!markStatus(model, m, kind);
  const leaves = (m: BarMark) => short(m) && under(m, marked);
  const top = Math.max(...column.map(far));
  // Where the column ends at the line or short of it, the line bounds the room.
  const cap = line > top - 0.5 ? line - clear : Infinity;
  // Past the domain's end there is room over a vertical plot's bars, and
  // beside a row's as far as its value leaves; none under the baseline's end.
  const spare = horizontal ? STATUS_ROOM : end ? 0 : PLOT_INSET.top;
  const roof = away * toPx(model.domain[end ? 0 : 1]) + spare;
  const fits = (center: number) =>
    center + 1.25 * half + STATUS_MARK.halo <= roof;
  let at = away * (horizontal ? x : y);
  if (leaves(mark)) {
    // The shapes past the column keep the stack's order.
    const gone = column
      .filter((m) => marked(m) && leaves(m))
      .sort((a, b) => far(a) - far(b));
    for (let from = 0; from < gone.length; from++) {
      let next = top + room;
      const spots = gone.slice(from).map(() => {
        const spot = Math.abs(next - line) < clear ? line + clear : next;
        next = spot + 2 * room;
        return spot;
      });
      const last = spots[spots.length - 1];
      if (last <= cap && fits(last)) {
        at = spots[gone.indexOf(mark) - from] ?? at;
        break;
      }
    }
  } else if (
    mark.shape === 'bar' &&
    !short(mark) &&
    Math.abs(at - line) < clear
  ) {
    const span = Math.abs(toPx(mark.hi) - toPx(mark.lo));
    const size = mark.stacked && span >= GAP_MIN ? span - STACK_GAP : span;
    const deeper = Math.min(far(mark) - room, line - clear);
    if (far(mark) - deeper + room <= size) {
      at = deeper;
    } else if (cap === Infinity && under(mark, () => false)) {
      const past = Math.max(far(mark) + room, line + clear);
      at = fits(past) ? past : at;
    }
  }
  if (at > cap) {
    const span = Math.abs(toPx(mark.hi) - toPx(mark.lo));
    at = Math.min(at, Math.max(cap, far(mark) - span / 2));
  }
  if (horizontal) {
    x = away * at;
  } else {
    y = away * at;
  }
  return { x, y, half };
}

/**
 * How far along the value axis each row's status shapes reach, for a
 * horizontal plot's values to start past them.
 *
 * @param model The model.
 * @param toPx A value's place on the value axis, px.
 * @param kind The chart's kind.
 * @param toward Which way the values go past them: 1 right, -1 left.
 * @returns The px each row's value starts at or past, by slot.
 */
export function statusEnds(
  model: BarModel,
  toPx: (value: number) => number,
  kind?: ChartKind,
  toward: 1 | -1 = 1
): number[] {
  const out: number[] = [];
  const further = toward > 0 ? Math.max : Math.min;
  if (!model.marks.some((m) => asStatus(m.point.kind))) {
    return out;
  }
  for (const m of model.marks) {
    if (markStatus(model, m, kind)) {
      const from = toPx(m.lo);
      const { x, half } = statusAt(
        model,
        m,
        {
          x: from,
          y: 0,
          width: toPx(m.hi) - from,
          height: 2 * STATUS_MARK.max,
        },
        toPx,
        kind
      );
      const reach = x + toward * (1.25 * half + 3);
      out[m.slot] = further(out[m.slot] ?? reach, reach);
    }
  }
  return out;
}

/** A box in a plot, px from its start and top. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A mark's box in a vertical plot.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill.
 * @param inner The value axis' length, px.
 * @param mark The mark.
 * @returns The box.
 */
function markBox(
  model: BarModel,
  width: number,
  fill: ChartFill,
  inner: number,
  mark: BarMark
): Box {
  const place = markPlace(model, width, fill, mark);
  return {
    x: place.left,
    y: PLOT_INSET.top + (1 - valueShare(model, mark.hi)) * inner,
    width: place.width,
    height: markSpan(model, mark, inner),
  };
}

/**
 * The bars of a vertical plot as boxes.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill.
 * @param inner The value axis' length, px.
 * @returns The boxes.
 */
export const barBoxes = (
  model: BarModel,
  width: number,
  fill: ChartFill,
  inner: number
): Box[] => model.marks.map((m) => markBox(model, width, fill, inner, m));

/**
 * The status shapes of a vertical plot as boxes, halo and 2px of room
 * included.
 *
 * @param model The model.
 * @param width The plot's width, px.
 * @param fill The fill.
 * @param inner The value axis' length, px.
 * @param kind The chart's kind.
 * @returns The boxes.
 */
export function statusBoxes(
  model: BarModel,
  width: number,
  fill: ChartFill,
  inner: number,
  kind?: ChartKind
): Box[] {
  if (!model.marks.some((m) => asStatus(m.point.kind))) {
    return [];
  }
  return model.marks
    .filter((m) => markStatus(model, m, kind))
    .map((m) => {
      const { x, y, half } = statusAt(
        model,
        m,
        markBox(model, width, fill, inner, m),
        (v) => PLOT_INSET.top + (1 - valueShare(model, v)) * inner,
        kind
      );
      // A diamond reaches a quarter past its half size.
      const reach = 1.25 * (half + STATUS_MARK.halo) + 2;
      return {
        x: x - reach,
        y: y - reach,
        width: 2 * reach,
        height: 2 * reach,
      };
    });
}

/**
 * Where the reference's label goes, always against its own line: over it at
 * its usual end, under it there, then over and under it at the line's start.
 * A spot fits inside the plot and off the rule's label. The first that fits
 * and meets no status shape and no bar; else the first that meets no shape;
 * else the first that fits; else the first. Over a bar, or with no spot clear
 * of the shapes, it is `backed` with the card's surface. A v11 theme with no
 * status keeps the first spot, bare.
 *
 * @param end Where the label usually ends, px from the plot's start.
 * @param line The line, px from the top.
 * @param width The label's width, px.
 * @param height The label's height, px.
 * @param plot The plot: its width, its bottom (px from the top), whether its
 *   theme is a v11 one, and the box of the rule's label, if drawn.
 * @param shapes The status shapes.
 * @param bars The bars.
 * @returns Where the label ends (null: it starts at the line's start), the
 *   `top` it is given, whether it is backed, and the `line` it rides where
 *   it can change spots.
 */
export function clearLabel(
  end: number,
  line: number,
  width: number,
  height: number,
  plot: { width: number; floor: number; classic?: boolean; now?: Box },
  shapes: readonly Box[],
  bars: readonly Box[]
): { end: number | null; top: number; backed: boolean; line?: number } {
  if (plot.classic && !shapes.length) {
    return { end, top: line, backed: false };
  }
  // The label is lifted by its height and 2px: this `top` puts it under.
  const under = line + height + 4;
  const spots = [
    [end, line],
    [end, under],
    [width, line],
    [width, under],
  ];
  const meets = (boxes: readonly Box[], [x, y]: number[]) =>
    boxes.some(
      (b) =>
        b.x < x &&
        b.x + b.width > x - width &&
        b.y < y - 2 &&
        b.y + b.height > y - 2 - height
    );
  const fits = spots.map(
    (at) =>
      at[0] >= width &&
      at[0] <= plot.width &&
      at[1] >= height + 2 &&
      at[1] - 2 <= plot.floor &&
      !(plot.now && meets([plot.now], at))
  );
  const open = spots.map((at, i) => fits[i] && !meets(shapes, at));
  let spot = spots.findIndex((at, i) => open[i] && !meets(bars, at));
  if (spot < 0) {
    spot = open.indexOf(true);
  }
  const clear = spot >= 0;
  if (!clear) {
    spot = Math.max(fits.indexOf(true), 0);
  }
  const at = spots[spot];
  return {
    end: spot > 1 ? null : at[0],
    top: at[1],
    backed: !clear || meets(bars, at),
    line,
  };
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

  // Shapes tell bars apart, so they are drawn where a point has a status of
  // its own. The chart's kind alone is one status for every measured bar,
  // which the key and the plot's name say.
  const marked = marks.some((m) => asStatus(m.point.kind));
  const reference = model.reference;
  // The reference's dots, whole ones only: the first sits its radius in from
  // the plot's start, and the next every period after it.
  const dotRadius = forecast.width / 2;
  const period = forecast.dash[0] + forecast.dash[1];
  const dots = (stroke: string) => ({
    stroke,
    lineWidth: forecast.width,
    lineDash: [forecast.dash[0], period - forecast.dash[0]],
    lineCap: forecast.cap,
  });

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
    // The gap is at the baseline end: the high end of a bar below it.
    const loGap = mark.fromHigh ? 0 : gap;
    const hiGap = mark.fromHigh ? gap : 0;
    if (horizontal) {
      const from = at(api, mark.lo) + loGap;
      const to = at(api, mark.hi) - hiGap;
      return {
        x: from,
        y: across.start,
        width: Math.max(0, to - from),
        height: across.size,
        r: mark.shape === 'range' ? RANGE_RADIUS : 0,
      };
    }
    const top = at(api, mark.hi) + hiGap;
    const bottom = at(api, mark.lo) - loGap;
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
    // A warning bar on a light card takes an edge: its yellow alone is faint.
    const rim = chartStatusEdge(markStatus(model, mark, kind), theme, skin);
    // Where the reference crosses a bar, the bar draws the dots itself: on a
    // solid one in whichever of the surface and the ink stands out more on it,
    // and on a textured one in the line's own color, each on a ring of the
    // surface that clears the texture's dots from round it.
    const paint = mark.projected ? colors.fill : colors.measured;
    const crossing = () => {
      // On the same beat as the dots between the bars.
      const p = Math.round(at(api, reference!.value));
      const start = horizontal ? b.y : b.x;
      const head = dotRadius + Math.floor(start / period) * period - place;
      const tail =
        start + (horizontal ? b.height : b.width) + dotRadius - place;
      // A textured bar's dots show over the card before the bar fills, so they
      // wait for the line's sweep, which meets each bar half way up its grow.
      const clock = reveal.enter(phase, mark.key, 'dissolve');
      const meet =
        paint || !clock.duration
          ? clock
          : {
              ...clock,
              delay: clock.delay + reveal.timing[phase].moveMs / 2,
            };
      const run = (style: ReturnType<typeof dots>) => ({
        type: 'line',
        shape: horizontal
          ? { x1: p, y1: head, x2: p, y2: tail }
          : { x1: head, y1: p, x2: tail, y2: p },
        style,
        transition: ['shape'],
        updateAnimation: reveal.travel(),
        // It opens and travels with the bar it is cut to.
        clipPath: {
          type: 'rect',
          shape: { ...box, r },
          transition: ['shape'],
          updateAnimation: reveal.travel(),
          enterFrom: mark.projected ? undefined : from,
          enterAnimation: reveal.enter(phase, mark.key),
        },
        enterFrom: mark.projected || lifts ? enterFrom.fade() : undefined,
        enterAnimation: meet,
      });
      if (paint) {
        const [over] = [skin.layer, skin.ink].sort(
          (a, c) => contrastRatio(c, paint) - contrastRatio(a, paint)
        );
        return run(dots(over));
      }
      // A group, so the line is drawn anew, and grows with the bar, when the
      // bar lands.
      const ring = forecast.width + 2 * forecast.halo;
      return {
        type: 'group',
        children: [
          run({ ...dots(skin.layer), lineWidth: ring }),
          run(dots(roleColor(skin, CHART_DESIGN.color.reference))),
        ],
      };
    };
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
          style: { fill: colors.measured, ...rim },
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
          style: {
            fill: colors.fill ?? 'transparent',
            ...(mark.projected && colors.fill ? rim : null),
          },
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
                ...(asStatus(mark.point.kind)
                  ? { stroke: rim?.stroke ?? colors.ink }
                  : null),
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
        ...(marked ? [statusMark(mark, box, phase, api)] : []),
        ...(reference && !skin.classic ? [crossing()] : []),
      ],
    };
  };

  /**
   * A bar's status shape, on its far end over a disc of the card's surface,
   * so it reads apart from the bar and its neighbors.
   */
  const statusMark = (
    mark: BarMark,
    box: { x: number; y: number; width: number; height: number },
    phase: 'measured' | 'projected',
    api: Loose
  ) => {
    const status = markStatus(model, mark, kind);
    const { x, y, half } = statusAt(model, mark, box, (v) => at(api, v), kind);
    const shape = (grow: number, style: object) => ({
      ...statusShape(status ?? 'success', x, y, half + grow),
      invisible: !status,
      style,
      // Over every bar, the next segment's too.
      z2: 1,
      enterFrom: { style: { opacity: 0 } },
      enterAnimation: reveal.enter(phase, mark.key, 'dissolve'),
    });
    return {
      type: 'group',
      children: [
        shape(STATUS_MARK.halo, { fill: skin.layer }),
        shape(0, {
          fill: status
            ? roleColor(skin, CHART_DESIGN.color[status])
            : 'transparent',
          stroke: skin.ink,
          lineWidth: 1,
        }),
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

  const renderReference = (_params: Loose, api: Loose) => {
    if (!reference) {
      return null;
    }
    const p = Math.round(at(api, reference.value));
    // The run starts and ends on a whole dot, so neither end is clipped. A
    // v11 theme's runs the plot's whole length.
    const length = horizontal ? api.getHeight() : api.getWidth();
    const from = skin.classic ? 0 : dotRadius;
    const to = skin.classic
      ? length
      : dotRadius +
        Math.max(0, Math.floor((length - 2 * dotRadius) / period)) * period;
    // Across the plot: along x for vertical bars, down y for horizontal ones.
    return {
      type: 'line',
      ...(horizontal
        ? {
            x: p,
            transition: ['x'],
            shape: { x1: 0, y1: from, x2: 0, y2: to },
          }
        : {
            y: p,
            transition: ['y'],
            shape: { x1: from, y1: 0, x2: to, y2: 0 },
          }),
      updateAnimation: reveal.travel(),
      style: dots(roleColor(skin, CHART_DESIGN.color.reference)),
      // It sweeps along the front, left to right, or top to bottom.
      enterFrom: { shape: horizontal ? { y2: from } : { x2: from } },
      enterAnimation: sweepClock(reveal),
    };
  };

  // The value axis' gridlines are drawn here, not by the axis: the axis
  // redraws at once when the scale re-fits, so its lines would land before the
  // marks. Each line moves on the change's one clock with them.
  const gridColor = roleColor(skin, CHART_DESIGN.color.grid);
  const renderGrid = (_params: Loose, api: Loose) => {
    // The range's two ends have their lines whatever `ticks` names; a tick
    // outside the range has none.
    const inside = ticks.filter((v) => v > low && v < high);
    const children = [...new Set([low, ...inside, high])].map((v) => {
      const p = Math.round(at(api, v) - 0.5) + 0.5;
      return {
        type: 'line',
        shape: horizontal
          ? {
              x1: p,
              y1: frame.top,
              x2: p,
              y2: api.getHeight() - frame.bottom,
            }
          : {
              x1: frame.left,
              y1: p,
              x2: api.getWidth() - frame.right,
              y2: p,
            },
        style: { stroke: gridColor, lineWidth: 1 },
        transition: ['shape'],
        updateAnimation: reveal.travel(),
      };
    });
    return { type: 'group', children };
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
    splitLine: { show: false },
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
        id: SERIES.grid,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.base,
        z: 0,
        silent: true,
        clip: false,
        data: [{ id: 'grid', value: [0, low] }],
        renderItem: renderGrid,
      },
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
        // Behind the bars, which draw the dots that cross them.
        z: skin.classic ? 4 : 1,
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
