/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef } from 'react';
import type {
  ChartKind,
  ChartSeries,
  ChartSize,
  ChartState,
} from '@carbon-labs/react-charts';
import type { PlotHandle } from '@carbon-labs/react-charts/plot';
import { BarChart, type BarProjection } from '../index';
import { BarChartStory } from '../components/BarChart';
import {
  CHART_FIXTURES,
  type BarData,
  type ChartFixtureSet,
} from '../../Charts/__fixtures__';
import mdx from './BarChart.mdx';

/** Each dataset, and how it is drawn. */
const DATASETS: Record<
  string,
  {
    set: ChartFixtureSet<BarData>;
    projection?: BarProjection;
    /** Whether its points say where they stand against its limit. */
    limited?: boolean;
  }
> = {
  [CHART_FIXTURES.bar.single.title]: {
    set: CHART_FIXTURES.bar.single,
    limited: true,
  },
  [CHART_FIXTURES.bar.range.title]: {
    set: CHART_FIXTURES.bar.range,
    projection: 'range',
  },
  [CHART_FIXTURES.bar.grouped.title]: { set: CHART_FIXTURES.bar.grouped },
  [CHART_FIXTURES.bar.stacked.title]: { set: CHART_FIXTURES.bar.stacked },
  [CHART_FIXTURES.bar.horizontal.title]: {
    set: CHART_FIXTURES.bar.horizontal,
  },
  [CHART_FIXTURES.bar.horizontalStacked.title]: {
    set: CHART_FIXTURES.bar.horizontalStacked,
  },
};
const NAMES = Object.keys(DATASETS);

/**
 * The fixture's series and more like them, `count` in all: each an extra
 * share of the first, so a story shows what a chart does past ten series.
 *
 * @param series The fixture's series.
 * @param count How many series in all.
 * @returns The series.
 */
function withMore(
  series: readonly ChartSeries[],
  count: number
): ChartSeries[] {
  return Array.from({ length: Math.max(count, series.length) }, (_, k) => {
    if (series[k]) {
      return series[k];
    }
    const lead = series[0];
    const share = 0.08 + 0.03 * ((k * 5) % 7);
    return {
      id: `series-${k + 1}`,
      label: `Series ${k + 1}`,
      points: lead.points.map((p, i) => ({
        ...p,
        y: Math.round(p.y * share * (0.8 + 0.4 * Math.sin(i + k)) * 10) / 10,
        low: undefined,
        high: undefined,
      })),
    };
  });
}

interface BarArgs {
  dataset: string;
  /** How many series, when more than the dataset's own. */
  series: number;
  size: ChartSize;
  state: ChartState;
  live: boolean;
  /** A value pip on the hovered bar. */
  pips: boolean;
  theme: 'page' | 'light' | 'dark' | 'inverse';
  statuses: boolean;
  /** The chart's own status. */
  kind: ChartKind;
  seriesColors: 'neutral' | 'category';
}

/**
 * A dataset on its card, with the card's first action replaying the
 * entrance (a story control: the component never replays on its own).
 *
 * @param args The story's args.
 * @param args.pips Whether a value pip shows on the hovered bar.
 * @returns The chart.
 */
function BarStory({
  dataset,
  series,
  size,
  state,
  live,
  pips,
  theme,
  statuses,
  kind,
  seriesColors,
}: BarArgs) {
  const { set, projection, limited } = DATASETS[dataset] ?? DATASETS[NAMES[0]];
  const fixture = (live ? set.next : set.sizes)[size === 'lg' ? 'lg' : 'sm'];
  const { card, data } = fixture;
  // A time axis reads in the same zone as the card's stamp.
  const format =
    data.categories || fixture.format.x
      ? fixture.format
      : {
          ...fixture.format,
          x: { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' } as const,
        };
  const plot = useRef<PlotHandle>(null);
  // More series than the dataset has: the axis fits them, and a target per
  // stack no longer applies.
  const extra = series > data.series.length;
  const plotted = extra ? withMore(data.series, series) : data.series;
  // A point's status is read against the planned limit, or, where the data
  // has none, against the top of its own values.
  const limit =
    data.reference?.value ??
    0.9 * Math.max(...data.series.flatMap((s) => s.points.map((p) => p.y)));
  // Data with a status of its own, unless the whole chart is given one.
  const marked = statuses || (limited && kind === 'default');
  return (
    <BarChartStory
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
      series={marked ? withStatuses(plotted, limit, statuses) : plotted}
      seriesColors={seriesColors}
      categories={data.categories}
      now={data.now}
      reference={data.reference}
      target={extra ? undefined : data.target}
      domain={extra ? undefined : data.domain}
      ticks={extra ? undefined : data.ticks}
      format={format}
      layout={data.layout}
      orientation={data.orientation}
      projection={projection}
      kind={kind}
      pips={pips}
    />
  );
}

/**
 * The series with each point's status against a limit, as data would say it:
 * critical past it, a warning from four fifths of it, and, when asked for,
 * good under half of it.
 *
 * @param series The series.
 * @param limit The limit.
 * @param good Whether a point well under the limit says it is good.
 * @returns The series.
 */
function withStatuses(
  series: readonly ChartSeries[],
  limit: number,
  good: boolean
): ChartSeries[] {
  const at = (y: number): ChartKind | undefined =>
    y > limit
      ? 'danger'
      : y >= 0.8 * limit
        ? 'warning'
        : good && y < 0.5 * limit
          ? 'success'
          : undefined;
  return series.map((s) => ({
    ...s,
    points: s.points.map((point) => ({ ...point, kind: at(point.y) })),
  }));
}

export default {
  title: 'V12/BarChart',
  component: BarChart,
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
        'duration-moderate-01',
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
        'duration-moderate-01': 'at-once',
        'duration-moderate-02': 'at-once',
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
    dataset: { control: 'select', options: NAMES },
    series: {
      control: { type: 'range', min: 1, max: 128, step: 1 },
      description:
        'More series than the dataset has. At most ten are plotted: the rest are grouped into Other.',
    },
    size: { control: 'inline-radio', options: ['sm', 'md', 'lg'] },
    state: {
      control: 'inline-radio',
      options: ['ready', 'loading', 'empty', 'error'],
    },
    live: { control: 'boolean', name: 'live update' },
    pips: { control: 'boolean', name: 'value pips on hover' },
    statuses: {
      control: 'boolean',
      description:
        'Every point says where it stands (`kind`): good, near the limit or past it.',
    },
    kind: {
      control: 'inline-radio',
      options: ['default', 'success', 'warning', 'danger'],
      description: "The chart's own status, for a single series.",
    },
    seriesColors: {
      control: 'inline-radio',
      options: ['neutral', 'category'],
    },
    theme: {
      control: 'inline-radio',
      options: ['page', 'light', 'dark', 'inverse'],
    },
  },
  args: {
    dataset: NAMES[0],
    series: 0,
    size: 'lg',
    state: 'ready',
    live: false,
    pips: false,
    theme: 'page',
    statuses: false,
    kind: 'default',
    seriesColors: 'neutral',
  },
  render: (args: BarArgs) => <BarStory {...args} />,
};

