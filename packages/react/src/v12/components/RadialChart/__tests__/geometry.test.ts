/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The rings' geometry and the dotted outline's paths: what they promise on
// every frame of the entrance and at every size.

import { describe, expect, it } from 'vitest';
import {
  RADIAL_GEOMETRY,
  angleOf,
  arcOf,
  endsShown,
  morphLayout,
  shiftLayout,
  layoutOf,
  legendWidth,
  limitLabelAt,
  ringStackAt,
  spanAngle,
  startAngle,
  tickAt,
} from '../components/geometry';
import {
  insetSectorLength,
  insetSectorOutline,
  outlineLength,
  traceOutline,
  type OutlineSegment,
} from '../components/shared/outline';

const BASE = { span: 'full', count: 3, size: 'lg', legend: true } as const;

describe('the layout', () => {
  it('holds every ring inside the plot, at every card size', () => {
    for (const [w, h, size] of [
      [328, 182, 'sm'],
      [405, 186, 'md'],
      [592, 186, 'lg'],
    ] as const) {
      for (const span of ['half', 'full'] as const) {
        for (const legend of [false, true]) {
          const l = layoutOf(w, h, {
            span,
            count: 3,
            size,
            legend,
            inset: size === 'md' ? 26 : 0,
            limitWidth: 54,
          });
          expect(l.cx - l.R).toBeGreaterThanOrEqual(0);
          expect(l.cx + l.R).toBeLessThanOrEqual(w);
          expect(l.cy + (span === 'full' ? l.R : 0)).toBeLessThanOrEqual(h);
          expect(l.cy - l.R).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  it('steps the rings in by thickness and gap, outer first', () => {
    const l = layoutOf(592, 186, BASE);
    expect(l.rings).toHaveLength(3);
    expect(l.rings[0].r1).toBeCloseTo(l.R, 9);
    for (let i = 1; i < 3; i++) {
      expect(l.rings[i - 1].r0 - l.rings[i].r1).toBeCloseTo(l.gap, 9);
    }
    // A hole is left in the middle.
    expect(l.rings[2].r0).toBeGreaterThan(0);
  });

  it('thins a stack with many rings to keep its hole', () => {
    const l = layoutOf(592, 186, { ...BASE, count: 8 });
    const thick = l.rings[0].r1 - l.rings[0].r0;
    expect(thick).toBeGreaterThanOrEqual(2);
    expect(l.rings.at(-1)!.r0).toBeGreaterThanOrEqual(0);
  });

  it('keeps the legend clear of the rings', () => {
    const l = layoutOf(592, 186, BASE);
    expect(l.legendX).toBeGreaterThan(l.cx + l.R);
  });

  it('starts a half ring at 9 o’clock and a full one at 12', () => {
    expect(startAngle('half')).toBe(Math.PI);
    expect(startAngle('full')).toBe((3 * Math.PI) / 2);
    expect(spanAngle('half')).toBe(Math.PI);
    expect(spanAngle('full')).toBe(2 * Math.PI);
  });

  it('takes a half ring’s compact radius', () => {
    const l = layoutOf(328, 100, {
      span: 'half',
      count: 1,
      size: 'sm',
      legend: false,
      compact: true,
    });
    expect(l.R).toBeLessThanOrEqual(RADIAL_GEOMETRY.compactRadius);
  });
});

describe('the limit’s label', () => {
  const FONT = 9;
  const LINE = 11;
  const CHARS = 9;
  const WIDTH = CHARS * RADIAL_GEOMETRY.monoAdvance * FONT;

  /** The label's box where the tick puts it, in the plot's coordinates. */
  const boxOf = (l: ReturnType<typeof layoutOf>, at: number) => {
    const a = l.a0 + at * l.sweep;
    const t = tickAt(l.rings[0], a);
    const { lx, ly } = limitLabelAt(a, t.x2, t.y2, CHARS, FONT, LINE);
    return {
      left: lx - WIDTH / 2,
      right: lx + WIDTH / 2,
      top: ly - LINE / 2,
      bottom: ly + LINE / 2,
    };
  };

  const cases = [
    [330, 186, 'sm', 0],
    [405, 186, 'md', 26],
    [592, 186, 'lg', 0],
  ] as const;

  it.each([0.02, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1])(
    'stays inside the plot with the limit at %s of the range',
    (at) => {
      for (const [w, h, size, inset] of cases) {
        for (const span of ['half', 'full'] as const) {
          for (const legend of [false, true]) {
            const l = layoutOf(w, h, {
              span,
              count: 3,
              size,
              legend,
              inset,
              limitWidth: WIDTH,
              limitAt: at,
              limitFont: FONT,
              limitLine: LINE,
            });
            const box = boxOf(l, at);
            const where = `${span} ${size} legend ${legend}`;
            expect(box.left, where).toBeGreaterThanOrEqual(inset - 1e-6);
            expect(box.right, where).toBeLessThanOrEqual(w + 1e-6);
            expect(box.top, where).toBeGreaterThanOrEqual(-1e-6);
            expect(box.bottom, where).toBeLessThanOrEqual(h + 1e-6);
            expect(l.cx - l.R, where).toBeGreaterThanOrEqual(inset - 1e-6);
            expect(l.cx + l.R, where).toBeLessThanOrEqual(w + 1e-6);
          }
        }
      }
    }
  );

  it.each([0.02, 0.1, 0.25, 0.4, 0.5, 0.6, 0.75, 0.9, 1])(
    'clears the legend with the limit at %s of the range',
    (at) => {
      for (const [w, h, size, inset] of cases) {
        for (const span of ['half', 'full'] as const) {
          const l = layoutOf(w, h, {
            span,
            count: 3,
            size,
            legend: true,
            inset,
            limitWidth: WIDTH,
            limitAt: at,
            limitFont: FONT,
            limitLine: LINE,
          });
          const box = boxOf(l, at);
          const rows =
            3 * RADIAL_GEOMETRY.legendRow + 2 * RADIAL_GEOMETRY.legendRowGap;
          const column = {
            left: l.legendX,
            right: l.legendX + legendWidth(size),
            top: l.legendY - rows / 2,
            bottom: l.legendY + rows / 2,
          };
          const apart =
            box.right <= column.left ||
            box.left >= column.right ||
            box.bottom <= column.top ||
            box.top >= column.bottom;
          expect(apart, `${span} ${size}`).toBe(true);
        }
      }
    }
  );

  it('keeps the rings where they were when the limit sits where it was drawn', () => {
    const base = layoutOf(592, 186, { ...BASE, limitWidth: WIDTH });
    const placed = layoutOf(592, 186, {
      ...BASE,
      limitWidth: WIDTH,
      limitAt: 0.9,
      limitFont: FONT,
      limitLine: LINE,
    });
    expect(placed.R).toBeCloseTo(base.R, 9);
    expect(placed.cx).toBeCloseTo(base.cx, 9);
  });
});

describe('many rings', () => {
  it('draws at most the cap, whatever the count asked for', () => {
    const l = layoutOf(592, 186, { ...BASE, count: 20 });
    expect(l.rings).toHaveLength(RADIAL_GEOMETRY.maxRings);
  });

  it('keeps every ring’s radii positive and its band apart, at the cap, on the smallest ring', () => {
    for (const span of ['half', 'full'] as const) {
      for (const [w, h] of [
        [592, 186],
        [200, 80],
        [120, 60],
      ] as const) {
        const l = layoutOf(w, h, {
          span,
          count: 20,
          size: 'sm',
          legend: false,
        });
        for (let i = 0; i < l.rings.length; i++) {
          const ring = l.rings[i];
          expect(ring.r0, `${span} ring ${i}`).toBeGreaterThan(0);
          expect(ring.r1 - ring.r0).toBeGreaterThanOrEqual(
            RADIAL_GEOMETRY.minThickness - 1e-9
          );
          if (i) {
            expect(l.rings[i - 1].r0 - ring.r1).toBeGreaterThan(0);
          }
        }
      }
    }
  });
});

describe('a value’s angle', () => {
  const l = layoutOf(405, 186, { ...BASE, span: 'half', count: 1 });
  it('runs from the start across the sweep', () => {
    expect(angleOf(0, 100, l)).toBe(l.a0);
    expect(angleOf(100, 100, l)).toBeCloseTo(l.a0 + l.sweep, 12);
    expect(angleOf(50, 100, l)).toBeCloseTo(l.a0 + l.sweep / 2, 12);
  });
  it('stays on the arc for a value past either end', () => {
    expect(angleOf(-5, 100, l)).toBe(l.a0);
    expect(angleOf(140, 100, l)).toBeCloseTo(l.a0 + l.sweep, 12);
    expect(angleOf(10, 0, l)).toBe(l.a0);
  });
});

describe('the entrance’s ring stack', () => {
  const rest = layoutOf(592, 186, BASE);

  it('is the rest at full scale and thickness', () => {
    expect(ringStackAt(rest.rings, rest.gap, 1, 1)).toEqual(rest.rings);
  });

  it('holds the resting gap on every frame', () => {
    for (const k of [0, 0.1, 0.4, 0.75, 1]) {
      const s = ringStackAt(rest.rings, rest.gap, 0.32 + 0.68 * k, k);
      for (let i = 1; i < s.length; i++) {
        expect(s[i - 1].r0 - s[i].r1).toBeCloseTo(rest.gap, 9);
      }
    }
  });

  it('only moves edges out, and never past the rest', () => {
    let last = ringStackAt(rest.rings, rest.gap, 0.32, 0);
    for (let k = 0.05; k <= 1.0001; k += 0.05) {
      const s = ringStackAt(rest.rings, rest.gap, 0.32 + 0.68 * k, k);
      s.forEach((ring, i) => {
        expect(ring.r0).toBeGreaterThanOrEqual(last[i].r0 - 1e-9);
        expect(ring.r1).toBeGreaterThanOrEqual(last[i].r1 - 1e-9);
        expect(ring.r0).toBeLessThanOrEqual(rest.rings[i].r0 + 1e-9);
        expect(ring.r1).toBeLessThanOrEqual(rest.rings[i].r1 + 1e-9);
      });
      last = s;
    }
  });
});

describe('the limit’s tick and label', () => {
  const ring = { cx: 100, cy: 100, r0: 60, r1: 80 };

  it('crosses the ring, past both edges', () => {
    const t = tickAt(ring, 0);
    expect(t.x1).toBeCloseTo(100 + 60 - RADIAL_GEOMETRY.tickOverhang, 9);
    expect(t.x2).toBeCloseTo(100 + 80 + RADIAL_GEOMETRY.tickOverhang, 9);
    expect(t.y1).toBeCloseTo(100, 9);
  });

  it('keeps its gap from the tick’s end at every angle', () => {
    for (let a = -Math.PI; a <= Math.PI; a += 0.3) {
      const t = tickAt(ring, a);
      const { lx, ly } = limitLabelAt(a, t.x2, t.y2, 9, 10, 14);
      // The label's center lies beyond the tick's end along its direction.
      const along = (lx - t.x2) * Math.cos(a) + (ly - t.y2) * Math.sin(a);
      expect(along).toBeGreaterThanOrEqual(RADIAL_GEOMETRY.capLabelGap - 1e-9);
    }
  });
});

describe('the inset sector outline', () => {
  const sector = (a1: number, inset = 1) =>
    insetSectorOutline(0, 0, 40, 60, 0, a1, inset);

  it('is four segments: the outer arc, a cut, the inner arc and a cut', () => {
    expect(sector(1).map((s) => s.kind)).toEqual([
      'arc',
      'line',
      'arc',
      'line',
    ]);
  });

  it('lies inside the sector by the inset', () => {
    const [outer, , inner] = sector(1, 2) as [
      Extract<OutlineSegment, { kind: 'arc' }>,
      OutlineSegment,
      Extract<OutlineSegment, { kind: 'arc' }>,
    ];
    expect(outer.r).toBeCloseTo(58, 9);
    expect(inner.r).toBeCloseTo(42, 9);
  });

  it('is shorter than the sector’s own edge', () => {
    const full = 2 * (20 + 1 * 40 + 1 * 60) * 0 + (40 + 60) * 1 + 2 * 20;
    expect(outlineLength(sector(1))).toBeLessThan(full);
  });

  it('closes on the cuts’ meeting point for a sweep too narrow for the inner arc', () => {
    const narrow = insetSectorOutline(0, 0, 40, 60, 0, 0.08, 2);
    expect(narrow.map((s) => s.kind)).toEqual(['arc', 'line', 'line']);
  });

  it('has no outline where a dot does not fit', () => {
    expect(insetSectorOutline(0, 0, 40, 60, 0, 0.001, 2)).toEqual([]);
    expect(insetSectorOutline(0, 0, 40, 43, 0, 1, 2)).toEqual([]);
    expect(insetSectorOutline(0, 0, 40, 60, 0, 0, 1)).toEqual([]);
  });

  it('traces one closed subpath', () => {
    const calls: string[] = [];
    traceOutline(
      {
        moveTo: () => calls.push('move'),
        lineTo: () => calls.push('line'),
        arc: () => calls.push('arc'),
        closePath: () => calls.push('close'),
      },
      sector(1)
    );
    expect(calls).toEqual(['move', 'arc', 'line', 'arc', 'line', 'close']);
  });

  it('measures the length of a sector’s shape', () => {
    const shape = {
      cx: 5,
      cy: 5,
      r0: 40,
      r: 60,
      startAngle: 0,
      endAngle: 1,
      inset: 1,
    };
    expect(insetSectorLength(shape)).toBeCloseTo(outlineLength(sector(1)), 9);
  });
});

describe('a card changing size', () => {
  const half = layoutOf(405, 100, {
    span: 'half',
    count: 3,
    size: 'md',
    legend: true,
    compact: true,
    inset: 26,
  });
  const full = layoutOf(592, 186, BASE);

  it('is the start at 0 and the end at 1', () => {
    expect(morphLayout(half, full, 0)).toMatchObject({
      cx: half.cx,
      R: half.R,
      a0: half.a0,
      sweep: half.sweep,
    });
    expect(morphLayout(half, full, 1)).toBe(full);
  });

  it('holds the gap between rings on every frame', () => {
    for (const e of [0, 0.2, 0.5, 0.8, 1]) {
      const m = morphLayout(half, full, e);
      for (let i = 1; i < m.rings.length; i++) {
        expect(m.rings[i - 1].r0 - m.rings[i].r1).toBeCloseTo(m.gap, 9);
      }
    }
  });

  it('turns the start a quarter turn the short way, as the span opens', () => {
    const m = morphLayout(half, full, 0.5);
    expect(m.a0).toBeGreaterThan(half.a0);
    expect(m.a0).toBeLessThan(full.a0);
    expect(m.sweep).toBeGreaterThan(Math.PI);
    expect(m.sweep).toBeLessThan(2 * Math.PI);
  });

  it('opens each ring’s arc on its own progress', () => {
    const m = morphLayout(half, full, 0.5, [1, 0.5, 0]);
    expect(arcOf(m, 0).sweep).toBeCloseTo(full.sweep, 9);
    expect(arcOf(m, 2).sweep).toBeCloseTo(half.sweep, 9);
    // A layout with no arcs of its own is its own arc.
    expect(arcOf(full, 1)).toBe(full);
  });

  it('fades the end labels out over the first quarter of the opening', () => {
    expect(endsShown(Math.PI)).toBe(1);
    expect(endsShown(Math.PI * 1.25)).toBeCloseTo(0, 9);
    expect(endsShown(2 * Math.PI)).toBe(0);
  });

  it('moves a layout between boxes', () => {
    const moved = shiftLayout(full, 10, -5);
    expect(moved.cx).toBe(full.cx + 10);
    expect(moved.rings[1].cy).toBe(full.rings[1].cy - 5);
    expect(moved.rings[1].r1).toBe(full.rings[1].r1);
  });
});
