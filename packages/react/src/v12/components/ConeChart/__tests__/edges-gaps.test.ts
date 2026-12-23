/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { insetBand } from '../components/edges';

describe('ConeChart insetBand guards', () => {
  // Catches lower.length < 4 independently of upper.length < 4.
  it('returns null when lower has fewer than two points while upper is valid', () => {
    expect(insetBand([0, 10, 100, 10], [0, 30], 2)).toBeNull();
  });

  // Catches d <= 0 returning fresh copies (not the caller arrays) for both d = 0 and negative d.
  it('returns fresh edge copies when inset d is zero or negative', () => {
    const upper = [0, 10, 100, 10];
    const lower = [0, 30, 100, 30];
    for (const d of [0, -2]) {
      const out = insetBand(upper, lower, d);
      expect(out).toEqual({ upper, lower });
      expect(out?.upper).not.toBe(upper);
      expect(out?.lower).not.toBe(lower);
    }
  });

  // Catches strict widest > d threshold (half-width exactly equal to d must return null) and xEnd = min(upperEnd, lowerEnd).
  it('returns null when half-width equals d and clips both edges to the shorter xEnd', () => {
    // Band height 4 -> half-width 2 === d -> null.
    expect(insetBand([0, 10, 100, 10], [0, 14, 100, 14], 2)).toBeNull();

    // Upper ends at x=80, lower ends at x=100 -> both inset edges clip to x=80.
    const clipped = insetBand([0, 10, 80, 10], [0, 30, 100, 30], 2);
    expect(clipped).not.toBeNull();
    expect(clipped?.upper[clipped.upper.length - 2]).toBeCloseTo(80, 5);
    expect(clipped?.lower[clipped.lower.length - 2]).toBeCloseTo(80, 5);
  });
});
