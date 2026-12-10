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
  leadAt,
  liftAt,
  reachMs,
  restAt,
  risenLine,
  ruleDraw,
  seriesEntrance,
  softAt,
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

describe('the first vertex in the entrance, by the base rule', () => {
  const plan = entrancePlan(3, 'base');
  const baseY = box.y + box.h;
  /** How far past the baseline the foot is: the clip's. */
  const below = 3;
  /** A line from the left edge, its first vertex at mid height. */
  const line: [number, number][] = [
    [box.x, box.y + box.h * 0.4],
    [box.x + 20, box.y + box.h * 0.35],
    [box.x + 60, box.y + box.h * 0.6],
    [box.x + 140, box.y + box.h * 0.3],
    [box.x + box.w, box.y + box.h * 0.5],
  ];
  /** Frames at 16.7 ms, from the start to the end of the series' clock. */
  const frames = Array.from(
    { length: Math.ceil(plan.frontMs / 16.667) + 1 },
    (_, i) => i * 16.667
  );
  const at = (te: number) =>
    risenLine(plan, box, seriesEntrance(plan, box, te, 0), line, baseY, below);

  it('starts at the plot’s foot, below the baseline and past the clip', () => {
    const first = at(0)[0];
    expect(first[0]).toBe(box.x);
    expect(first[1]).toBe(baseY + below);
    expect(first[1]).toBeGreaterThan(baseY);
  });

  it('rises from there, never above where it has been and never above its place', () => {
    let last = Infinity;
    for (const te of frames) {
      const y = at(te)[0][1];
      expect(y).toBeLessThanOrEqual(baseY + below + 1e-9);
      expect(y).toBeLessThanOrEqual(last + 1e-9);
      expect(y).toBeGreaterThanOrEqual(line[0][1] - 1e-9);
      last = y;
    }
    // And lands where it rests, with the series' clock.
    expect(last).toBeCloseTo(line[0][1], 6);
  });

  it('holds for each of the first ten columns: none is ever above its start, or above its place', () => {
    // The columns are the line's first ten vertices, as the last frame
    // draws them (a vertex every few px).
    const columns = at(plan.travelMs - 1)
      .slice(0, 10)
      .map((p) => p[0]);
    expect(columns).toHaveLength(10);
    const rest = (x: number) => {
      for (let i = 1; i < line.length; i++) {
        const [x0, y0] = line[i - 1];
        const [x1, y1] = line[i];
        if (x <= x1) {
          return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        }
      }
      return line[line.length - 1][1];
    };
    for (const x of columns) {
      let last = Infinity;
      let seen = 0;
      for (const te of frames) {
        const drawn = at(te).find((p) => Math.abs(p[0] - x) < 1e-6);
        if (!drawn) {
          continue;
        }
        seen++;
        // Within the clip's foot, rising or still frame to frame, and never
        // above where it rests.
        expect(drawn[1]).toBeLessThanOrEqual(baseY + below + 1e-9);
        expect(drawn[1]).toBeLessThanOrEqual(last + 1e-9);
        expect(drawn[1]).toBeGreaterThanOrEqual(rest(x) - 1e-9);
        last = drawn[1];
      }
      expect(seen).toBeGreaterThan(5);
    }
  });

  it('leaves the foot as the first vertex’s own clock runs: on its way by mid-run, still below its place', () => {
    const foot = baseY + below;
    const restY = line[0][1];
    for (const k of [0.25, 0.5, 0.75]) {
      const te = plan.riseMs * k;
      const state = seriesEntrance(plan, box, te, 0);
      const share = restAt(plan, box, state, box.x);
      const y = at(te)[0][1];
      // Part way from the foot to its place, by the share of its rise left.
      expect(share).toBeGreaterThan(0);
      expect(share).toBeLessThan(1);
      expect(y).toBeLessThan(foot - 1e-6);
      expect(y).toBeGreaterThan(restY + 1e-6);
      expect(y).toBeCloseTo(restY + share * (foot - restY), 6);
    }
    // A column whose front has just arrived is still below its place, and
    // above the foot: it has not been held there.
    const x = line[1][0];
    const arrived = reachMs(plan, box, x) + 1;
    const col = at(arrived).find((p) => Math.abs(p[0] - x) < 1e-6);
    expect(col).toBeDefined();
    expect(col![1]).toBeGreaterThan(line[1][1]);
    expect(col![1]).toBeLessThan(foot);
  });

  it.each(['base'] as const)(
    'leaves no notch at the left edge, by the %s rule: from the foot, no neighbor is further down than the first vertex, and from the baseline the rise runs left to right',
    (rule) => {
      const ruled = entrancePlan(3, rule);
      const rest = (x: number) => {
        for (let i = 1; i < line.length; i++) {
          const [x0, y0] = line[i - 1];
          const [x1, y1] = line[i];
          if (x <= x1) {
            return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
          }
        }
        return line[line.length - 1][1];
      };
      const foot = baseY + below;
      let checked = 0;
      for (const te of frames) {
        const drawn = risenLine(
          ruled,
          box,
          seriesEntrance(ruled, box, te, 0),
          line,
          baseY,
          below
        );
        if (drawn.length < 4) {
          continue;
        }
        // How much of its own way from the foot to its place each vertex has
        // left. A rule that starts a vertex a short way below its place has
        // the first vertex (from the foot) the furthest down of its
        // neighbors; the rule from the baseline starts every vertex at the
        // foot, so the first, which the front reached first, has the least
        // left and each neighbor a little more, in turn.
        const left = drawn
          .slice(0, 4)
          .map(([x, y]) => (y - rest(x)) / (foot - rest(x)));
        const px = drawn.slice(0, 4).map(([x, y]) => y - rest(x));
        // From a fixed distance, once the first vertex is further down than
        // that, no neighbor is further down than it.
        if (left[0] < 0.1 || (rule === 'fixed' && px[0] < ruled.fixedPx)) {
          continue;
        }
        checked++;
        for (const i of [1, 2, 3]) {
          if (rule === 'base') {
            expect(left[i]).toBeGreaterThanOrEqual(left[i - 1] - 1e-9);
          } else {
            expect(px[i]).toBeLessThanOrEqual(px[0] + 1e-9);
          }
        }
      }
      expect(checked).toBeGreaterThan(3);
    }
  );

  it('leaves the foot in a run, not a spike: neighbors stay within a rise’s slope of each other', () => {
    for (const te of frames.filter((_, i) => i % 3 === 0)) {
      const drawn = at(te);
      for (let i = 1; i < drawn.length; i++) {
        const run = drawn[i][0] - drawn[i - 1][0];
        const rise = Math.abs(drawn[i][1] - drawn[i - 1][1]);
        // No step in height wider than the run lets: the line is a line.
        expect(rise).toBeLessThanOrEqual(Math.max(run, 1) * 12 + 1e-9);
      }
    }
  });
});

