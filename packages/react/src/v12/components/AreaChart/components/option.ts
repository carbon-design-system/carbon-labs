/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The area chart's option for the chart library: custom series placed in
// the chart's own px, the time axis mapped from the range in view.
//
//   grid       the value gridlines, and the regions as quiet bands
//   washes     each series' measured wash, its line's hue fading from the
//              line down to the baseline, under the projected areas
//   lines      each series' measured line, over the projected areas
//   projected  each series' projected area, a solid in its hue at a low
//              alpha, under its dotted line, so a projection reads apart
//              from a measurement and many of them stay apart from each
//              other; in the entrance the dots come in a column at a time
//              on the series' front and the solid follows them
//   rule       the rule at now
//   hover      one invisible column per slot in view, the only series the
//              pointer reaches: the plot's hover layer shows its slot
//
// Each series' items are keyed by the series' id, and each line keeps one
// vertex per grid time, so a data change moves every vertex from where it
// is. In the entrance the plot sets the option on every frame and each
// line rises behind its front (entrance.ts); at rest and in a data change
// the chart library's own transitions run on the base reveal's clock.

import { color as zrColor } from 'echarts/core';
import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import { CHART_DESIGN, LINE_WIDTH, roleColor } from '@carbon-labs/react-charts';
import type { PlotContext, PlotOption } from '@carbon-labs/react-charts/plot';
import {
  closeToBase,
  cutX,
  edgeEase,
  lineTop,
  washStops,
  type Px,
} from './geometry';
import {
  entranceOrder,
  valueShare,
  type AreaLine,
  type AreaModel,
} from './model';
import { PROJECTED_ALPHA, WASH_ALPHA, neutralLines, seriesInk } from './text';
import type { AreaFill } from './types';
import {
  dotCascade,
  dotsAlong,
  riseAt,
  ruleDraw,
  softEdge,
  startDrop,
  visibleTip,
  type EntrancePlan,
  type PlotBox,
  type Rise,
  type SoftEdge,
  type Visible,
} from './entrance';

/** The chart library's render callback arguments, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

/** The series ids. */
export const SERIES = {
  grid: 'grid',
  washes: 'washes',
  lines: 'lines',
  projected: 'projected',
  rule: 'rule',
  hover: 'hover',
} as const;

/**
 * The plot's insets in the chart, px: none on the left, so the plot's frame
 * (its gridlines), its value labels (set over their gridlines, at the frame's
 * left edge) and the legend all start at the card's own padding; the rule's
 * label above, the time labels below. The data starts after the labels: see
 * `labelInset`.
 */
export const PLOT_PAD = { left: 0, right: 8, top: 24, bottom: 24 } as const;

/** The clear space between a value label's right edge and the data, px: the spacing scale's `spacing-03`. */
export const LABEL_CLEARANCE = 8;
/** A value label's width per character, px: the caption's digits (12px, IBM Plex Sans) with their tracking, held a little over. */
const LABEL_CHAR = 7.5;

/**
 * How far in from the frame's left edge the data starts, px: the widest
 * value label, and the clear space after it. The labels stay at the frame's
 * edge, so the data never runs into one.
 *
 * @param ticks The value labels' values.
 * @param text A value as it is written.
 * @returns The inset, px; none without labels.
 */
export function labelInset(
  ticks: readonly number[],
  text: (value: number) => string
): number {
  const longest = Math.max(0, ...ticks.map((v) => text(v).length));
  return longest > 0 ? Math.ceil(longest * LABEL_CHAR) + LABEL_CLEARANCE : 0;
}

/** The projected line's dots: round, as wide as the measured line, this far apart (center to center), px. */
const DOT_PITCH = 4;

/** The soft edge's slices: a fill can't carry the edge's ramp across its own gradient, so the edge is laid in steps. */
const SOFT_SLICES = 16;

/**
 * The plot's box in a chart of a size.
 *
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @param inset How far in from the frame's left edge the data starts, px.
 * @returns The box.
 */
export function plotBox(width: number, height: number, inset = 0): PlotBox {
  return {
    x: PLOT_PAD.left + inset,
    y: PLOT_PAD.top,
    w: Math.max(1, width - PLOT_PAD.left - inset - PLOT_PAD.right),
    h: Math.max(1, height - PLOT_PAD.top - PLOT_PAD.bottom),
  };
}

