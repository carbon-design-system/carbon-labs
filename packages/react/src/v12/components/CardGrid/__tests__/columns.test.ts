/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The rule for a card grid's columns, on its own: every width from one column
// to twelve and every count of cards from one to twelve.

import { describe, expect, it } from 'vitest';
import { cardGridColumns, cardGridSpansLast } from '../index';
import { lengthToPx } from '../components/columns';

const MIN = 320;
const GAP = 16;

/** The width that holds exactly `k` columns of at least MIN. */
const wide = (k: number) => k * MIN + (k - 1) * GAP;

const COLUMNS = Array.from({ length: 12 }, (_, i) => i + 1);
const COUNTS = COLUMNS;
const MOST = [1, 2, 3, 4, 6, 12];

/**
 * The same rule written another way: the largest number of columns, up to
 * what fits, the cap and the count, that leaves more than one card on the
 * last row, never fewer than two when two fit and there is more than one
 * card.
 */
function oracle(k: number, count: number, most: number): number {
  const cap = Math.min(k, most, count);
  if (cap < 2) {
    return 1;
  }
  const ok: number[] = [];
  for (let c = 2; c <= cap; c++) {
    if (count % c !== 1) {
      ok.push(c);
    }
  }
  return ok.length ? Math.max(...ok) : 2;
}

describe('cardGridColumns', () => {
  it.each(
    COLUMNS.flatMap((k) =>
      COUNTS.flatMap((count) => MOST.map((most) => [k, count, most]))
    )
  )('a width of %i columns, %i cards, at most %i', (k, count, most) => {
    const got = cardGridColumns(wide(k), count, {
      minColumn: MIN,
      maxColumns: most,
      gap: GAP,
    });
    expect(got).toBe(oracle(k, count, most));
    // Never more than fits, is allowed, or there are cards for.
    expect(got).toBeLessThanOrEqual(Math.max(1, Math.min(k, most, count)));
    expect(got).toBeGreaterThanOrEqual(1);
    // One column only where one column is all there is: one fits, is
    // allowed, or there is one card.
    if (got === 1) {
      expect(Math.min(k, most, count)).toBe(1);
    }
    // One card alone on the last row only at two columns, where it spans.
    if (count % got === 1 && got > 1) {
      expect(got).toBe(2);
      expect(cardGridSpansLast(got, count)).toBe(true);
    } else {
      expect(cardGridSpansLast(got, count)).toBe(false);
    }
  });

  it.each(COLUMNS.slice(1).flatMap((k) => COUNTS.map((count) => [k, count])))(
    'takes one column fewer a pixel short of %i columns, %i cards',
    (k, count) => {
      const exact = cardGridColumns(wide(k), count, {
        minColumn: MIN,
        maxColumns: 12,
        gap: GAP,
      });
      const short = cardGridColumns(wide(k) - 1, count, {
        minColumn: MIN,
        maxColumns: 12,
        gap: GAP,
      });
      expect(short).toBeLessThanOrEqual(exact);
      expect(short).toBe(oracle(k - 1, count, 12));
    }
  );

  it('never has fewer columns as the grid gets wider', () => {
    for (const count of COUNTS) {
      for (const most of MOST) {
        let was = 0;
        for (let width = 0; width <= wide(13); width += 7) {
          const got = cardGridColumns(width, count, {
            minColumn: MIN,
            maxColumns: most,
            gap: GAP,
          });
          expect(got).toBeGreaterThanOrEqual(was);
          was = got;
        }
      }
    }
  });

  it('leaves no card alone on the last row, down to two columns', () => {
    const grid = (width: number, count: number) =>
      cardGridColumns(width, count, { minColumn: MIN, gap: GAP });
    // Four fit.
    expect(grid(wide(4), 4)).toBe(4);
    expect(grid(wide(4), 5)).toBe(3); // 3 + 2, not 4 + 1
    expect(grid(wide(4), 6)).toBe(4); // 4 + 2
    expect(grid(wide(4), 7)).toBe(4); // 4 + 3
    expect(grid(wide(4), 8)).toBe(4);
    expect(grid(wide(4), 9)).toBe(3); // 3 + 3 + 3, not 4 + 4 + 1
    // Three fit.
    expect(grid(wide(3), 4)).toBe(2); // 2 + 2, not 3 + 1
    expect(grid(wide(3), 7)).toBe(2); // 2 + 2 + 2 + 1, the last spanning
  });

  it('keeps two columns, the last card spanning, rather than one', () => {
    for (const count of [3, 5, 7]) {
      const columns = cardGridColumns(wide(2), count, {
        minColumn: MIN,
        gap: GAP,
      });
      expect(columns).toBe(2);
      expect(cardGridSpansLast(columns, count)).toBe(true);
    }
    // Three cards where three fit are three.
    expect(cardGridColumns(wide(3), 3, { minColumn: MIN, gap: GAP })).toBe(3);
  });

  it('is one column where one fits, for one card, or for no room', () => {
    const options = { minColumn: MIN, gap: GAP };
    expect(cardGridColumns(wide(1), 9, options)).toBe(1);
    expect(cardGridColumns(wide(4), 1, options)).toBe(1);
    expect(cardGridColumns(wide(4), 0, options)).toBe(1);
    expect(cardGridColumns(0, 5, options)).toBe(1);
    expect(cardGridColumns(-10, 5, options)).toBe(1);
    expect(cardGridColumns(Number.NaN, 5, options)).toBe(1);
    expect(cardGridColumns(100, 5, options)).toBe(1);
  });

  it('counts the gap between columns, and takes 4 columns at most by default', () => {
    // Four columns of 320 and three gaps of 16 are 1328.
    expect(cardGridColumns(1328, 8, { minColumn: MIN })).toBe(4);
    expect(cardGridColumns(1327, 8, { minColumn: MIN })).toBe(3);
    expect(cardGridColumns(5000, 12, { minColumn: MIN })).toBe(4);
    expect(
      cardGridColumns(1327, 8, { minColumn: MIN, maxColumns: 12, gap: 0 })
    ).toBe(4);
  });

  it('reads a count, a cap or a least width that is not usable as one', () => {
    expect(
      cardGridColumns(1000, 6, { minColumn: 0, maxColumns: 3, gap: 0 })
    ).toBe(3);
    expect(
      cardGridColumns(1000, 6, { minColumn: MIN, maxColumns: 0, gap: GAP })
    ).toBe(1);
    expect(cardGridColumns(1000, 6.9, { minColumn: MIN, gap: GAP })).toBe(
      cardGridColumns(1000, 6, { minColumn: MIN, gap: GAP })
    );
  });
});

