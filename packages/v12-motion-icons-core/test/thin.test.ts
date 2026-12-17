/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * thinShapes (engine/thin.ts): every line gives up the same weight about its
 * centerline. Measured by area (sampled) and by where edges land.
 */
import { describe, expect, it } from 'vitest';
import { pathRings, thinShapes } from '../src/engine/thin';
import { ringPath } from '../src/geometry';

const E = 0.64;

/** Even-odd inside test over path data. */
const parsed = new Map<string, [number, number][][]>();
function inside(d: string, x: number, y: number): boolean {
  // Nonzero: thinned loops run with their ink on the left, and thin lines drawn over one another add up.
  let w = 0;
  let rings = parsed.get(d);
  if (!rings) {
    parsed.set(d, (rings = pathRings(d)));
  }
  for (const r of rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j];
      const [bx, by] = r[i];
      const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
      if (ay <= y) {
        if (by > y && side > 0) {
          w++;
        }
      } else if (by <= y && side < 0) {
        w--;
      }
    }
  }
  return w !== 0;
}

/** Area under even-odd: each loop's area, signed by how many others hold it. */
function area(d: string): number {
  const rings = pathRings(d);
  let sum = 0;
  rings.forEach((r, i) => {
    let a = 0;
    for (let k = 0, j = r.length - 1; k < r.length; j = k++) {
      a += (r[j][0] - r[k][0]) * (r[j][1] + r[k][1]);
    }
    const [x, y] = r[0];
    const depth = rings.filter((o, j) => j !== i && inRing(o, x, y)).length;
    sum += (depth % 2 ? -1 : 1) * Math.abs(a / 2);
  });
  return sum;
}

function inRing(r: [number, number][], x: number, y: number): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j];
    const [bx, by] = r[i];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) {
      c = !c;
    }
  }
  return c;
}

const rect = (x: number, y: number, w: number, h: number) =>
  `M${x} ${y}H${x + w}V${y + h}H${x}Z`;

