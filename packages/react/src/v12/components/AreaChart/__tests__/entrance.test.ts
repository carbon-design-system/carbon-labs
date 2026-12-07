/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entrance for many series and its projected dots: the stagger held to a
// window as series are added, the order they enter in, the reveal's clock the
// plot hands the chart library, and the dots' cascade on each series' front.
// The drawn result, from the option's own render functions, is in
// entrance-draw.test.ts.

import { describe, expect, it } from 'vitest';
import type { ChartSeries } from '@carbon-labs/react-charts';
import { motionTokens } from '@carbon-labs/v12-motion';
import {
  areaTiming,
  dotCascade,
  dotsAlong,
  entrancePlan,
  entranceEnd,
  reachMs,
  ruleDraw,
  seriesEntrance,
  staggerFor,
} from '../components/entrance';
import { areaModel, entranceOrder, plotMarks } from '../components/model';
import { planReveal, revealSlots } from '../../Charts/components/plot/reveal';

const tokens = motionTokens.duration;
const box = { x: 44, y: 24, w: 340, h: 200 };

/** `count` series, each a ramp: the later the series, the lower its peak. */
function ramp(count: number): ChartSeries[] {
  return Array.from({ length: count }, (_, k) => ({
    id: `s${k}`,
    label: `S${k}`,
    points: [0, 10, 20, 30].map((x, i) => ({
      x,
      y: (count - k) * (i + 1),
      ...(x > 10 ? { basis: 'projected' as const } : {}),
    })),
  }));
}

describe('the stagger held to a window', () => {
  it.each([
    [1, 0, 660],
    [2, 120, 780],
    [3, 120, 900],
    [4, 120, 1020],
    [5, 100, 1060],
    [6, 80, 1060],
    [10, 400 / 9, 1060],
  ])(
    'with %i series: a stagger of %d ms, the last landing at %d ms',
    (count, stagger, end) => {
      expect(staggerFor(count)).toBeCloseTo(stagger, 6);
      expect(entranceEnd(entrancePlan(count))).toBeCloseTo(end, 6);
    }
  );

  it('is a step of fast-02 until the run of staggers fills slow-01, then compresses', () => {
    for (let count = 2; count <= 10; count++) {
      expect(staggerFor(count)).toBe(
        Math.min(tokens['fast-02'], tokens['slow-01'] / (count - 1))
      );
      // One front and at most a window of stagger, however many are drawn.
      expect(entranceEnd(entrancePlan(count))).toBeLessThanOrEqual(
        tokens['slow-03'] + tokens['slow-01'] + 1e-9
      );
    }
    expect(staggerFor(0)).toBe(0);
  });

  it('starts series k a stagger after series k - 1 on one front, and lands the last at the end', () => {
    const plan = entrancePlan(6);
    for (let place = 1; place < 6; place++) {
      const t = place * plan.staggerMs;
      expect(seriesEntrance(plan, box, t - 1, place).te).toBeLessThan(0);
      expect(seriesEntrance(plan, box, t - 1, place).front).toBe(box.x);
      expect(seriesEntrance(plan, box, t, place).te).toBe(0);
    }
    const last = seriesEntrance(plan, box, entranceEnd(plan), 5);
    expect(last.front).toBe(Infinity);
    expect(last.rising).toBe(false);
  });

  it.each([2, 3, 6, 12])(
    'hands the reveal a clock that ends with the last series, with %i series given',
    (given) => {
      const model = areaModel({ series: ramp(given) });
      const drawn = model.lines.length;
      expect(drawn).toBe(Math.min(given, 10));
      const marks = plotMarks(model);
      const phase = (basis: string) =>
        revealSlots(marks.filter((m) => m.basis === basis));
      const timing = areaTiming('full', drawn);
      const plan = planReveal(timing, {
        measured: phase('measured'),
        projected: phase('projected'),
      });
      const place = entranceOrder(model);
      // Each series starts its place's stagger after the first.
      model.lines.forEach((line, i) => {
        expect(plan.measured.get(line.id)).toBeCloseTo(
          place[i] * staggerFor(drawn),
          6
        );
      });
      // The reveal ends when the last series lands: no tail, no dissolve.
      expect(plan.end).toBeCloseTo(entranceEnd(entrancePlan(drawn)), 6);
    }
  );

  it('totals about 780, 900, 1060 and 1060 ms for 2, 3, 6 and 12 series', () => {
    const total = (given: number) =>
      entranceEnd(
        entrancePlan(areaModel({ series: ramp(given) }).lines.length)
      );
    expect([2, 3, 6, 12].map(total)).toEqual([780, 900, 1060, 1060]);
  });

  it('draws the rule inside the first series’ clock, whatever is drawn', () => {
    const plan = entrancePlan(10);
    for (const share of [0.2, 0.5, 0.8, 0.95]) {
      const xNow = box.x + box.w * share;
      const done = reachMs(plan, box, xNow) + plan.ruleMs;
      expect(done).toBeLessThanOrEqual(plan.frontMs);
      expect(ruleDraw(plan, box, done, xNow)).toBe(1);
    }
  });

  it('is the base reveal’s off the full level', () => {
    for (const level of ['reduced', 'none'] as const) {
      const timing = areaTiming(level, 10);
      expect(timing.level).toBe(level);
      expect(timing.measured.staggerMs).not.toBe(staggerFor(10));
      const plan = planReveal(timing, {
        measured: revealSlots([{ key: 'a', x: 0, group: 3 }]),
        projected: [],
      });
      // Every part starts at once; the plan ends with the fade (none at none).
      expect(plan.measured.get('a')).toBe(0);
      expect(plan.end).toBe(timing.fade.durationMs);
    }
    expect(areaTiming('none').fade.durationMs).toBe(0);
    expect(areaTiming('reduced').fade.durationMs).toBeGreaterThan(0);
  });
});

