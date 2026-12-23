/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The geometry and the entrance's clock for one series (the series' own
// order, stagger and projected dots are in entrance.test.ts).

import { describe, expect, it } from 'vitest';
import {
  entrancePlan,
  liftAt,
  ruleDraw,
  seriesEntrance,
} from '../components/entrance';
import {
  cutX,
  densify,
  edgeEase,
  invertEase,
  washStops,
  yAt,
  type Px,
} from '../components/geometry';

describe('the geometry', () => {
  const line: Px[] = [
    [0, 10],
    [10, 20],
    [20, 0],
  ];

  it('reads y between vertices and cuts a span', () => {
    expect(yAt(line, 5)).toBe(15);
    expect(cutX(line, 5, 15)).toEqual([
      [5, 15],
      [10, 20],
      [15, 10],
    ]);
    expect(cutX(line, 30, 40)).toEqual([]);
  });

  it('adds vertices under a span, the line unchanged', () => {
    const dense = densify(line, 0, 20, 3);
    expect(dense.length).toBeGreaterThan(6);
    for (const [x, y] of dense) {
      expect(y).toBeCloseTo(yAt(line, x)!, 6);
    }
  });

  it('eases the soft edge flat at both ends', () => {
    expect(edgeEase(0)).toBe(0);
    expect(edgeEase(1)).toBe(1);
    expect(edgeEase(0.5)).toBe(0.5);
    expect(edgeEase(0.05)).toBeLessThan(0.05);
  });

  it('inverts an eased curve', () => {
    const ease = (k: number) => k * k;
    expect(invertEase(ease, 0.25)).toBeCloseTo(0.5, 2);
  });

  it('fades a wash from the line to a floor, held at full', () => {
    expect(washStops(0.1, { top: 2, bottom: 0.5 })).toEqual([
      { offset: 0, alpha: 0.2 },
      { offset: 1, alpha: 0.05 },
    ]);
    const held = washStops(0.8, { top: 2, bottom: 0.25 });
    expect(held).toHaveLength(3);
    expect(held[0].alpha).toBe(1);
  });
});

describe('the entrance', () => {
  const plan = entrancePlan(2);
  const box = { x: 30, y: 20, w: 300, h: 160 };

  it('runs each front from the left edge, a stagger apart', () => {
    expect(seriesEntrance(plan, box, 0, 0).front).toBe(box.x);
    expect(seriesEntrance(plan, box, plan.staggerMs, 1).front).toBe(box.x);
    const mid = seriesEntrance(plan, box, plan.travelMs / 2, 0).front;
    expect(mid).toBeGreaterThan(box.x);
    expect(mid).toBeLessThan(box.x + box.w + plan.softPx);
    expect(seriesEntrance(plan, box, plan.travelMs, 0).front).toBe(Infinity);
    expect(seriesEntrance(plan, box, Infinity, 0).front).toBe(Infinity);
  });

  it('starts each point below its place and lands it as the clock ends', () => {
    const start = seriesEntrance(plan, box, 0, 0);
    expect(liftAt(plan, box, start, box.x + box.w)).toBe(plan.risePx);
    const end = seriesEntrance(plan, box, plan.frontMs, 0);
    expect(liftAt(plan, box, end, box.x + box.w)).toBe(0);
  });

  it('draws the rule as the first front crosses now', () => {
    const xNow = box.x + box.w * 0.6;
    expect(ruleDraw(plan, box, 0, xNow)).toBe(0);
    expect(ruleDraw(plan, box, plan.frontMs + plan.ruleMs, xNow)).toBe(1);
    expect(ruleDraw(plan, box, Infinity, xNow)).toBe(1);
  });
});
