/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The chart's option: one custom series for each multiple, each drawing a
// group in the chart's own px: the zero baseline, the now rule, the cone (a
// solid under two dotted edges) and the measured line. Every series' item is
// keyed by its multiple, so a data change is a diff: the lines and the cones
// travel to where the new window puts them.

import {
  CHART_DESIGN,
  chartStatusEdge,
  chartFill,
  chartCurve,
  roleColor,
} from '@carbon-labs/react-charts';
import {
  fillOutline,
  revealTiming,
  solidFillColor,
  type PlotChart,
  type PlotContext,
  type PlotMark,
  type PlotOption,
  type RevealTiming,
} from '@carbon-labs/react-charts/plot';
import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import { motionTokens, type MotionLevel } from '@carbon-labs/v12-motion';
import {
  chainDraw,
  chainOf,
  conePoints,
  trimLine,
  multipleState,
  type Chain,
  type Pt,
  type Settled,
} from './draw';
import { openPathDash } from './edges';
import { CONE_MARKS, crisp, panelBox, panelScale } from './geometry';
import type { HoverAt } from './hover';
import {
  keepLines,
  linePoints,
  shownKind,
  type ConeModel,
  type LineMemory,
} from './model';

/** The chart library's render callback arguments and elements, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

/** What the option shares with the component: the chains the frames drive, and what is hovered. */
export interface ConeShared {
  /** Each multiple's settled chain, written when it is drawn. */
  chains: Map<string, Chain>;
  hovered: { current: HoverAt | null };
  memory: LineMemory;
  /** The chart the option is for: a change takes the points that left off its lines first. */
  chart: { current: PlotChart | null };
}

/** The series id of a multiple. */
export const seriesId = (key: string): string => `region-${key}`;

/**
 * The marks the reveal plans: one for each multiple, each in its own slot a
 * stagger after the one before. Where a mark sits is how far the multiple's
 * now point is along its window and up its plot: what a data change moves.
 *
 * @param model The model.
 * @returns The marks.
 */
export function marksOf(model: ConeModel): PlotMark[] {
  const [v0, v1] = model.domain;
  return model.regions.map((r, group) => {
    const start = r.measured[0].t;
    const span = r.horizon.t - start || 1;
    return {
      key: r.key,
      basis: 'measured',
      // A multiple is a third of the plot across and half of it down.
      x: (r.now.t - start) / span / 3,
      y: (r.now.v - v0) / (v1 - v0 || 1) / 2,
      group,
    };
  });
}

/**
 * The entrance's clocks. At the full level each multiple runs one eased
 * timeline, a stagger after the one before; the plan's end is the last
 * multiple's. Off the full level, the family's: the plot fades in place.
 *
 * @param level The motion level.
 * @returns The clocks.
 */
export function coneTiming(level: MotionLevel): RevealTiming {
  const base = revealTiming(level);
  if (level !== 'full') {
    return base;
  }
  const c5 = CHART_DESIGN.motion.c5;
  const run = motionTokens.duration[c5.reveal];
  const ease = chartCurve(c5.easing).ease;
  return {
    ...base,
    measured: {
      frontMs: run,
      moveMs: run,
      staggerMs: motionTokens.duration[c5.stagger],
      ease,
      frontEase: ease,
    },
    // The now rule and the cone are drawn by the multiple's own progress.
    rule: { ...base.rule, afterMs: 0, durationMs: 0 },
  };
}

/**
 * The chart's option for a model.
 *
 * @param model The model.
 * @param context The plot's colors, theme and clocks.
 * @param shared What the chart shares with the component.
 * @returns The option.
 */
