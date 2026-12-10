/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The value labels stay at the frame's left edge; the data starts after the
// widest of them and a clear space.

import { describe, expect, it } from 'vitest';
import {
  LABEL_CLEARANCE,
  PLOT_PAD,
  labelInset,
  plotBox,
} from '../components/option';

const text = (v: number) => String(v);

describe('the value labels and the data', () => {
  it('starts the data after the widest label and the clear space', () => {
    const inset = labelInset([0, 500, 1000, 1500], text);
    // Four characters at the label's width per character, held a little over.
    expect(LABEL_CLEARANCE).toBe(8);
    expect(inset).toBeGreaterThanOrEqual(4 * 7 + 8);
    const box = plotBox(400, 300, inset);
    expect(box.x).toBe(PLOT_PAD.left + inset);
    // The label's right edge (its left edge, at the frame, plus its width)
    // is a clear space short of the data.
    expect(box.x - 4 * 7).toBeGreaterThanOrEqual(LABEL_CLEARANCE);
  });

  it('grows with the longest label, not the first or the last', () => {
    const short = labelInset([0, 5, 10], text);
    const long = labelInset([0, 5, 10000000], text);
    expect(long).toBeGreaterThan(short);
    expect(labelInset([10000000, 5, 0], text)).toBe(long);
  });

  it('adds nothing without labels, and keeps the plot as wide as it was less the inset', () => {
    expect(labelInset([], text)).toBe(0);
    const bare = plotBox(400, 300);
    const inset = plotBox(400, 300, 40);
    expect(inset.x - bare.x).toBe(40);
    expect(bare.w - inset.w).toBe(40);
    expect(inset.h).toBe(bare.h);
  });
});
