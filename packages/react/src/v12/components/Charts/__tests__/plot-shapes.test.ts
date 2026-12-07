/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The shapes a fill paints, read off a chart's elements.

import { describe, expect, it } from 'vitest';
import {
  elementShape,
  seriesShapes,
  withRevealFront,
} from '../components/plot/shapes';
import type { PlotChart } from '../components/plot/runtime';

const rect = (shape: object, extra: object = {}) => ({
  type: 'rect',
  shape,
  getComputedTransform: () => null,
  ...extra,
});

describe('elementShape', () => {
  it('reads a rect through its transform, with its corner radii', () => {
    const el = rect(
      { x: -10, y: 0, width: 20, height: 40, r: [2, 4] },
      { getComputedTransform: () => [2, 0, 0, 2, 100, 50] }
    );
    expect(elementShape(el)).toMatchObject({
      kind: 'rect',
      x0: 80,
      x1: 120,
      y0: 50,
      y1: 130,
      radius: [4, 8, 4, 8],
    });
  });

  it('shrinks by an inset, and drops what is left empty', () => {
    const el = rect({ x: 0, y: 0, width: 20, height: 4 });
    expect(elementShape(el, { inset: 1 })).toMatchObject({
      x0: 1,
      x1: 19,
      y0: 1,
      y1: 3,
    });
    expect(elementShape(el, { inset: 2 })).toBeNull();
  });

  it('reads a circle and a sector of either winding', () => {
    expect(
      elementShape({ type: 'circle', shape: { cx: 5, cy: 6, r: 4 } })
    ).toMatchObject({ kind: 'circle', cx: 5, cy: 6, r: 4 });
    const sector = (clockwise: boolean) =>
      elementShape({
        type: 'sector',
        shape: {
          cx: 0,
          cy: 0,
          r0: 10,
          r: 20,
          startAngle: clockwise ? 0 : Math.PI / 2,
          endAngle: clockwise ? Math.PI / 2 : 0,
          clockwise,
        },
      });
    for (const s of [sector(true), sector(false)]) {
      expect(s).toMatchObject({ kind: 'sector', r0: 10, r1: 20, a0: 0 });
      expect((s as { a1: number }).a1).toBeCloseTo(Math.PI / 2, 9);
    }
  });

  it('takes a group’s element named fill, else its first shape', () => {
    const solid = rect({ x: 0, y: 0, width: 1, height: 1 });
    const fill = rect({ x: 0, y: 0, width: 9, height: 9 }, { name: 'fill' });
    const group = (children: object[]) => ({
      isGroup: true,
      traverse(cb: (el: object) => void) {
        cb(this);
        children.forEach(cb);
      },
    });
    expect(elementShape(group([solid, fill]))).toMatchObject({ x1: 9 });
    expect(elementShape(group([solid]))).toMatchObject({ x1: 1 });
    expect(elementShape(group([{ ...fill, invisible: true }]))).toBeNull();
  });
});

describe('seriesShapes', () => {
  const chart = (ids: string[]) =>
    ({
      isDisposed: () => false,
      getModel: () => ({
        getSeries: () => [
          {
            id: 'bars',
            getData: () => ({
              count: () => ids.length,
              getId: (i: number) => ids[i],
              getItemGraphicEl: (i: number) =>
                rect({ x: i * 10, y: 0, width: 8, height: 8 }),
            }),
          },
        ],
      }),
    }) as unknown as PlotChart;

  it('reads a series by id, item by item, with each item’s reveal', () => {
    const shapes = seriesShapes(chart(['a', 'b', 'c']), 'bars', {
      filter: (_i, key) => key !== 'b',
      reveal: (i) => i / 2,
    });
    expect(shapes.map((s) => [(s as { x0: number }).x0, s.reveal])).toEqual([
      [0, 0],
      [20, 1],
    ]);
  });

  it('gives nothing for a series that is not there', () => {
    expect(seriesShapes(chart(['a']), 'other')).toEqual([]);
  });
});

describe('withRevealFront', () => {
  it('adds a front, wider with the spread, and keeps one already there', () => {
    const own = { from: 'left' as const, soft: 0.1 };
    const out = withRevealFront(
      [
        { kind: 'rect', x0: 0, y0: 0, x1: 1, y1: 1 },
        { kind: 'rect', x0: 0, y0: 0, x1: 1, y1: 1, revealFront: own },
      ],
      'bottom',
      2
    );
    expect(out[0].revealFront).toEqual({ from: 'bottom', soft: 0.6 });
    expect(out[1].revealFront).toBe(own);
  });
});
