/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { matrixGeom } from '../components/geometry';
import { shadeOf } from '../components/shade';

describe('DotMatrix geometry and shade edge cases', () => {
  // Catches crispX rounding to whole pixels for even ruleWidth (the odd-width branch is covered in geometry.test.ts).
  it('aligns ruleX to an integer pixel for even ruleWidth', () => {
    const shape = { rows: ['A'], columns: ['W1', 'W2'], now: 0 };
    const even = matrixGeom(shape, 200, 2);
    expect(even.ruleX).not.toBeNull();
    expect(Number.isInteger(even.ruleX)).toBe(true);
  });

  // Catches linear spacing for non-positive domains and nice(0) returning 0 instead of NaN.
  it('computes exact linear shade edges for zero and negative domains including an edge at 0', () => {
    const withZero = shadeOf([0, 30]);
    expect(withZero.edges).toEqual([10, 20]);

    // 3 linear steps over [-20, 10] place edges at -10 and 0 (exercises nice(0)).
    const crossesZero = shadeOf([-20, 10]);
    expect(crossesZero.edges).toEqual([-10, 0]);
  });

  // Catches shade edge deduplication when a narrow range rounds adjacent edges to the same value.
  it('deduplicates rounded shade edges on narrow positive ranges', () => {
    const narrow = shadeOf([100, 100.1]);
    expect(new Set(narrow.edges).size).toBe(narrow.edges.length);
    expect(narrow.edges.every((e) => e > 100)).toBe(true);
  });

  // Catches stepOf treating shade edge thresholds inclusively (>=) rather than strictly (>).
  it('places a value equal to an edge threshold onto the upper step', () => {
    const shade = shadeOf([10, 20, 40, 80]);
    expect(shade.edges.length).toBeGreaterThan(0);
    const edge = shade.edges[0];
    expect(shade.stepOf(edge - 0.001)).toBe(0);
    expect(shade.stepOf(edge)).toBe(1);
  });
});
