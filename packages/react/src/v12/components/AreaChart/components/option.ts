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
import { PROJECTED_ALPHA, WASH_ALPHA, seriesInk } from './text';
import {
  dotCascade,
  dotsAlong,
  type DotCascade,
  riseAt,
  ruleDraw,
  type EntrancePlan,
  type PlotBox,
  type Rise,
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

/** The plot's insets in the chart, px: the value labels on the left, the rule's label above, the time labels below. */
export const PLOT_PAD = { left: 44, right: 8, top: 24, bottom: 24 } as const;

/** The projected line's dots: round, as wide as the measured line, this far apart (center to center), px. */
const DOT_PITCH = 4;

/** A dot popping in starts this share of its size. */
const DOT_POP_FROM = 0.4;

/** The soft edge's slices: a fill can't carry the edge's ramp across its own gradient, so the edge is laid in steps. */
const SOFT_SLICES = 16;

/**
 * The plot's box in a chart of a size.
 *
 * @param width The chart's width, px.
 * @param height The chart's height, px.
 * @returns The box.
 */
export function plotBox(width: number, height: number): PlotBox {
  return {
    x: PLOT_PAD.left,
    y: PLOT_PAD.top,
    w: Math.max(1, width - PLOT_PAD.left - PLOT_PAD.right),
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
 * @returns The scales.
 */
export function plotScale(
  model: AreaModel,
  view: readonly [number, number],
  width: number,
  height: number
): PlotScale {
  const box = plotBox(width, height);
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

/** What the option builder takes besides the model and the plot's context. */
export interface AreaOptionInput {
  /** The range in view. */
  view: readonly [number, number];
  plan: EntrancePlan;
  /** The slots the pointer reaches: their times. */
  hoverSlots: readonly number[];
  /** The change is a new range: everything lands at once. */
  instant: boolean;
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
  const { view, plan, hoverSlots, instant } = input;
  // The entrance's time, read when the chart renders: a replay renders the
  // same option from its first frame.
  const entranceAt = () =>
    context.level === 'full' && Number.isFinite(reveal.t) ? reveal.t : null;
  const count = model.series.length;
  // Each series' place in the entrance: the largest area first.
  const places = entranceOrder(model);
  const travel = instant ? { duration: 0 } : reveal.travel();
  const pad = LINE_WIDTH * 2 + CHART_DESIGN.legend.weight;
  const { ruleDash, ruleWidth } = CHART_DESIGN.boundary;

  const scaleOf = (api: Loose) =>
    plotScale(model, view, api.getWidth(), api.getHeight());
  /** The plot's clip, with room for a line's width over and under it. */
  const clipOf = (s: PlotScale) => ({
    type: 'rect',
    shape: {
      x: s.box.x,
      y: s.box.y - pad,
      width: s.box.w,
      height: s.box.h + 2 * pad,
    },
  });
  const lineOf = (i: number): AreaLine | undefined => model.lines[i];

  const renderGrid = (_params: Loose, api: Loose) => {
    const s = scaleOf(api);
    const right = s.box.x + s.box.w;
    const gridColor = roleColor(skin, CHART_DESIGN.color.grid);
    const bands = model.regions
      .map((r) => {
        const a = Math.max(s.box.x, s.x(r.from));
        const b = Math.min(right, s.x(r.to));
        return b > a
          ? {
              type: 'rect',
              shape: { x: a, y: s.box.y, width: b - a, height: s.box.h },
              style: {
                fill: roleColor(skin, CHART_DESIGN.hover.washRole),
                opacity: CHART_DESIGN.hover.wash,
              },
            }
          : null;
      })
      .filter(Boolean);
    const lines = [model.domain[0], ...model.ticks].map((v) => {
      const y = crisp(s.y(v));
      return {
        type: 'line',
        shape: { x1: s.box.x, y1: y, x2: right, y2: y },
        style: { stroke: gridColor, lineWidth: 1 },
      };
    });
    return { type: 'group', children: [...bands, ...lines] };
  };

  /**
   * An area under a line, as the entrance leaves it: whole at rest; mid
   * entrance whole behind the front, and across the soft edge laid in slices
   * that fade to clear at the front.
   *
   * @param rise The series' rise, or null at rest.
   * @param rest The line at rest, chart px.
   * @param s The scales.
   * @param paint The area's paint at a strength, 0 to 1.
   * @returns The area's elements.
   */
  const areaBody = (
    rise: Rise | null,
    rest: readonly Px[],
    s: PlotScale,
    paint: (strength: number) => unknown
  ): Loose[] => {
    if (!rise) {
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
    // Behind the front the area is whole; across the soft edge it is laid
    // in slices that fade to clear at the front.
    const risen = rise.line(rest, s.baseY);
    // Whole px: neighboring slices meet without a seam.
    const edge = Math.round(rise.front - plan.softPx);
    const body = cutX(risen, -Infinity, edge);
    const children: Loose[] = [
      {
        type: 'polygon',
        name: 'body',
        shape: { points: closeToBase(body, s.baseY) },
        style: { fill: paint(1), stroke: null },
      },
    ];
    if (Number.isFinite(rise.front) && plan.softPx > 0) {
      const step = Math.max(1, Math.round(plan.softPx / SOFT_SLICES));
      for (let k = 0; k * step < plan.softPx; k++) {
        const a = edge + k * step;
        const b = a + step;
        const strength = edgeEase((rise.front - (a + b) / 2) / plan.softPx);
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
    const ink = seriesInk(theme, count, line.index, !!line.grouped);
    const rest = toPx(line.measured, s);
    const right = s.box.x + s.box.w;
    const top = lineTop(rest, s.box.x, Math.min(s.xNow, right), s.box.y);
    const rise = riseAt(plan, s.box, entranceAt(), places[params.dataIndex]);
    return {
      type: 'group',
      clipPath: clipOf(s),
      children: areaBody(rise, rest, s, (k) =>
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
    const ink = seriesInk(theme, count, line.index, !!line.grouped);
    const rest = toPx(line.measured, s);
    const rise = riseAt(plan, s.box, entranceAt(), places[params.dataIndex]);
    const points = rise
      ? cutX(rise.line(rest, s.baseY), -Infinity, rise.front)
      : rest;
    const soft = rise && Number.isFinite(rise.front) && plan.softPx > 0;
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
              ? softStroke(ink.line, rise.front - plan.softPx, rise.front)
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

  /**
   * A projected area as the dots' cascade leaves it: whole behind the dots
   * that are in, then a slice per dot column across the ones popping in,
   * each at the weakest pop in it, so no column of the solid is stronger than
   * its dots.
   *
   * @param rest The line at rest, chart px.
   * @param s The scales.
   * @param cascade The dots' cascade.
   * @param paint The area's paint at a strength, 0 to 1.
   * @returns The area's elements.
   */
  const cascadeFill = (
    rest: readonly Px[],
    s: PlotScale,
    cascade: DotCascade,
    paint: (strength: number) => unknown
  ): Loose[] => {
    const right = s.box.x + s.box.w;
    // Whole px: neighboring slices meet without a seam.
    const settled = Math.round(Math.min(cascade.settled, right));
    const children: Loose[] = [
      {
        type: 'polygon',
        name: 'body',
        shape: { points: closeToBase(cutX(rest, -Infinity, settled), s.baseY) },
        style: { fill: paint(1), stroke: null },
      },
    ];
    const reach = Math.min(cascade.front, right);
    for (let k = 0, a = Math.max(settled, s.box.x); a < reach; k++) {
      const b = Math.min(reach, a + DOT_PITCH);
      const strength = cascade.pop(b);
      const slice = cutX(rest, a, b);
      if (slice.length >= 2 && strength > 0) {
        children.push({
          type: 'polygon',
          name: `soft${k}`,
          shape: { points: closeToBase(slice, s.baseY) },
          style: { fill: paint(strength), stroke: null },
        });
      }
      a = b;
    }
    return children;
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
    const ink = seriesInk(theme, count, line.index, !!line.grouped);
    const rest = toPx(line.projected, s);
    const cascade = dotCascade(
      plan,
      s.box,
      entranceAt(),
      places[params.dataIndex]
    );
    if (!cascade) {
      return {
        type: 'group',
        clipPath: clipOf(s),
        children: [
          ...areaBody(null, rest, s, (k) => projectedPaint(ink.wash, k)),
          dottedLine(rest, ink.projected),
        ],
      };
    }
    // The solid is whole behind the dots that are in and comes in with the
    // ones popping, column by column, at no more than the dot's own pop: it
    // never runs ahead of the dots. The dots that are in are one dotted
    // line, as at rest; the ones popping in are drawn one by one.
    const settled = cutX(rest, -Infinity, cascade.settled);
    const radius = LINE_WIDTH / 2;
    const popping = dotsAlong(rest, DOT_PITCH).flatMap(([x, y], k) => {
      const pop = x > cascade.settled ? cascade.pop(x) : 0;
      return pop > 0
        ? [
            {
              type: 'circle',
              name: `dot${k}`,
              shape: {
                cx: x,
                cy: y,
                r: radius * (DOT_POP_FROM + (1 - DOT_POP_FROM) * pop),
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
        ...cascadeFill(rest, s, cascade, (k) => projectedPaint(ink.wash, k)),
        dottedLine(
          settled.length > 1 && settled[settled.length - 1][0] > settled[0][0]
            ? settled
            : [],
          ink.projected
        ),
        ...popping,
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
      custom(SERIES.washes, CHART_ZLEVEL.base, renderWash, each, { z: 2 }),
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