describe('the order the series enter in', () => {
  const line = (id: string, ys: number[]): ChartSeries => ({
    id,
    label: id,
    points: ys.map((y, i) => ({ x: i * 10, y })),
  });

  it('puts the largest area first, then the rest by peak, highest first', () => {
    const model = areaModel({
      series: [
        line('spike', [0, 9, 0, 0]),
        line('wide', [6, 6, 6, 6]),
        line('mid', [0, 4, 4, 0]),
        line('peak', [0, 0, 8, 0]),
      ],
    });
    const place = entranceOrder(model);
    const ids = model.lines.map((l) => l.id);
    const order = ids
      .map((id, i) => [id, place[i]] as const)
      .sort((a, b) => a[1] - b[1])
      .map(([id]) => id);
    expect(order).toEqual(['wide', 'spike', 'peak', 'mid']);
  });

  it('keeps the series’ own order between equals, and is one place each', () => {
    const model = areaModel({
      series: ['a', 'b', 'c', 'd'].map((id) => line(id, [0, 2, 2, 0])),
    });
    expect(entranceOrder(model)).toEqual([0, 1, 2, 3]);
    expect(entranceOrder({ lines: [], grid: [] })).toEqual([]);
  });

  it('brings the dominant Other area in first, at the start of the stagger', () => {
    // Twelve series: nine drawn and the rest grouped into one large Other.
    const series = Array.from({ length: 12 }, (_, k) =>
      line(`s${k}`, [1 + k * 0.1, 2, 3, 2])
    );
    const model = areaModel({ series });
    expect(model.lines).toHaveLength(10);
    const other = model.lines.findIndex((l) => l.grouped);
    expect(other).toBe(9);
    const place = entranceOrder(model);
    expect(place[other]).toBe(0);
    // The rest by peak: a permutation of 1 to 9.
    expect([...place].sort((a, b) => a - b)).toEqual([...Array(10).keys()]);
    // The marks carry the same order to the reveal.
    const marks = plotMarks(model);
    expect(marks.find((m) => m.key === model.lines[other].id)!.group).toBe(0);
  });
});

