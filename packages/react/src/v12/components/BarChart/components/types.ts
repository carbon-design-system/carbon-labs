/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a bar chart takes besides the card's own props.

import type {
  ChartFormat,
  ChartKind,
  ChartReference,
  ChartSeries,
  ChartSeriesColors,
  OtherCombine,
} from '@carbon-labs/react-charts';

/** One bar per series at each x (`single` takes the first series), side by side, or stacked. */
export type BarLayout = 'single' | 'grouped' | 'stacked';

/** Which way the bars run. */
export type BarOrientation = 'vertical' | 'horizontal';

/**
 * How a projected value is drawn: as a bar to its value, or as its likely
 * range (`low` to `high`), the measured values then marked at their level.
 */
export type BarProjection = 'value' | 'range';

/** A stacked bar's target at one x. */
export interface BarTarget {
  x: number;
  value: number;
}

/** The data a bar chart draws, and how. */
export interface BarChartData {
  /**
   * One series per color. A series is measured up to `now` and projected after
   * it. At most ten are plotted: the first nine, and the rest grouped into one
   * neutral "Other (N)" series. A `single` chart draws the first only.
   */
  series: readonly ChartSeries[];
  /** A label per x, when x is an index into them. Otherwise x is a time, written through `format.x`. */
  categories?: readonly string[];
  /** The last measured x. By default, the last point not marked projected. */
  now?: number;
  /** A labeled value across the plot: a limit, a target, a forecast. */
  reference?: ChartReference;
  /** A stacked bar's target, per x. */
  target?: readonly BarTarget[];
  /** The value axis' ends. By default, zero to a round number over the data. */
  domain?: readonly [number, number];
  /** The gridlines' values. By default, the domain's ends and its middle. */
  ticks?: readonly number[];
  /** How the values and the x axis are written, and in which locale. */
  format?: ChartFormat;
  layout?: BarLayout;
  orientation?: BarOrientation;
  /** How a projected value is drawn: `value` (default) or `range`. */
  projection?: BarProjection;
  /**
   * The measured bars' role: `danger`, `warning` or `success` draws a single
   * series in that status color, and a key under the plot names it with its
   * shape. Neutral by default. A bar's own status is its point's `kind`.
   */
  kind?: ChartKind;
  /**
   * What tells the bars apart. Default `neutral`, so color is for status.
   *
   * `neutral`: shades of the ink. `category`: the palette's hues, a hue per
   * series, or per category for one series with `categories`. More than three
   * series, and projected rows stacked sideways, take hues either way.
   */
  seriesColors?: ChartSeriesColors;
  /**
   * How the series past the ninth combine into Other at each x: `sum`
   * (default), for counts and amounts, or `mean`, for averages, rates and
   * shares, where a sum would claim more than any series measured. A stacked
   * layout always sums.
   */
  otherValue?: OtherCombine;
  /** The words the plot writes, for another language. Each defaults to the English. */
  labels?: Partial<BarLabels>;
}

/** The words a bar chart writes beside its data. */
export interface BarLabels {
  /** The rule between measured and projected. Default "Now". */
  now: string;
  /** A projected value, in the tooltip and the plot's name. Default "Projected". */
  projected: string;
  /** A projected value's likely range, in the tooltip. Default "Likely range". */
  range: string;
  /** A stacked bar's target, in the tooltip. Default "Target". */
  target: string;
  /** A mixed stack's net total, in the tooltip and aloud. Default "Total". */
  total?: string;
  /** A success status, in the key, the tooltip and aloud. Default "Good". */
  success?: string;
  /** A warning status. Default "Warning". */
  warning?: string;
  /** A danger status. Default "Critical". */
  danger?: string;
  /** The status key's name. Default "Status". */
  status?: string;
  /** A slot's basis when it is the latest measured one. Default "now". */
  basisNow: string;
  /** A slot's basis when it is projected. Default "projected". */
  basisProjected: string;
  /** A span of values or slots, already written. Default "low to high". */
  span: (low: string, high: string) => string;
  /** A slot's label and its basis, in the tooltip's heading. Default "label · basis". */
  heading: (label: string, basis: string) => string;
  /** The legend's name, from the card's title. Default "title, series". */
  legend: (title: string) => string;
  /** The plot's name when it has no data. Default "No data". */
  empty: string;
  /** The word for the series grouped past the ninth, before its count: "Other (4)". Default "Other". */
  other: string;
  /** How many series the group holds, as it is read aloud: "Other, 4 series". Default "N series". */
  otherCount: (count: number) => string;
}
