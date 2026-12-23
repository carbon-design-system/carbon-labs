/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The soft leading edge as the option draws it: the line fades to clear over
// the soft edge behind where it is last in view, the wash and the projected
// dots on the same edge, and the vertex rising from the family's rise below
// its place. At rest, and at the reduced and none levels, no edge is drawn.

import { describe, expect, it } from 'vitest';
import {
  resolveChartMotion,
  resolveChartSkin,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import type { PlotContext } from '@carbon-labs/react-charts/plot';
import {
  RISE_FROM,
  dotCascade,
  edgeAt,
  entrancePlan,
  riseAt,
  risenLine,
  seriesEntrance,
  softAt,
  softEdge,
  startDrop,
  visibleTip,
  type Rise,
  type RiseFrom,
} from '../components/entrance';
import { edgeEase } from '../components/geometry';
import { areaModel, entranceOrder, type AreaModel } from '../components/model';
import {
  FOOT_BELOW,
  SERIES,
  areaOption,
  footEdge,
  plotBox,
  plotScale,
  seriesEdge,
} from '../components/option';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const WIDTH = 400;
const HEIGHT = 300;
const api = { getWidth: () => WIDTH, getHeight: () => HEIGHT };
const box = plotBox(WIDTH, HEIGHT);
/** The lowest y in view: the foot's edge and half a line's width. */
const IN_VIEW = footEdge(box) + 1;

/** A series of values at 0, 10, 20, 30, projected after 10. */
const series = (id: string, ys: number[]): ChartSeries =>
  ({
    id,
    label: id,
    points: ys.map((y, i) => ({
      x: i * 10,
      y,
      ...(i > 1 ? { basis: 'projected' as const } : {}),
    })),
  }) as ChartSeries;

const model = () =>
  areaModel({
    series: [
      series('small', [1, 2, 3, 2]),
      series('big', [5, 8, 9, 7]),
      series('flat', [0, 0, 0, 0]),
    ],
    now: 10,
  });

/** The option over a reveal whose time can be moved, so one option can play twice. */
function build(
  m: AreaModel,
  rule: RiseFrom = RISE_FROM,
  level: PlotContext['level'] = 'full'
) {
  const plan = entrancePlan(m.lines.length, rule);
  const reveal = { t: 0, travel: () => ({ duration: 0 }) };
  const context = {
    theme: 'light',
    skin: resolveChartSkin('light'),
    level,
    reveal,
    dissolve: () => 1,
  } as unknown as PlotContext;
  const option = areaOption(m, context, {
    view: m.extent,
    plan,
    hoverSlots: m.slots,
    instant: true,
  }) as unknown as { series: Loose[] };
  const scale = plotScale(m, m.extent, WIDTH, HEIGHT);
  const place = entranceOrder(m);
  const at = (t: number) => {
    reveal.t = t;
    const item = (name: string, id: string) => {
      const s = option.series.find((o) => o.id === name)!;
      return s.renderItem(
        { dataIndex: s.data.findIndex((d: Loose) => d.id === id) },
        api
      );
    };
    return item;
  };
  /** A series' front at a moment, from the plan's own clock. */
  const frontOf = (t: number, id: string) =>
    seriesEntrance(plan, box, t, place[m.lines.findIndex((l) => l.id === id)])
      .front;
  return { m, plan, scale, place, at, frontOf };
}

const lineOf = (group: Loose) =>
  group.children.find((c: Loose) => c.name === 'line');
const alphaOf = (color: string) =>
  Number(/rgba?\([^)]*?,\s*([\d.]+)\)$/.exec(color)?.[1] ?? 1);
const lastX = (points: number[][]) =>
  points.length ? points[points.length - 1][0] : -Infinity;
const rightmost = (points: number[][]) =>
  points.length ? Math.max(...points.map((p) => p[0])) : -Infinity;
/** A gradient's strength at an x inside it, between its stops. */
function within(stroke: Loose, x: number): number {
  expect(x).toBeGreaterThanOrEqual(stroke.x - 1e-9);
  expect(x).toBeLessThanOrEqual(stroke.x2 + 1e-9);
  const k = (x - stroke.x) / (stroke.x2 - stroke.x);
  const stops = stroke.colorStops as { offset: number; color: string }[];
  for (let i = 1; i < stops.length; i++) {
    if (k <= stops[i].offset + 1e-12) {
      const a = alphaOf(stops[i - 1].color);
      const b = alphaOf(stops[i].color);
      return (
        a +
        ((b - a) * (k - stops[i - 1].offset)) /
          (stops[i].offset - stops[i - 1].offset)
      );
    }
  }
  return alphaOf(stops[stops.length - 1].color);
}