describe('the projected dots in the entrance', () => {
  const plan = entrancePlan(3);
  const xNow = box.x + box.w * 0.6;
  const right = box.x + box.w;
  /** A series' own clock at a share of its travel. */
  const at = (te: number, place = 0) => te + place * plan.staggerMs;

  it('has nothing before its series starts, and nothing at rest', () => {
    const early = dotCascade(plan, box, at(0, 2) - 1, 2)!;
    expect(early.front).toBe(box.x);
    expect(early.settled).toBe(-Infinity);
    expect(early.pop(xNow)).toBe(0);
    expect(dotCascade(plan, box, null, 0)).toBeNull();
    expect(dotCascade(plan, box, Infinity, 0)).toBeNull();
  });

  it('brings the dots in left to right as the front passes: none ahead of it, all behind it', () => {
    const cascade = dotCascade(plan, box, at(plan.travelMs * 0.5), 0)!;
    const front = cascade.front;
    expect(front).toBeGreaterThan(box.x);
    expect(front).toBeLessThan(right);
    // Ahead of the front: not in.
    expect(cascade.pop(front + 1)).toBe(0);
    expect(cascade.pop(right)).toBe(0);
    // Far behind it: in.
    expect(cascade.pop(box.x + 1)).toBe(1);
    // A column's pop never starts before the one to its left: the columns
    // run in order, no scatter.
    let last = 1;
    for (let x = box.x; x <= right; x += 2) {
      const p = cascade.pop(x);
      expect(p).toBeLessThanOrEqual(last + 1e-9);
      last = p;
    }
  });

  it('pops each dot over fast-01 from the moment its own front reaches it', () => {
    expect(plan.dotMs).toBe(tokens['fast-01']);
    const x = xNow + 40;
    const reach = reachMs(plan, box, x);
    const pop = (te: number) => dotCascade(plan, box, te, 0)!.pop(x);
    expect(pop(reach - 1)).toBe(0);
    expect(pop(reach)).toBe(0);
    expect(pop(reach + plan.dotMs / 2)).toBeGreaterThan(0);
    expect(pop(reach + plan.dotMs / 2)).toBeLessThan(1);
    expect(pop(reach + plan.dotMs)).toBe(1);
  });

  it('holds the settled front, where the fill rides, behind the dots coming in', () => {
    for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const cascade = dotCascade(plan, box, plan.travelMs * k, 0)!;
      expect(cascade.settled).toBeLessThanOrEqual(cascade.front);
      // Every dot at or behind the settled front is whole (none is settled
      // until the first pop is done).
      if (Number.isFinite(cascade.settled)) {
        expect(cascade.pop(cascade.settled)).toBeCloseTo(1, 6);
        expect(cascade.pop(box.x + 1)).toBe(1);
      } else {
        expect(plan.travelMs * k).toBeLessThanOrEqual(plan.dotMs);
      }
      // A dot just ahead of it is still coming in, or not yet in.
      if (Number.isFinite(cascade.front)) {
        expect(cascade.pop(cascade.front + 0.5)).toBe(0);
      }
    }
  });

  it('lands with the series’ clock: no tail after the front has run', () => {
    expect(plan.travelMs + plan.dotMs).toBeLessThanOrEqual(plan.frontMs);
    expect(
      dotCascade(plan, box, plan.travelMs + plan.dotMs - 1, 0)
    ).not.toBeNull();
    expect(dotCascade(plan, box, plan.travelMs + plan.dotMs, 0)).toBeNull();
    // The last dot, at the right edge, is whole when the series' clock ends.
    const last = dotCascade(plan, box, plan.frontMs - 1, 0);
    expect(last === null || last.pop(right) === 1).toBe(true);
  });

  it('puts a dot every pitch along a line, from its start', () => {
    expect(
      dotsAlong(
        [
          [0, 0],
          [10, 0],
        ],
        4
      )
    ).toEqual([
      [0, 0],
      [4, 0],
      [8, 0],
    ]);
    // Around a corner the distance is along the line.
    const bent = dotsAlong(
      [
        [0, 0],
        [6, 0],
        [6, 6],
      ],
      4
    );
    expect(bent.map(([x, y]) => [x, y])).toEqual([
      [0, 0],
      [4, 0],
      [6, 2],
      [6, 6],
    ]);
    expect(dotsAlong([], 4)).toEqual([]);
    expect(dotsAlong([[3, 3]], 4)).toEqual([[3, 3]]);
  });
});
