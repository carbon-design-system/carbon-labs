/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The layout of the multiples: a function of the chart's size that the marks,
// the labels and the keyboard cursor all read.

import { describe, expect, it } from 'vitest';
import {
  CONE_GRID,
  labelPlace,
  panelAt,
  panelBox,
  panelScale,
  panelShare,
  rowsFor,
} from '../components/geometry';

const W = CONE_GRID.plotWidth;
const H = CONE_GRID.plotHeight;

describe('panelBox', () => {
  it('puts three multiples across on the layout’s step, two rows down', () => {
    const boxes = [0, 1, 2, 3, 4, 5].map((i) => panelBox(i, W, H, 6));
    expect(boxes.map((b) => b.left)).toEqual([0, 110, 220, 0, 110, 220]);
    expect(boxes.map((b) => b.top)).toEqual([14, 14, 14, 102, 102, 102]);
    expect(boxes[0].right - boxes[0].left).toBe(96);
    expect(boxes[0].bottom - boxes[0].top).toBe(44);
    expect(boxes[0].ruleBottom - boxes[0].bottom).toBe(3);
  });

  it('scales with the chart, each axis by its own size', () => {
    const a = panelBox(4, W, H, 6);
    const b = panelBox(4, 2 * W, 1.5 * H, 6);
    expect(b.left).toBeCloseTo(2 * a.left, 6);
    expect(b.right).toBeCloseTo(2 * a.right, 6);
    expect(b.top).toBeCloseTo(1.5 * a.top, 6);
    expect(b.bottom).toBeCloseTo(1.5 * a.bottom, 6);
  });

  it('keeps every multiple inside the chart', () => {
    for (let i = 0; i < 6; i++) {
      const b = panelBox(i, W, H, 6);
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(W);
      expect(b.ruleBottom).toBeLessThanOrEqual(H);
    }
  });

  it('adds a row for a seventh multiple without leaving the chart', () => {
    expect(rowsFor(6)).toBe(2);
    expect(rowsFor(7)).toBe(3);
    const b = panelBox(8, W, H, 9);
    expect(b.ruleBottom).toBeLessThanOrEqual(H);
    expect(panelBox(0, W, H, 9).top).toBeLessThan(panelBox(0, W, H, 6).top);
  });
});

describe('panelAt', () => {
  it('finds the multiple a point is in, the gutters included', () => {
    expect(panelAt(10, 20, W, H, 6)).toBe(0);
    expect(panelAt(105, 20, W, H, 6)).toBe(0);
    expect(panelAt(112, 20, W, H, 6)).toBe(1);
    expect(panelAt(300, 20, W, H, 6)).toBe(2);
    expect(panelAt(10, 100, W, H, 6)).toBe(3);
    expect(panelAt(300, 170, W, H, 6)).toBe(5);
  });

  it('finds none outside the chart or past the last multiple', () => {
    expect(panelAt(-1, 20, W, H, 6)).toBe(-1);
    expect(panelAt(10, -1, W, H, 6)).toBe(-1);
    expect(panelAt(10, 20, W, H, 2)).toBe(0);
    expect(panelAt(300, 20, W, H, 2)).toBe(-1);
    expect(panelAt(10, 120, W, H, 3)).toBe(-1);
  });
});

describe('labelPlace and panelShare', () => {
  it('place the label and the cursor’s layer as shares of the plot', () => {
    const label = labelPlace(0, 6);
    expect(label.left).toBe('0%');
    expect(Number.parseFloat(label.top)).toBeCloseTo((2 / H) * 100, 3);
    const share = panelShare(1, 6);
    expect(Number.parseFloat(share.left)).toBeCloseTo((110 / W) * 100, 3);
    expect(Number.parseFloat(share.width)).toBeCloseTo((96 / W) * 100, 3);
    expect(Number.parseFloat(share.top)).toBeCloseTo((14 / H) * 100, 3);
    expect(Number.parseFloat(share.height)).toBeCloseTo((47 / H) * 100, 3);
  });

  it('agree with the box at any size', () => {
    const w = 592;
    const h = 186;
    const b = panelBox(5, w, h, 6);
    const share = panelShare(5, 6);
    expect(Number.parseFloat(share.left) / 100).toBeCloseTo(b.left / w, 3);
    expect(Number.parseFloat(share.top) / 100).toBeCloseTo(b.top / h, 3);
    expect(
      Number.parseFloat(share.height) / 100 + Number.parseFloat(share.top) / 100
    ).toBeCloseTo(b.ruleBottom / h, 3);
  });
});

describe('panelScale', () => {
  const box = panelBox(0, W, H, 6);
  const scale = panelScale(box, [100, 200], [0, 60]);

  it('maps the window across the box and the domain up it', () => {
    expect(scale.x(100)).toBe(box.left);
    expect(scale.x(200)).toBe(box.right);
    expect(scale.y(0)).toBe(box.bottom);
    expect(scale.y(60)).toBe(box.top);
  });

  it('runs a value past the window outside the box, so it slides out', () => {
    expect(scale.x(50)).toBeLessThan(box.left);
  });

  it('inverts x', () => {
    expect(scale.timeAt(scale.x(137))).toBeCloseTo(137, 6);
  });

  it('holds with a window or a domain of no width', () => {
    const flat = panelScale(box, [5, 5], [3, 3]);
    expect(Number.isFinite(flat.x(5))).toBe(true);
    expect(Number.isFinite(flat.y(3))).toBe(true);
  });
});
