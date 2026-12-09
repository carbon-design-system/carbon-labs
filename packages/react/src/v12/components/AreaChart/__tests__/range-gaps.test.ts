/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import {
  moveRange,
  setEdge,
  snapTo,
  type RangeBounds,
} from '../components/range';

describe('AreaChart range boundary guards', () => {
  // Catches setEdge snapping to extent[0] at the exact half-bucket mark instead of rounding up via snapTo.
  it('snaps start to extent[0] when target is exactly half a bucket above extent[0]', () => {
    const bounds: RangeBounds = { extent: [0, 100], bucket: 10, least: 10 };
    expect(setEdge([20, 80], 'start', 5, bounds)).toEqual([0, 80]);
  });

  // Catches setEdge lo/hi clamps when an already-narrow range (width < least) is edited near an extent end.
  it('clamps setEdge within extent when range width is smaller than least near either end', () => {
    const bounds: RangeBounds = { extent: [0, 100], bucket: 10, least: 10 };
    expect(setEdge([0, 5], 'start', 0, bounds)).toEqual([0, 5]);
    expect(setEdge([95, 100], 'end', 100, bounds)).toEqual([95, 100]);
  });

  // Catches moveRange capping a range wider than the extent to the extent width.
  it('caps moveRange width to the extent span when given an oversized range', () => {
    const bounds: RangeBounds = { extent: [0, 100], bucket: 10, least: 10 };
    expect(moveRange([0, 200], 20, bounds)).toEqual([0, 100]);
  });

  // Catches snapTo returning t unchanged when bucket <= 0 instead of dividing by zero to NaN.
  it('returns t unchanged from snapTo when bucket is zero or negative', () => {
    expect(snapTo(37, 0, 0)).toBe(37);
    expect(snapTo(37, 0, -5)).toBe(37);
  });
});