/** The entrance's moments for a plan, ms. */
const moments = (count: number, step = 12) => {
  const plan = entrancePlan(count);
  const out: number[] = [];
  for (let t = step; t < plan.frontMs + count * plan.staggerMs; t += step) {
    out.push(t);
  }
  return out;
};

describe('the visible tip and the soft edge', () => {
  const plan = entrancePlan(1);
  const limit = 100;

  it('finds where a line is last above the limit, on the line between its vertices', () => {
    expect(
      visibleTip(
        [
          [0, 120],
          [10, 130],
        ],
        limit
      )
    ).toBeNull();
    expect(visibleTip([], limit)).toBeNull();
    expect(
      visibleTip(
        [
          [0, 50],
          [10, 60],
        ],
        limit
      )
    ).toEqual({ x: 10, atEnd: true });
    // Comes up over the limit and goes under it again: last in view a
    // fifth of the way along the last segment.
    const seen = visibleTip(
      [
        [0, 50],
        [10, 90],
        [20, 140],
      ],
      limit
    )!;
    expect(seen.atEnd).toBe(false);
    expect(seen.x).toBeCloseTo(10 + (10 * 10) / 50, 9);
    // A vertex exactly at the limit is not in view: it is where the line
    // leaves it.
    expect(
      visibleTip(
        [
          [0, 50],
          [10, 100],
        ],
        limit
      )
    ).toEqual({ x: 10, atEnd: false });
  });

  it('is clear at the tip while the line comes up, and on the front once its end is in view', () => {
    expect(softEdge(plan, null, 300, 120).clear).toBe(-Infinity);
    const coming = softEdge(plan, { x: 60, atEnd: false }, 300, 120);
    expect(coming).toEqual({ tip: 60, clear: 60 });
    expect(softEdge(plan, { x: 100, atEnd: true }, 300, 100)).toEqual({
      tip: 100,
      clear: 100,
    });
    expect(softEdge(plan, { x: 100, atEnd: true }, 300, Infinity).clear).toBe(
      Infinity
    );
    // The edge's strength: clear at it, whole a soft edge behind it, and
    // half way at half a soft edge (smoothstep).
    expect(edgeAt(plan, coming, 60)).toBe(0);
    expect(edgeAt(plan, coming, 60 + 5)).toBe(0);
    expect(edgeAt(plan, coming, 60 - plan.softPx)).toBe(1);
    expect(edgeAt(plan, coming, 60 - plan.softPx / 2)).toBeCloseTo(0.5, 9);
    expect(edgeAt(plan, coming, 60 - plan.softPx * 0.25)).toBeCloseTo(
      edgeEase(0.25),
      9
    );
  });

  it('runs on past the end by the share of the soft edge the last of the line is in view, never past the front', () => {
    const end = 300;
    const soft = plan.softPx;
    const clearAt = (x: number, front = Infinity) =>
      softEdge(plan, { x, atEnd: false }, end, front).clear;
    // Before the last soft edge of the line: on the tip.
    expect(clearAt(end - soft - 10)).toBe(end - soft - 10);
    expect(clearAt(end - soft)).toBeCloseTo(end - soft, 9);
    // Part way through it: the tip plus that share of a soft edge.
    expect(clearAt(end - soft / 2)).toBeCloseTo(end - soft / 2 + soft / 2, 9);
    expect(clearAt(end - soft / 4)).toBeCloseTo(
      end - soft / 4 + (soft * 3) / 4,
      9
    );
    // At the end: a whole soft edge past it.
    expect(clearAt(end)).toBeCloseTo(end + soft, 9);
    // Never past the front.
    expect(clearAt(end - soft / 2, end - 3)).toBe(end - 3);
    // Monotone in the tip.
    let last = -Infinity;
    for (let x = end - soft - 5; x <= end; x += 1) {
      const c = clearAt(x);
      expect(c).toBeGreaterThanOrEqual(last);
      last = c;
    }
  });
});