describe('the first vertex in the entrance, by the fixed rule', () => {
  const plan = entrancePlan(3);
  const baseY = box.y + box.h;
  const below = 3;
  const foot = baseY + below;
  /** A line from the left edge, its first vertex at mid height, and two low values. */
  const line: [number, number][] = [
    [box.x, box.y + box.h * 0.4],
    [box.x + 20, box.y + box.h * 0.35],
    [box.x + 60, box.y + box.h * 0.6],
    [box.x + 140, baseY - 3],
    [box.x + 200, baseY],
    [box.x + box.w, box.y + box.h * 0.5],
  ];
  const rest = (x: number) => {
    for (let i = 1; i < line.length; i++) {
      const [x0, y0] = line[i - 1];
      const [x1, y1] = line[i];
      if (x <= x1) {
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
    }
    return line[line.length - 1][1];
  };
  const at = (te: number) =>
    risenLine(plan, box, seriesEntrance(plan, box, te, 0), line, baseY, below);
  const frames = Array.from({ length: 60 }, (_, i) => i * 4);

  it('starts the first vertex the rise below its own value, as every other, not from the foot', () => {
    expect(plan.riseFrom).toBe('fixed');
    expect(leadAt(plan, box, box.x)).toBe(0);
    expect(leadAt(plan, box, box.x + 1)).toBe(0);
    const first = at(0)[0];
    expect(first[0]).toBe(box.x);
    expect(first[1] - line[0][1]).toBeCloseTo(plan.fixedPx, 9);
    // The same step as a vertex further along that the front has not reached.
    const state = seriesEntrance(plan, box, 0, 0);
    const far = risenLine(plan, box, state, line, baseY, below).find(
      (p) => p[0] >= box.x + 60 - 1e-9
    )!;
    expect(far[1] - rest(far[0])).toBeCloseTo(plan.fixedPx, 9);
  });

  it('keeps every vertex, the first included, within the rise of its own value, rising to it, and never below the foot', () => {
    let last = Infinity;
    let checked = 0;
    for (const te of frames) {
      const drawn = at(te);
      for (const [x, y] of drawn) {
        const off = y - rest(x);
        expect(off).toBeGreaterThanOrEqual(-1e-9);
        // The foot clamps a value within one rise of it: no further.
        expect(off).toBeLessThanOrEqual(
          Math.min(plan.fixedPx, Math.max(0, foot - rest(x))) + 1e-9
        );
        expect(y).toBeLessThanOrEqual(foot + 1e-9);
        checked++;
      }
      // The first vertex only ever rises.
      const offFirst = drawn[0][1] - line[0][1];
      expect(offFirst).toBeLessThanOrEqual(last + 1e-9);
      last = offFirst;
    }
    expect(checked).toBeGreaterThan(500);
    expect(last).toBeCloseTo(0, 6);
  });

  it('clamps a vertex within one rise of the foot at the foot, as any vertex', () => {
    const state = seriesEntrance(plan, box, 0, 0);
    const drawn = risenLine(plan, box, state, line, baseY, below);
    const low = drawn.find((p) => p[0] >= box.x + 200 - 1e-9)!;
    expect(low[1]).toBeCloseTo(Math.min(foot, baseY + plan.fixedPx), 9);
    expect(low[1]).toBeLessThanOrEqual(foot + 1e-9);
  });

  it('draws no spike at the left edge: the line is no steeper than its own slope plus a small part of the rise', () => {
    const own = Math.max(
      ...line.slice(1).map(([x, y], i) => {
        const [x0, y0] = line[i];
        return Math.abs(y - y0) / (x - x0);
      })
    );
    let steepest = 0;
    for (const te of frames) {
      const drawn = at(te);
      for (let i = 1; i < drawn.length; i++) {
        const dx = drawn[i][0] - drawn[i - 1][0];
        if (drawn[i][0] > box.x + 100 || dx < 1e-9) {
          continue;
        }
        steepest = Math.max(
          steepest,
          Math.abs(drawn[i][1] - drawn[i - 1][1]) / dx
        );
      }
    }
    // Neighbors, at most a few px apart, are at offsets that differ by a
    // fraction of one rise (eased), so the slope is the line's own plus
    // that: under one. From the foot it was several times the rise's width
    // over one rise: tens.
    expect(steepest).toBeGreaterThan(0);
    expect(steepest).toBeLessThanOrEqual(own + 1);
  });

  it('is the line as it is at rest, and at the end of its clock', () => {
    expect(
      risenLine(
        plan,
        box,
        seriesEntrance(plan, box, Infinity, 0),
        line,
        baseY,
        below
      )
    ).toEqual(line);
    for (const [x, y] of at(plan.frontMs + 1)) {
      expect(y).toBeCloseTo(rest(x), 6);
    }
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

  it('brings each dot in under the line’s own soft edge: none ahead of the front, whole a soft edge behind it', () => {
    const x = xNow + 40;
    const reach = reachMs(plan, box, x);
    const pop = (te: number) => dotCascade(plan, box, te, 0)!.pop(x);
    // The same function of the place the solid line fades under, so the
    // line and its continuation are one front.
    for (const te of [reach - 40, reach - 1, reach, reach + 40, reach + 200]) {
      const cascade = dotCascade(plan, box, te, 0)!;
      expect(cascade.pop(x)).toBeCloseTo(softAt(plan, cascade.front, x), 9);
    }
    expect(pop(reach - 1)).toBe(0);
    expect(pop(reach + 1)).toBeGreaterThan(0);
    // Rising, never falling, as the front goes on.
    let last = 0;
    for (let te = reach; te <= reach + 300; te += 10) {
      const p = pop(te);
      expect(p).toBeGreaterThanOrEqual(last - 1e-9);
      last = p;
    }
    expect(last).toBe(1);
  });

  it('holds the settled front a soft edge behind the front, so the dots at or behind it are whole', () => {
    for (const k of [0.1, 0.3, 0.5, 0.7, 0.9]) {
      const cascade = dotCascade(plan, box, plan.travelMs * k, 0)!;
      expect(cascade.settled).toBeLessThanOrEqual(cascade.front - plan.softPx);
      if (Number.isFinite(cascade.settled)) {
        expect(cascade.pop(cascade.settled)).toBeCloseTo(1, 6);
        expect(cascade.pop(box.x + 1)).toBe(1);
      } else {
        expect(plan.travelMs * k).toBeLessThanOrEqual(plan.riseMs);
      }
      // A dot just ahead of the front is not in yet.
      if (Number.isFinite(cascade.front)) {
        expect(cascade.pop(cascade.front + 0.5)).toBe(0);
      }
    }
  });

  it('lets the dots drop as far as the line does at the same place, so the join has one height', () => {
    const t = plan.travelMs * 0.6;
    const cascade = dotCascade(plan, box, t, 0)!;
    const state = seriesEntrance(plan, box, t, 0);
    for (const x of [box.x + 4, xNow - 10, xNow, xNow + 10, right - 4]) {
      expect(cascade.lift(x)).toBeCloseTo(liftAt(plan, box, state, x), 9);
    }
    // Continuous across now: no step in the drop at the join.
    expect(
      Math.abs(cascade.lift(xNow + 0.5) - cascade.lift(xNow - 0.5))
    ).toBeLessThan(plan.risePx * 0.05);
  });

  it('lands with the series’ clock: no tail after the front has run', () => {
    expect(dotCascade(plan, box, plan.frontMs - 1, 0)).not.toBeNull();
    expect(dotCascade(plan, box, plan.frontMs, 0)).toBeNull();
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
