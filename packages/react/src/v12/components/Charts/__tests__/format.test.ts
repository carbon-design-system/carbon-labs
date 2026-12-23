/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  NO_VALUE,
  formatChartNumber,
  formatChartX,
  formatDelta,
} from '../components/format';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the Intl formatters are made once', () => {
  it('writes a number the same through a formatter it has made before', () => {
    const options = { maximumFractionDigits: 2 };
    const first = formatChartNumber(1234.567, options, 'en-US');
    expect(first).toBe('1,234.57');
    expect(formatChartNumber(1234.567, { ...options }, 'en-US')).toBe(first);
  });

  it('makes one formatter for options that match by value', () => {
    const Real = Intl.NumberFormat;
    const made = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (
      locales?: Intl.LocalesArgument,
      options?: Intl.NumberFormatOptions
    ) {
      return new Real(locales, options);
    } as unknown as typeof Intl.NumberFormat);
    const options = { style: 'percent', maximumFractionDigits: 3 } as const;
    formatChartNumber(0.5, options, 'en-GB');
    const after = made.mock.calls.length;
    formatChartNumber(0.25, { ...options }, 'en-GB');
    formatChartNumber(0.75, options, 'en-GB');
    expect(made.mock.calls.length).toBe(after);
  });

  it('keeps locales and options apart', () => {
    expect(formatChartNumber(1234.5, undefined, 'en-US')).toBe('1,234.5');
    expect(formatChartNumber(1234.5, undefined, 'de-DE')).toBe('1.234,5');
    expect(formatChartNumber(1234.5, { style: 'percent' }, 'en-US')).toBe(
      '123,450%'
    );
  });

  it('still calls a format function and still writes an en dash for a non-number', () => {
    expect(formatChartNumber(2, (v) => `#${v}`)).toBe('#2');
    expect(formatChartNumber(Number.NaN)).toBe(NO_VALUE);
    expect(formatChartX(Number.NaN)).toBe(NO_VALUE);
    expect(formatDelta({ value: Number.POSITIVE_INFINITY })).toBe(NO_VALUE);
  });

  it('writes a time and a delta the same, again', () => {
    const at = Date.UTC(2026, 0, 1, 15, 30);
    const format = {
      locale: 'en-US',
      x: { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' },
    } as const;
    expect(formatChartX(at, format)).toBe('3:30 PM');
    expect(formatChartX(at, { ...format })).toBe('3:30 PM');
    expect(formatDelta({ value: -12.34, unit: '%' }, 'en-US')).toBe('12.3%');
    expect(formatDelta({ value: 4 }, 'en-US')).toBe('4');
  });

  it('keeps a time zone in the key: the same time reads differently by zone', () => {
    const at = Date.UTC(2026, 0, 1, 23, 30);
    const base = { locale: 'en-US' } as const;
    const hour = { hour: 'numeric', minute: '2-digit' } as const;
    const utc = formatChartX(at, { ...base, x: { ...hour, timeZone: 'UTC' } });
    const tokyo = formatChartX(at, {
      ...base,
      x: { ...hour, timeZone: 'Asia/Tokyo' },
    });
    expect(utc).toBe('11:30 PM');
    expect(tokyo).toBe('8:30 AM');
    // And back: the first formatter was kept, not replaced by the second.
    expect(formatChartX(at, { ...base, x: { ...hour, timeZone: 'UTC' } })).toBe(
      utc
    );
  });

  it('makes one formatter for a delta, whatever its value', () => {
    const Real = Intl.NumberFormat;
    const made = vi.spyOn(Intl, 'NumberFormat').mockImplementation(function (
      locales?: Intl.LocalesArgument,
      options?: Intl.NumberFormatOptions
    ) {
      return new Real(locales, options);
    } as unknown as typeof Intl.NumberFormat);
    formatDelta({ value: 1.25, unit: '%' }, 'fr-FR');
    const after = made.mock.calls.length;
    formatDelta({ value: -9.5, unit: '%' }, 'fr-FR');
    formatDelta({ value: 3 }, 'fr-FR');
    expect(made.mock.calls.length).toBe(after);
  });
});
