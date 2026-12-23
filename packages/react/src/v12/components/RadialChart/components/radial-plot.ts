/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The rings as a plot: the marks the entrance and a data change move, and
// the chart's option.
//
//   track      each ring's gray band, drawn on as the ring sweeps, with the
//              wash under a projection's dots
//   rings      each ring's measured arc, and the hit area the tooltip and the
//              hover read
//   projected  each ring's projected arc: the family's dots, or a solid under
//              a dotted outline
//   limit      the tick across every ring at the limit; the outer ring's
//              carries the label
//   labels     a half ring's end labels and its caption
//
// A ring enters from the center out: the stack starts small with thin
// strokes and grows to its rest, every ring on one clock, so the gaps hold
// on every frame and no edge moves back in. Each ring's value is one front on
// that clock, through the measured arc and on into the projected one, a small
// step after the ring outside it (`entrance.ts`). The plot draws each frame
// of it from the reveal's time. Every clock is the plot's reveal.

import {
  CHART_DESIGN,
  SOLID_BACKING_BY_SIZE,
  chartFill,
  formatChartNumber,
  type ChartFormat,
  type ChartReference,
  type ChartSize,
} from '@carbon-labs/react-charts';
import {
  enterFrom,
  fillOutline,
  fitOutline,
  solidFillColor,
  type PlotContext,
  type PlotMark,
  type PlotOption,
} from '@carbon-labs/react-charts/plot';
import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import {
  entranceAt,
  entering,
  entrancePlan,
  limitShareOf,
  stackGrowth,
} from './entrance';
import {
  RADIAL_GEOMETRY,
  angleOf,
  arcOf,
  endsShown,
  layoutOf,
  limitLabelAt,
  type LayoutOptions,
  ringStackAt,
  stackBand,
  tickAt,
  type Ring,
  type RadialLayout,
  type RadialSpan,
} from './geometry';
import { ringEdge, ringInk, ringPalette, ringState } from './ring-state';
import { INSET_SECTOR } from './shared/outline-shape';
import { insetSectorLength } from './shared/outline';
import type { Loose } from './shared/chart-items';
import type { RadialLabels, RadialRing } from './types';

/** The words a chart writes, in English. */
export const RADIAL_LABELS: RadialLabels = {
  now: 'Now',
  projected: 'Projected',
  basisProjected: 'projected',
  limit: 'Limit',
  headroom: 'Headroom now',
  reached: 'Reached',
  rings: 'Rings',
  expand: 'Expand',
  collapse: 'Collapse',
  warning: 'Warning',
  danger: 'Critical',
};

/**
 * The words a chart writes: the given ones over the English.
 *
 * @param labels The given words.
 * @returns Every word.
 */
export function radialLabels(labels?: Partial<RadialLabels>): RadialLabels {
  return labels ? { ...RADIAL_LABELS, ...labels } : RADIAL_LABELS;
}

/** What a plot's marks and option read: the rings and the limit. */
export interface RadialData {
  rings: readonly RadialRing[];
  threshold?: ChartReference;
}

/** How the plot is laid out and worded: everything it reads besides the data. */
export interface RadialLook {
  /** The rings take the palette's hues because the caller asked. */
  category?: boolean;
  span: RadialSpan;
  size: ChartSize;
  /** A legend column sits beside the rings. */
  legend: boolean;
  /** The card's padding where the plot runs to its edges, px. */
  inset: number;
  /** A half ring at the compact radius. */
  compact: boolean;
  format: ChartFormat;
  /** The words the tooltip writes. */
  words: RadialLabels;
  /** Each ring's opacity now: the hover's dim. */
  dim: (key: string) => number;
  /**
   * A moment of the card opening or closing: the layout to draw in place of
   * the one the plot's size gives, and the end labels' opacity.
   */
  frame?: { layout: RadialLayout; ends: number };
  /**
   * The first entrance has played: draw at rest from here on, so a later
   * change to the data enters and moves as the plot does.
   */
  entered?: boolean;
}

/** The mono type the limit's label and the ends are set in. */
const MONO = "'IBM Plex Mono', monospace";

/**
 * How wide the limit's label is, px.
 *
 * @param threshold The limit.
 * @param look The layout and format.
 * @returns The width, or 0 with no limit.
 */
