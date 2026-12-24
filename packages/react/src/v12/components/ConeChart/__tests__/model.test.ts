/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The model: what each multiple is built from its props, the line's points
// across data changes, and the range at a time.

import { describe, expect, it } from 'vitest';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import {
  buildModel,
  coneAt,
  defaultDomain,
  describeAt,
  keepLines,
  linePoints,
  newLineMemory,
  summaryOf,
  writeRange,
  writeTime,
  writeValue,
  type ConeMultiple,
  shownKind,
} from '../components/model';

const { sizes, next } = CHART_FIXTURES.cone.cones;
const first = sizes.sm.data;
const later = next.sm.data;

/** A multiple of readings at 0, 10 and 20. */
const one = (extra: Partial<ConeMultiple> = {}): ConeMultiple => ({
  label: 'A',
  points: [
    { x: 0, y: 10 },
    { x: 10, y: 12 },
    { x: 20, y: 14 },
  ],
  cone: { low: 10, high: 30 },
  ...extra,
});

describe('buildModel', () => {
  it('builds one region for each multiple, keyed by its label', () => {
    const m = buildModel(first);
    expect(m.regions).toHaveLength(first.multiples.length);
    expect(m.regions.map((r) => r.key)).toEqual(
      first.multiples.map((r) => r.label)
    );
    expect(m.byKey.get(first.multiples[2].label)).toBe(2);
  });

  it('keeps the fixture’s horizon and middle, and the last reading as the origin', () => {
    const m = buildModel(first);
    const r = m.regions[5];
    const f = first.multiples[5];
    expect(r.horizon).toEqual({
      t: f.cone.at,
      low: f.cone.low,
      mid: f.cone.mid,
      high: f.cone.high,
    });
    expect(r.now).toEqual({
      t: f.points[f.points.length - 1].x,
      v: f.points[f.points.length - 1].y,
    });
    expect(r.kind).toBe(f.kind ?? 'default');
  });

  it('puts the horizon a reading step past the last when it isn’t given, and the middle between', () => {
    const r = buildModel({ multiples: [one()] }).regions[0];
    expect(r.horizon).toEqual({ t: 30, low: 10, mid: 20, high: 30 });
  });

  it('ignores a horizon that isn’t after the last reading', () => {
    const r = buildModel({
      multiples: [one({ cone: { low: 1, high: 2, at: 5 } })],
    }).regions[0];
    expect(r.horizon.t).toBe(30);
  });

  it('opens the range from the last reading at or before `now`', () => {
    const r = buildModel({ multiples: [one()], now: 12 }).regions[0];
    expect(r.measured.map((p) => p.t)).toEqual([0, 10]);
    expect(r.now.t).toBe(10);
  });

  it('draws no multiple with no reading, and skips projected points', () => {
    const m = buildModel({
      multiples: [
        one({ label: 'none', points: [] }),
        one({
          label: 'B',
          points: [
            { x: 0, y: 1 },
            { x: 10, y: 2, basis: 'projected' },
          ],
        }),
      ],
    });
    expect(m.regions.map((r) => r.label)).toEqual(['B']);
    expect(m.regions[0].measured).toHaveLength(1);
  });

  it('gives two multiples of one label two keys', () => {
    const m = buildModel({ multiples: [one(), one()] });
    expect(new Set(m.regions.map((r) => r.key)).size).toBe(2);
  });

  it('orders the readings by time and puts the range’s ends the right way up', () => {
    const r = buildModel({
      multiples: [
        one({
          points: [
            { x: 10, y: 2 },
            { x: 0, y: 1 },
          ],
          cone: { low: 9, high: 3 },
        }),
      ],
    }).regions[0];
    expect(r.measured.map((p) => p.t)).toEqual([0, 10]);
    expect(r.horizon.low).toBe(3);
    expect(r.horizon.high).toBe(9);
  });

  it('takes the domain it is given, or fits one from zero', () => {
    expect(buildModel({ multiples: [one()], domain: [0, 99] }).domain).toEqual([
      0, 99,
    ]);
    const fitted = buildModel(first).domain;
    expect(fitted[0]).toBe(0);
    expect(fitted[1]).toBeGreaterThanOrEqual(
      Math.max(...first.multiples.map((m) => m.cone.high))
    );
  });
});