describe('thinShapes', () => {
  it('thins a stroke by 2e', () => {
    const out = thinShapes(
      {
        a: {
          d: 'M4 4L28 4',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2,
        },
      },
      E
    );
    expect(out.a.strokeWidth).toBeCloseTo(0.72, 9);
    expect(out.a.d).toBe('M4 4L28 4');
  });

  it('thins a bar about its centerline (2 tall becomes 0.72), its square ends kept', () => {
    const d = String(thinShapes({ a: { d: rect(4, 15, 24, 2) } }, E).a.d);
    expect(area(d)).toBeCloseTo(24 * 0.72, 3);
    expect(inside(d, 4.02, 16)).toBe(true);
    expect(inside(d, 27.98, 16)).toBe(true);
    expect(inside(d, 16, 16)).toBe(true);
    expect(inside(d, 16, 15.5)).toBe(false);
    expect(inside(d, 16, 15.7)).toBe(true);
  });

  it('keeps a ring on its radius: 2 wide becomes 0.72', () => {
    const d = String(
      thinShapes({ a: { d: ringPath([16, 16], 8, 2), fillRule: 'evenodd' } }, E)
        .a.d
    );
    const want = Math.PI * (8.36 ** 2 - 7.64 ** 2);
    expect(area(d)).toBeCloseTo(want, 0);
    expect(inside(d, 24, 16)).toBe(true);
    expect(inside(d, 24.5, 16)).toBe(false);
    expect(inside(d, 23.5, 16)).toBe(false);
  });

  it('keeps corners sharp, inside (as a miter join) and outside', () => {
    // An L: a 2-wide vertical bar and a 2-wide horizontal bar in one outline.
    const d = String(thinShapes({ a: { d: 'M4 4H6V26H28V28H4Z' } }, E).a.d);
    // The inside corner (6, 26) moves in to (5.36, 26.64), sharp.
    expect(inside(d, 5.34, 26.66)).toBe(true);
    expect(inside(d, 5.38, 26.62)).toBe(false);
    // The outside corner (4, 28) moves in to (4.64, 27.36), sharp.
    expect(inside(d, 4.66, 27.34)).toBe(true);
    expect(inside(d, 4.62, 27.34)).toBe(false);
    // Its two free ends keep their place: each arm runs 23.36 to the far side of the corner.
    expect(area(d)).toBeCloseTo(0.72 * (23.36 + 23.36 - 0.72), 3);
  });

  it('keeps the weight even round a corner rounded outside (as Carbon rounds its frames)', () => {
    // An L 2 wide whose outside corner is rounded (radius 2) about the inside corner (6, 26).
    const d = String(
      thinShapes({ a: { d: 'M4 4H6V26H28V28H6A2 2 0 0 1 4 26Z' } }, E).a.d
    );
    // Across the corner, on its bisector: ink from 1.36 to 0.64 off the inside corner, 0.72 as everywhere.
    const along = (t: number) =>
      inside(d, 6 - t / Math.SQRT2, 26 + t / Math.SQRT2);
    expect(along(0.7)).toBe(true);
    expect(along(1.3)).toBe(true);
    expect(along(0.58)).toBe(false);
    expect(along(1.42)).toBe(false);
  });

  it('keeps the inside corners of a T sharp', () => {
    const d = String(
      thinShapes({ a: { d: rect(4, 4, 24, 2) + rect(15, 6, 2, 20) } }, E).a.d
    );
    // Where the stem meets the bar: the corner at (15.64, 5.36), not rounded off (a round corner would
    // fill the point just outside it).
    expect(inside(d, 15.66, 5.4)).toBe(true);
    expect(inside(d, 15.6, 5.34)).toBe(true);
    expect(inside(d, 15.6, 5.4)).toBe(false);
  });

  it('rounds a corner sharper than the miter limit', () => {
    // A thin wedge: its tip turns past the limit, so the inside of a hairpin rounds.
    const d = String(
      thinShapes({ a: { d: 'M4 4L28 4L28 6L8 6L28 8L28 10L4 10Z' } }, E).a.d
    );
    // The inside of the hairpin rounds about its corner (8, 6): no ink within 0.64 of it, ink past that.
    expect(inside(d, 7.6, 6)).toBe(false);
    expect(inside(d, 7.2, 6)).toBe(true);
  });

  it('erodes parts that abut as one: no seam where they meet', () => {
    const out = thinShapes(
      { a: { d: rect(4, 15, 12, 2) }, b: { d: rect(16, 15, 12, 2) } },
      E
    );
    const [a, b] = [String(out.a.d), String(out.b.d)];
    // Across the join, the line runs on.
    expect(inside(a, 15.9, 16)).toBe(true);
    expect(inside(b, 16.1, 16)).toBe(true);
    expect(area(a) + area(b)).toBeCloseTo(24 * 0.72, 3);
  });

  it('thins overlapping subpaths of one path line by line, drawn together', () => {
    const d = String(
      thinShapes({ a: { d: rect(4, 15, 14, 2) + rect(14, 15, 14, 2) } }, E).a.d
    );
    for (const x of [4.1, 10, 14, 16, 18, 27.9]) {
      expect(inside(d, x, 16), `x ${x}`).toBe(true);
    }
    expect(inside(d, 16, 15.5)).toBe(false);
    expect(inside(d, 16, 16.5)).toBe(false);
  });

  it('thins a dot all round (its sides are as short as its ends)', () => {
    const d = String(thinShapes({ a: { d: rect(15, 15, 2, 2) } }, E).a.d);
    expect(area(d)).toBeCloseTo(0.72 * 0.72, 3);
  });

  it('keeps a line end that meets another part where it is (no gap, no spur)', () => {
    const out = thinShapes(
      { a: { d: rect(4, 15, 12, 2) }, b: { d: rect(16, 4, 2, 24) } },
      E
    );
    const [a, b] = [String(out.a.d), String(out.b.d)];
    // a's end runs into b: thinned, the line runs on into b's line, and no further.
    for (const x of [15.9, 16.1, 16.5, 17]) {
      expect(inside(a, x, 16) || inside(b, x, 16), `x ${x}`).toBe(true);
    }
    expect(inside(a, 17.5, 16) || inside(b, 17.5, 16)).toBe(false);
  });

  it('drops what is thinner than 2e', () => {
    expect(thinShapes({ a: { d: rect(4, 4, 24, 1) } }, E).a.d).toBe('');
  });

  it('reads circles, rects and transforms', () => {
    const out = thinShapes(
      {
        c: { tag: 'circle', cx: 16, cy: 16, r: 4 },
        r: {
          tag: 'rect',
          x: 0,
          y: 0,
          width: 4,
          height: 4,
          transform: 'translate(2 2)',
        },
      },
      E
    );
    expect(out.c.tag).toBeUndefined();
    expect(area(String(out.c.d))).toBeCloseTo(Math.PI * 3.36 ** 2, 0);
    expect(out.r.transform).toBeUndefined();
    expect(inside(String(out.r.d), 2.7, 2.7)).toBe(true);
    expect(inside(String(out.r.d), 2.6, 2.7)).toBe(false);
  });

  it('thickens with a negative e, corners still sharp', () => {
    const d = String(thinShapes({ a: { d: rect(4, 15, 24, 2) } }, -0.5).a.d);
    expect(area(d)).toBeCloseTo(25 * 3, 3);
  });
});
