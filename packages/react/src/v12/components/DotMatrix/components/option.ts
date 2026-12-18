/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The chart's option: the measured dots, the projected dots and the now
// rule. Each dot is a custom-series item keyed by its cell, so a data
// change is a diff: a dot that stays keeps its element, a projected dot's
// size travels, and a dot that became measured enters as one.

import {
  CHART_DESIGN,
  chartFill,
  chartCurve,
  roleColor,
  type ChartSkin,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import {
  enterFrom,
  fillOutline,
  fitOutline,
  seriesShapes,
  solidFillColor,
  revealTiming,
  type PlotContext,
  type PlotFillSpec,
  type PlotOption,
  type RevealTiming,
} from '@carbon-labs/react-charts/plot';
import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import { motionTokens, type MotionLevel } from '@carbon-labs/v12-motion';
import { MATRIX_GRID, matrixGeom, type MatrixGeom } from './geometry';
import {
  PROJECTED,
  diameterOf,
  measuredColor,
  type MatrixModel,
} from './model';

/** The chart library's render callback arguments and elements, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

/** The plot's marks' fill: the dots' own, drawn only where the design clears the solid. */
export const matrixFill: PlotFillSpec = {
  look: (theme) => chartFill('C3', theme === 'dark'),
  clip: 'chart',
  shapes: (chart, context) =>
    seriesShapes(chart, PROJECTED, {
      reveal: (_i, key) => context.dissolve(key),
    }),
};

/**
 * The entrance's clocks. At the full level: a diagonal sweep from the top
 * left to the bottom right, each phase spread over the sweep and each dot
 * entering on its own clock; the projected dots and the rule start after
 * the measured ones have started. Off the full level, the family's.
 *
 * @param level The motion level.
 * @returns The clocks.
 */
export function matrixTiming(level: MotionLevel): RevealTiming {
  const base = revealTiming(level);
  if (level !== 'full') {
    return base;
  }
  const c3 = CHART_DESIGN.motion.c3;
  const sweep = motionTokens.duration[c3.sweep];
  const enter = motionTokens.duration[c3.enter];
  const after = motionTokens.duration[c3.projectedAfter];
  const sweepEase = chartCurve(c3.sweepEasing).ease;
  const enterEase = chartCurve(c3.enterEasing).ease;
  // The plan starts the projected dots and the rule once the measured ones
  // have landed, at the end of the sweep; they start `after` it begins.
  const early = after - sweep;
  const phase = {
    frontMs: sweep,
    moveMs: enter,
    staggerMs: 0,
    ease: enterEase,
    frontEase: sweepEase,
  };
  return {
    ...base,
    measured: phase,
    projected: { ...phase, afterMs: early, dissolveMs: enter },
    rule: { ...base.rule, afterMs: early },
  };
}

/**
 * How a projected dot is drawn in a theme: its ring and its solid, each
 * null where the design draws none.
 *
 * @param skin The card's colors.
 * @param theme The card's theme.
 * @returns The look.
 */
export function projectedLook(skin: ChartSkin, theme: ChartTheme) {
  const fill = chartFill('C3', theme === 'dark');
  const ink = roleColor(skin, CHART_DESIGN.color.projected);
  return {
    ink,
    outline: fillOutline(fill, ink),
    solid: fill.solid ? solidFillColor(fill, ink, skin.layer) : null,
  };
}

/** The geometry at a chart's width, kept while the width holds. */
function geometryAt(model: MatrixModel): (width: number) => MatrixGeom {
  let kept: { width: number; geom: MatrixGeom } | null = null;
  return (width) => {
    if (!kept || kept.width !== width) {
      kept = {
        width,
        geom: matrixGeom(model, width, CHART_DESIGN.boundary.ruleWidth),
      };
    }
    return kept.geom;
  };
}

/**
 * The chart's option for a model.
 *
 * @param model The model.
 * @param context The plot's colors, theme and clocks.
 * @returns The option.
 */
export function matrixOption(
  model: MatrixModel,
  context: PlotContext
): PlotOption {
  const { skin, theme, reveal } = context;
  const g = MATRIX_GRID;
  const design = CHART_DESIGN;
  const { outline, solid } = projectedLook(skin, theme);
  const geomAt = geometryAt(model);
  const { measured, projected } = model.parts;
  const common = {
    type: 'custom',
    coordinateSystem: 'none',
    zlevel: CHART_ZLEVEL.data,
    silent: true,
    emphasis: { disabled: true },
  };
  // The hover paints the dots itself, on the live elements: no emphasis
  // state to race it.
  const noLift = { emphasisDisabled: true };

  const renderMeasured = (params: { dataIndex: number }, api: Loose) => {
    const cell = measured[params.dataIndex];
    if (!cell) {
      return null;
    }
    const geom = geomAt(api.getWidth());
    return {
      type: 'group',
      ...noLift,
      x: geom.cx(cell.column),
      y: geom.cy(cell.row),
      children: [
        {
          type: 'circle',
          name: 'mark',
          shape: { r: g.cell / 2 },
          style: { fill: measuredColor(model, cell, theme) },
          transition: ['style'],
          updateAnimation: reveal.travel(),
          enterFrom: { ...enterFrom.circleFromZero(), ...enterFrom.fade() },
          enterAnimation: reveal.enter('measured', cell.key),
        },
      ],
    };
  };

  const renderProjected = (params: { dataIndex: number }, api: Loose) => {
    const cell = projected[params.dataIndex];
    if (!cell) {
      return null;
    }
    const geom = geomAt(api.getWidth());
    // The ring sits inside the dot, the solid reaches the ring's dots' centers.
    const inset = outline ? outline.lineWidth / 2 : 0;
    const r = diameterOf(model, cell) / 2 + inset;
    const ringR = Math.max(0, r - inset);
    const grow = reveal.enter('projected', cell.key);
    const gone = { style: { opacity: 0 } };
    const children: Loose[] = [
      {
        type: 'circle',
        name: 'fill',
        shape: { r: solid ? ringR : Math.max(0, r - 2 * inset) },
        style: { fill: solid ?? 'transparent' },
        transition: ['shape'],
        updateAnimation: reveal.travel(),
        enterFrom: enterFrom.circleFromZero(),
        enterAnimation: grow,
        leaveTo: gone,
        leaveAnimation: reveal.travel(),
      },
    ];
    if (outline) {
      children.push({
        type: 'circle',
        name: 'edge',
        shape: { r: ringR },
        style: {
          ...outline,
          fill: 'none',
          lineDash: fitOutline(outline, 2 * Math.PI * ringR),
        },
        transition: ['shape'],
        updateAnimation: reveal.travel(),
        enterFrom: enterFrom.circleFromZero(),
        enterAnimation: grow,
        leaveTo: gone,
        leaveAnimation: reveal.travel(),
      });
    }
    return {
      type: 'group',
      ...noLift,
      x: geom.cx(cell.column),
      y: geom.cy(cell.row),
      children,
    };
  };

  const renderRule = (_params: unknown, api: Loose) => {
    const geom = geomAt(api.getWidth());
    if (geom.ruleX === null) {
      return null;
    }
    return {
      type: 'line',
      shape: {
        x1: geom.ruleX,
        y1: geom.ruleTop,
        x2: geom.ruleX,
        y2: geom.ruleBottom,
      },
      style: {
        stroke: roleColor(skin, design.color.rule),
        lineWidth: design.boundary.ruleWidth,
        lineDash: [...design.boundary.ruleDash],
      },
      transition: ['shape'],
      updateAnimation: reveal.travel(),
      enterFrom: { shape: { y2: geom.ruleTop } },
      enterAnimation: reveal.ruleEnter(),
    };
  };

  return {
    backgroundColor: 'transparent',
    series: [
      {
        ...common,
        id: 'measured',
        data: measured.map((c) => ({
          id: c.key,
          value: [c.column, c.row, c.value],
        })),
        renderItem: renderMeasured,
      },
      {
        ...common,
        id: 'projected',
        data: projected.map((c) => ({
          id: c.key,
          value: [c.column, c.row, c.value],
        })),
        renderItem: renderProjected,
      },
      {
        ...common,
        id: 'now',
        data: model.now === null ? [] : [{ id: 'now', value: [model.now] }],
        renderItem: renderRule,
      },
    ],
  } as PlotOption;
}
