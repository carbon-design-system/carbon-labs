/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { barModel, valueShare } from '../components/model';

describe('barModel edge cases', () => {
  // Catches layout="single" slicing to the first series only, which stories/scenes do not isolate.
  it('draws only the first series when layout is single', () => {
    const model = barModel({
      layout: 'single',
      series: [
        { id: 'a', label: 'A', points: [{ x: 0, y: 10 }] },
        { id: 'b', label: 'B', points: [{ x: 0, y: 20 }] },
      ],
    });
    expect(model.series.map((s) => s.id)).toEqual(['a']);
    expect(model.marks).toHaveLength(1);
    expect(model.marks[0].seriesId).toBe('a');
  });

  // Catches baseline clamping to domain[0] for all-positive domains and domain[1] for all-negative domains.
  it('clamps baseline into non-zero domains for positive-only and negative-only ranges', () => {
    const pos = barModel({
      domain: [10, 50],
      series: [{ id: 'a', label: 'A', points: [{ x: 0, y: 30 }] }],
    });
    expect(pos.marks[0].lo).toBe(10);
    expect(pos.marks[0].hi).toBe(30);

    const neg = barModel({
      domain: [-50, -10],
      series: [{ id: 'a', label: 'A', points: [{ x: 0, y: -30 }] }],
    });
    expect(neg.marks[0].lo).toBe(-30);
    expect(neg.marks[0].hi).toBe(-10);
    expect(neg.marks[0].fromHigh).toBe(true);
  });

  // Catches split returning -1 when a measured mark sits at or after the first projected slot.
  it('sets split to -1 when measured and projected marks overlap past firstProjected', () => {
    const model = barModel({
      layout: 'stacked',
      series: [
        {
          id: 'a',
          label: 'A',
          points: [
            { x: 0, y: 10 },
            { x: 1, y: 15, basis: 'projected' },
          ],
        },
        {
          id: 'b',
          label: 'B',
          points: [
            { x: 0, y: 5 },
            { x: 1, y: 8 },
          ],
        },
      ],
    });
    expect(model.split).toBe(-1);
  });

  // Catches firstProjected > 0 guard: all-projected data (firstProjected === 0) must not place a split rule at slot 0.
  it('sets split to -1 when every point is projected (firstProjected is 0)', () => {
    const model = barModel({
      series: [
        {
          id: 'a',
          label: 'A',
          points: [
            { x: 0, y: 10, basis: 'projected' },
            { x: 1, y: 20, basis: 'projected' },
          ],
        },
      ],
    });
    expect(model.split).toBe(-1);
  });

  // Catches p.low extending the lower domain below zero when p.y itself is positive.
  it('includes negative p.low in the computed lower domain even when p.y is positive', () => {
    const model = barModel({
      projection: 'range',
      series: [
        {
          id: 'a',
          label: 'A',
          points: [{ x: 0, y: 10, low: -25, high: 30, basis: 'projected' }],
        },
      ],
    });
    expect(model.domain[0]).toBeLessThan(0);
    expect(model.domain[0]).toBeLessThanOrEqual(-25);
  });

  // Catches target filtering out x values that do not match any slot in the model.
  it('drops targets whose x does not match any slot', () => {
    const model = barModel({
      series: [{ id: 'a', label: 'A', points: [{ x: 1, y: 10 }] }],
      target: [
        { x: 1, value: 12 },
        { x: 99, value: 20 },
      ],
    });
    expect(model.target).toEqual([{ slot: 0, value: 12 }]);
  });

  // Catches valueShare guarding against zero-span domains so share is 0 instead of NaN.
  it('returns 0 from valueShare when domain has zero span', () => {
    const model = barModel({
      domain: [5, 5],
      series: [{ id: 'a', label: 'A', points: [{ x: 0, y: 5 }] }],
    });
    expect(valueShare(model, 5)).toBe(0);
  });
});
