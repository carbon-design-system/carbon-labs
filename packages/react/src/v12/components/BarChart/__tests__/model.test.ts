/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The data as marks: slots, shapes, the rule, the domain, and what a live
// update turns from projected to measured. Also the slots' geometry and the
// tooltip's markup.

import { describe, expect, it } from 'vitest';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { barModel, niceCeil, plotMarks } from '../components/model';
import {
  ruleBetween,
  slotGeometry,
  slotPlace,
  slotShare,
} from '../components/shared/slots';
import { BAR_LABELS, describePosition, plotSummary } from '../components/text';

const { single, range, grouped, stacked } = CHART_FIXTURES.bar;

describe('the bar model', () => {
  it('draws one series as a slot per x, measured then projected', () => {
    const data = single.sizes.sm.data;
    const model = barModel(data);
    const points = data.series[0].points;
    expect(model.slots).toHaveLength(points.length);
    expect(model.marks.every((m) => m.shape === 'bar')).toBe(true);
    const firstProjected = points.findIndex((p) => p.basis === 'projected');
    expect(model.split).toBe(firstProjected);
    expect(model.marks[firstProjected].projected).toBe(true);
    expect(model.marks[firstProjected - 1].projected).toBe(false);
    // A bar spans from the baseline to its value.
    expect(model.marks[0].lo).toBe(0);
    expect(model.marks[0].hi).toBe(points[0].y);
    expect(model.reference).toEqual(data.reference);
  });

  it('draws a range projection as measured pills and projected ranges', () => {
    const model = barModel({ ...range.sizes.sm.data, projection: 'range' });
    const pill = model.marks.find((m) => !m.projected)!;
    const span = model.marks.find((m) => m.projected)!;
    expect(pill.shape).toBe('pill');
    expect(pill.lo).toBe(pill.hi);
    expect(span.shape).toBe('range');
    expect(span.lo).toBe(span.point.low);
    expect(span.hi).toBe(span.point.high);
  });

  it('places the rule from `now`, and draws none with nothing projected', () => {
    const data = single.sizes.sm.data;
    expect(barModel(data).split).toBe(
      barModel({ ...data, now: undefined }).split
    );
    const measured = data.series[0].points.filter(
      (p) => p.basis !== 'projected'
    );
    expect(
      barModel({ ...data, series: [{ ...data.series[0], points: measured }] })
        .split
    ).toBe(-1);
  });

  it('rounds the domain over the data and the reference when none is given', () => {
    expect(niceCeil(0)).toBe(1);
    expect(niceCeil(412)).toBe(500);
    expect(niceCeil(21)).toBe(25);
    const data = {
      ...single.sizes.sm.data,
      domain: undefined,
      ticks: undefined,
    };
    const model = barModel(data);
    expect(model.domain[0]).toBe(0);
    expect(model.domain[1]).toBeGreaterThanOrEqual(data.reference!.value);
    expect(model.ticks).toEqual([0, model.domain[1] / 2, model.domain[1]]);
  });

  it('keys marks by x, so a live update keeps them, and lands what was projected', () => {
    const before = barModel(single.sizes.sm.data);
    const after = barModel(single.next.sm.data, before);
    const keys = new Set(before.marks.map((m) => m.key));
    expect(after.marks.filter((m) => keys.has(m.key)).length).toBe(
      before.marks.length
    );
    expect(after.landed.size).toBe(1);
    const landed = after.marks.find((m) => after.landed.has(m.key))!;
    expect(landed.projected).toBe(false);
    expect(before.marks.find((m) => m.key === landed.key)!.projected).toBe(
      true
    );
  });

  it('gives the plot each mark’s center and far edge as shares', () => {
    const model = barModel(single.sizes.sm.data);
    const marks = plotMarks(model);
    expect(marks[0].x).toBeCloseTo(0.5 / model.slots.length);
    expect(marks.every((m) => m.y! >= 0 && m.y! <= 1)).toBe(true);
    expect(marks.filter((m) => m.basis === 'projected')).toHaveLength(
      model.marks.filter((m) => m.projected).length
    );
  });
});

describe('negative values', () => {
  it('reaches below zero and draws a bar down from the baseline', () => {
    const model = barModel({
      series: [
        {
          id: 'net',
          label: 'Net change',
          points: [
            { x: 0, y: 12 },
            { x: 1, y: -8 },
          ],
        },
      ],
    });
    expect(model.domain[0]).toBe(-10);
    const [up, down] = model.marks;
    expect(up).toMatchObject({ lo: 0, hi: 12, fromHigh: false });
    expect(down).toMatchObject({ lo: -8, hi: 0, fromHigh: true });
  });
});