describe('values that are not numbers', () => {
  const finiteRegion = (
    r: ReturnType<typeof buildModel>['regions'][number]
  ) => {
    const { t, low, mid, high } = r.horizon;
    expect([t, low, mid, high].every(Number.isFinite)).toBe(true);
    expect(
      r.measured.every((p) => Number.isFinite(p.t) && Number.isFinite(p.v))
    ).toBe(true);
  };

  it.each([Number.NaN, Infinity, -Infinity])(
    'leaves a range bound %s out of the shared domain',
    (bad) => {
      const model = buildModel({
        multiples: [
          one({ cone: { low: bad, high: 30 } }),
          one({ label: 'B', cone: { low: 5, high: bad } }),
        ],
      });
      model.regions.forEach(finiteRegion);
      expect(model.domain.every(Number.isFinite)).toBe(true);
      // A bound that is bad takes the other.
      expect(model.regions[0].horizon).toMatchObject({ low: 30, high: 30 });
      expect(model.regions[1].horizon).toMatchObject({ low: 5, high: 5 });
      expect(model.domain).toEqual([0, 30]);
    }
  );

  it('closes the range on the last reading when neither bound is a number', () => {
    const model = buildModel({
      multiples: [one({ cone: { low: Number.NaN, high: Number.NaN } })],
    });
    finiteRegion(model.regions[0]);
    expect(model.regions[0].horizon).toMatchObject({
      low: 14,
      mid: 14,
      high: 14,
    });
    expect(model.domain.every(Number.isFinite)).toBe(true);
  });

  it('leaves a reading whose time is not a number out', () => {
    const model = buildModel({
      multiples: [
        one({
          points: [
            { x: 0, y: 10 },
            { x: Number.NaN, y: 99 },
            { x: 20, y: 14 },
          ],
        }),
      ],
    });
    finiteRegion(model.regions[0]);
    expect(model.regions[0].measured.map((r) => r.t)).toEqual([0, 20]);
    expect(model.regions[0].now).toEqual({ t: 20, v: 14 });
    expect(model.domain.every(Number.isFinite)).toBe(true);
  });

  it('ignores a middle, a horizon time or a domain that is not a number', () => {
    const model = buildModel({
      multiples: [
        one({ cone: { low: 10, high: 30, mid: Number.NaN, at: Number.NaN } }),
      ],
      domain: [Number.NaN, 50],
    });
    finiteRegion(model.regions[0]);
    expect(model.regions[0].horizon).toMatchObject({ t: 30, mid: 20 });
    expect(model.domain).toEqual([0, 30]);
  });

  it('draws a multiple of nothing but bad readings as none, with a usable domain', () => {
    const model = buildModel({
      multiples: [
        one({
          points: [
            { x: 0, y: Number.NaN },
            { x: Number.NaN, y: 1 },
          ],
        }),
      ],
    });
    expect(model.regions).toEqual([]);
    expect(model.domain).toEqual([0, 1]);
  });
});

describe('defaultDomain', () => {
  it('runs from zero to a round number over the highest', () => {
    expect(defaultDomain([3, 47])).toEqual([0, 50]);
    expect(defaultDomain([3, 4])).toEqual([0, 4]);
  });

  it('reaches below zero for a value that does', () => {
    const [low, high] = defaultDomain([-5, 20]);
    expect(low).toBe(-5);
    expect(high).toBeGreaterThanOrEqual(20);
  });

  it('holds for no values', () => {
    expect(defaultDomain([])).toEqual([0, 1]);
  });
});

describe('coneAt', () => {
  const r = buildModel({
    multiples: [one({ cone: { low: 10, high: 50, mid: 30, at: 30 } })],
  }).regions[0];

  it('is the last reading at its own time and the range at the horizon', () => {
    expect(coneAt(r, 20)).toEqual({ low: 14, mid: 14, high: 14 });
    expect(coneAt(r, 30)).toEqual({ low: 10, mid: 30, high: 50 });
  });

  it('opens along straight lines between them', () => {
    const mid = coneAt(r, 25);
    expect(mid.low).toBeCloseTo(12, 6);
    expect(mid.mid).toBeCloseTo(22, 6);
    expect(mid.high).toBeCloseTo(32, 6);
  });

  it('holds at the ends outside them', () => {
    expect(coneAt(r, 100)).toEqual(coneAt(r, 30));
    expect(coneAt(r, -5)).toEqual(coneAt(r, 20));
  });
});

