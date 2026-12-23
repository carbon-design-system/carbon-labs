/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useCallback,
  useMemo,
  useRef,
  useState,
  type ForwardRefExoticComponent,
  type Ref,
  type RefAttributes,
} from 'react';
import {
  CHART_DESIGN,
  ChartCard,
  type ChartFormat,
  SeriesLegend,
  useSeriesLegend,
  type ChartCardProps,
  type ChartSeries,
  type ChartTheme,
} from '@carbon-labs/react-charts';
import type { PlotHandle } from '@carbon-labs/react-charts/plot';
import { cx } from '@carbon-labs/react-util';
import { AreaPlot } from './AreaPlot';
import type { MarkHoverHandler } from './hover';
import { dataStep } from './axis';
import { areaModel, clampRange, inLook, plottedSeries } from './model';
import { RangeBrush } from './RangeBrush';
import { useSameData } from './shared/stable';
import { labelInset } from './option';
import { areaLabels, areaSwatch, nameOf, seriesInk, valueText } from './text';
import type { AreaChartData, AreaRange } from './types';
import './area-chart.scss';

/* ============================================================================
 * AreaChart: areas over time on the chart family's card. The card's props
 * (the title, the metric and its delta, the text, the status, the buttons,
 * `size`, `state` and `theme`) are ChartCard's; the data props draw the
 * plot.
 *
 *   data       `series` measured up to `now` and projected after it,
 *              `regions`, `domain`, `ticks`, `format`
 *   range      `range` holds the span in view; without it the chart holds
 *              its own from `defaultRange`; `rangeSelector` (off by default)
 *              adds the strip that changes it and calls `onRangeChange`
 *   fill       `wash` (default): each line over a wash of its color;
 *              `none`: the lines alone (`LineChart` is this)
 *   color      `seriesColors`: neutral shades for one or two series (default),
 *              or the palette's hues
 *   legend     `chips` (default with more than one series): a chip per
 *              series shows or hides it, and pointing at one dims the rest;
 *              `none` leaves it out
 *   a11y       the plot is an image named by `label` (a summary of the data
 *              by default) with a keyboard cursor over its slots
 *   replay     story-only: `AreaChartStory` takes `plotRef`, whose
 *              `replay()` plays the entrance again. The public component has
 *              none
 * ========================================================================== */

export interface AreaChartProps
  extends Omit<ChartCardProps, 'children' | 'legend'>, AreaChartData {
  /** The plot's accessible name: what the data shows. By default, a summary of the data. */
  label?: string;
}

/** The stories' extras: a ref to the plot, and the hover seam. Not public. */
export interface AreaChartStoryProps extends AreaChartProps {
  plotRef?: Ref<PlotHandle>;
  onMarkHover?: MarkHoverHandler;
}

const NO_SERIES: readonly ChartSeries[] = [];
const NO_FORMAT: ChartFormat = {};

/** Areas on the chart family's card, with the stories' extras. Not exported from the package. */
export const AreaChartStory = forwardRef<HTMLDivElement, AreaChartStoryProps>(
  function AreaChart(
    {
      series: given,
      now,
      regions,
      range,
      defaultRange,
      onRangeChange,
      rangeSelector = false,
      domain,
      ticks,
      format,
      legend: legendMode,
      fill,
      seriesColors,
      otherValue,
      labels,
      label,
      plotRef,
      onMarkHover,
      className,
      ...card
    },
    ref
  ) {
    const words = areaLabels(labels);
    // At most ten series are drawn: the rest are grouped into Other, here
    // once, for the legend, the range selector and the plot alike.
    const series = useMemo(
      () =>
        plottedSeries({
          series: given,
          otherValue,
          labels: { other: labels?.other },
        }),
      [given, otherValue, labels?.other]
    );
    // The range: the caller's when given, else the chart's own.
    const [own, setOwn] = useState<AreaRange | undefined>(defaultRange);
    const held = range ?? own;
    const latestOnRange = useRef(onRangeChange);
    latestOnRange.current = onRangeChange;
    const changeRange = useCallback(
      (next: AreaRange) => {
        if (range === undefined) {
          setOwn(next);
        }
        latestOnRange.current?.(next);
      },
      [range]
    );

    // More than one series: chips under the plot show, hide and point at each.
    const keyed = legendMode !== 'none' && series.length > 1;
    const paint = useRef(() => {});
    const legend = useSeriesLegend({
      series: keyed ? series : NO_SERIES,
      onFrame: () => paint.current(),
    });
    const [theme, setTheme] = useState<ChartTheme>('light');
    // A v11 theme: the series keep their hues.
    const [classic, setClassic] = useState(false);
    const items = keyed
      ? series.map((s, i) => {
          const ink = seriesInk(
            theme,
            series.length,
            i,
            !!s.grouped,
            classic || seriesColors === 'category'
          );
          return {
            id: s.id,
            label: s.label,
            name: s.grouped ? nameOf(s, words) : undefined,
            swatch: areaSwatch(ink, fill !== 'none'),
            color: ink.line,
          };
        })
      : [];

    // The model, built once for the plot and the range selector: a new one
    // only when the data or the hidden series change.
    const data = useSameData({
      series,
      now,
      regions,
      domain,
      ticks,
      seriesColors,
    });
    const hiddenKey = keyed ? [...legend.hidden].sort().join('\n') : '';
    const model = useMemo(
      () => areaModel(data, keyed ? legend.hidden : undefined),
      // The hidden set is read through its key.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [data, keyed, hiddenKey]
    );
    const [lo, hi] = model.extent;
    const least = dataStep(model);
    const view = useMemo(
      () => clampRange([lo, hi], held, least),
      // A range is read by its ends.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [lo, hi, least, held?.[0], held?.[1]]
    );
    // The data starts after the value labels, which stay at the card's edge.
    const inset = useMemo(
      () => labelInset(model.ticks, (v) => valueText(v, format ?? NO_FORMAT)),
      [model.ticks, format]
    );
    const brush =
      rangeSelector &&
      CHART_DESIGN.range.mode !== 'off' &&
      model.slots.length > 1;

    return (
      <ChartCard
        {...card}
        ref={ref}
        format={format}
        className={cx('cds-area-chart', className)}
        legend={
          brush || keyed ? (
            <div className="cds-area-chart__below">
              {brush ? (
                <RangeBrush
                  model={inLook(model, classic)}
                  view={view}
                  onChange={changeRange}
                  theme={theme}
                  format={format ?? NO_FORMAT}
                  words={words}
                  inset={inset}
                />
              ) : null}
              {keyed ? (
                <SeriesLegend
                  legend={legend}
                  label={words.legend(card.title)}
                  items={items}
                />
              ) : null}
            </div>
          ) : undefined
        }>
        <AreaPlot
          ref={plotRef}
          model={model}
          format={format}
          labels={labels}
          label={label}
          view={view}
          inset={inset}
          fill={fill}
          legend={keyed ? legend : undefined}
          onTheme={(next, v11) => {
            setTheme(next);
            setClassic(v11);
          }}
          onMarkHover={onMarkHover}
          onLegendFrame={(repaint) => {
            paint.current = repaint;
          }}
        />
      </ChartCard>
    );
  }
);
AreaChartStory.displayName = 'AreaChart';

/** Areas over time on the chart family's card: measured, then projected. */
export const AreaChart = AreaChartStory as ForwardRefExoticComponent<
  AreaChartProps & RefAttributes<HTMLDivElement>
>;
