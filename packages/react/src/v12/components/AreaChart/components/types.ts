/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What an area chart takes besides the card's own props.

import type {
  ChartFormat,
  ChartSeries,
  ChartSeriesColors,
  OtherCombine,
} from '@carbon-labs/react-charts';

/** A span of the time axis, from its start to its end, in the data's own units. */
export type AreaRange = readonly [number, number];

/** A labeled window of the time axis, drawn as a quiet band behind the plot. */
export interface AreaRegion {
  from: number;
  to: number;
  label: string;
}

/** How the series are keyed under the plot. */
export type AreaLegend = 'chips' | 'none';

/**
 * What is drawn under a measured line and a projected one: `wash` (default),
 * the line's hue fading toward the baseline and, under a projection, a flat
 * low-alpha solid; `none`, the lines alone.
 */
export type AreaFill = 'wash' | 'none';

/** The data an area chart draws, and how. */
export interface AreaChartData {
  /**
   * One area per series, over time: x is a time in ms. A series is measured
   * up to `now` and projected after it. Between two points the value is
   * read on the straight line that joins them. At most ten are drawn: the
   * first nine, and the rest grouped into one neutral "Other (N)" series.
   */
  series: readonly ChartSeries[];
  /** The last measured time. By default, the last point not marked projected. */
  now?: number;
  /** Labeled windows of time, drawn as quiet bands behind the areas. */
  regions?: readonly AreaRegion[];
  /**
   * The span of time in view. Give it with `onRangeChange` to hold the range
   * yourself; leave it out and the chart holds its own, starting at
   * `defaultRange`.
   */
  range?: AreaRange;
  /** The span in view at first, when the chart holds its own range. By default, all of it. */
  defaultRange?: AreaRange;
  /** The span in view changed, from the range selector. */
  onRangeChange?: (range: AreaRange) => void;
  /**
   * Show the range selector: a strip under the plot with a window over the
   * whole time, to drag or to move with the keys. Off by default: it is for
   * data long enough to need it. `range` and `defaultRange` set the span in
   * view without it; `onRangeChange` is called only from the strip.
   */
  rangeSelector?: boolean;
  /** The value axis' ends. By default, zero to a round number over the data. */
  domain?: readonly [number, number];
  /** The gridlines' values. By default, the domain's ends and its middle. */
  ticks?: readonly number[];
  /** How the values and the times are written, and in which locale. */
  format?: ChartFormat;
  /**
   * `chips` (default with more than one series): a chip under the plot per
   * series shows or hides it, and pointing at one dims the others. `none`:
   * no legend; say what each area is in the card's text.
   */
  legend?: AreaLegend;
  /**
   * How the series past the ninth combine into Other at each time: `sum`
   * (default), for counts and amounts, or `mean`, for averages, rates and
   * shares, where a sum would claim more than any series measured.
   */
  otherValue?: OtherCombine;
  /**
   * What tells the series apart. Default `neutral`, so color is for status.
   *
   * `neutral`: one or two series take neutral shades. `category`: the
   * palette's hues. Three series or more take hues either way, so their lines
   * stay apart where they cross.
   */
  seriesColors?: ChartSeriesColors;
  /** What is drawn under the lines: `wash` (default), or `none` for the lines alone, keyed as lines. */
  fill?: AreaFill;
  /** The words the plot writes, for another language. Each defaults to the English. */
  labels?: Partial<AreaLabels>;
}

/** The words an area chart writes beside its data. */
export interface AreaLabels {
  /** The rule between measured and projected. Default "Now". */
  now: string;
  /** A projected value, in the tooltip and the plot's name. Default "Projected". */
  projected: string;
  /** A time's basis when it is projected, in the tooltip's heading. Default "projected". */
  basisProjected: string;
  /** A time and its basis, in the tooltip's heading. Default "time · basis". */
  heading: (time: string, basis: string) => string;
  /** A span of times, already written. Default "start to end". */
  span: (start: string, end: string) => string;
  /** The legend's name, from the card's title. Default "title, series". */
  legend: (title: string) => string;
  /** The word for the series grouped past the ninth, before its count: "Other (4)". Default "Other". */
  other: string;
  /** How many series the group holds, as it is read aloud: "Other, 4 series". Default "N series". */
  otherCount: (count: number) => string;
  /** The range selector's name. Default "Time range". */
  range: string;
  /** The range selector's start handle. Default "Start of range". */
  rangeStart: string;
  /** The range selector's end handle. Default "End of range". */
  rangeEnd: string;
  /** The plot's name when it has no data. Default "No data". */
  empty: string;
}