/** The plot's scales: a time and a value to chart px. */
export interface PlotScale {
  box: PlotBox;
  x: (t: number) => number;
  y: (v: number) => number;
  /** The baseline the areas run down to. */
  baseY: number;
  /** Now, chart px. */
  xNow: number;
}

/**
 * The plot's scales in a chart of a size, for a range in view.
 *
 * @param model The model.
 * @param view The range in view.
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @param inset How far in from the frame's left edge the data starts, px.
 * @returns The scales.
 */
export function plotScale(
  model: AreaModel,
  view: readonly [number, number],
  width: number,
  height: number,
  inset = 0
): PlotScale {
  const box = plotBox(width, height, inset);
  const span = Math.max(1, view[1] - view[0]);
  const x = (t: number) => box.x + ((t - view[0]) / span) * box.w;
  const y = (v: number) => box.y + box.h * (1 - valueShare(model, v));
  const [low, high] = model.domain;
  return {
    box,
    x,
    y,
    baseY: y(Math.min(high, Math.max(low, 0))),
    xNow: x(model.now),
  };
}

/**
 * A line's vertices in chart px.
 *
 * @param pts The vertices.
 * @param s The scales.
 * @returns The px.
 */
export const toPx = (pts: readonly { x: number; y: number }[], s: PlotScale) =>
  pts.map((p): Px => [s.x(p.x), s.y(p.y)]);

/**
 * A crisp px for a 1px line.
 *
 * @param v The px.
 * @returns It, on the half px.
 */
const crisp = (v: number) => Math.round(v - 0.5) + 0.5;

/** How far below the plot's foot a vertex starts at the lowest, px: past the clip, whole stroke and all. */
export const FOOT_BELOW =
  LINE_WIDTH * 2 + CHART_DESIGN.legend.weight + LINE_WIDTH;

/**
 * The foot's edge, chart px: the bottom of the row the foot's gridline is
 * drawn on, which is where the mask under the marks ends.
 *
 * @param box The plot.
 * @returns The edge.
 */
export const footEdge = (box: PlotBox): number =>
  Math.round(box.y + box.h - 0.5) + 1;

/**
 * A series' soft leading edge at a moment of its entrance: where its line
 * and its projected dots are last in view over the foot's clip, and where
 * the edge is clear (`softEdge`). The measured line and the projected line
 * are one series, so they share it: the front passes now on one edge.
 *
 * @param model The model.
 * @param plan The plan.
 * @param s The scales.
 * @param line The series' line.
 * @param rise The series' rise at the moment.
 * @returns The edge.
 */
export function seriesEdge(
  model: AreaModel,
  plan: EntrancePlan,
  s: PlotScale,
  line: AreaLine,
  rise: Rise
): SoftEdge {
  const foot = s.box.y + s.box.h;
  // A line is in view where its stroke reaches above the foot's clip.
  const limit = footEdge(s.box) + LINE_WIDTH / 2;
  const rests = [toPx(line.measured, s)];
  if (model.projects) {
    rests.push(toPx(line.projected, s));
  }
  let x = -Infinity;
  let atEnd = false;
  let end = -Infinity;
  for (const rest of rests) {
    if (rest.length) {
      end = Math.max(end, rest[rest.length - 1][0]);
    }
    const cut = cutX(rise.line(rest, foot, FOOT_BELOW), -Infinity, rise.front);
    if (!cut.length) {
      continue;
    }
    const seen = visibleTip(cut, limit);
    // The end of what is drawn is in view where the line that reaches
    // furthest is: a later line wins a tie, and a line none of which is in
    // view says nothing.
    if (seen && seen.x >= x) {
      x = seen.x;
      atEnd = seen.atEnd;
    }
  }
  const seen: Visible | null = x > -Infinity ? { x, atEnd } : null;
  return softEdge(plan, seen, end, rise.front);
}

/** What the option builder takes besides the model and the plot's context. */
export interface AreaOptionInput {
  /** The range in view. */
  view: readonly [number, number];
  plan: EntrancePlan;
  /** The slots the pointer reaches: their times. */
  hoverSlots: readonly number[];
  /** The change is a new range: everything lands at once. */
  instant: boolean;
  /** How far in from the frame's left edge the data starts (`labelInset`), px. */
  inset?: number;
  /** What is under the lines: a wash (default), or nothing. */
  fill?: AreaFill;
}

/**
 * A color at an alpha, for a gradient's stop.
 *
 * @param c The color.
 * @param a The alpha.
 * @returns The color.
 */
