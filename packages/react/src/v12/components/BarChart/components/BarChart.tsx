/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useMemo,
  useRef,
  useState,
  type ForwardRefExoticComponent,
  type Ref,
  type RefAttributes,
} from 'react';
import {
  ChartCard,
  SeriesLegend,
  chartStatusEdge,
  swatchSvg,
  useSeriesLegend,
  type ChartCardProps,
  type ChartSeries,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import type { PlotHandle } from '@carbon-labs/react-charts/plot';
import { cx } from '@carbon-labs/react-util';
import { BarPlot } from './BarPlot';
import { hasProjected, plottedSeries } from './model';
import { huedSeries, seriesInk, stepped } from './option';
import { hasStatus, statusesOf } from './status';
import { StatusKey } from './StatusKey';
import { barLabels, nameOf } from './text';
import type { BarChartData } from './types';
import './bar-chart.scss';

/* ============================================================================
 * BarChart: bars on the chart family's card. The card's props (the title,
 * the metric and its delta, the text, the status, the buttons, `size`,
 * `state` and `theme`) are ChartCard's; the data props draw the plot.
 *
 *   data       `series` measured up to `now` and projected after it,
 *              `categories` or a time axis, `reference`, `domain`, `ticks`,
 *              `format`
 *   options    `layout`, `orientation`, `projection` (a value or its range),
 *              `kind` (the measured bars' status), `seriesColors` (neutral or
 *              the palette's hues), `labels` (the words)
 *   a11y       the plot is an image named by `label` (a summary of the data
 *              by default) with a keyboard cursor over its slots
 *   replay     story-only: `BarChartStory` takes `plotRef`, whose `replay()`
 *              plays the entrance again. The public component has none
 * ========================================================================== */

export interface BarChartProps
  extends Omit<ChartCardProps, 'children' | 'legend'>, BarChartData {
  /** The plot's accessible name: what the data shows. By default, a summary of the data. */
  label?: string;
  /** Show a value pip on the hovered bar (disc for measured, ring for projected), still: it jumps with the tooltip and leaves with it. Off by default. */
  pips?: boolean;
}

/** The stories' extra: a ref to the plot, for a replay control. Not public. */
export interface BarChartStoryProps extends BarChartProps {
  plotRef?: Ref<PlotHandle>;
}

/** Bars on the chart family's card, with the stories' replay ref. Not exported from the package. */
export const BarChartStory = forwardRef<HTMLDivElement, BarChartStoryProps>(
  function BarChart(
    {
      series: given,
      categories,
      now,
      reference,
      target,
      domain,
      ticks,
      format,
      layout = 'single',
      orientation,
      projection,
      kind,
      seriesColors,
      otherValue,
      labels,
      label,
      pips,
      plotRef,
      className,
      ...card
    },
    ref
  ) {
    // At most ten series are plotted: the rest are grouped into Other, here
    // once, for the legend and the plot alike.
    const series = useMemo(
      () =>
        layout === 'single'
          ? given
          : plottedSeries({
              series: given,
              layout,
              otherValue,
              labels: { other: labels?.other },
            }),
      [given, layout, otherValue, labels?.other]
    );
    const words = barLabels(labels);
    // More than one series drawn: a legend under the plot shows, hides and
    // points at each.
    const keyed = layout !== 'single' && series.length > 1;
    const paint = useRef(() => {});
    const legend = useSeriesLegend({
      series: keyed ? series : NO_SERIES,
      onFrame: () => paint.current(),
    });
    const [theme, setTheme] = useState<ChartTheme>('light');
    // A v11 theme: the chart keeps the look it had there.
    const [classic, setClassic] = useState(false);
    const hued = huedSeries(layout, orientation, series.length, {
      category: seriesColors === 'category',
      projected: classic || hasProjected(series),
    });
    // A status on the plot is named under it, by its shape and its word. A
    // v11 theme names only the points' own.
    const statuses = statusesOf(
      series,
      layout,
      classic ? undefined : kind,
      legend.hidden
    );
    const inks = {
      stepped: stepped(layout, classic),
      showsStatus: hasStatus(series),
    };
    const items = keyed
      ? series.map((s, i) => {
          const color = seriesInk(
            hued,
            theme,
            series.length,
            i,
            !!s.grouped,
            inks
          );
          return {
            id: s.id,
            label: s.label,
            name: s.grouped ? nameOf(s, words) : undefined,
            swatch: swatchSvg('bar', color),
            color,
            area: 'bar' as const,
          };
        })
      : [];

    return (
      <ChartCard
        {...card}
        ref={ref}
        format={format}
        className={cx('cds-bar-chart', className)}
        legend={
          keyed || statuses.length ? (
            <>
              {keyed ? (
                <SeriesLegend
                  legend={legend}
                  label={words.legend(card.title)}
                  items={items}
                />
              ) : null}
              {statuses.length ? (
                <StatusKey
                  statuses={statuses}
                  words={words}
                  edge={(status) =>
                    chartStatusEdge(status, theme, { classic })?.stroke
                  }
                />
              ) : null}
            </>
          ) : undefined
        }>
        <BarPlot
          ref={plotRef}
          series={series}
          categories={categories}
          now={now}
          reference={reference}
          target={target}
          domain={domain}
          ticks={ticks}
          format={format}
          layout={layout}
          orientation={orientation}
          projection={projection}
          kind={kind}
          seriesColors={seriesColors}
          otherValue={otherValue}
          labels={labels}
          label={label}
          pips={pips}
          legend={keyed ? legend : undefined}
          onTheme={(next, v11) => {
            setTheme(next);
            setClassic(v11);
          }}
          onLegendFrame={(repaint) => {
            paint.current = repaint;
          }}
        />
      </ChartCard>
    );
  }
);
BarChartStory.displayName = 'BarChart';

/** Bars on the chart family's card: measured, then projected. */
export const BarChart = BarChartStory as ForwardRefExoticComponent<
  BarChartProps & RefAttributes<HTMLDivElement>
>;

const NO_SERIES: readonly ChartSeries[] = [];
