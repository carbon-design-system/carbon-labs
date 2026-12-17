/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Every icon at the pictogram weight (engine/thin), at rest and mid-change:
 * the thinned drawing never puts ink where the icon has none, and its path
 * data is sound (numbers only, closed loops).
 */
import { describe, expect, it } from 'vitest';
import { pathRings, shapeRings, thinShapes } from '../src/engine/thin';
import type { Shapes } from '../src/engine/shapes';

const E = (2 - 0.72) / 2;
const mods = import.meta.glob('../src/icons/**/*.ts', { eager: true });

type Spec = {
  kind: string;
  name: string;
  geo: (f: Record<string, unknown>, size?: number) => Shapes;
  states?: string[];
  rest?: (s: string) => Record<string, unknown>;
};
const specs: Spec[] = [];
for (const m of Object.values(mods)) {
  for (const v of Object.values(m as Record<string, unknown>)) {
    const s = v as Spec;
    if (
      s &&
      typeof s === 'object' &&
      typeof s.geo === 'function' &&
      ['hover', 'toggle', 'state'].includes(s.kind) &&
      !specs.includes(s)
    ) {
      specs.push(s);
    }
  }
}

function frames(s: Spec): Shapes[] {
  if (s.kind === 'hover') {
    return [s.geo({ h: 0 }, 32), s.geo({ h: 0.5 }, 32)];
  }
  if (s.kind === 'toggle') {
    return [0, 0.5, 1].map((p) => s.geo({ h: 0, p, e: 0 }, 32));
  }
  return (s.states ?? []).map((st) => s.geo({ ...s.rest!(st), h: 0 }, 32));
}

type Ink = { rings: [number, number][][]; evenodd: boolean };
function has(g: Ink, x: number, y: number): boolean {
  let w = 0;
  for (const r of g.rings) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [ax, ay] = r[j];
      const [cx, cy] = r[i];
      const side = (cx - ax) * (y - ay) - (x - ax) * (cy - ay);
      if (ay <= y) {
        if (cy > y && side > 0) {
          w++;
        }
      } else if (cy <= y && side < 0) {
        w--;
      }
    }
  }
  return g.evenodd ? (w & 1) === 1 : w !== 0;
}

/**
 * Points (on a half-unit grid) inked thinned but not in the icon, nor within
 * 0.08 of its ink (a line end kept where it was, and parts welded where they
 * meet, may graze a point on the icon's own edge).
 */
function addedInk(before: Shapes, after: Shapes): number {
  // The icon's ink: every filled shape (its transform applied); the thinned: the shapes that fill fully.
  const orig: Ink[] = [];
  const thin: Ink[] = [];
  for (const [k, s] of Object.entries(before)) {
    if (s.fill === 'none' || Number(s.opacity ?? 1) === 0) {
      continue;
    }
    const rings = shapeRings(s);
    if (rings) {
      orig.push({ rings, evenodd: s.fillRule === 'evenodd' });
      thin.push({
        rings: pathRings(String(after[k].d ?? '')),
        evenodd: after[k].fillRule !== 'nonzero',
      });
    }
  }
  let n = 0;
  for (let x = 0.25; x < 32; x += 0.5) {
    for (let y = 0.25; y < 32; y += 0.5) {
      const inIcon = (px: number, py: number) =>
        orig.some((g) => has(g, px, py));
      if (thin.some((g) => has(g, x, y)) && !inIcon(x, y)) {
        let near = false;
        for (let k = 0; k < 8 && !near; k++) {
          const a = (k * Math.PI) / 4;
          near = inIcon(x + 0.08 * Math.cos(a), y + 0.08 * Math.sin(a));
        }
        n += near ? 0 : 1;
      }
    }
  }
  return n;
}

describe('every icon at the pictogram weight', () => {
  it(`finds the icons (${specs.length})`, () => {
    expect(specs.length).toBeGreaterThan(500);
  });

  it('never adds ink, and writes sound path data', () => {
    const bad: string[] = [];
    for (const s of specs) {
      frames(s).forEach((shapes, i) => {
        const out = thinShapes(shapes, E);
        for (const [k, a] of Object.entries(out)) {
          const d = String(a.d ?? '');
          if (
            /NaN|Infinity/.test(d) ||
            (d && !d.endsWith('Z') && a.fill !== 'none')
          ) {
            bad.push(`${s.name}#${i} ${k}: path data`);
          }
        }
        const added = addedInk(shapes, out);
        if (added > 0) {
          bad.push(`${s.name}#${i}: ${added} points of added ink`);
        }
      });
    }
    expect(bad).toEqual([]);
  }, 300_000);
});