const alpha = (c: string, a: number): string =>
  zrColor.modifyAlpha(c, Math.min(1, Math.max(0, a))) ?? c;

/**
 * A wash's paint: its hue from the line's top down to the baseline.
 *
 * @param hue The wash's hue.
 * @param k Its strength, 0 to 1.
 * @param top The line's top, chart px.
 * @param baseY The baseline.
 * @returns The fill.
 */
function washPaint(
  hue: string,
  k: number,
  top: number | null,
  baseY: number
): unknown {
  const a = WASH_ALPHA * k;
  const area = CHART_DESIGN.area;
  if (area.fill !== 'gradient' || top === null || baseY - top < 1) {
    return alpha(hue, a);
  }
  return {
    type: 'linear',
    global: true,
    x: 0,
    y: top,
    x2: 0,
    y2: baseY,
    colorStops: washStops(a, area.gradient).map((s) => ({
      offset: s.offset,
      color: alpha(hue, s.alpha),
    })),
  };
}

/**
 * A projected area's paint: a solid in the series' hue at a low alpha, so
 * the areas under and over it show through.
 *
 * @param hue The area's hue.
 * @param k Its strength, 0 to 1 (the soft edge's).
 * @returns The paint.
 */
const projectedPaint = (hue: string, k: number): string =>
  alpha(hue, PROJECTED_ALPHA * k);

/**
 * A line's stroke under the soft leading edge: its color, fading to clear
 * over the edge on the eased ramp.
 *
 * @param hue The line's color.
 * @param x0 Where the edge starts, chart px.
 * @param x1 The front.
 * @returns The stroke.
 */
function softStroke(hue: string, x0: number, x1: number): unknown {
  return {
    type: 'linear',
    global: true,
    x: Math.min(x0, x1 - 0.5),
    y: 0,
    x2: x1,
    y2: 0,
    colorStops: Array.from({ length: 9 }, (_, i) => ({
      offset: i / 8,
      color: alpha(hue, edgeEase(1 - i / 8)),
    })),
  };
}

/**
 * The chart's option.
 *
 * @param model The model.
 * @param context The plot's colors and clocks.
 * @param input The view, the entrance and the hover.
 * @returns The option.
 */