describe('cardGridSpansLast', () => {
  it('is whether one card is left for the last row of two or more columns', () => {
    expect(cardGridSpansLast(2, 3)).toBe(true);
    expect(cardGridSpansLast(2, 4)).toBe(false);
    expect(cardGridSpansLast(3, 4)).toBe(true);
    expect(cardGridSpansLast(3, 6)).toBe(false);
    expect(cardGridSpansLast(1, 5)).toBe(false);
    expect(cardGridSpansLast(4, 1)).toBe(false);
  });
});

describe('lengthToPx', () => {
  it('reads px and rem, with a number as px', () => {
    expect(lengthToPx(320)).toBe(320);
    expect(lengthToPx('320px')).toBe(320);
    expect(lengthToPx('20rem')).toBe(320);
    expect(lengthToPx('20rem', 10)).toBe(200);
    expect(lengthToPx('12.5rem')).toBe(200);
    expect(lengthToPx('  18rem ')).toBe(288);
  });

  it('reads nothing else', () => {
    expect(lengthToPx('30vw')).toBeNull();
    expect(lengthToPx('calc(10rem + 2px)')).toBeNull();
    expect(lengthToPx('')).toBeNull();
    expect(lengthToPx(undefined)).toBeNull();
    expect(lengthToPx(Number.NaN)).toBeNull();
  });
});
