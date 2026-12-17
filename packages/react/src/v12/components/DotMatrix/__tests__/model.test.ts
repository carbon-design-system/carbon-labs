/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the model makes of the props: where the now column is kept, which
// cells count, and how a value is written in the chart's format and locale.

import { describe, expect, it } from 'vitest';
import type { ChartFormat } from '@carbon-labs/react-charts';
import { buildModel, cellName, writeValue } from '../components/model';

const rows = ['Mon', 'Tue'];
const columns = ['A', 'B', 'C', 'D'];
const cells = [
  [1, 2, 3, 4],
  [5, 6, 7, 8],
];
const model = (now?: number, format?: () => ChartFormat) =>
  buildModel({ rows, columns, cells, now, format });

describe('buildModel now', () => {
  it('is null, every column measured, when none is given', () => {
    const m = model();
    expect(m.now).toBeNull();
    expect(m.parts.projected).toHaveLength(0);
    expect(m.parts.measured).toHaveLength(8);
  });

  it('is null when the last column, or any beyond it, is the now column', () => {
    expect(model(3).now).toBeNull();
    expect(model(9).now).toBeNull();
    expect(model(9).parts.projected).toHaveLength(0);
  });

  it('splits the cells after the now column', () => {
    const m = model(1);
    expect(m.now).toBe(1);
    expect(m.parts.measured.map((c) => c.column)).toEqual([0, 0, 1, 1]);
    expect(m.parts.projected.map((c) => c.column)).toEqual([2, 2, 3, 3]);
  });

  it('rounds a fraction down to the column it is in', () => {
    expect(model(1.9).now).toBe(1);
  });

  it('clamps a now before the first column to none measured', () => {
    for (const before of [-1, -7, Number.NEGATIVE_INFINITY]) {
      const m = model(before);
      expect(m.now).toBe(-1);
      expect(m.parts.measured).toHaveLength(0);
      expect(m.parts.projected).toHaveLength(8);
    }
  });

  it('finds every cell by its key, in its own series and place', () => {
    const m = model(1);
    expect(m.byKey.get('1-1')).toMatchObject({ series: 0, index: 3 });
    expect(m.byKey.get('0-2')).toMatchObject({ series: 1, index: 0 });
    expect(m.byKey.size).toBe(8);
  });
});

describe('buildModel cells', () => {
  it('skips a cell with no finite value, and sizes the dots over the rest', () => {
    const m = buildModel({
      rows,
      columns,
      cells: [
        [1, Number.NaN, 3],
        [5, 6],
      ],
      now: 1,
    });
    expect(m.byKey.has('0-1')).toBe(false);
    expect(m.byKey.has('1-2')).toBe(false);
    expect(m.domain).toEqual([0, 6]);
  });

  it('keeps a usable domain when there is no data', () => {
    expect(buildModel({ rows, columns, cells: [] }).domain).toEqual([0, 1]);
  });
});

describe('format', () => {
  it('writes a value with the platform’s default format when none is given', () => {
    expect(writeValue(model(), 1234.5)).toBe(
      new Intl.NumberFormat().format(1234.5)
    );
  });

  it('writes a value in Intl options and a locale', () => {
    const m = model(undefined, () => ({
      value: { style: 'percent', maximumFractionDigits: 1 },
      locale: 'de-DE',
    }));
    expect(writeValue(m, 0.255)).toBe(
      new Intl.NumberFormat('de-DE', {
        style: 'percent',
        maximumFractionDigits: 1,
      }).format(0.255)
    );
    // The locale decides the separators.
    expect(
      writeValue(
        model(undefined, () => ({ locale: 'de-DE' })),
        1234.5
      )
    ).toBe('1.234,5');
    expect(
      writeValue(
        model(undefined, () => ({ locale: 'en-US' })),
        1234.5
      )
    ).toBe('1,234.5');
  });

  it('writes a value through a format function', () => {
    const m = model(undefined, () => ({
      value: (v: number) => `${v} sign-ins`,
    }));
    expect(writeValue(m, 42)).toBe('42 sign-ins');
  });

  it('reads the format when a value is written, so a new format shows at once', () => {
    let locale = 'en-US';
    const m = model(undefined, () => ({ locale }));
    expect(writeValue(m, 1234.5)).toBe('1,234.5');
    locale = 'de-DE';
    expect(writeValue(m, 1234.5)).toBe('1.234,5');
  });

  it('names a cell by its row and column', () => {
    const m = model();
    expect(cellName(m, m.parts.measured[0])).toBe('Mon, A');
  });
});