export function areaOption(
  model: AreaModel,
  context: PlotContext,
  input: AreaOptionInput
): PlotOption {
  const { skin, theme, reveal } = context;
  const { view, plan, hoverSlots, instant, inset = 0, fill = 'wash' } = input;
  // Without a wash only the strokes and the dots are drawn.
  const washed = fill !== 'none';
  // The entrance's time, read when the chart renders: a replay renders the
  // same option from its first frame.
  const entranceAt = () =>
    context.level === 'full' && Number.isFinite(reveal.t) ? reveal.t : null;
  const count = model.series.length;
  // Each series' place in the entrance: the largest area first.
  const places = entranceOrder(model);
  const travel = instant ? { duration: 0 } : reveal.travel();
  const pad = LINE_WIDTH * 2 + CHART_DESIGN.legend.weight;
  // A vertex starts no lower than here, past the plot's clip: below its foot.
  const below = FOOT_BELOW;
  const { ruleDash, ruleWidth } = CHART_DESIGN.boundary;

  const scaleOf = (api: Loose) =>
    plotScale(model, view, api.getWidth(), api.getHeight(), inset);
  /**
   * The plot's clip: room for a line's width over the plot, and none under
   * it. The plot's foot is a mask: nothing is drawn below the baseline's own
   * row (the foot's gridline), so a line at zero keeps its whole stroke and
   * a mark that rises from below shows only once it is above the foot.
   */
  const clipOf = (s: PlotScale) => {
    const top = s.box.y - pad;
    return {
      type: 'rect',
      shape: {
        x: s.box.x,
        y: top,
        width: s.box.w,
        height: footEdge(s.box) - top,
      },
    };
  };
  const lineOf = (i: number): AreaLine | undefined => model.lines[i];
  // A series' edge is read by its wash, its line and its projection in one
  // frame: worked out once.
  const edges = new Map<number, { key: string; edge: SoftEdge }>();
  const edgeOf = (
    i: number,
    line: AreaLine,
    s: PlotScale,
    rise: Rise | null
  ): SoftEdge | null => {
    if (!rise) {
      return null;
    }
    const { x, y, w, h } = s.box;
    const key = `${entranceAt()}|${x}|${y}|${w}|${h}`;
    const held = edges.get(i);
    if (held?.key === key) {
      return held.edge;
    }
    const edge = seriesEdge(model, plan, s, line, rise);
    edges.set(i, { key, edge });
    return edge;
  };

  const renderGrid = (_params: Loose, api: Loose) => {
    const s = scaleOf(api);
    const right = s.box.x + s.box.w;
    const gridColor = roleColor(skin, CHART_DESIGN.color.grid);
    // Every part is named: a change of tick count moves a gridline to a
    // gridline and a region's end to the same end, never one into the other.
    const bands = model.regions
      .map((r, i) => {
        const a = Math.max(s.box.x, s.x(r.from));
        const b = Math.min(right, s.x(r.to));
        return b > a
          ? {
              type: 'rect',
              name: `band:${i}`,
              shape: { x: a, y: s.box.y, width: b - a, height: s.box.h },
              style: {
                fill: roleColor(skin, CHART_DESIGN.hover.washRole),
                opacity: CHART_DESIGN.hover.wash,
              },
              transition: ['shape'],
              updateAnimation: travel,
            }
          : null;
      })
      .filter(Boolean);
    // Under gray fills a gray band is faint, so its two ends get a hairline.
    const ends = neutralLines(model)
      ? bands.flatMap((band) => {
          const { x, y, width, height } = band!.shape;
          return [x, x + width].map((at, side) => ({
            type: 'line',
            name: `${band!.name}:${side}`,
            shape: { x1: crisp(at), y1: y, x2: crisp(at), y2: y + height },
            style: {
              stroke: roleColor(skin, CHART_DESIGN.color.grid),
              lineWidth: 1,
            },
            transition: ['shape'],
            updateAnimation: travel,
          }));
        })
      : [];
    const lines = [model.domain[0], ...model.ticks].map((v, i) => {
      const y = crisp(s.y(v));
      return {
        type: 'line',
        name: `line:${i}`,
        shape: { x1: PLOT_PAD.left, y1: y, x2: right, y2: y },
        style: { stroke: gridColor, lineWidth: 1 },
        transition: ['shape'],
        updateAnimation: travel,
      };
    });
    return {
      type: 'group',
      diffChildrenByName: true,
      children: [...bands, ...lines, ...ends],
    };
  };

  /**
   * An area under a line, as the entrance leaves it: whole at rest; mid
   * entrance whole behind the front, and across the soft edge laid in slices
   * that fade to clear at the front.
   *
   * @param rise The series' rise, or null at rest.
   * @param edge The series' soft edge, or null at rest.
   * @param rest The line at rest, chart px.
   * @param s The scales.
   * @param paint The area's paint at a strength, 0 to 1.
   * @returns The area's elements.
   */
  const areaBody = (
    rise: Rise | null,
    edge: SoftEdge | null,
    rest: readonly Px[],
    s: PlotScale,
    paint: (strength: number) => unknown
  ): Loose[] => {
    if (!rise || !edge) {
      return [
        {
          type: 'polygon',
          name: 'body',
          shape: { points: closeToBase(rest, s.baseY) },
          style: { fill: paint(1), stroke: null },
          transition: ['shape'],
          updateAnimation: travel,
        },
      ];
    }
    // Behind the soft edge the area is whole; across it, it is laid in
    // slices that fade to clear where the edge is. Its top is the line's,
    // held to the baseline: what the line has below the foot is the clip's.
    const risen = rise
      .line(rest, s.box.y + s.box.h, below)
      .map(([x, y]): Px => [x, Math.min(s.baseY, y)]);
    // Whole px: neighboring slices meet without a seam.
    const start = Math.round(edge.clear - plan.softPx);
    const body = cutX(risen, -Infinity, start);
    const children: Loose[] = [
      {
        type: 'polygon',
        name: 'body',
        shape: { points: closeToBase(body, s.baseY) },
        style: { fill: paint(1), stroke: null },
      },
    ];
    if (Number.isFinite(edge.clear) && plan.softPx > 0) {
      const step = Math.max(1, Math.round(plan.softPx / SOFT_SLICES));
      for (let k = 0; k * step < plan.softPx; k++) {
        const a = start + k * step;
        const b = a + step;
        const strength = edgeEase((edge.clear - (a + b) / 2) / plan.softPx);
        const slice = cutX(risen, a, b);
        if (slice.length >= 2 && strength > 0) {
          children.push({
            type: 'polygon',
            name: `soft${k}`,
            shape: { points: closeToBase(slice, s.baseY) },
            style: { fill: paint(strength), stroke: null },
          });
        }
      }
    }
    return children;
  };

  const renderWash = (params: Loose, api: Loose) => {
    const line = lineOf(params.dataIndex);
    if (!line) {
      return null;
    }
    const s = scaleOf(api);
    const ink = seriesInk(
      theme,
      count,
      line.index,
      !!line.grouped,
      model.category
    );
    const rest = toPx(line.measured, s);
    const right = s.box.x + s.box.w;
    const top = lineTop(rest, s.box.x, Math.min(s.xNow, right), s.box.y);
    const rise = riseAt(plan, s.box, entranceAt(), places[params.dataIndex]);
    const edge = edgeOf(params.dataIndex, line, s, rise);
    return {
      type: 'group',
      clipPath: clipOf(s),
      children: areaBody(rise, edge, rest, s, (k) =>
        washPaint(ink.wash, k, top, s.baseY)
      ),
    };
  };

  const renderLine = (params: Loose, api: Loose) => {
    const line = lineOf(params.dataIndex);
    if (!line) {
      return null;
    }
    const s = scaleOf(api);
    const ink = seriesInk(
      theme,
      count,
      line.index,
      !!line.grouped,
      model.category
    );
    const rest = toPx(line.measured, s);
    const rise = riseAt(plan, s.box, entranceAt(), places[params.dataIndex]);
    const edge = edgeOf(params.dataIndex, line, s, rise);
    // Under the entrance the line is drawn as far as it is in view.
    const points =
      rise && edge
        ? cutX(rise.line(rest, s.box.y + s.box.h, below), -Infinity, edge.tip)
        : rest;
    const soft = edge && Number.isFinite(edge.clear) && plan.softPx > 0;
    return {
      type: 'group',
      clipPath: clipOf(s),
      children: [
        {
          type: 'polyline',
          name: 'line',
          shape: { points },
          style: {
            stroke: soft
              ? softStroke(ink.line, edge.clear - plan.softPx, edge.clear)
              : ink.line,
            lineWidth: LINE_WIDTH,
            lineJoin: 'round',
            lineCap: 'round',
            fill: null,
          },
          transition: rise ? [] : ['shape'],
          updateAnimation: travel,
        },
      ],
    };
  };

  /** A projected line: round dots the measured line's width, a pitch apart along it. */
  const dottedLine = (points: readonly Px[], stroke: string): Loose => ({
    type: 'polyline',
    name: 'top',
    shape: { points },
    style: {
      stroke,
      lineWidth: LINE_WIDTH,
      lineDash: [0, DOT_PITCH],
      lineCap: 'round',
      lineJoin: 'round',
      fill: null,
    },
    transition: ['shape'],
    updateAnimation: travel,
  });

  const renderProjected = (params: Loose, api: Loose) => {
    const line = lineOf(params.dataIndex);
    if (!line || !model.projects) {
      return null;
    }
    const s = scaleOf(api);
    const ink = seriesInk(
      theme,
      count,
      line.index,
      !!line.grouped,
      model.category
    );
    const rest = toPx(line.projected, s);
    const t = entranceAt();
    const place = places[params.dataIndex];
    const rise = riseAt(plan, s.box, t, place);
    const edge = edgeOf(params.dataIndex, line, s, rise);
    const cascade = dotCascade(plan, s.box, t, place, edge ?? undefined);
    if (!cascade) {
      return {
        type: 'group',
        clipPath: clipOf(s),
        children: [
          ...(washed
            ? areaBody(null, null, rest, s, (k) => projectedPaint(ink.wash, k))
            : []),
          dottedLine(rest, ink.projected),
        ],
      };
    }
    // The line's continuation on its front: the solid under the dots is
    // laid as the measured wash is (whole behind the front's soft edge, in
    // slices across it, on the line's own rise), and the dots in it are one
    // dotted line where they are in and at rest, a circle each where they
    // are coming in: the same soft edge as the line and the same drop, so
    // the front goes through now as one line.
    const foot = s.box.y + s.box.h + below;
    const settled = cutX(rest, -Infinity, cascade.settled);
    const radius = LINE_WIDTH / 2;
    const coming = dotsAlong(rest, DOT_PITCH).flatMap(([x, y], k) => {
      const pop = x > cascade.settled ? cascade.pop(x) : 0;
      return pop > 0
        ? [
            {
              type: 'circle',
              name: `dot${k}`,
              shape: {
                cx: x,
                // From the foot's drop, and never past it: the clip is the mask.
                cy: y + cascade.lift(x, startDrop(plan, s.box, y, foot)),
                r: radius,
              },
              style: { fill: ink.projected, opacity: pop },
            },
          ]
        : [];
    });
    return {
      type: 'group',
      clipPath: clipOf(s),
      children: [
        ...(washed
          ? areaBody(rise, edge, rest, s, (k) => projectedPaint(ink.wash, k))
          : []),
        dottedLine(
          settled.length > 1 && settled[settled.length - 1][0] > settled[0][0]
            ? settled
            : [],
          ink.projected
        ),
        ...coming,
      ],
    };
  };

  const renderRule = (_params: Loose, api: Loose) => {
    const s = scaleOf(api);
    const right = s.box.x + s.box.w;
    if (!model.projects || s.xNow < s.box.x - 1 || s.xNow > right + 1) {
      return null;
    }
    const t = entranceAt();
    const drawn = t == null ? 1 : ruleDraw(plan, s.box, t, s.xNow);
    return {
      type: 'line',
      x: crisp(s.xNow),
      transition: t == null ? ['x'] : [],
      updateAnimation: travel,
      shape: { x1: 0, y1: s.box.y, x2: 0, y2: s.box.y + s.box.h * drawn },
      style: {
        stroke: roleColor(skin, CHART_DESIGN.color.rule),
        lineWidth: ruleWidth,
        lineDash: [...ruleDash],
      },
    };
  };

  const renderHover = (params: Loose, api: Loose) => {
    const s = scaleOf(api);
    const span = hoverSpan(hoverSlots, params.dataIndex, s);
    return span
      ? {
          type: 'rect',
          shape: {
            x: span.start,
            y: s.box.y,
            width: span.end - span.start,
            height: s.box.h,
          },
          style: { fill: 'transparent' },
        }
      : null;
  };

  const each = model.lines.map((l) => ({ id: l.id, value: [0] }));
  const custom = (
    id: string,
    zlevel: number,
    renderItem: (params: Loose, api: Loose) => unknown,
    data: unknown[],
    extra: Record<string, unknown> = {}
  ) => ({
    id,
    type: 'custom',
    coordinateSystem: 'none',
    zlevel,
    silent: true,
    clip: false,
    data,
    renderItem,
    ...extra,
  });

  return {
    backgroundColor: 'transparent',
    series: [
      custom(
        SERIES.grid,
        CHART_ZLEVEL.base,
        renderGrid,
        [{ id: 'grid', value: [0] }],
        { z: 0 }
      ),
      custom(SERIES.washes, CHART_ZLEVEL.base, renderWash, washed ? each : [], {
        z: 2,
      }),
      custom(SERIES.projected, CHART_ZLEVEL.data, renderProjected, each, {
        z: 1,
      }),
      custom(SERIES.lines, CHART_ZLEVEL.data, renderLine, each, { z: 3 }),
      custom(
        SERIES.rule,
        CHART_ZLEVEL.data,
        renderRule,
        [{ id: 'rule', value: [0] }],
        { z: 4 }
      ),
      custom(
        SERIES.hover,
        CHART_ZLEVEL.base,
        renderHover,
        hoverSlots.map((x) => ({ id: `slot:${x}`, value: [0] })),
        { silent: false, animation: false, z: 5 }
      ),
    ],
  } as PlotOption;
}

/**
 * A hover slot's column, chart px: half-way to each neighbor, held to the
 * plot.
 *
 * @param slots The slots' times.
 * @param i The slot.
 * @param s The scales.
 * @returns Its start and end, or null outside the plot.
 */
export function hoverSpan(
  slots: readonly number[],
  i: number,
  s: Pick<PlotScale, 'box' | 'x'>
): { start: number; end: number } | null {
  const x = slots[i];
  if (x == null) {
    return null;
  }
  const at = s.x(x);
  const before = i > 0 ? (s.x(slots[i - 1]) + at) / 2 : s.box.x;
  const after =
    i < slots.length - 1 ? (s.x(slots[i + 1]) + at) / 2 : s.box.x + s.box.w;
  const start = Math.max(s.box.x, before);
  const end = Math.min(s.box.x + s.box.w, after);
  return end > start ? { start, end } : null;
}
