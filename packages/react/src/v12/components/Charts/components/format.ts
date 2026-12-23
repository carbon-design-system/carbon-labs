/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Numbers and axis labels as a chart writes them, through `Intl` in the
// chart's locale.

import type {
  ChartDelta,
  ChartFormat,
  ChartMetric,
  ChartNumberFormat,
} from './types';

/** What a value that isn't a finite number is written as. */
export const NO_VALUE = '\u2013';

// An `Intl` formatter costs far more to make than to use, and a plot writes
// hundreds of numbers a paint, so each one is made once per locale and
// options. The options are the key by value: a caller's object is often new
// every render.
const FORMATTERS_MAX = 64;
const X_DEFAULT: Intl.DateTimeFormatOptions = {
  hour: 'numeric',
  minute: '2-digit',
};
const numberFormatters = new Map<string, Intl.NumberFormat>();
const timeFormatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor<T, O>(
  cache: Map<string, T>,
  make: (locale: string | undefined, options: O | undefined) => T,
  locale: string | undefined,
  options: O | undefined
): T {
  const key = `${locale ?? ''}|${options === undefined ? '' : JSON.stringify(options)}`;
  let found = cache.get(key);
  if (!found) {
    if (cache.size >= FORMATTERS_MAX) {
      cache.clear();
    }
    found = make(locale, options);
    cache.set(key, found);
  }
  return found;
}

/**
 * A number in a format.
 *
 * @param value The number.
 * @param format The format: `Intl.NumberFormat` options or a function.
 * @param locale The locale.
 * @returns The text; an en dash for a value that isn't a finite number.
 */
export function formatChartNumber(
  value: number,
  format?: ChartNumberFormat,
  locale?: string
): string {
  if (!Number.isFinite(value)) {
    return NO_VALUE;
  }
  if (typeof format === 'function') {
    return format(value);
  }
  return formatterFor(
    numberFormatters,
    (l, o) => new Intl.NumberFormat(l, o),
    locale,
    format
  ).format(value);
}

/**
 * A position on the x axis: a time through `Intl.DateTimeFormat`, or the
 * format's function for a category.
 *
 * @param x The position.
 * @param format The chart's format.
 * @returns The text; an en dash for a position that isn't a finite number
 *   (a time of NaN would throw).
 */
export function formatChartX(x: number, format: ChartFormat = {}): string {
  if (!Number.isFinite(x)) {
    return NO_VALUE;
  }
  if (typeof format.x === 'function') {
    return format.x(x);
  }
  return formatterFor(
    timeFormatters,
    (l, o) => new Intl.DateTimeFormat(l, o),
    format.locale,
    format.x ?? X_DEFAULT
  ).format(x);
}

/**
 * The card's big number, its decimals fixed when the metric sets them.
 *
 * @param metric The metric.
 * @param format The chart's format.
 * @returns The number as text, without its unit.
 */
export function formatMetric(
  metric: ChartMetric,
  format: ChartFormat = {}
): string {
  const options =
    metric.decimals == null || typeof format.value === 'function'
      ? format.value
      : {
          ...format.value,
          minimumFractionDigits: metric.decimals,
          maximumFractionDigits: metric.decimals,
        };
  return formatChartNumber(metric.value, options, format.locale);
}

/**
 * The change beside the big number, unsigned: its arrow carries the direction.
 *
 * @param delta The change.
 * @param locale The locale.
 * @returns The text, with its unit; an en dash for a change that isn't a
 *   finite number.
 */
export function formatDelta(delta: ChartDelta, locale?: string): string {
  if (!Number.isFinite(delta.value)) {
    return NO_VALUE;
  }
  const n = formatterFor(
    numberFormatters,
    (l, o) => new Intl.NumberFormat(l, o),
    locale,
    { maximumFractionDigits: 1 }
  ).format(Math.abs(delta.value));
  if (!delta.unit) {
    return n;
  }
  return delta.unit === '%' ? `${n}%` : `${n} ${delta.unit}`;
}
