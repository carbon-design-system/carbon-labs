/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The plot's marks and option: what the entrance and a data change move, and
// the series the option holds.

import { describe, expect, it } from 'vitest';
import { RADIAL_GEOMETRY } from '../components/geometry';
import {
  cleanRadial,
  describeRadial,
  escapeMarkup,
  limitWidth,
  radialMarks,
  ringKeys,
  rgbOf,
} from '../components/radial-plot';

const RINGS = [
  { label: 'Compute', value: 72, projected: 84, max: 100 },
  { label: 'Memory', value: 61, projected: 61, max: 100 },
  { label: 'Storage', value: 44, max: 100 },
];
const FORMAT = {
  value: { style: 'unit', unit: 'percent', maximumFractionDigits: 0 },
  locale: 'en-US',
} as const;

describe('the ring keys', () => {
  it('are the labels, unique when labels repeat', () => {
    expect(
      ringKeys([{ label: 'A' }, { label: 'B' }, { label: 'A' }] as never)
    ).toEqual(['A', 'B', 'A#1']);
  });
});

describe('the plot’s marks', () => {
  const marks = radialMarks({ rings: RINGS });

  it('has a measured mark for every ring, and a projected one only for a ring heading higher', () => {
    expect(marks.map((m) => `${m.basis}:${m.key}`)).toEqual([
      'measured:m:Compute',
      'projected:p:Compute',
      'measured:m:Memory',
      'measured:m:Storage',
    ]);
  });

  it('runs the front along the rings, the outer first', () => {
    const x = marks.filter((m) => m.basis === 'measured').map((m) => m.x);
    expect(x).toEqual([0, 0.5, 1]);
  });

  it('puts a mark’s height at its share of the ring', () => {
    expect(marks[0].y).toBeCloseTo(0.72, 9);
    expect(marks[1].y).toBeCloseTo(0.84, 9);
  });

  it('keeps a single ring’s front at its start', () => {
    expect(radialMarks({ rings: [RINGS[0]] }).map((m) => m.x)).toEqual([0, 0]);
  });
});

describe('words', () => {
  it('escapes markup in a tooltip’s text', () => {
    expect(escapeMarkup('<b>"A" & \'B\'</b>')).toBe(
      '&lt;b&gt;&quot;A&quot; &amp; &#39;B&#39;&lt;/b&gt;'
    );
  });

  it('names what the rings show, and the limit', () => {
    expect(
      describeRadial(
        { rings: RINGS, threshold: { value: 90, label: 'Limit' } },
        FORMAT
      )
    ).toBe('Compute 72%, projected 84%; Memory 61%; Storage 44%; Limit 90%');
  });

  it('sizes the limit’s label from its text, none without a limit', () => {
    expect(limitWidth(undefined, { size: 'sm', format: FORMAT })).toBe(0);
    expect(
      limitWidth({ value: 90, label: 'Limit' }, { size: 'sm', format: FORMAT })
    ).toBeGreaterThan(40);
  });

  it('reads a hex color as channels', () => {
    expect(rgbOf('#ff8000')).toEqual([1, 128 / 255, 0]);
  });
});

describe('the data the plot draws', () => {
  it('cuts the rings at the most a plot holds', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({
      label: `R${i}`,
      value: i,
      max: 100,
    }));
    const { rings } = cleanRadial(many);
    expect(rings).toHaveLength(RADIAL_GEOMETRY.maxRings);
    expect(rings.map((r) => r.label)).toEqual(
      many.slice(0, RADIAL_GEOMETRY.maxRings).map((r) => r.label)
    );
  });

  it('turns a value or maximum that is not a number into 0', () => {
    const { rings } = cleanRadial([
      { label: 'A', value: NaN, max: Infinity },
      { label: 'B', value: -Infinity, max: 50, projected: NaN },
    ]);
    expect(rings).toEqual([
      { label: 'A', value: 0, max: 0 },
      { label: 'B', value: 0, max: 50 },
    ]);
  });

  it('keeps a finite projection and drops one that is not a number', () => {
    const { rings } = cleanRadial([
      { label: 'A', value: 1, max: 5, projected: 3 },
      { label: 'B', value: 1, max: 5, projected: Infinity },
    ]);
    expect(rings[0].projected).toBe(3);
    expect(rings[1]).not.toHaveProperty('projected');
  });

  it('has no limit when the limit’s value is not a number', () => {
    expect(
      cleanRadial(RINGS, { label: 'Limit', value: NaN }).threshold
    ).toBeUndefined();
    expect(cleanRadial(RINGS, { label: 'Limit', value: 80 }).threshold).toEqual(
      { label: 'Limit', value: 80 }
    );
  });

  it('makes marks with no number that is not finite', () => {
    const { rings } = cleanRadial([{ label: 'A', value: NaN, max: 100 }]);
    for (const m of radialMarks({ rings })) {
      expect(Number.isFinite(m.y)).toBe(true);
    }
  });
});
