/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef } from 'react';
import type {
  ChartSeries,
  ChartSize,
  ChartState,
} from '@carbon-labs/react-charts';
import type { PlotHandle } from '@carbon-labs/react-charts/plot';
import { AreaChart, type AreaLegend } from '../index';
import { AreaChartStory } from '../components/AreaChart';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import mdx from './AreaChart.mdx';

const SET = CHART_FIXTURES.area.area;

/** The labels the extra series take, after the fixture's own. */
const MORE = ['C', 'D'];

/**
 * The fixture's series and more like them: each a share of the first,
 * shifted so the lines cross, for a story of several overlapping areas.
 *
 * @param series The fixture's series.
 * @param count How many series in all.
 * @returns The series.
 */
function withMore(
  series: readonly ChartSeries[],
  count: number
): ChartSeries[] {
  const out = series.slice(0, Math.max(1, count));
  const lead = series[0];
  for (let k = out.length; k < count; k++) {
    // Past the fourth the shares repeat, so the extra series stay in range.
    const share =
      k < 4 ? 0.35 + 0.18 * (k - series.length) : 0.2 + 0.08 * ((k * 3) % 7);
    out.push({
      id: `region-${k}`,
      label: `Region ${MORE[k - series.length] ?? k + 1}`,
      points: lead.points.map((p, i) => {
        // A swell past the middle, so this line crosses the others.
        const swell = 1 + 0.9 * Math.sin((i / lead.points.length) * Math.PI);
        const y = Math.round(p.y * share * swell * 10) / 10;
        return { ...p, y, low: undefined, high: undefined };
      }),
    });
  }
  return out;
}

/**
 * The last two thirds of the time.
 *
 * @param series The series.
 * @returns The range.
 */
function zoomRange(series: readonly ChartSeries[]): [number, number] {
  const xs = series[0].points.map((p) => p.x);
  return [xs[Math.floor(xs.length / 3)], xs[xs.length - 1]];
}

interface AreaArgs {
  size: ChartSize;
  state: ChartState;
  live: boolean;
  series: number;
  legend: AreaLegend;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  /** Open on the last hours only, the range selector showing the rest. */
  zoomed?: boolean;
  /** Show the range selector under the plot. */
  rangeSelector?: boolean;
}

/**
 * The fixture on its card, the card's first action replaying the entrance
 * (a story control: the component never replays on its own).
 *
 * @param args The story's args.
 * @param args.size The card's size.
 * @param args.state What the card shows.
 * @param args.live One reading later.
 * @param args.series How many series.
 * @param args.legend The legend.
 * @param args.theme The card's theme.
 * @param args.zoomed Open on part of the time.
 * @param args.rangeSelector Show the range selector.
 * @returns The chart.
 */
function AreaStory({
  size,
  state,
  live,
  series,
  legend,
  theme,
  zoomed,
  rangeSelector,
}: AreaArgs) {
  const fixture = (live ? SET.next : SET.sizes)[size === 'lg' ? 'lg' : 'sm'];
  const { card, data, format } = fixture;
  const plot = useRef<PlotHandle>(null);
  return (
    <AreaChartStory
      title={card.eyebrow}
      metric={card.metric}
      delta={card.delta}
      headline={card.headline}
      description={card.body}
      status={card.status}
      actions={[
        { label: 'Replay entrance', onClick: () => plot.current?.replay() },
      ]}
      size={size}
      state={state}
      theme={theme}
      plotRef={plot}
      series={withMore(data.series, series)}
      now={data.now}
      regions={data.regions}
      domain={series > 2 ? undefined : data.domain}
      ticks={series > 2 ? undefined : data.ticks}
      format={format}
      legend={legend}
      defaultRange={zoomed ? zoomRange(data.series) : undefined}
      rangeSelector={rangeSelector}
    />
  );
}

export default {
  title: 'V12/AreaChart',
  component: AreaChart,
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
        'pattern-relayout-distance-steps',
        'duration-fast-01',
        'duration-fast-02',
        'duration-moderate-01',
        'duration-moderate-02',
        'duration-slow-01',
        'duration-slow-03',
      ],
      reduced: {
        'chartReveal-front': 'shorter-clock',
        'chartReveal-move': 'shorter-clock',
        'chartReveal-phaseGap': 'at-once',
        'chartReveal-rule': 'shorter-clock',
        'pattern-relayout-distance-steps': 'shorter-clock',
        'duration-fast-01': 'at-once',
        'duration-fast-02': 'at-once',
        'duration-moderate-01': 'at-once',
        'duration-moderate-02': 'at-once',
        'duration-slow-01': 'at-once',
        'duration-slow-03': 'shorter-clock',
      },
      states: [
        'entrance',
        'rest',
        'hover',
        'live-update',
        'loading',
        'empty',
        'error',
      ],
    },
  },
  argTypes: {
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    state: {
      control: 'inline-radio',
      options: ['ready', 'loading', 'empty', 'error'],
    },
    live: { control: 'boolean', name: 'live update' },
    rangeSelector: { control: 'boolean', name: 'range selector' },
    series: {
      control: { type: 'range', min: 1, max: 128, step: 1 },
      description:
        'How many series are given. At most ten are drawn: the rest are grouped into Other.',
    },
    legend: { control: 'inline-radio', options: ['chips', 'none'] },
    theme: {
      control: 'inline-radio',
      options: ['page', 'light', 'dark', 'inverse'],
    },
  },
  args: {
    size: 'lg',
    state: 'ready',
    live: false,
    rangeSelector: false,
    series: 2,
    legend: 'chips',
    theme: 'page',
  },
  render: (args: AreaArgs) => <AreaStory {...args} />,
};

/** Two series, measured up to now and projected after it, with a maintenance window behind them. */
export const Default = {};

/** Twelve series given, ten drawn: nine keep their colors and the other three are one neutral Other (3) area, with its chip last in the legend. */
export const TwelveSeries = { args: { series: 12 } };

/** One series: no legend. */
export const OneSeries = { args: { series: 1, size: 'sm' } };

/** Four series whose lines cross: where projected areas overlap, their fills show through each other. */
export const MoreSeries = { args: { series: 4 } };

/** Open on part of the time: drag the window under the plot, or its ends, or use the keys. The slots get finer as the window narrows. */
export const RangeSelector = { args: { zoomed: true, rangeSelector: true } };

/** The small card. */
export const Small = { args: { size: 'sm' } };

/** The summary card. */
export const Medium = { args: { size: 'md' } };

/** The large card. */
export const Large = { args: { size: 'lg' } };

/** One reading later: now moves a slot, and every line moves from where it is. Toggle "live update" to go back and forth. */
export const LiveUpdate = { args: { live: true } };

/** Loading: the card's skeleton. */
export const Loading = { args: { state: 'loading' } };

/** No data. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read. */
export const ErrorState = { args: { state: 'error' } };

/** On the dark card. */
export const Dark = { args: { theme: 'dark' } };

/** Right to left: the card and the legend mirror; the plot stays left to right. */
export const RightToLeft = { globals: { dir: 'rtl' } };
