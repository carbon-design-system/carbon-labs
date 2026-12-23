/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entrance as the option draws it: the option's own render functions at
// moments of the reveal's clock. The largest series first, the projected dots
// coming in a column at a time behind each series' front with the flat fill
// riding them, and the plot as it was at rest.

import { describe, expect, it } from 'vitest';
import {
  LINE_WIDTH,
  resolveChartSkin,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import type { PlotContext } from '@carbon-labs/react-charts/plot';
import {
  RISE_FROM,
  dotCascade,
  entranceEnd,
  entrancePlan,
  risenLine,
  seriesEntrance,
  staggerFor,
  startDrop,
  type RiseFrom,
} from '../components/entrance';
import { areaModel, entranceOrder } from '../components/model';
import {
  FOOT_BELOW,
  footEdge,
  SERIES,
  areaOption,
  plotBox,
  plotScale,
} from '../components/option';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const WIDTH = 400;
const HEIGHT = 300;
const api = { getWidth: () => WIDTH, getHeight: () => HEIGHT };
const box = plotBox(WIDTH, HEIGHT);

/** A series: its values at 0, 10, 20 and 30, projected after 10. */
const series = (id: string, ys: number[]): ChartSeries => ({
  id,
  label: id,
  points: ys.map((y, i) => ({
    x: i * 10,
    y,
    ...(i > 1 ? { basis: 'projected' as const } : {}),
  })),
});

/** `small` is the first series given, `big` the second: `big` enters first. */
const model = () =>
  areaModel({
    series: [
      series('small', [1, 2, 3, 2]),
      series('big', [5, 8, 9, 7]),
      series('mid', [2, 3, 6, 4]),
    ],
    now: 10,
  });

/** The option at a moment of the reveal's clock (null: at rest, `Infinity`: settled). */
function drawAt(
  t: number,
  level: PlotContext['level'] = 'full',
  rule: RiseFrom = RISE_FROM,
  m: ReturnType<typeof model> = model()
) {
  const plan = entrancePlan(m.lines.length, rule);
  const context = {
    theme: 'light',
    skin: resolveChartSkin('light'),
    level,
    reveal: { t, travel: () => ({ duration: 0 }) },
    dissolve: () => 1,
  } as unknown as PlotContext;
  const option = areaOption(m, context, {
    view: m.extent,
    plan,
    hoverSlots: m.slots,
    instant: true,
  }) as unknown as { series: Loose[] };
  const item = (name: string, id: string) => {
    const s = option.series.find((o) => o.id === name)!;
    return s.renderItem(
      { dataIndex: s.data.findIndex((d: Loose) => d.id === id) },
      api
    );
  };
  return { m, plan, item, scale: plotScale(m, m.extent, WIDTH, HEIGHT) };
}

const polygons = (group: Loose) =>
  group.children.filter((c: Loose) => c.type === 'polygon');
const dots = (group: Loose) =>
  group.children.filter((c: Loose) => c.type === 'circle');
const top = (group: Loose) =>
  group.children.find((c: Loose) => c.name === 'top');
const rightmost = (points: number[][]) =>
  points.length ? Math.max(...points.map((p) => p[0])) : -Infinity;

describe('the drawn entrance of many series', () => {
  it('starts the largest series first, then the others by peak', () => {
    const { m, plan } = drawAt(0);
    const place = entranceOrder(m);
    expect(m.lines.map((l, i) => [l.id, place[i]])).toEqual([
      ['small', 2],
      ['big', 0],
      ['mid', 1],
    ]);
    // Half a stagger in: the largest is on its way; the next two have not
    // started, and have drawn nothing.
    const early = drawAt(plan.staggerMs / 2);
    const lineOf = (draw: typeof early, id: string) =>
      draw.item(SERIES.lines, id).children[0].shape.points.length;
    expect(lineOf(early, 'big')).toBeGreaterThan(0);
    expect(lineOf(early, 'mid')).toBe(0);
    expect(lineOf(early, 'small')).toBe(0);
    // A stagger and a little more: the second has begun (drawn once its
    // first vertex has come up over the foot), the third not.
    const later = drawAt(plan.staggerMs + 60);
    expect(lineOf(later, 'mid')).toBeGreaterThan(0);
    expect(lineOf(later, 'small')).toBe(0);
    // Two staggers in: the third begins.
    expect(lineOf(drawAt(2 * plan.staggerMs + 60), 'small')).toBeGreaterThan(0);
  });

  it('lands every series at the stagger-compressed end, and draws the rest after it', () => {
    const { m, plan } = drawAt(0);
    expect(m.lines).toHaveLength(3);
    expect(entranceEnd(plan)).toBe(660 + 2 * staggerFor(3));
    const settled = drawAt(entranceEnd(plan));
    // At the end every series is at rest: the dotted line whole, no dots.
    for (const l of settled.m.lines) {
      const g = settled.item(SERIES.projected, l.id);
      expect(dots(g)).toHaveLength(0);
      expect(top(g).shape.points.length).toBe(l.projected.length);
    }
  });
});

describe('the projected dots in the drawn entrance', () => {
  const id = 'big';

  it('draws nothing of a series’ projection before its front has passed now', () => {
    const { item } = drawAt(10);
    const g = item(SERIES.projected, id);
    expect(dots(g)).toHaveLength(0);
    expect(top(g).shape.points).toEqual([]);
    expect(polygons(g).every((p: Loose) => p.shape.points.length === 0)).toBe(
      true
    );
  });

  it('brings in dots as the front passes them, left to right, popping over their own clock', () => {
    const { plan, scale } = drawAt(0);
    // The front a little past now: the dots after now are coming in.
    const t = plan.travelMs * 0.8;
    const g = drawAt(t).item(SERIES.projected, id);
    const popping = dots(g);
    const cascade = dotCascade(plan, box, t, 0)!;
    expect(cascade.front).toBeGreaterThan(scale.xNow);
    expect(popping.length).toBeGreaterThan(0);
    // Each popping dot is behind the front and after the settled dots, in
    // order from now, round and the line's width at most, its opacity its pop.
    let last = -Infinity;
    let lastOpacity = 1;
    for (const d of popping) {
      const { cx, cy, r } = d.shape;
      expect(cx).toBeGreaterThan(last);
      expect(cx).toBeGreaterThan(cascade.settled);
      expect(cx).toBeLessThanOrEqual(cascade.front);
      expect(d.style.opacity).toBeCloseTo(cascade.pop(cx), 9);
      expect(d.style.opacity).toBeLessThanOrEqual(lastOpacity + 1e-9);
      expect(r).toBeLessThanOrEqual(LINE_WIDTH / 2);
      expect(r).toBeGreaterThan(0);
      expect(cy).toBeGreaterThan(0);
      last = cx;
      lastOpacity = d.style.opacity;
    }
    // The dots that are in are the dotted line, as at rest.
    const line = top(g);
    expect(line.style.lineDash).toEqual([0, 4]);
    expect(line.style.lineCap).toBe('round');
    expect(rightmost(line.shape.points)).toBeLessThanOrEqual(
      cascade.settled + 1e-9
    );
    // Nothing is drawn twice: no popping dot sits on the settled line.
    expect(rightmost(line.shape.points)).toBeLessThanOrEqual(
      popping[0].shape.cx
    );
    // No random scatter: the same moment draws the same dots.
    const again = drawAt(t).item(SERIES.projected, id);
    expect(dots(again).map((d: Loose) => d.shape)).toEqual(
      popping.map((d: Loose) => d.shape)
    );
  });

  it('lays the flat fill on the line’s front: whole behind its soft edge, in slices across it, none stronger than the flat alpha', () => {
    const alphaOf = (fill: string) =>
      Number(/rgba?\([^)]*?,\s*([\d.]+)\)$/.exec(fill)?.[1] ?? 1);
    const right = (p: Loose) =>
      Math.max(...p.shape.points.map((pt: number[]) => pt[0]));
    for (const k of [0.3, 0.5, 0.7, 0.85, 0.95]) {
      const t = entrancePlan(3).travelMs * k + 80;
      const { plan, item } = drawAt(t);
      const cascade = dotCascade(plan, box, t, 0)!;
      const g = item(SERIES.projected, id);
      const fills = polygons(g).filter((p: Loose) => p.shape.points.length);
      expect(fills.length).toBeGreaterThan(0);
      for (const p of fills) {
        const alpha = alphaOf(p.style.fill);
        // Never past the front but by a slice's width (the last slice is
        // clear there), and never over the flat low alpha.
        expect(right(p)).toBeLessThanOrEqual(cascade.front + plan.softPx / 4);
        expect(alpha).toBeLessThanOrEqual(0.07 + 1e-9);
        if (p.name === 'body') {
          // Whole behind the soft edge.
          expect(right(p)).toBeLessThanOrEqual(cascade.front - plan.softPx + 1);
          expect(alpha).toBeCloseTo(0.07, 6);
        }
      }
      // Each dot is in at most its full strength.
      for (const d of dots(g)) {
        expect(d.style.opacity).toBeLessThanOrEqual(1);
        expect(d.style.opacity).toBeGreaterThan(0);
      }
    }
  });

  it('is whole when the series’ clock ends: the dotted line over the fill, no tail', () => {
    const { plan, m } = drawAt(0);
    // The clock of the series that enters first.
    const end = drawAt(plan.frontMs).item(SERIES.projected, id);
    expect(dots(end)).toHaveLength(0);
    expect(top(end).shape.points.length).toBe(
      m.lines.find((l) => l.id === id)!.projected.length
    );
    expect(polygons(end)).toHaveLength(1);
  });

  it('puts each coming-in dot on the line’s own drop: never above its place, never lower than the line is', () => {
    const { plan } = drawAt(0);
    const t = plan.travelMs * 0.8;
    const g = drawAt(t).item(SERIES.projected, id);
    const rest = drawAt(Infinity).item(SERIES.projected, id);
    const resting = top(rest).shape.points as number[][];
    const cascade = dotCascade(plan, box, t, 0)!;
    const popping = dots(g);
    expect(popping.length).toBeGreaterThan(0);
    const yAt = (x: number) => {
      for (let i = 1; i < resting.length; i++) {
        const [x0, y0] = resting[i - 1];
        const [x1, y1] = resting[i];
        if (x <= x1) {
          return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        }
      }
      return resting[resting.length - 1][1];
    };
    for (const d of popping) {
      const drop = d.shape.cy - yAt(d.shape.cx);
      // It comes up from below: lower on screen than at rest, by at most
      // the line's own drop there.
      expect(drop).toBeGreaterThanOrEqual(-1e-6);
      const foot = box.y + box.h + FOOT_BELOW;
      const y = yAt(d.shape.cx);
      expect(drop).toBeLessThanOrEqual(
        cascade.lift(d.shape.cx, startDrop(plan, box, y, foot)) + 1e-6
      );
    }
  });

  it('draws a dot cascade only at the full level: reduced and none draw it whole at rest', () => {
    for (const level of ['reduced', 'none'] as const) {
      const { item, m } = drawAt(120, level);
      const g = item(SERIES.projected, id);
      expect(dots(g)).toHaveLength(0);
      expect(top(g).shape.points.length).toBe(
        m.lines.find((l) => l.id === id)!.projected.length
      );
    }
  });
});