describe('the fixed rule: a vertex starts the family’s rise below its own value', () => {
  const plan = entrancePlan(1);
  const baseY = box.y + box.h;
  const foot = baseY + FOOT_BELOW;

  it('is the default, at the measured rise', () => {
    expect(RISE_FROM).toBe('fixed');
    expect(plan.riseFrom).toBe('fixed');
    expect(plan.fixedPx).toBe(resolveChartMotion('full').measured.rise);
    expect(plan.fixedPx).toBeGreaterThan(0);
  });

  it('starts a vertex that far below its value, and no further than the foot', () => {
    expect(startDrop(plan, box, 100, foot)).toBe(plan.fixedPx);
    expect(startDrop(plan, box, foot - 3, foot)).toBe(3);
    expect(startDrop(plan, box, foot + 5, foot)).toBe(0);
  });

  it('draws each vertex that far down as the front reaches it, rises it to its place, and never lets it below the foot', () => {
    const line: [number, number][] = [
      [box.x, 120],
      [box.x + 60, 90],
      [box.x + 150, 150],
      [box.x + 250, baseY - 4],
      [box.x + box.w, baseY],
    ];
    const restAt = (x: number) => {
      for (let i = 1; i < line.length; i++) {
        if (x <= line[i][0]) {
          const [x0, y0] = line[i - 1];
          const [x1, y1] = line[i];
          return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        }
      }
      return line[line.length - 1][1];
    };
    let checked = 0;
    for (let te = 0; te < plan.frontMs; te += 8) {
      const state = seriesEntrance(plan, box, te, 0);
      for (const [x, y] of risenLine(
        plan,
        box,
        state,
        line,
        baseY,
        FOOT_BELOW
      )) {
        expect(y).toBeLessThanOrEqual(foot + 1e-9);
        expect(y).toBeGreaterThanOrEqual(restAt(x) - 1e-6);
        // Past the first vertex's run from the foot: never further down
        // than the rise from its own place.
        if (x - box.x > plan.risePx) {
          expect(y - restAt(x)).toBeLessThanOrEqual(plan.fixedPx + 1e-6);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
    // At rest: the line as it is.
    expect(
      risenLine(
        plan,
        box,
        seriesEntrance(plan, box, Infinity, 0),
        line,
        baseY,
        FOOT_BELOW
      )
    ).toEqual(line);
  });
});

describe('the line under the soft edge', () => {
  it.each(['fixed', 'base', 'share'] as const)(
    'fades the line from whole to clear over the soft edge behind its tip, by the %s rule',
    (rule) => {
      const { m, plan, scale, at, frontOf } = build(model(), rule);
      let faded = 0;
      for (const t of moments(m.lines.length)) {
        const item = at(t);
        for (const l of m.lines) {
          const line = lineOf(item(SERIES.lines, l.id));
          const points = line.shape.points as number[][];
          const stroke = line.style.stroke;
          if (!points.length || typeof stroke === 'string') {
            continue;
          }
          faded++;
          // Clear at its end, whole a soft edge behind it, and the stops
          // between them are the smoothstep ramp.
          expect(stroke.x2 - stroke.x).toBeCloseTo(plan.softPx, 6);
          const stops = stroke.colorStops as { color: string }[];
          expect(alphaOf(stops[0].color)).toBe(1);
          expect(alphaOf(stops[stops.length - 1].color)).toBe(0);
          expect(within(stroke, stroke.x2 - plan.softPx / 2)).toBeCloseTo(
            edgeEase(0.5),
            9
          );
          expect(within(stroke, stroke.x2 - plan.softPx * 0.75)).toBeCloseTo(
            edgeEase(0.75),
            9
          );
          expect(within(stroke, stroke.x2 - plan.softPx * 0.25)).toBeCloseTo(
            edgeEase(0.25),
            9
          );
          let last = 1;
          for (const s of stops) {
            expect(alphaOf(s.color)).toBeLessThanOrEqual(last + 1e-9);
            last = alphaOf(s.color);
          }
          // Nothing is drawn ahead of where it is clear, nor ahead of the
          // series' front, and the line is drawn no lower than in view.
          expect(lastX(points)).toBeLessThanOrEqual(stroke.x2 + 1e-6);
          expect(stroke.x2).toBeLessThanOrEqual(frontOf(t, l.id) + 1e-6);
          // A line cut short of its end ends where it leaves view.
          if (lastX(points) < scale.xNow - 1e-6) {
            expect(points[points.length - 1][1]).toBeLessThanOrEqual(
              IN_VIEW + 1e-6
            );
          }
        }
      }
      expect(faded).toBeGreaterThan(20);
    }
  );

  it('rides the front while the end of the line is in view, and the tip where it is not: the fixed rule', () => {
    const { m, plan, at, frontOf } = build(model(), 'fixed');
    let onFront = 0;
    let onTip = 0;
    for (const t of moments(m.lines.length, 8)) {
      const item = at(t);
      for (const l of m.lines) {
        const stroke = lineOf(item(SERIES.lines, l.id)).style.stroke;
        const front = frontOf(t, l.id);
        if (typeof stroke === 'string' || !Number.isFinite(front)) {
          continue;
        }
        if (Math.abs(stroke.x2 - front) < 1e-6) {
          onFront++;
        } else if (stroke.x2 < front - 1) {
          onTip++;
        }
      }
    }
    // The tall series ride the front; the series that rests on the baseline
    // starts under the clip and comes into view behind it.
    expect(onFront).toBeGreaterThan(10);
    expect(onTip).toBeGreaterThan(5);
    expect(plan.riseFrom).toBe('fixed');
  });

  it('rides the tip behind the front while the line comes up from the foot: the base rule', () => {
    const { m, at, frontOf } = build(model(), 'base');
    let behind = 0;
    for (const t of moments(m.lines.length, 8)) {
      const item = at(t);
      for (const l of m.lines) {
        const stroke = lineOf(item(SERIES.lines, l.id)).style.stroke;
        const front = frontOf(t, l.id);
        if (typeof stroke !== 'string' && stroke.x2 < front - 1) {
          behind++;
        }
      }
    }
    expect(behind).toBeGreaterThan(10);
  });

  it('keeps the edge clear of the front at every frame, and whole once the front has passed the end by the soft edge', () => {
    const { m, plan, scale, place, at, frontOf } = build(model());
    const end = scale.xNow;
    let whole = 0;
    for (const t of [...moments(m.lines.length, 8), Infinity]) {
      const item = at(t);
      m.lines.forEach((l, i) => {
        const rise = riseAt(plan, box, t, place[i]);
        if (rise) {
          const edge = seriesEdge(m, plan, scale, l, rise);
          expect(edge.clear).toBeLessThanOrEqual(frontOf(t, l.id) + 1e-9);
          expect(edge.tip).toBeLessThanOrEqual(frontOf(t, l.id) + 1e-9);
          expect(edge.clear).toBeGreaterThanOrEqual(edge.tip - 1e-9);
        }
        const line = lineOf(item(SERIES.lines, l.id));
        const stroke = line.style.stroke;
        const points = line.shape.points as number[][];
        // The tall series, whose end is in view as its front reaches it.
        if (
          l.id === 'big' &&
          points.length &&
          frontOf(t, l.id) - plan.softPx >= end
        ) {
          // The front is a soft edge past the end of the line: all of it is
          // whole, with no gradient or one that starts past its last point.
          expect(
            typeof stroke === 'string' || stroke.x >= lastX(points) - 1e-6
          ).toBe(true);
          whole++;
        }
      });
    }
    expect(whole).toBeGreaterThan(5);
  });

  it('is plain at rest, and once the front is past and the line is wholly in view', () => {
    const { at, plan, frontOf } = build(model());
    const item = at(Infinity);
    for (const id of ['small', 'big', 'flat']) {
      const line = lineOf(item(SERIES.lines, id));
      expect(typeof line.style.stroke).toBe('string');
      expect(line.shape.points.length).toBe(model().lines[0].measured.length);
      expect(item(SERIES.washes, id).children).toHaveLength(1);
    }
    // The tall series, well after its front has left the plot.
    const t = plan.frontMs - 4;
    expect(frontOf(t, 'big')).toBe(Infinity);
    expect(typeof lineOf(at(t)(SERIES.lines, 'big')).style.stroke).toBe(
      'string'
    );
  });

  it('draws no edge at the reduced and none levels', () => {
    for (const level of ['reduced', 'none'] as const) {
      const { m, at } = build(model(), RISE_FROM, level);
      for (const t of [0, 40, 120, 300]) {
        const item = at(t);
        for (const l of m.lines) {
          const line = lineOf(item(SERIES.lines, l.id));
          expect(typeof line.style.stroke).toBe('string');
          expect(line.shape.points.length).toBe(l.measured.length);
          const wash = item(SERIES.washes, l.id).children;
          expect(wash).toHaveLength(1);
          expect(wash[0].name).toBe('body');
          expect(
            item(SERIES.projected, l.id).children.filter(
              (c: Loose) => c.type === 'circle'
            )
          ).toHaveLength(0);
        }
      }
    }
  });
});

describe('the wash and the dots on the same edge', () => {
  it('feathers the wash and brings the dots in behind the front and the drawn line’s end', () => {
    const { m, plan, scale, place, at, frontOf } = build(model());
    let slices = 0;
    let dotsSeen = 0;
    for (const t of moments(m.lines.length, 8)) {
      const item = at(t);
      m.lines.forEach((l, i) => {
        const front = frontOf(t, l.id);
        const drawnEnd = lastX(lineOf(item(SERIES.lines, l.id)).shape.points);
        // The wash never reaches past the front, a slice's width at most, nor
        // past where the line is drawn to.
        const fills = (item(SERIES.washes, l.id).children as Loose[]).filter(
          (c) => c.shape.points.length
        );
        let last = Infinity;
        for (const p of fills) {
          const right = rightmost(p.shape.points);
          expect(right).toBeLessThanOrEqual(front + 1);
          expect(right).toBeLessThanOrEqual(drawnEnd + plan.softPx / 4 + 1);
          if (p.name !== 'body') {
            const fill = p.style.fill;
            const a = alphaOf(
              fill.colorStops ? fill.colorStops[0].color : fill
            );
            expect(a).toBeLessThanOrEqual(last + 1e-9);
            last = a;
            slices++;
          }
        }
        // The dots: behind the front, rising in strength from the front
        // back, never ahead of the series' own now.
        const coming = (
          item(SERIES.projected, l.id).children as Loose[]
        ).filter((c) => c.type === 'circle');
        let lastOpacity = -Infinity;
        for (const d of coming) {
          expect(d.shape.cx).toBeLessThanOrEqual(front + 1e-9);
          expect(d.shape.cx).toBeGreaterThanOrEqual(scale.xNow - 1e-9);
          expect(d.style.opacity).toBeGreaterThan(0);
          expect(d.style.opacity).toBeLessThanOrEqual(1);
          // From now outward the dots fade.
          if (lastOpacity !== -Infinity) {
            expect(d.style.opacity).toBeLessThanOrEqual(lastOpacity + 1e-9);
          }
          lastOpacity = d.style.opacity;
          dotsSeen++;
        }
        const rise = riseAt(plan, box, t, place[i]);
        if (rise && coming.length) {
          // The dots are the edge's strength: the same function as the line's.
          const edge = seriesEdge(m, plan, scale, l, rise);
          for (const d of coming) {
            expect(d.style.opacity).toBeCloseTo(
              edgeAt(plan, edge, d.shape.cx),
              9
            );
          }
        }
      });
    }
    expect(slices).toBeGreaterThan(20);
    expect(dotsSeen).toBeGreaterThan(20);
  });

  it('leaves the cascade on the front when no edge is given, as it was', () => {
    const plan = entrancePlan(3);
    for (const k of [0.2, 0.5, 0.8]) {
      const cascade = dotCascade(plan, box, plan.travelMs * k, 0)!;
      for (let x = box.x; x < box.x + box.w; x += 17) {
        expect(cascade.pop(x)).toBe(softAt(plan, cascade.front, x));
      }
      expect(cascade.settled).toBeLessThanOrEqual(cascade.front - plan.softPx);
      // With an edge it is that edge's strength and settled a soft edge
      // behind where it is clear.
      const edge = { tip: cascade.front - 40, clear: cascade.front - 40 };
      const edged = dotCascade(plan, box, plan.travelMs * k, 0, edge)!;
      expect(edged.front).toBe(cascade.front);
      expect(edged.pop(edge.clear)).toBe(0);
      expect(edged.pop(edge.clear - plan.softPx)).toBe(1);
      expect(edged.settled).toBeLessThanOrEqual(edge.clear - plan.softPx);
    }
  });
});

describe('the edge of a series with a projection', () => {
  const m = model();
  const plan = entrancePlan(m.lines.length);
  const scale = plotScale(m, m.extent, WIDTH, HEIGHT);
  const big = m.lines.find((l) => l.id === 'big')!;
  const foot = scale.box.y + scale.box.h;
  const now = scale.xNow;
  const right = scale.box.x + scale.box.w;

  /** A rise whose lines are as given, one for each of the measured line and the projected line. */
  const crafted = (
    front: number,
    measured: [number, number][],
    projected: [number, number][]
  ): Rise => {
    let call = 0;
    return {
      front,
      line: () => (call++ % 2 === 0 ? measured : projected),
    };
  };
  const inView = IN_VIEW - 20;
  const hidden = foot + FOOT_BELOW;

  it('is on the front when the measured line is in view to its end and the projection is out of view', () => {
    const front = now + 30;
    const edge = seriesEdge(
      m,
      plan,
      scale,
      big,
      crafted(
        front,
        [
          [scale.box.x, inView],
          [now, inView],
        ],
        [
          [now, hidden],
          [right, hidden],
        ]
      )
    );
    expect(edge).toEqual({ tip: front, clear: front });
  });

  it('is on the tip in the projection when the projection is in view only part of the way', () => {
    const front = now + 80;
    const edge = seriesEdge(
      m,
      plan,
      scale,
      big,
      crafted(
        front,
        [
          [scale.box.x, inView],
          [now, inView],
        ],
        [
          [now, inView],
          [now + 40, inView],
          [now + 80, hidden],
        ]
      )
    );
    expect(edge.tip).toBeGreaterThan(now + 40);
    expect(edge.tip).toBeLessThan(now + 80);
    expect(edge.clear).toBe(edge.tip);
  });

  it('is on the front when both lines are in view to their ends', () => {
    const front = now + 50;
    const edge = seriesEdge(
      m,
      plan,
      scale,
      big,
      crafted(
        front,
        [
          [scale.box.x, inView],
          [now, inView],
        ],
        [
          [now, inView],
          [now + 60, inView],
        ]
      )
    );
    expect(edge).toEqual({ tip: front, clear: front });
  });

  it('is clear everywhere when none of it is in view, and before the front has reached the projection', () => {
    expect(
      seriesEdge(
        m,
        plan,
        scale,
        big,
        crafted(
          now + 20,
          [
            [scale.box.x, hidden],
            [now, hidden],
          ],
          [
            [now, hidden],
            [right, hidden],
          ]
        )
      ).clear
    ).toBe(-Infinity);
    // The front still short of now: only the measured line is drawn.
    const early = now - 40;
    expect(
      seriesEdge(
        m,
        plan,
        scale,
        big,
        crafted(
          early,
          [
            [scale.box.x, inView],
            [now, inView],
          ],
          [
            [now, inView],
            [right, inView],
          ]
        )
      )
    ).toEqual({ tip: early, clear: early });
  });
});

describe('the entrance for small and odd series', () => {
  const finite = (v: unknown): boolean =>
    typeof v === 'number' ? Number.isFinite(v) : true;
  /** Every number in a drawn group but the gradient's far end, which may be infinite once whole. */
  const numbers = (group: Loose): number[] => {
    const out: number[] = [];
    const walk = (v: unknown): void => {
      if (typeof v === 'number') {
        out.push(v);
      } else if (Array.isArray(v)) {
        v.forEach(walk);
      } else if (v && typeof v === 'object') {
        Object.values(v).forEach(walk);
      }
    };
    walk(group.children.map((c: Loose) => c.shape));
    return out;
  };

  const cases: [string, AreaModel][] = [
    [
      'a series of one point',
      areaModel({
        series: [
          {
            id: 'one',
            label: 'one',
            points: [{ x: 0, y: 4 }],
          } as ChartSeries,
        ],
        now: 0,
      }),
    ],
    [
      'a series of two points',
      areaModel({
        series: [
          {
            id: 'two',
            label: 'two',
            points: [
              { x: 0, y: 4 },
              { x: 10, y: 6 },
            ],
          } as ChartSeries,
        ],
        now: 10,
      }),
    ],
    [
      'a series of two points, the second projected',
      areaModel({
        series: [
          {
            id: 'two',
            label: 'two',
            points: [
              { x: 0, y: 4 },
              { x: 10, y: 6, basis: 'projected' },
            ],
          } as ChartSeries,
        ],
        now: 0,
      }),
    ],
  ];

  it.each(cases)(
    'draws %s with every px finite, in view, and nothing below the foot, by each rule',
    (_name, m) => {
      for (const rule of ['fixed', 'base', 'share'] as const) {
        const { at } = build(m, rule);
        const foot = box.y + box.h + FOOT_BELOW;
        for (const t of moments(m.lines.length, 16)) {
          const item = at(t);
          for (const l of m.lines) {
            for (const name of [
              SERIES.washes,
              SERIES.lines,
              SERIES.projected,
            ]) {
              const g = item(name, l.id);
              if (!g) {
                continue;
              }
              for (const v of numbers(g)) {
                expect(finite(v)).toBe(true);
                expect(Number.isNaN(v)).toBe(false);
              }
            }
            const line = lineOf(item(SERIES.lines, l.id));
            if (line.shape.points.length) {
              for (const [x, y] of line.shape.points) {
                expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
                expect(y).toBeLessThanOrEqual(foot + 1e-9);
              }
              expect(
                line.shape.points[line.shape.points.length - 1][1]
              ).toBeLessThanOrEqual(IN_VIEW + 1e-6);
            }
          }
        }
      }
    }
  );

  it('runs the share rule with finite px that respect the foot', () => {
    const { m, at, plan } = build(model(), 'share');
    const foot = box.y + box.h + FOOT_BELOW;
    expect(plan.riseFrom).toBe('share');
    let drawn = 0;
    for (const t of moments(m.lines.length, 12)) {
      const item = at(t);
      for (const l of m.lines) {
        const line = lineOf(item(SERIES.lines, l.id));
        for (const [x, y] of line.shape.points) {
          expect(Number.isFinite(x) && Number.isFinite(y)).toBe(true);
          expect(y).toBeLessThanOrEqual(foot + 1e-9);
          drawn++;
        }
        for (const d of (
          item(SERIES.projected, l.id).children as Loose[]
        ).filter((c) => c.type === 'circle')) {
          expect(Number.isFinite(d.shape.cx + d.shape.cy)).toBe(true);
          expect(d.shape.cy).toBeLessThanOrEqual(foot + 1e-9);
        }
      }
    }
    expect(drawn).toBeGreaterThan(100);
  });
});

describe('a series that enters after the first', () => {
  it('rides its own front, not the first series’', () => {
    const { m, plan, place, at, frontOf } = build(model());
    const later = m.lines.findIndex((l) => place[l.index] > 0);
    expect(later).toBeGreaterThanOrEqual(0);
    const id = m.lines[later].id;
    const first = m.lines[place.indexOf(0)].id;
    let checked = 0;
    for (const t of moments(m.lines.length, 8)) {
      const stroke = lineOf(at(t)(SERIES.lines, id)).style.stroke;
      const front = frontOf(t, id);
      if (typeof stroke === 'string' || !Number.isFinite(front)) {
        continue;
      }
      expect(stroke.x2).toBeLessThanOrEqual(front + 1e-6);
      // It is later than the first series' by its stagger: while the first
      // is further on, this one is not carried along.
      if (frontOf(t, first) > front + 10) {
        checked++;
      }
    }
    expect(plan.staggerMs).toBeGreaterThan(0);
    expect(checked).toBeGreaterThan(3);
  });
});

describe('a replay of the entrance', () => {
  it('draws the same frames the second time through one option, and from a fresh one', () => {
    const m = model();
    const played = build(m);
    const frames = moments(m.lines.length, 40);
    const draw = (b: ReturnType<typeof build>) =>
      frames.map((t) => {
        const item = b.at(t);
        return m.lines.map((l) =>
          JSON.stringify([
            lineOf(item(SERIES.lines, l.id)),
            item(SERIES.washes, l.id),
            item(SERIES.projected, l.id),
          ])
        );
      });
    const first = draw(played);
    // Play it again, through the end and back to the start.
    played.at(Infinity);
    expect(draw(played)).toEqual(first);
    // And on an option built after.
    expect(draw(build(m))).toEqual(first);
  });
});
