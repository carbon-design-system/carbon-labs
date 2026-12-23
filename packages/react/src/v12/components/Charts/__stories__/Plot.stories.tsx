/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useCallback, useMemo, useRef, useState } from 'react';
import { CHART_ZLEVEL } from '@carbon-labs/v12-motion/charts';
import {
  CHART_DESIGN,
  ChartCard,
  chartFill,
  measuredRamp,
  roleColor,
  type ChartPoint,
  type ChartSize,
  type ChartTheme,
} from '../index';
import {
  Plot,
  enterFrom,
  fillOutline,
  fillPitch,
  fitOutline,
  registerBarPlot,
  roundRectPerimeter,
  seriesShapes,
  solidFillColor,
  type PlotContext,
  type PlotFillSpec,
  type PlotHandle,
  type PlotMark,
  type PlotOption,
} from '../plot';
import { rangeBars, singleBars, type BarData } from '../__fixtures__';
import mdx from './Plot.mdx';

/* A minimal bar plot, to see the plot's shared pieces at work: the chart
   runtime for bars, the entrance, a data change and the projected marks'
   fill. One series, measured up to now and projected after it. The bar
   chart itself is its own package; this is only a demo. */

/** The datasets a single series of bars can show. */
const DATASETS = {
  [singleBars.title]: singleBars,
  [rangeBars.title]: rangeBars,
} as const;
const NAMES = Object.keys(DATASETS);

/** How the projected bars are filled. */
const LOOKS = {
  /** The family's dots. */
  texture: (theme: ChartTheme) => chartFill('C2', theme === 'dark'),
  /** A solid in the mark's tone under a dotted outline. */
  solid: (theme: ChartTheme) => chartFill('C4', theme === 'dark'),
} as const;
type Look = keyof typeof LOOKS;

/** A bar's width, as a share of its slot. */
const BAR_SHARE = 0.7;
/** The grid's inset from the plot's top, px, so the tallest bar clears it. */
const GRID_TOP = 8;
const BARS = 'bars';

/** One bar: its point and its place. */
interface Bar {
  key: string;
  point: ChartPoint;
  slot: number;
  projected: boolean;
}

/** The bars of a dataset, and what turned from projected to measured since the last. */
interface Bars {
  data: BarData;
  bars: Bar[];
  /** The slot the now rule sits before. */
  now: number;
  /** Bars measured now that the last data projected: their fill dissolves out. */
  landed: ReadonlySet<string>;
}

/**
 * A dataset as bars.
 *
 * @param data The dataset.
 * @param before The bars shown before it, for a live update.
 * @returns The bars.
 */
function barsOf(data: BarData, before?: Bars): Bars {
  const bars = data.series[0].points.map(
    (point, slot): Bar => ({
      key: String(point.x),
      point,
      slot,
      projected: point.basis === 'projected',
    })
  );
  const projectedBefore = new Set(
    before?.bars.filter((b) => b.projected).map((b) => b.key)
  );
  return {
    data,
    bars,
    now: bars.filter((b) => !b.projected).length,
    landed: new Set(
      bars
        .filter((b) => !b.projected && projectedBefore.has(b.key))
        .map((b) => b.key)
    ),
  };
}

/**
 * The bars as the plot's marks: each bar's center across the plot and its
 * top up it.
 *
 * @param shown The bars.
 * @returns The marks.
 */
function marksOf({ data, bars }: Bars): PlotMark[] {
  const [low, high] = data.domain ?? [0, 1];
  return bars.map((b) => ({
    key: b.key,
    basis: b.projected ? 'projected' : 'measured',
    x: (b.slot + 0.5) / bars.length,
    y: (b.point.y - low) / (high - low),
  }));
}

/** The chart library's render callback arguments, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped render API
type Loose = any;

/**
 * The chart's option: the bars as one custom series on a value grid, and
 * the now rule.
 *
 * @param shown The bars.
 * @param context The plot's colors and clocks.
 * @param look How the projected bars are filled.
 * @returns The option.
 */