export function limitWidth(
  threshold: ChartReference | undefined,
  look: Pick<RadialLook, 'size' | 'format'>
): number {
  if (!threshold) {
    return 0;
  }
  const text = `${threshold.label} ${formatChartNumber(
    threshold.value,
    look.format.value,
    look.format.locale
  )}`;
  return (
    text.length *
    RADIAL_GEOMETRY.monoAdvance *
    CHART_DESIGN.type[look.size].caption
  );
}

/**
 * The data the plot can draw: at most `maxRings` rings, and every number
 * finite. A value or maximum that is not a number is 0, a projection that is
 * not a number is none, and a limit that is not a number is no limit.
 *
 * @param rings The rings as given.
 * @param threshold The limit as given.
 * @returns The rings and limit to draw.
 */
export function cleanRadial(
  rings: readonly RadialRing[],
  threshold?: ChartReference
): RadialData {
  const num = (v: unknown): number =>
    typeof v === 'number' && Number.isFinite(v) ? v : 0;
  return {
    rings: rings.slice(0, RADIAL_GEOMETRY.maxRings).map((r) => ({
      label: r.label,
      value: num(r.value),
      max: num(r.max),
      ...(typeof r.projected === 'number' && Number.isFinite(r.projected)
        ? { projected: r.projected }
        : {}),
    })),
    threshold:
      threshold &&
      typeof threshold.value === 'number' &&
      Number.isFinite(threshold.value)
        ? threshold
        : undefined,
  };
}

/**
 * What the layout needs to give the limit's label room: its width, where it
 * sits on the outer ring, and its type.
 *
 * @param data The rings and the limit.
 * @param look The size and the format.
 * @returns The layout options; none with no limit.
 */
export function limitLayout(
  data: RadialData,
  look: Pick<RadialLook, 'size' | 'format'>
): Pick<LayoutOptions, 'limitWidth' | 'limitAt' | 'limitFont' | 'limitLine'> {
  const { threshold, rings } = data;
  if (!threshold || !rings.length) {
    return { limitWidth: 0 };
  }
  const type = CHART_DESIGN.type[look.size];
  const max = rings[0].max;
  return {
    limitWidth: limitWidth(threshold, look),
    limitAt: max > 0 ? Math.min(1, Math.max(0, threshold.value / max)) : 0,
    limitFont: type.caption,
    limitLine: type.captionLine,
  };
}

/**
 * Each ring's key, unique even when labels repeat.
 *
 * @param rings The rings.
 * @returns One key per ring.
 */
export function ringKeys(rings: readonly RadialRing[]): string[] {
  const seen = new Map<string, number>();
  return rings.map((r) => {
    const n = seen.get(r.label) ?? 0;
    seen.set(r.label, n + 1);
    return n ? `${r.label}#${n}` : r.label;
  });
}

/**
 * The plot's marks: each ring's measured arc, and its projected arc when it
 * has one. The front runs along the rings, outermost first; a mark's height
 * is its share of the ring.
 *
 * @param data The rings.
 * @returns The marks.
 */
export function radialMarks({ rings }: RadialData): PlotMark[] {
  const keys = ringKeys(rings);
  const last = Math.max(1, rings.length - 1);
  return rings.flatMap((ring, i): PlotMark[] => {
    const x = i / last;
    const marks: PlotMark[] = [
      {
        key: `m:${keys[i]}`,
        basis: 'measured',
        x,
        y: ring.max > 0 ? ring.value / ring.max : 0,
      },
    ];
    if (ring.projected != null && ring.projected > ring.value) {
      marks.push({
        key: `p:${keys[i]}`,
        basis: 'projected',
        x,
        y: ring.max > 0 ? ring.projected / ring.max : 0,
      });
    }
    return marks;
  });
}

/**
 * Text for a tooltip's markup: written as markup, so data is escaped.
 *
 * @param text The text.
 * @returns It, escaped.
 */
export function escapeMarkup(text: string): string {
  return text.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ] as string
  );
}

/**
 * A color as the fill's channels, 0 to 1.
 *
 * @param hex `#rrggbb`.
 * @returns The channels.
 */
export function rgbOf(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1, 7), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * The ring's name for the plot's accessible name: its values and the limit.
 *
 * @param data The rings.
 * @param format How values are written.
 * @param words The words.
 * @returns A sentence of what the rings show.
 */