/** One series, measured up to now and projected after it, with a limit across the plot: neutral well under it, a warning near it and critical past it. */
export const Default = {};

/** A status of its own on the bars that have one to say, good ones too: each in its color, with its shape and a key. */
export const Statuses = { args: { statuses: true } };

/** The chart's own status: every measured bar of a single series takes it. */
export const WholeStatus = { args: { kind: 'danger' } };

/** The palette's hues, asked for, in place of the neutral shades. */
export const CategoryColors = {
  args: { dataset: NAMES[2], seriesColors: 'category' },
};

/** Projected values as their likely range, beside measured pills. */
export const Range = {
  args: { dataset: CHART_FIXTURES.bar.range.title, size: 'md' },
};

/** One bar per series at each category, side by side, with a legend that shows, hides and points at each series. */
export const Grouped = {
  args: { dataset: CHART_FIXTURES.bar.grouped.title, size: 'sm' },
};

/** Each series stacked on the ones before it; the months ahead are projected, each with its target. */
export const Stacked = {
  args: { dataset: CHART_FIXTURES.bar.stacked.title, size: 'sm' },
};

/** Twelve series, grouped: nine keep their colors and the other three are one neutral Other (3) bar at each category, with its chip last in the legend. */
export const TwelveSeriesGrouped = {
  args: {
    dataset: CHART_FIXTURES.bar.grouped.title,
    series: 12,
    size: 'lg',
  },
};

/** Twelve series, stacked: the ones too small to read as a segment (under 5% of the tallest stack) fold into one neutral Other (N) segment with the overflow past nine, summed so each bar's total is true; here eight keep their colors and four are Other (4). */
export const TwelveSeriesStacked = {
  args: {
    dataset: CHART_FIXTURES.bar.stacked.title,
    series: 12,
    size: 'lg',
  },
};

/** Bars on their side: a row per category, the measured part then the projection that continues it, the total at the bar's end. */
export const Horizontal = {
  args: { dataset: CHART_FIXTURES.bar.horizontal.title, size: 'sm' },
};

/** Horizontal bars with a segment per series, measured then projected. */
export const HorizontalStacked = {
  args: { dataset: CHART_FIXTURES.bar.horizontalStacked.title, size: 'sm' },
};

/** Seats gained and lost, in each series' rows. */
const SEATS: ChartSeries[] = (
  [
    ['new', 'New', [120, 45, -15, 30]],
    ['expansion', 'Expansion', [60, 20, -25, 80]],
    ['churn', 'Churn', [-40, -90, -60, 0]],
  ] as const
).map(([id, label, values]) => ({
  id,
  label,
  points: values.map((y, x) => ({ x, y })),
}));

/** Stacked rows with values below zero: each sign stacks on its own side, a mixed row says its net total and a row below zero says its value on the left, or past the right end where the card is narrow. */
export const HorizontalNegative = {
  render: (args: BarArgs) => (
    <BarChartStory
      title="Net change in seats"
      size={args.size}
      state={args.state}
      theme={args.theme}
      orientation="horizontal"
      layout="stacked"
      categories={['North', 'South', 'East', 'West']}
      series={SEATS}
    />
  ),
};

/** The small card. */
export const Small = { args: { size: 'sm' } };

/** The summary card. */
export const Medium = { args: { size: 'md' } };

/** The large card. */
export const Large = { args: { size: 'lg' } };

/** One reading later: the bar at now grows inside its projection, and a new projected bar dissolves in. Toggle "live update" to go back and forth. */
export const LiveUpdate = { args: { live: true } };

/** Loading: the card's skeleton. */
export const Loading = { args: { state: 'loading' } };

/** No data. */
export const Empty = { args: { state: 'empty' } };

/** The data couldn't be read. */
export const ErrorState = { args: { state: 'error' } };

/** On the dark card. */
export const Dark = { args: { theme: 'dark' } };

/** Right to left: the card mirrors; the plot, its rule and its keys stay left to right. */
export const RightToLeft = { globals: { dir: 'rtl' } };