export function coneOption(
  model: ConeModel,
  context: PlotContext,
  shared: ConeShared
): PlotOption {
  const { skin, theme, reveal } = context;
  const design = CHART_DESIGN;
  const count = model.regions.length;
  const fill = chartFill('C5', theme === 'dark');
  const growShare = (() => {
    const { frontMs, moveMs } = reveal.timing.measured;
    return frontMs > 0 ? Math.min(1, moveMs / frontMs) : 1;
  })();
  const keep = new Set(model.regions.map((r) => r.key));
  keepLines(shared.memory, keep);
  for (const key of [...shared.chains.keys()]) {
    if (!keep.has(key)) {
      shared.chains.delete(key);
    }
  }

  const series = model.regions.map((region, i) => {
    // A status's color, else the neutral roles.
    const kind = shownKind(region.kind, skin.classic);
    const status = kind === 'default' ? null : kind;
    // A warning line on a light card takes an edge under it.
    const rim = chartStatusEdge(kind, theme, skin);
    const ink = roleColor(skin, design.color[status ?? 'measured']);
    const coneInk = roleColor(skin, design.color[status ?? 'projected']);
    const outline = fillOutline(fill, coneInk);
    const solid = solidFillColor(fill, coneInk, skin.layer);
    const { points: line, dropped } = linePoints(region, shared.memory);
    if (shared.chart.current) {
      trimLine(shared.chart.current, seriesId(region.key), dropped);
    }
    const first = Math.max(
      0,
      line.findIndex((p) => p.t >= region.measured[0].t)
    );
    return {
      id: seriesId(region.key),
      name: region.label,
      type: 'custom',
      coordinateSystem: 'none',
      zlevel: CHART_ZLEVEL.data,
      silent: true,
      emphasis: { disabled: true },
      data: [{ id: region.key, value: [region.now.t, region.now.v] }],
      renderItem: (_params: unknown, api: Loose) => {
        const box = panelBox(i, api.getWidth(), api.getHeight(), count);
        const scale = panelScale(
          box,
          [region.measured[0].t, region.horizon.t],
          model.domain
        );
        const at = (t: number, v: number): Pt => [scale.x(t), scale.y(v)];
        const p0 = at(region.now.t, region.now.v);
        const span = region.horizon.t - region.measured[0].t || 1;
        const settled: Settled = {
          p0,
          high: at(region.horizon.t, region.horizon.high),
          low: at(region.horizon.t, region.horizon.low),
          ruleTop: box.top,
          ruleBottom: box.ruleBottom,
          // Under the solid the dotted edges run half a dot inside the cone
          // and the solid fills to their centers.
          inset: outline ? outline.lineWidth / 2 : 0,
          pNow: Math.min(
            1,
            Math.max(0, (region.now.t - region.measured[0].t) / span)
          ),
        };
        const linePx = line.map((p) => at(p.t, p.v));
        const chain = chainOf(linePx, first, ink, settled, growShare);
        chain.rim = rim?.stroke;
        shared.chains.set(region.key, chain);
        const st = multipleState(reveal, region.key, settled.pNow);
        const draw = chainDraw(chain, st.line).line;
        const opened = conePoints(settled, st.proj);
        const rest = conePoints(settled, 1);
        // A dotted edge is laid along the settled edge, whole dots from the
        // now point to its end; the opening edge shows the ones it has reached.
        const edge = (side: 'upper' | 'lower') => {
          const dots = outline
            ? openPathDash(rest[side].flat(), outline)
            : null;
          return {
            shape: { points: opened[side] },
            style: outline
              ? {
                  stroke: coneInk,
                  lineWidth: outline.lineWidth,
                  lineDash: dots ? dots.dash : outline.lineDash,
                  lineDashOffset: dots ? dots.offset : 0,
                  lineCap: outline.lineCap,
                  fill: null,
                }
              : { stroke: coneInk, lineWidth: 1, opacity: 0, fill: null },
            transition: ['shape'],
            updateAnimation: reveal.travel(),
          };
        };
        const move = {
          transition: ['shape'],
          updateAnimation: reveal.travel(),
        };
        const pad = CONE_MARKS.lineWidth * 2 + CONE_MARKS.rise;
        return {
          type: 'group',
          children: [
            {
              type: 'line',
              name: 'baseline',
              shape: {
                x1: box.left,
                y1: crisp(box.bottom),
                x2: box.right,
                y2: crisp(box.bottom),
              },
              style: {
                stroke: roleColor(skin, design.color.grid),
                lineWidth: design.boundary.ruleWidth,
              },
              ...move,
            },
            {
              type: 'line',
              name: 'rule',
              shape: {
                x1: crisp(p0[0]),
                y1: box.top,
                x2: crisp(p0[0]),
                y2: box.top + (box.ruleBottom - box.top) * st.proj,
              },
              style: {
                stroke: roleColor(skin, design.color.rule),
                lineWidth: design.boundary.ruleWidth,
                lineDash: [...design.boundary.ruleDash],
              },
              ...move,
            },
            {
              type: 'polygon',
              name: 'solid',
              shape: { points: opened.solid },
              style: { fill: solid, stroke: null },
              ...move,
            },
            { type: 'polyline', name: 'upper', ...edge('upper') },
            { type: 'polyline', name: 'lower', ...edge('lower') },
            // The line, and under it its edge where it takes one: one shape
            // and one clock.
            ...['rim', 'line'].map((name) => ({
              type: 'polyline',
              name,
              invisible: name === 'rim' && !rim,
              shape: { points: linePx, smooth: 0 },
              style: {
                stroke: name === 'rim' ? rim?.stroke : ink,
                lineWidth:
                  CONE_MARKS.lineWidth +
                  (name === 'rim' ? (rim?.lineWidth ?? 0) : 0),
                fill: null,
                lineJoin: 'round',
                lineCap: 'round',
                strokePercent: draw,
              },
              // The multiple's own columns: a reading that has left the
              // window slides out under the clip.
              clipPath: {
                type: 'rect',
                shape: {
                  x: box.left,
                  y: box.top - pad,
                  width: box.right - box.left,
                  height: box.bottom - box.top + 2 * pad,
                },
              },
              ...move,
            })),
          ],
        };
      },
    };
  });

  return {
    backgroundColor: 'transparent',
    series,
  } as PlotOption;
}
