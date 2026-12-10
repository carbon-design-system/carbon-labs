/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A region's label, fitted to the room its line leaves. The label is written
// at its band's start and must end inside that room: the whole label if it
// fits, else the most of it that does, cut with an ellipsis, else none (the
// plot's name still says the region). Pure: the caller measures.

/** The fewest characters worth showing before an ellipsis. */
export const LEAST_CHARS = 3;

const ELLIPSIS = '…';

/**
 * The label that fits the room it has.
 *
 * @param label The label.
 * @param room The width the label may take, px.
 * @param width The width of some text as the plot writes it, px. A width of
 *   zero means it can't be measured, and the label is kept whole.
 * @returns The label whole, cut with an ellipsis, or null when not even
 *   `LEAST_CHARS` characters fit.
 */
export function fitRegionLabel(
  label: string,
  room: number,
  width: (text: string) => number
): string | null {
  const whole = width(label);
  if (!(whole > 0) || whole <= room) {
    return label;
  }
  const chars = [...label];
  for (let n = chars.length - 1; n >= LEAST_CHARS; n--) {
    const cut = `${chars.slice(0, n).join('').trimEnd()}${ELLIPSIS}`;
    if (width(cut) <= room) {
      return cut;
    }
  }
  return null;
}