function barOption(
  shown: Bars,
  { skin, theme, reveal }: PlotContext,
  look: Look
): PlotOption {
  const { data, bars, now } = shown;
  const [low, high] = data.domain ?? [0, 1];
  const fill = LOOKS[look](theme);
  const measured = measuredRamp(theme)[0];
  const projected = roleColor(skin, CHART_DESIGN.color.projected);
  const outline = fillOutline(fill, projected);
  const solid = fill.solid ? solidFillColor(fill, projected, skin.layer) : null;
  const { ruleDash, ruleWidth } = CHART_DESIGN.boundary;
  // Every bar's edges sit on the texture's pitch, and so do the slots: the
  // dots fill each projected bar evenly, and the bars are evenly spaced.
  const pitch = fillPitch(fill);
  const place = (plotWidth: number, slot: number) => {
    const span = Math.max(
      pitch,
      Math.floor(plotWidth / bars.length / pitch) * pitch
    );
    const width = Math.max(
      pitch,
      Math.round((span * BAR_SHARE) / pitch) * pitch
    );
    const inset = Math.round((span - width) / 2 / pitch) * pitch;
    return { left: slot * span + inset, width };
  };

  const renderBar = (params: Loose, api: Loose) => {
    const bar = bars[params.dataIndex];
    if (!bar) {
      return null;
    }
    const top = (api.coord([0, bar.point.y]) as number[])[1];
    const base = (api.coord([0, low]) as number[])[1];
    const { left, width } = place(api.getWidth(), bar.slot);
    const x = left + width / 2;
    const box = { x: -width / 2, y: top, width, height: base - top };
    const floor = { ...box, y: base, height: 0 };
    const phase = bar.projected ? 'projected' : 'measured';
    // The outline sits inside the bar's box; the solid fills to its middle.
    const inset = outline ? outline.lineWidth / 2 : 0;
    const edge = {
      x: box.x + inset,
      y: box.y + inset,
      width: Math.max(0, box.width - 2 * inset),
      height: Math.max(0, box.height - inset),
    };
    return {
      type: 'group',
      x,
      transition: ['x'],
      updateAnimation: reveal.travel(),
      children: [
        // The measured bar: it grows from the baseline. A projected bar
        // keeps an empty one there, to grow when its value is measured.
        {
          type: 'rect',
          invisible: bar.projected,
          shape: bar.projected ? floor : box,
          style: { fill: measured },
          transition: ['shape'],
          updateAnimation: shown.landed.has(bar.key)
            ? reveal.enter('measured', bar.key)
            : reveal.travel(),
          enterFrom: enterFrom.rectFromBottom(box),
          enterAnimation: reveal.enter('measured', bar.key),
        },
        // What the fill paints: read live, so the texture follows the bar.
        {
          type: 'rect',
          name: 'fill',
          invisible: !bar.projected && !shown.landed.has(bar.key),
          shape: solid ? edge : box,
          style: { fill: bar.projected && solid ? solid : 'transparent' },
          transition: ['shape'],
          updateAnimation: reveal.travel(),
          enterFrom: enterFrom.fade(),
          enterAnimation: reveal.enter(phase, bar.key, 'dissolve'),
        },
        {
          type: 'rect',
          invisible: !bar.projected || !outline,
          shape: edge,
          style: outline
            ? {
                ...outline,
                fill: 'none',
                lineDash: fitOutline(
                  outline,
                  roundRectPerimeter(edge.width, edge.height)
                ),
              }
            : { fill: 'none' },
          transition: ['shape'],
          updateAnimation: reveal.travel(),
          enterFrom: enterFrom.fade(),
          enterAnimation: reveal.enter(phase, bar.key, 'dissolve'),
        },
      ],
    };
  };

  const renderRule = (_params: Loose, api: Loose) => {
    const top = (api.coord([0, high]) as number[])[1];
    const base = (api.coord([0, low]) as number[])[1];
    // Midway between the last measured bar and the first projected one.
    const last = place(api.getWidth(), now - 1);
    const x = (last.left + last.width + place(api.getWidth(), now).left) / 2;
    // On the pixel grid, so a 1px rule is one px wide.
    const crisp = Math.round(x) + (ruleWidth % 2) / 2;
    return {
      type: 'line',
      x: crisp,
      transition: ['x'],
      updateAnimation: reveal.travel(),
      shape: { x1: 0, y1: top - GRID_TOP, x2: 0, y2: base },
      style: {
        stroke: roleColor(skin, CHART_DESIGN.color.rule),
        lineWidth: ruleWidth,
        lineDash: [...ruleDash],
      },
      enterFrom: { shape: { y2: top - GRID_TOP } },
      enterAnimation: reveal.ruleEnter(),
    };
  };

  return {
    backgroundColor: 'transparent',
    grid: {
      left: 0,
      right: 0,
      top: GRID_TOP,
      // Room for the baseline's own line.
      bottom: 1,
      zlevel: CHART_ZLEVEL.base,
    },
    xAxis: {
      type: 'value',
      min: 0,
      max: bars.length,
      show: false,
      zlevel: CHART_ZLEVEL.base,
    },
    yAxis: {
      type: 'value',
      min: low,
      max: high,
      interval: data.ticks ? data.ticks[1] - data.ticks[0] : undefined,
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
    },
    series: [
      {
        id: BARS,
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.data,
        silent: true,
        data: bars.map((b) => ({
          id: b.key,
          value: [b.slot + 0.5, b.point.y],
        })),
        renderItem: renderBar,
      },
      {
        id: 'rule',
        type: 'custom',
        coordinateSystem: 'cartesian2d',
        zlevel: CHART_ZLEVEL.data,
        z: 3,
        silent: true,
        clip: false,
        data: [[now, low]],
        renderItem: renderRule,
      },
    ],
  } as PlotOption;
}