describe('linePoints', () => {
  /** A multiple that has taken `step` readings of a feed, `window` of them in view. */
  const feed = (step: number, window = 6): ConeMultiple =>
    one({
      label: 'F',
      points: Array.from({ length: window }, (_, j) => ({
        x: (j + step) * 10,
        y: 10 + ((j + step) % 7),
      })),
      cone: { low: 1, high: 2, at: (window + step + 2) * 10 },
    });
  const region = (step: number) =>
    buildModel({ multiples: [feed(step)] }).regions[0];

  it('draws the readings, with a spare slot at the last', () => {
    const m = buildModel({ multiples: [one()] });
    const { points, dropped } = linePoints(m.regions[0], newLineMemory());
    expect(points.map((p) => p.t)).toEqual([0, 10, 20, 20]);
    expect(points[3]).toEqual(m.regions[0].now);
    expect(dropped).toBe(0);
  });

  it('keeps a reading that left the window, to the left of it, so it slides out', () => {
    const memory = newLineMemory();
    const a = buildModel(first).regions[0];
    const b = buildModel(later).regions[0];
    const before = linePoints(a, memory).points;
    const after = linePoints(b, memory).points;
    expect(b.measured[0].t).toBeGreaterThan(a.measured[0].t);
    expect(after.some((p) => p.t === a.measured[0].t)).toBe(true);
    expect(after.length).toBeGreaterThanOrEqual(before.length);
  });

  it('holds a new reading at the last point until it grows out of it', () => {
    const memory = newLineMemory();
    const short = buildModel({ multiples: [one()], now: 10 }).regions[0];
    linePoints(short, memory);
    const longer = buildModel({ multiples: [one()] }).regions[0];
    const { points } = linePoints(longer, memory);
    expect(points.at(-1)).toEqual(longer.now);
    expect(points.filter((p) => p.t === 20).length).toBeGreaterThanOrEqual(1);
  });

  it('is the same list, with nothing dropped, for the same region again', () => {
    const memory = newLineMemory();
    linePoints(region(0), memory);
    const next = region(1);
    const a = linePoints(next, memory);
    expect(linePoints(next, memory)).toEqual({ points: a.points, dropped: 0 });
    expect(linePoints(next, memory).points).toBe(a.points);
  });

  it('stays bounded over a feed of many slides', () => {
    const memory = newLineMemory();
    const sizes: number[] = [];
    for (let step = 0; step < 300; step++) {
      sizes.push(linePoints(region(step), memory).points.length);
    }
    // The window's six readings, the one that just left, and the spare slot.
    expect(Math.max(...sizes)).toBeLessThanOrEqual(6 + 2);
    expect(memory.seen.get('F')!.size).toBeLessThanOrEqual(6 + 1);
    expect(memory.last.size).toBe(1);
  });

  it('keeps each reading that stays at its place in the list, dropping from the start only', () => {
    const memory = newLineMemory();
    let last = linePoints(region(0), memory).points;
    for (let step = 1; step < 40; step++) {
      const { points, dropped } = linePoints(region(step), memory);
      const kept = last.slice(dropped);
      // What the drawn line has left lines up with the new list, point by point,
      // up to where the new reading grows out of the spare slot.
      kept.forEach((p, i) => {
        if (i < kept.length - 1) {
          expect(points[i].t, `slide ${step}`).toBe(p.t);
        }
      });
      expect(points.length).toBeGreaterThanOrEqual(kept.length);
      last = points;
    }
  });

  it('drops one reading for each slide once the feed is running', () => {
    const memory = newLineMemory();
    linePoints(region(0), memory);
    linePoints(region(1), memory);
    expect(linePoints(region(2), memory).dropped).toBe(1);
    expect(linePoints(region(3), memory).dropped).toBe(1);
  });

  it('never has fewer points than the drawn line left after the drop', () => {
    const memory = newLineMemory();
    const long = buildModel({ multiples: [one()] }).regions[0];
    const n = linePoints(long, memory).points.length;
    const short = buildModel({ multiples: [one()], now: 10 }).regions[0];
    expect(linePoints(short, memory).points.length).toBeGreaterThanOrEqual(n);
  });

  it('forgets a multiple that is gone', () => {
    const memory = newLineMemory();
    linePoints(region(0), memory);
    keepLines(memory, new Set());
    expect(memory.seen.size + memory.last.size).toBe(0);
  });
});

describe('describeAt and summaryOf', () => {
  const m = buildModel({
    multiples: [one({ label: 'A' }), one({ label: 'B', kind: 'danger' })],
    format: () => ({
      x: { timeZone: 'UTC', hour: 'numeric' },
      locale: 'en-US',
    }),
  });

  it('say a multiple needs attention in words, in its reading and its range', () => {
    expect(describeAt(m, m.regions[1], 20)).toMatch(
      /, Measured, Needs attention$/
    );
    expect(describeAt(m, m.regions[1], 30)).toMatch(
      /, Projected, Needs attention$/
    );
    expect(describeAt(m, m.regions[0], 30)).not.toContain('Needs attention');
  });

  it('use the words they are given', () => {
    const said = buildModel({
      multiples: [one({ kind: 'danger' })],
      words: () => ({
        attention: 'A surveiller',
        measured: 'Mesuré',
        projected: 'Prévu',
      }),
    });
    expect(describeAt(said, said.regions[0], 20)).toMatch(
      /, Mesuré, A surveiller$/
    );
    expect(summaryOf(said)).toContain('Prévu');
  });

  it('summarize what every multiple shows, last reading and range', () => {
    const text = summaryOf(m);
    expect(text).toContain('A, ');
    expect(text.match(/Needs attention/g)).toHaveLength(2);
    expect(text.match(/Projected/g)).toHaveLength(2);
  });
});

describe('shownKind', () => {
  it('draws the data’s kind, and danger alone in a v11 theme', () => {
    for (const kind of ['default', 'success', 'warning', 'danger'] as const) {
      expect(shownKind(kind)).toBe(kind);
      expect(shownKind(kind, true)).toBe(
        kind === 'danger' ? 'danger' : 'default'
      );
    }
  });
});

describe('writing values', () => {
  const m = buildModel({
    ...first,
    format: () => ({
      value: { style: 'percent', maximumFractionDigits: 0 },
      x: { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' },
      locale: 'en-US',
    }),
  });

  it('uses the chart’s format and locale', () => {
    expect(writeValue(m, 0.5)).toBe('50%');
    expect(writeTime(m, first.multiples[0].points[0].x)).toBe('8:00 AM');
    expect(writeRange(m, 0.1, 0.2)).toBe('10% to 20%');
  });
});
