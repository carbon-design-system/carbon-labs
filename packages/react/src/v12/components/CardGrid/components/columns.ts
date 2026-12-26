/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// How many columns a card grid has: the rule, with no DOM in it.

export interface CardGridColumnsOptions {
  /** The least width of a column, px. */
  minColumn: number;
  /** The most columns. Default 4. */
  maxColumns?: number;
  /** The gap between columns, px. Default 16. */
  gap?: number;
}

/**
 * The number of columns for a grid `width` px wide holding `count` cards.
 *
 * It is the most columns of at least `minColumn` that fit (with `gap` between
 * them), never more than `maxColumns` or `count`. A count of cards that would
 * leave one card alone on the last row (4 cards as 3 + 1, 5 as 4 + 1) takes
 * the next number of columns down that does not (4 as 2 + 2, 5 as 3 + 2). It
 * stops at two, never one: at two columns an odd count leaves one card for
 * the last row, and that card spans the row (`cardGridSpansLast`; 3, 5 and 7
 * cards), never one narrow card by itself. One column is only what one column
 * fits, or one card.
 *
 * @param width The grid's content width, px.
 * @param count How many cards (or the columns they take, with spans).
 * @param options The least column width, the most columns and the gap.
 * @returns The columns, at least 1.
 */
export function cardGridColumns(
  width: number,
  count: number,
  { minColumn, maxColumns = 4, gap = 16 }: CardGridColumnsOptions
): number {
  const cards = Math.floor(count);
  const cap = Math.max(1, Math.floor(maxColumns) || 1);
  const space = Math.max(0, gap);
  const least = Math.max(1, minColumn);
  if (!(width > 0) || !(cards > 1)) {
    return 1;
  }
  const fit = Math.max(1, Math.floor((width + space) / (least + space)));
  const most = Math.min(fit, cap, cards);
  if (most < 2) {
    return 1;
  }
  for (let columns = most; columns >= 2; columns--) {
    if (cards % columns !== 1) {
      return columns;
    }
  }
  return 2;
}

/**
 * Whether the last card spans the row: more than one column, more than one
 * row, and one card left for the last row (what `cardGridColumns` leaves only
 * at two columns).
 *
 * @param columns The grid's columns.
 * @param count How many cards.
 * @returns Whether the last card spans.
 */
export function cardGridSpansLast(columns: number, count: number): boolean {
  const cards = Math.floor(count);
  return columns >= 2 && cards > columns && cards % columns === 1;
}

/**
 * A length as px: a number is px; a string is a number of `px` or `rem`.
 *
 * @param value The length.
 * @param rootFontSize The root's font size, px, for `rem`. Default 16.
 * @returns The px, or `null` for anything else.
 */
export function lengthToPx(
  value: number | string | undefined,
  rootFontSize = 16
): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }
  const match = /^\s*(\d*\.?\d+)\s*(px|rem)?\s*$/.exec(value ?? '');
  if (!match) {
    return null;
  }
  return Number(match[1]) * (match[2] === 'rem' ? rootFontSize : 1);
}
