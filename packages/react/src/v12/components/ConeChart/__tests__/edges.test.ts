/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The cone's dotted edges and the band's inset: whole dots, even gaps, and
// an edge with the same number of points however the cone is shaped.

import type { FillOutline } from '@carbon-labs/react-charts/plot';
import { describe, expect, it } from 'vitest';
import { flatLength, insetBand, openPathDash } from '../components/edges';

const dots: FillOutline = {
  stroke: 'x',
  lineWidth: 2,
  lineDash: [0, 3],
  lineCap: 'round',
};

/**
 * Where a finite dash's dots fall along a run: the arc lengths its zero
 * length dashes sit at, from the offset.
 *
 * @param run The dash and its offset.
 * @returns The positions.
 */
function positions(run: { dash: number[]; offset: number }): number[] {
  const total = run.dash.reduce((s, v) => s + v, 0);
  const out: number[] = [];
  let at = 0;
  for (let i = 0; i < run.dash.length; i += 2) {
    // The pattern starts `offset` in: a dash at `at` lies at `at - offset`,
    // and again a period of the whole pattern later.
    const a = at - run.offset;
    out.push(a < 0 ? a + total : a);
    at += run.dash[i] + run.dash[i + 1];
  }
  return out.sort((x, y) => x - y);
}

describe('openPathDash', () => {
  const run = [0, 0, 100, 0];

  it('lays a whole number of periods between a dot a radius in from each end', () => {
    const d = openPathDash(run, dots)!;
    const at = positions(d);
    expect(at[0]).toBeCloseTo(1, 4);
    expect(at.at(-1)).toBeCloseTo(99, 4);
    const gaps = at.slice(1).map((v, i) => v - at[i]);
    for (const gap of gaps) {
      expect(gap).toBeCloseTo(gaps[0], 4);
    }
    // At the outline's own period, give or take the stretch to fit.
    expect(gaps[0]).toBeGreaterThan(2.9);
    expect(gaps[0]).toBeLessThan(3.2);
  });

  it('stays the same on a sloped run of the same length', () => {
    const a = openPathDash(run, dots)!;
    const b = openPathDash([0, 0, 60, 80], dots)!;
    expect(b.dash).toEqual(a.dash);
    expect(b.offset).toBeCloseTo(a.offset, 6);
    expect(flatLength([0, 0, 60, 80])).toBeCloseTo(100, 6);
  });

  it('follows a bent run by its length', () => {
    expect(flatLength([0, 0, 30, 0, 30, 40])).toBe(70);
  });

  it('puts one dot in the middle of a run too short for two', () => {
    const at = positions(openPathDash([0, 0, 3, 0], dots)!);
    expect(at).toHaveLength(1);
    expect(at[0]).toBeCloseTo(1.5, 4);
  });

  it('draws no dot on a run shorter than one', () => {
    const d = openPathDash([0, 0, 1, 0], dots)!;
    expect(positions(d).every((v) => v < 0 || v > 1)).toBe(true);
  });

  it('is null for an outline that isn’t round dots', () => {
    expect(openPathDash(run, { ...dots, lineCap: 'butt' })).toBeNull();
    expect(openPathDash(run, { ...dots, lineDash: [4, 2] })).toBeNull();
    expect(openPathDash(run, { ...dots, lineDash: null })).toBeNull();
  });
});

describe('insetBand', () => {
  const upper = [0, 50, 100, 20];
  const lower = [0, 50, 100, 80];

  it('moves the edges into the band, ending on its own right end', () => {
    const band = insetBand(upper, lower, 1)!;
    expect(band.upper.at(-2)).toBeCloseTo(100, 6);
    expect(band.lower.at(-2)).toBeCloseTo(100, 6);
    // At the end the upper edge is under the cone's, the lower over it.
    expect(band.upper.at(-1)!).toBeGreaterThan(20);
    expect(band.lower.at(-1)!).toBeLessThan(80);
  });

  it('reaches back to the apex, the two edges leaving it together without crossing', () => {
    const band = insetBand(upper, lower, 1)!;
    expect(band.upper[0]).toBeCloseTo(0, 6);
    expect(band.lower[0]).toBeCloseTo(0, 6);
    for (let i = 0; i < band.upper.length; i += 2) {
      const x = band.upper[i];
      // The upper edge stays above the lower at every x the two share.
      const j = band.lower.findIndex((v, k) => k % 2 === 0 && v >= x);
      if (j >= 0) {
        expect(band.upper[i + 1]).toBeLessThanOrEqual(band.lower[j + 1] + 1e-6);
      }
    }
  });

  it('has the same number of points for a cone of any angle', () => {
    const counts = [
      insetBand([0, 50, 100, 30], [0, 50, 100, 70], 1)!,
      insetBand([0, 50, 100, 5], [0, 50, 100, 95], 1)!,
      insetBand([0, 50, 100, 45], [0, 50, 100, 120], 1)!,
    ].map((b) => [b.upper.length, b.lower.length]);
    expect(new Set(counts.map(String)).size).toBe(1);
  });

  it('is nothing for a band nowhere wider than a dot', () => {
    expect(insetBand([0, 50, 100, 49], [0, 50, 100, 51], 2)).toBeNull();
    expect(insetBand([0, 50, 0, 50], [0, 50, 0, 50], 1)).toBeNull();
  });

  it('gives the edges as they are with no inset', () => {
    expect(insetBand(upper, lower, 0)).toEqual({ upper, lower });
  });

  it('is nothing for a run of fewer than two points', () => {
    expect(insetBand([0, 0], lower, 1)).toBeNull();
  });
});