interface PlotArgs {
  dataset: string;
  size: ChartSize;
  live: boolean;
  look: Look;
  renderer: 'auto' | 'cpu';
  theme: 'page' | 'light' | 'dark' | 'inverse';
}

/**
 * The demo: a dataset's bars in a chart card, with the card's first action
 * replaying the entrance.
 *
 * @param args The story's args.
 * @returns The card.
 */
function BarPlotDemo({ dataset, size, live, look, renderer, theme }: PlotArgs) {
  const set = DATASETS[dataset] ?? singleBars;
  const fixture = (live ? set.next : set.sizes)[size === 'lg' ? 'lg' : 'sm'];
  const { card, format } = fixture;
  const plot = useRef<PlotHandle>(null);

  // The bars, kept until the data changes: a live update needs the bars
  // before it.
  const [shown, setShown] = useState(() => barsOf(fixture.data));
  if (shown.data !== fixture.data) {
    setShown(barsOf(fixture.data, shown));
  }

  const option = useCallback(
    (data: Bars, context: PlotContext) => barOption(data, context, look),
    [look]
  );
  const fill = useMemo<PlotFillSpec>(
    () => ({
      look: LOOKS[look],
      shapes: (chart, context) =>
        seriesShapes(chart, BARS, {
          filter: (i, key) =>
            !!shown.bars[i]?.projected || shown.landed.has(key),
          // A bar whose value was just measured loses its texture as the
          // measured bar grows inside it.
          reveal: (_i, key) =>
            shown.landed.has(key)
              ? 1 - context.reveal.progress('measured', key)
              : context.dissolve(key),
        }),
    }),
    [look, shown]
  );

  return (
    <ChartCard
      title={card.eyebrow}
      metric={card.metric}
      delta={card.delta}
      format={format}
      headline={card.headline}
      description={card.body}
      status={card.status}
      actions={[
        { label: 'Replay entrance', onClick: () => plot.current?.replay() },
      ]}
      size={size}
      theme={theme}>
      <Plot
        ref={plot}
        label={`${set.title}: ${shown.now} measured values, then ${
          shown.bars.length - shown.now
        } projected`}
        register={registerBarPlot}
        data={shown}
        marks={marksOf}
        option={option}
        fill={fill}
        renderer={renderer}
      />
    </ChartCard>
  );
}

export default {
  title: 'V12/Charts/Plot',
  component: Plot,
  tags: ['alpha'],
  parameters: {
    docs: {
      page: mdx,
    },
    v12: {
      motion: [
        'chartReveal-front',
        'chartReveal-move',
        'chartReveal-phaseGap',
        'chartReveal-rule',
        'chartReveal-projectedFront',
        'chartReveal-dissolve',
        'pattern-relayout-distance-steps',
        'duration-moderate-02',
      ],
      reduced: {
        'chartReveal-front': 'shorter-clock',
        'chartReveal-move': 'shorter-clock',
        'chartReveal-phaseGap': 'at-once',
        'chartReveal-rule': 'shorter-clock',
        'chartReveal-projectedFront': 'shorter-clock',
        'chartReveal-dissolve': 'shorter-clock',
        'pattern-relayout-distance-steps': 'shorter-clock',
        'duration-moderate-02': 'shorter-clock',
      },
      states: ['entrance', 'rest', 'live-update', 'replay'],
    },
  },
  argTypes: {
    dataset: { control: 'select', options: NAMES },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    live: { control: 'boolean', name: 'live update' },
    look: {
      control: 'inline-radio',
      options: ['texture', 'solid'],
      name: 'projected fill',
    },
    renderer: {
      control: 'inline-radio',
      options: ['auto', 'cpu'],
      name: 'fill surface',
    },
    theme: {
      control: 'inline-radio',
      options: ['page', 'light', 'dark', 'inverse'],
    },
  },
  args: {
    dataset: NAMES[0],
    size: 'sm',
    live: false,
    look: 'texture',
    renderer: 'auto',
    theme: 'page',
  },
  render: (args: PlotArgs) => <BarPlotDemo {...args} />,
};

/** A single series of bars: measured, then projected. */
export const Bars = {};

/** The large card. */
export const Large = { args: { size: 'lg' } };

/** The projected bars as a solid under a dotted outline. */
export const SolidFill = { args: { look: 'solid' } };

/** The fill on the 2D surface, as a device without WebGL draws it. */
export const CpuFill = { args: { renderer: 'cpu' } };