describe('the baseline as a mask', () => {
  // The foot's gridline is the row [276, 277) on a 400 by 300 chart: the
  // plot's baseline is 276, and nothing is drawn from 277 down.
  const EDGE = 277;
  const ids = ['small', 'big', 'mid'];
  const named = [SERIES.washes, SERIES.lines, SERIES.projected];
  /** The moments sampled: from the first frame to past the last series' front. */
  const moments = () => {
    const plan = entrancePlan(3);
    const out: number[] = [];
    for (let t = 0; t <= plan.frontMs + 3 * plan.staggerMs; t += 8) {
      out.push(t);
    }
    return [...out, Infinity];
  };

  it('ends every drawn group\u2019s clip on the foot\u2019s row, across the plot, at every moment', () => {
    expect(footEdge(box)).toBe(EDGE);
    for (const t of moments()) {
      const { item } = drawAt(t);
      for (const name of named) {
        for (const id of ids) {
          const clip = item(name, id).clipPath;
          expect(clip.type).toBe('rect');
          expect(clip.shape.x).toBe(box.x);
          expect(clip.shape.width).toBe(box.w);
          expect(clip.shape.y + clip.shape.height).toBe(EDGE);
          // Room above for a line's width, none below.
          expect(clip.shape.y).toBeLessThan(box.y);
        }
      }
    }
  });

  it.each(['base', 'fixed'] as const)(
    'starts a vertex where its whole stroke is under the clip, and a dot where it is too, by the %s rule',
    (rule) => {
      // The lowest a point is drawn is the foot; its stroke or radius reaches
      // no higher than the clip's edge, so it shows only once it is above it.
      const foot = box.y + box.h + FOOT_BELOW;
      expect(foot - LINE_WIDTH / 2).toBeGreaterThanOrEqual(EDGE);
      // A series that rests on the baseline: its vertices and dots start at
      // the foot, whatever the rule, so they are the ones the clip hides.
      const withFlat = () =>
        areaModel({
          series: [
            series('small', [1, 2, 3, 2]),
            series('big', [5, 8, 9, 7]),
            series('mid', [2, 3, 6, 4]),
            series('flat', [0, 0, 0, 0]),
          ],
          now: 10,
        });
      const every = [...ids, 'flat'];
      const plan = entrancePlan(4, rule);
      const times: number[] = [];
      for (let t = 0; t <= plan.frontMs + 4 * plan.staggerMs; t += 8) {
        times.push(t);
      }
      times.push(Infinity);
      const inView = footEdge(box) + LINE_WIDTH / 2;
      let tips = 0;
      let flatDotsSeen = 0;
      let first = true;
      for (const t of times) {
        const { item } = drawAt(t, 'full', rule, withFlat());
        for (const id of every) {
          const line = item(SERIES.lines, id).children.find(
            (c: Loose) => c.name === 'line'
          );
          const points: number[][] = line.shape.points;
          for (const [, y] of points) {
            expect(y).toBeLessThanOrEqual(foot + 1e-9);
          }
          if (points.length && Number.isFinite(t)) {
            // The last of the line drawn is the last of it in view: its
            // stroke reaches above the clip's edge, and nothing past it is
            // drawn to be clipped.
            expect(points[points.length - 1][1]).toBeLessThanOrEqual(
              inView + 1e-6
            );
            tips++;
          }
          const coming = dots(item(SERIES.projected, id));
          for (const d of coming) {
            expect(d.shape.cy).toBeLessThanOrEqual(foot + 1e-9);
            if (d.shape.cy >= foot - 3) {
              expect(d.shape.cy - d.shape.r).toBeGreaterThanOrEqual(
                EDGE - 1e-6
              );
            }
          }
          if (id === 'flat' && coming.length && first) {
            // The first dots of a series that rests on the baseline are
            // only just coming up over the clip: no more than a px of them.
            first = false;
            flatDotsSeen = coming.length;
            for (const d of coming) {
              expect(d.shape.cy - d.shape.r).toBeGreaterThanOrEqual(EDGE - 1);
            }
          }
        }
      }
      // The assertions above ran: a test that finds nothing to look at fails.
      expect(tips).toBeGreaterThan(20);
      expect(flatDotsSeen).toBeGreaterThan(0);
    }
  );

  it('brings the dots up from the foot, below the baseline, by the base rule: they are not cut off at it', () => {
    let lowest = -Infinity;
    for (const t of moments()) {
      const { item } = drawAt(t, 'full', 'base');
      for (const id of ids) {
        for (const d of dots(item(SERIES.projected, id))) {
          lowest = Math.max(lowest, d.shape.cy);
        }
      }
    }
    // Past the baseline (276) into the foot's drop, within the foot.
    expect(lowest).toBeGreaterThan(box.y + box.h + 1);
    expect(lowest).toBeLessThanOrEqual(box.y + box.h + FOOT_BELOW + 1e-6);
  });

  it('never lays a vertex below the foot, even one whose value is below the plot', () => {
    const plan = entrancePlan(1);
    const baseY = box.y + box.h;
    const foot = baseY + FOOT_BELOW;
    const state = seriesEntrance(plan, box, plan.frontMs * 0.5, 0);
    const line: [number, number][] = [
      [box.x, baseY - 40],
      [box.x + 80, foot + 25],
      [box.x + 200, baseY - 10],
    ];
    const risen = risenLine(plan, box, state, line, baseY, FOOT_BELOW);
    expect(risen.length).toBeGreaterThan(0);
    for (const [, y] of risen) {
      expect(y).toBeLessThanOrEqual(foot + 1e-9);
    }
  });

  it('starts each vertex the family’s rise below its place by default, and keeps the foot start as a rule', () => {
    expect(RISE_FROM).toBe('fixed');
    expect(entrancePlan(3).riseFrom).toBe('fixed');
    expect(entrancePlan(1).riseFrom).toBe('fixed');
    expect(entrancePlan(1, 'base').riseFrom).toBe('base');
  });
});