describe('no data', () => {
  it('has no slots, no marks and no rule', () => {
    const model = barModel({ series: [] });
    expect(model.slots).toEqual([]);
    expect(model.marks).toEqual([]);
    expect(model.split).toBe(-1);
  });
});

describe('values that are not numbers', () => {
  const bad = [Number.NaN, Infinity, -Infinity];
  const finiteOnly = (model: ReturnType<typeof barModel>) => {
    expect(model.domain.every(Number.isFinite)).toBe(true);
    expect(model.ticks.every(Number.isFinite)).toBe(true);
    expect(
      model.marks.every((m) => Number.isFinite(m.lo) && Number.isFinite(m.hi))
    ).toBe(true);
  };

  it.each(bad)(
    'leaves a point with y %s out of the domain and the marks',
    (y) => {
      const model = barModel({
        series: [
          {
            id: 's',
            label: 'S',
            points: [
              { x: 0, y: 4 },
              { x: 1, y },
              { x: 2, y: 8 },
            ],
          },
        ],
      });
      finiteOnly(model);
      expect(model.slots).toEqual([0, 2]);
      expect(model.marks.map((m) => m.hi)).toEqual([4, 8]);
      expect(model.domain).toEqual([0, 10]);
    }
  );

  it('leaves a point with an x that is not a number out', () => {
    const model = barModel({
      series: [
        {
          id: 's',
          label: 'S',
          points: [
            { x: 0, y: 4 },
            { x: Number.NaN, y: 5 },
          ],
        },
      ],
    });
    finiteOnly(model);
    expect(model.slots).toEqual([0]);
    expect(model.marks).toHaveLength(1);
  });

  it('keeps one bad value from poisoning the stack or the slot beside it', () => {
    const model = barModel({
      layout: 'stacked',
      series: [
        {
          id: 'a',
          label: 'A',
          points: [
            { x: 0, y: 3 },
            { x: 1, y: 2 },
          ],
        },
        {
          id: 'b',
          label: 'B',
          points: [
            { x: 0, y: Number.NaN },
            { x: 1, y: 4 },
          ],
        },
      ],
    });
    finiteOnly(model);
    expect(model.marks.map((m) => [m.slot, m.series, m.lo, m.hi])).toEqual([
      [0, 0, 0, 3],
      [1, 0, 0, 2],
      [1, 1, 2, 6],
    ]);
  });

  it('gives up a range bound that is not a number, the value standing in', () => {
    const data = range.sizes.sm.data;
    const first = data.series[0].points.find((p) => p.basis === 'projected')!;
    const series = data.series.map((s) => ({
      ...s,
      points: s.points.map((p) =>
        p === first ? { ...p, low: Number.NaN, high: Infinity } : p
      ),
    }));
    const model = barModel({ ...data, series, projection: 'range' });
    finiteOnly(model);
    const mark = model.marks.find((m) => m.point.x === first.x && m.projected)!;
    expect([mark.lo, mark.hi]).toEqual([first.y, first.y]);
  });

  it('leaves out a reference or a target whose value is not a number', () => {
    const data = single.sizes.sm.data;
    const clean = barModel({ ...data, domain: undefined });
    const model = barModel({
      ...data,
      domain: undefined,
      reference: { value: Number.NaN, label: 'Limit' },
      target: [
        { x: data.series[0].points[0].x, value: Infinity },
        { x: Number.NaN, value: 5 },
      ],
    });
    finiteOnly(model);
    expect(model.reference).toBeUndefined();
    expect(model.target).toEqual([]);
    expect(model.domain).toEqual(
      barModel({ ...data, domain: undefined, reference: undefined }).domain
    );
    expect(clean.domain.every(Number.isFinite)).toBe(true);
  });

  it('ignores a domain end or a tick that is not a number', () => {
    const model = barModel({
      series: [{ id: 's', label: 'S', points: [{ x: 0, y: 4 }] }],
      domain: [Number.NaN, Number.NaN],
      ticks: [0, Number.NaN, 5],
    });
    expect(model.domain).toEqual([0, 5]);
    expect(model.ticks).toEqual([0, 5]);
  });

  it('draws a series of nothing but bad values as empty, not as NaN', () => {
    const model = barModel({
      series: [
        {
          id: 's',
          label: 'S',
          points: [
            { x: 0, y: Number.NaN },
            { x: 1, y: Infinity },
          ],
        },
      ],
    });
    expect(model.slots).toEqual([]);
    expect(model.marks).toEqual([]);
    expect(model.split).toBe(-1);
    expect(model.domain).toEqual([0, 1]);
    finiteOnly(model);
    expect(plotMarks(model)).toEqual([]);
  });
});