export function describeRadial(
  data: RadialData,
  format: ChartFormat,
  words: RadialLabels = RADIAL_LABELS
): string {
  const fmt = (v: number) => formatChartNumber(v, format.value, format.locale);
  const rings = data.rings
    .map(
      (r) =>
        `${r.label} ${fmt(r.value)}${
          r.projected != null && r.projected > r.value
            ? `, ${words.basisProjected} ${fmt(r.projected)}`
            : ''
        }`
    )
    .join('; ');
  return data.threshold
    ? `${rings}; ${data.threshold.label} ${fmt(data.threshold.value)}`
    : rings;
}

/**
 * The chart's option for a set of rings.
 *
 * @param data The rings and the limit.
 * @param context The plot's colors and clocks.
 * @param look The layout, the format and the hover.
 * @returns The option.
 */
export function radialOption(
  data: RadialData,
  { skin, theme, reveal, level }: PlotContext,
  look: RadialLook
): PlotOption {
  const { rings, threshold } = data;
  const { span, size } = look;
  const g = RADIAL_GEOMETRY;
  const keys = ringKeys(rings);
  const palette = ringPalette(
    theme,
    rings.length,
    look.category || skin.classic
  );
  // A ring's ink: its own, or a status color near and past the limit.
  const stateOf = (i: number) => ringState(rings[i].value, threshold?.value);
  const inkLarge = (i: number) => ringInk(palette.large[i], stateOf(i), skin);
  const inkSmall = (i: number) => ringInk(palette.small[i], stateOf(i), skin);
  // Rings that share a maximum share the limit's angle: one tick crosses the
  // whole stack. With different maxima the limit sits at a different angle
  // on each, so each ring keeps its own tick.
  const joined = rings.every((r) => r.max === rings[0].max);
  const fillId = span === 'half' && rings.length === 1 ? 'C8' : 'C8L';
  const fill = chartFill(fillId, theme === 'dark');
  const solid = fill.solid;
  const type = CHART_DESIGN.type[size];
  const fmt = (v: number) =>
    formatChartNumber(v, look.format.value, look.format.locale);
  const layoutAt = (api: Loose): RadialLayout =>
    look.frame?.layout ??
    layoutOf(api.getWidth(), api.getHeight(), {
      span,
      count: rings.length,
      size,
      legend: look.legend,
      inset: look.inset,
      compact: look.compact,
      ...limitLayout(data, look),
    });
  const mono = {
    fontFamily: MONO,
    fontSize: type.caption,
    fontWeight: 500,
    lineHeight: type.captionLine,
  };
  const transparent = { fill: 'transparent' };
  const move = ['shape'];

  // The entrance, while it draws: this moment's progress, and the rings'
  // stack on it. The plot draws each frame itself (no enter animation), so
  // every part reads the same clock. Null once the first entrance has played,
  // off the full level and during a card's move.
  const plan = entrancePlan(
    rings.length,
    limitShareOf(rings, threshold?.value)
  );
  const frame =
    level === 'full' && !look.frame && !look.entered && entering(plan, reveal.t)
      ? entranceAt(plan, reveal.t)
      : null;
  const stackOf = (lay: RadialLayout): readonly Ring[] => {
    if (!frame) {
      return lay.rings;
    }
    const { scale, thick } = stackGrowth(frame.stack);
    return ringStackAt(lay.rings, lay.gap, scale, thick);
  };
  // Where ring `i`'s value reaches on its arc now: the measured arc's end,
  // and the projected arc's, which picks up where the measured one ends.
  // One front runs through both.
  const reachOf = (i: number, arc: { a0: number; sweep: number }) => {
    const ring = rings[i];
    const value = angleOf(ring.value, ring.max, arc);
    const top = angleOf(
      Math.max(ring.value, ring.projected ?? 0),
      ring.max,
      arc
    );
    const front = frame ? arc.a0 + frame.fronts[i] * (top - arc.a0) : top;
    return {
      value,
      top,
      measuredEnd: Math.min(front, value),
      projectedEnd: Math.max(value, Math.min(front, top)),
    };
  };
  // What a mark enters with: nothing while the plot draws its own frames.
  const entry = (enterFromState: unknown, clock: unknown) =>
    frame ? {} : { enterFrom: enterFromState, enterAnimation: clock };

  // The projected arc's look: a solid in the ring's tone under a dotted
  // outline, or the dots (the texture is the plot's fill).
  const outlineOf = (i: number) =>
    solid ? fillOutline(fill, inkSmall(i)) : null;
  const solidOf = (i: number) =>
    solid ? solidFillColor(fill, inkSmall(i), skin.layer) : null;

  // The limit label's own words, and where a tick starts its turn: one step
  // short of its place, never back over the arc.
  const limitText = threshold
    ? `${threshold.label} ${fmt(threshold.value)}`
    : '';
  const tickFrom = (i: number, layout: RadialLayout): number => {
    const ring = rings[i];
    const to = threshold?.value ?? 0;
    const step = ring.max * 0.1 * (Math.PI / arcOf(layout, i).sweep);
    return Math.max(to - step, Math.min(to, ring.value));
  };

  const trackItem = (api: Loose, i: number) => {
    const lay = layoutAt(api);
    const arc = arcOf(lay, i);
    const rest = stackOf(lay)[i];
    const start = ringStackAt(lay.rings, lay.gap, g.startScale, 0)[i];
    const ring = rings[i];
    const key = keys[i];
    const projected = ring.projected != null && ring.projected > ring.value;
    const tint = !solid && projected ? fill.fill.tint : 0;
    const reach = reachOf(i, arc);
    return {
      type: 'group',
      children: [
        {
          type: 'sector',
          name: 'track',
          shape: {
            cx: rest.cx,
            cy: rest.cy,
            r0: rest.r0,
            r: rest.r1,
            startAngle: arc.a0,
            endAngle: arc.a0 + arc.sweep * (frame ? frame.stack : 1),
          },
          style: { fill: skin.grid },
          transition: move,
          updateAnimation: reveal.travel(),
          ...entry(
            { shape: { r0: start.r0, r: start.r1, endAngle: arc.a0 } },
            reveal.enter('measured', `m:${key}`)
          ),
        },
        {
          type: 'sector',
          name: 'wash',
          invisible: tint <= 0,
          shape: {
            cx: rest.cx,
            cy: rest.cy,
            r0: rest.r0,
            r: rest.r1,
            startAngle: reach.value,
            endAngle: reach.projectedEnd,
          },
          style: {
            fill: inkLarge(i),
            opacity: tint * look.dim(key),
          },
          transition: move,
          updateAnimation: reveal.travel(),
          ...entry(
            enterFrom.fade(),
            reveal.enter('projected', `p:${key}`, 'dissolve')
          ),
        },
      ],
    };
  };

  const ringItem = (api: Loose, i: number) => {
    const lay = layoutAt(api);
    const arc = arcOf(lay, i);
    const rest = stackOf(lay)[i];
    const start = ringStackAt(lay.rings, lay.gap, g.startScale, 0)[i];
    const reach = reachOf(i, arc);
    const key = keys[i];
    // The hit area: the ring's band and half a gap each side; the outer
    // ring's reaches to its limit tick's end.
    const band = lay.rings[i];
    const hitR0 = Math.max(0, band.r0 - lay.gap / 2);
    const hitR1 = band.r1 + (i === 0 ? g.tickOverhang : lay.gap / 2);
    return {
      type: 'group',
      emphasisDisabled: true,
      children: [
        {
          type: 'sector',
          name: 'hit',
          shape: {
            cx: band.cx,
            cy: band.cy,
            r0: hitR0,
            r: hitR1,
            startAngle: arc.a0,
            endAngle: arc.a0 + arc.sweep,
          },
          style: transparent,
        },
        {
          type: 'sector',
          name: 'fill',
          invisible: !!frame && reach.measuredEnd - arc.a0 < 1e-3,
          shape: {
            cx: rest.cx,
            cy: rest.cy,
            r0: rest.r0,
            r: rest.r1,
            startAngle: arc.a0,
            endAngle: reach.measuredEnd,
          },
          style: {
            fill: inkLarge(i),
            opacity: look.dim(key),
            ...ringEdge(stateOf(i), theme),
          },
          transition: move,
          updateAnimation: reveal.travel(),
          ...entry(
            { shape: { r0: start.r0, r: start.r1, endAngle: arc.a0 } },
            reveal.enter('measured', `m:${key}`)
          ),
        },
      ],
    };
  };

  const projectedItem = (api: Loose, i: number) => {
    const ring = rings[i];
    if (ring.projected == null || ring.projected <= ring.value) {
      return null;
    }
    const lay = layoutAt(api);
    const arc = arcOf(lay, i);
    const rest = stackOf(lay)[i];
    const key = keys[i];
    const dim = look.dim(key);
    const outline = outlineOf(i);
    const reach = reachOf(i, arc);
    // The arc picks up where the measured arc ends and grows with the one
    // front, its start where it rests.
    const body = {
      cx: rest.cx,
      cy: rest.cy,
      r0: rest.r0,
      r: rest.r1,
      startAngle: reach.value,
      endAngle: reach.projectedEnd,
    };
    const dissolve = reveal.enter('projected', `p:${key}`, 'dissolve');
    // The solid and its outline share one inset: the solid reaches the
    // dots' centers, the dots' outer edge lies on the arc's edge.
    const inset = outline ? outline.lineWidth / 2 : 0;
    // The dotted outline's pattern is fitted to the arc whole, at its rest,
    // and kept while the arc grows: the dots stay as they are, and a new one
    // comes in as the front reaches it.
    const unseen = !!frame && reach.projectedEnd - reach.value < 1e-4;
    const whole = lay.rings[i];
    const wholeBody = {
      cx: whole.cx,
      cy: whole.cy,
      r0: whole.r0,
      r: whole.r1,
      startAngle: reach.value,
      endAngle: reach.top,
      inset,
    };
    return {
      type: 'group',
      emphasisDisabled: true,
      silent: true,
      children: [
        {
          // What the fill paints (the dots), or the solid itself.
          type: outline ? INSET_SECTOR : 'sector',
          name: 'fill',
          invisible: unseen,
          shape: outline ? { ...body, inset } : body,
          style: {
            fill: solid ? solidOf(i) : 'transparent',
            opacity: solid ? dim : 1,
          },
          transition: move,
          updateAnimation: reveal.travel(),
          ...entry(enterFrom.fade(), dissolve),
        },
        {
          type: INSET_SECTOR,
          name: 'edge',
          invisible: !outline || unseen,
          shape: { ...body, inset },
          style: outline
            ? {
                fill: 'none',
                stroke: outline.stroke,
                lineWidth: outline.lineWidth,
                lineDash: fitOutline(outline, insetSectorLength(wholeBody)),
                lineCap: outline.lineCap,
                opacity: dim,
              }
            : { fill: 'none' },
          transition: move,
          updateAnimation: reveal.travel(),
          ...entry(enterFrom.fade(), dissolve),
        },
      ],
    };
  };

  const limitItem = (api: Loose, i: number) => {
    if (!threshold) {
      return null;
    }
    const lay = layoutAt(api);
    const arc = arcOf(lay, i);
    const ring = rings[i];
    const band = lay.rings[i];
    // One tick, drawn with the outer ring, from the innermost ring's inside
    // to the outer ring's outside; the others only keep their pointer target,
    // so each ring's segment still tells its own headroom.
    const drawn = !joined || i === 0;
    const stack = stackOf(lay);
    const rest = joined ? stackBand(stack) : stack[i];
    const to = angleOf(threshold.value, ring.max, arc);
    const from = angleOf(tickFrom(i, lay), ring.max, arc);
    // While the entrance draws, the tick turns from one step short to its
    // place, fading in, with every ring's on the one clock.
    const at = frame ? from + (to - from) * frame.tick : to;
    const tick = tickAt(rest, at);
    const early = tickAt(rest, from);
    const clock = reveal.ruleEnter();
    const fade = frame ? { opacity: frame.tickOpacity } : {};
    const knock = g.tickWidth + SOLID_BACKING_BY_SIZE.s;
    const label =
      i === 0
        ? (() => {
            const place = (a: number, t: typeof tick) =>
              limitLabelAt(
                a,
                t.x2,
                t.y2,
                limitText.length,
                type.caption,
                type.captionLine
              );
            const placed = place(at, tick);
            const was = place(from, early);
            return [
              {
                type: 'text',
                name: 'label',
                silent: true,
                x: placed.lx,
                y: placed.ly,
                style: {
                  text: limitText,
                  fill: skin.ink,
                  align: 'center',
                  verticalAlign: 'middle',
                  ...mono,
                  ...fade,
                },
                transition: ['x', 'y'],
                updateAnimation: reveal.travel(),
                ...entry(
                  { x: was.lx, y: was.ly, style: { opacity: 0 } },
                  clock
                ),
              },
            ];
          })()
        : [];
    return {
      type: 'group',
      emphasisDisabled: true,
      children: [
        {
          type: 'line',
          name: 'hit',
          shape: tickAt(band, to),
          style: { stroke: 'transparent', lineWidth: g.tickHitWidth },
          transition: move,
          updateAnimation: reveal.travel(),
        },
        ...(drawn
          ? [
              {
                type: 'line',
                name: 'knockout',
                silent: true,
                shape: tick,
                style: { stroke: skin.layer, lineWidth: knock, ...fade },
                transition: move,
                updateAnimation: reveal.travel(),
                ...entry({ shape: early, style: { opacity: 0 } }, clock),
              },
              {
                type: 'line',
                name: 'tick',
                silent: true,
                shape: tick,
                style: { stroke: skin.ink, lineWidth: g.tickWidth, ...fade },
                transition: move,
                updateAnimation: reveal.travel(),
                ...entry({ shape: early, style: { opacity: 0 } }, clock),
              },
            ]
          : []),
        ...label,
      ],
    };
  };

  // A half ring's end labels, and its caption under the baseline.
  const labelItem = (api: Loose, index: number) => {
    const lay = layoutAt(api);
    const outer = stackOf(lay)[0];
    const arc = arcOf(lay, 0);
    // They fade in with the stack.
    const ends = (look.frame ? endsShown(arc.sweep) : 1) * (frame?.stack ?? 1);
    const max = rings[0].max;
    const clock = reveal.enter('measured', `m:${keys[0]}`);
    const base = {
      type: 'text',
      silent: true,
      transition: ['x', 'y'],
      updateAnimation: reveal.travel(),
      ...entry({ style: { opacity: 0 } }, clock),
    };
    if (index < 2) {
      return {
        ...base,
        // Under the arc's two ends, wherever the arc puts them.
        x:
          outer.cx +
          Math.cos(index === 0 ? arc.a0 : arc.a0 + arc.sweep) * outer.r1,
        y:
          outer.cy +
          Math.sin(index === 0 ? arc.a0 : arc.a0 + arc.sweep) * outer.r1 +
          g.endLabelDrop,
        style: {
          opacity: ends,
          text: fmt(index === 0 ? 0 : max),
          fill: skin.inkSoft,
          align: 'center',
          verticalAlign: 'top',
          ...mono,
        },
      };
    }
    return {
      ...base,
      x: outer.cx,
      y: outer.cy + 2,
      style: {
        opacity: ends,
        text: rings[0].label,
        fill: skin.inkSoft,
        align: 'center',
        verticalAlign: 'top',
        ...mono,
      },
    };
  };

  const ringData = rings.map((_, i) => ({ id: '', value: [i] }));
  const series = (
    id: string,
    prefix: string,
    zlevel: number,
    render: (api: Loose, i: number) => unknown,
    extra: Record<string, unknown> = {}
  ) => ({
    id,
    type: 'custom',
    coordinateSystem: 'none',
    zlevel,
    data: ringData.map((d, i) => ({ ...d, id: `${prefix}:${keys[i]}` })),
    renderItem: (params: Loose, api: Loose) =>
      render(api, params.dataIndex as number),
    ...extra,
  });

  const hasLabels = (span === 'half' || !!look.frame) && rings.length > 0;
  const none = { silent: true };
  return {
    backgroundColor: 'transparent',
    animation: level === 'full',
    series: [
      series('track', 't', CHART_ZLEVEL.base, trackItem, none),
      // Every series stays in the option, drawing nothing when it has
      // nothing to draw: a series left out of a later option stays on the
      // chart, since the chart merges them by id.
      {
        id: 'labels',
        type: 'custom',
        coordinateSystem: 'none',
        zlevel: CHART_ZLEVEL.base,
        silent: true,
        data: [
          { id: 'end-0', value: [0] },
          { id: 'end-1', value: [1] },
          { id: 'caption', value: [2] },
        ],
        renderItem: (params: Loose, api: Loose) =>
          hasLabels ? labelItem(api, params.dataIndex as number) : null,
      },
      series('rings', 'm', CHART_ZLEVEL.data, ringItem),
      series('projected', 'p', CHART_ZLEVEL.data, projectedItem, none),
      series('limit', 'l', CHART_ZLEVEL.data, limitItem, { z: 3 }),
    ],
  } as PlotOption;
}