describe('grouped and stacked bars', () => {
  it('stacks each series on the ones before it, measured under projected', () => {
    const model = barModel(stacked.sizes.sm.data);
    const first = model.marks.filter((m) => m.slot === 0);
    expect(first.map((m) => m.seriesId)).toEqual(['web', 'mobile', 'api']);
    expect(first[0].lo).toBe(0);
    expect(first[1].lo).toBe(first[0].hi);
    expect(first[2].lo).toBe(first[1].hi);
    expect(model.target).toHaveLength(model.slots.length);
    expect(model.split).toBeGreaterThan(0);
  });

  it('keeps grouped bars on the baseline, one per series', () => {
    const model = barModel(grouped.sizes.sm.data);
    expect(model.marks.every((m) => m.lo === 0)).toBe(true);
    expect(new Set(model.marks.map((m) => m.key)).size).toBe(
      model.marks.length
    );
    expect(model.slots).toHaveLength(grouped.sizes.sm.data.categories!.length);
  });

  it('leaves a hidden series out, its slots and colors kept', () => {
    const all = barModel(stacked.sizes.sm.data);
    const some = barModel(stacked.sizes.sm.data, all, new Set(['mobile']));
    expect(some.slots).toEqual(all.slots);
    expect(some.visible.map((s) => s.id)).toEqual(['web', 'api']);
    const api = some.marks.find((m) => m.seriesId === 'api' && m.slot === 0)!;
    expect(api.series).toBe(2);
    expect(api.lo).toBe(
      some.marks.find((m) => m.seriesId === 'web' && m.slot === 0)!.hi
    );
  });

  it('stacks a projection on the measured value it continues, with no rule', () => {
    const model = barModel(CHART_FIXTURES.bar.horizontal.sizes.sm.data);
    const at = model.marks.filter((m) => m.slot === 0);
    expect(at).toHaveLength(2);
    expect(at[1].projected).toBe(true);
    expect(at[1].lo).toBe(at[0].hi);
    expect(at[1].key).not.toBe(at[0].key);
    expect(model.split).toBe(-1);
  });
});

describe('the words', () => {
  const data = single.sizes.sm.data;
  const format = { ...single.sizes.sm.format, x: () => 'slot' };
  const model = barModel(data);

  it('names a keyboard position by its slot, series, value and basis', () => {
    const now = describePosition(
      model,
      model.split - 1,
      'waiting',
      format,
      BAR_LABELS
    );
    expect(now).toMatch(/^slot, Jobs waiting, [\d,]+, now$/);
    const ahead = describePosition(
      model,
      model.split,
      'waiting',
      format,
      BAR_LABELS
    );
    expect(ahead).toMatch(/, projected$/);
  });

  it('sums the plot up, the reference included', () => {
    const text = plotSummary(model, format, BAR_LABELS);
    expect(text).toContain('Jobs waiting');
    expect(text).toContain('Projected:');
    expect(text).toContain(data.reference!.label);
  });
});

describe('the slots', () => {
  it('snap every slot and mark to the pitch, centered', () => {
    const g = slotGeometry(400, 15, 3);
    expect(g.span % 3).toBe(0);
    expect(g.span * 15).toBeLessThanOrEqual(400);
    expect(g.offset).toBe(Math.floor((400 - g.span * 15) / 2));
    const place = slotPlace(g, 2, 0.7, 3);
    expect(place.size % 3).toBe(0);
    expect(place.start).toBeGreaterThanOrEqual(g.offset + 2 * g.span);
    const share = slotShare(g, 0, 400);
    expect(share.start).toBeCloseTo(g.offset / 400);
  });

  it('puts a rule in the middle of the gap, on the pixel grid', () => {
    expect(
      ruleBetween({ start: 0, size: 10 }, { start: 20, size: 10 }, 1)
    ).toBe(15.5);
    expect(
      ruleBetween({ start: 0, size: 10 }, { start: 20, size: 10 }, 2)
    ).toBe(15);
  });
});
