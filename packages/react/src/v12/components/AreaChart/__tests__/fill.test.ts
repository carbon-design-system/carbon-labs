/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The fill option as the option draws it: `wash` (the default) is the chart
// as it was, and `none` leaves the wash and the projected solid out and
// keeps everything else: the lines, the dotted projection, the soft edge on
// the stroke and the dots, the rise of the vertices, the rule and the
// hover. At rest, and at the reduced and none levels, both draw the same
// lines.

import { describe, expect, it } from 'vitest';
import {
  CHART_DESIGN,
  resolveChartSkin,
  roleColor,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import type { PlotContext } from '@carbon-labs/react-charts/plot';
import { entrancePlan } from '../components/entrance';
import { areaModel, type AreaModel } from '../components/model';
import { FOOT_BELOW, SERIES, areaOption, plotBox } from '../components/option';
import { areaSwatch } from '../components/text';
import type { AreaFill } from '../components/types';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const WIDTH = 400;
const HEIGHT = 300;
const api = { getWidth: () => WIDTH, getHeight: () => HEIGHT };
const box = plotBox(WIDTH, HEIGHT);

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

/** The option over a reveal whose time can be moved, as the plot's frames move it. */
function build(
  m: AreaModel,
  fill?: AreaFill,
  level: PlotContext['level'] = 'full'
) {
  const plan = entrancePlan(m.lines.length);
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
    ...(fill ? { fill } : {}),
  }) as unknown as { series: Loose[] };
  const at = (t: number) => {
    reveal.t = t;
    return (name: string, id: string): Loose => {
      const s = option.series.find((o) => o.id === name)!;
      return s.renderItem(
        { dataIndex: s.data.findIndex((d: Loose) => d.id === id) },
        api
      );
    };
  };
  return { option, plan, at };
}

const moments = (count: number, step = 12) => {
  const plan = entrancePlan(count);
  const out: number[] = [0];
  for (let t = step; t < plan.frontMs + count * plan.staggerMs; t += step) {
    out.push(t);
  }
  out.push(Infinity);
  return out;
};

/** What a polygon in a group is: a wash's, or a projected solid's. */
const polygons = (group: Loose): Loose[] =>
  (group.children as Loose[]).filter((c) => c.type === 'polygon');
const lineOf = (group: Loose) =>
  group.children.find((c: Loose) => c.name === 'line');
const numbers = (v: unknown, out: number[] = []): number[] => {
  if (typeof v === 'number') {
    out.push(v);
  } else if (Array.isArray(v)) {
    v.forEach((x) => numbers(x, out));
  } else if (v && typeof v === 'object') {
    Object.values(v).forEach((x) => numbers(x, out));
  }
  return out;
};

describe('a region under gray fills', () => {
  it('has a light hairline at each end, the gridlines’ color', () => {
    const skin = resolveChartSkin('light');
    const m = areaModel({
      series: [series('a', [1, 2, 3, 2])],
      regions: [{ from: 10, to: 20, label: 'Maintenance' }],
    });
    const grid = build(m).at(Infinity)(SERIES.grid, 'grid');
    // The upright lines: the gridlines lie flat.
    const ends = (grid.children as Loose[]).filter(
      (c) => c.type === 'line' && c.shape.x1 === c.shape.x2
    );
    expect(ends).toHaveLength(2);
    for (const end of ends) {
      expect(end.style.stroke).toBe(roleColor(skin, CHART_DESIGN.color.grid));
      expect(end.style.stroke).not.toBe(
        roleColor(skin, CHART_DESIGN.color.rule)
      );
    }
  });
});

describe('the default fill', () => {
  it('is the wash: naming it changes nothing in what is drawn', () => {
    const m = model();
    const plain = build(m);
    const named = build(m, 'wash');
    expect(named.option.series.map((s) => [s.id, s.data.length])).toEqual(
      plain.option.series.map((s) => [s.id, s.data.length])
    );
    const names = [SERIES.washes, SERIES.projected, SERIES.lines];
    for (const t of moments(m.lines.length, 24)) {
      for (const name of names) {
        for (const l of m.lines) {
          expect(JSON.stringify(named.at(t)(name, l.id))).toBe(
            JSON.stringify(plain.at(t)(name, l.id))
          );
        }
      }
    }
  });

  it('draws a wash under each measured line and a solid under the projection', () => {
    const { at, option } = build(model());
    const washes = option.series.find((s) => s.id === SERIES.washes)!;
    expect(washes.data).toHaveLength(3);
    for (const id of ['small', 'big']) {
      expect(polygons(at(Infinity)(SERIES.washes, id))).toHaveLength(1);
      expect(polygons(at(Infinity)(SERIES.projected, id))).toHaveLength(1);
    }
  });
});

describe('fill none', () => {
  it('keeps the series and leaves the wash series empty', () => {
    const { option } = build(model(), 'none');
    expect(option.series.map((s) => s.id)).toEqual(
      build(model()).option.series.map((s) => s.id)
    );
    expect(option.series.find((s) => s.id === SERIES.washes)!.data).toEqual([]);
    for (const name of [SERIES.lines, SERIES.projected]) {
      expect(option.series.find((s) => s.id === name)!.data).toHaveLength(3);
    }
  });

  it('draws no wash and no projected solid at rest, and keeps the dotted line', () => {
    const m = model();
    const { at } = build(m, 'none');
    const item = at(Infinity);
    for (const l of m.lines) {
      const projected = item(SERIES.projected, l.id);
      expect(polygons(projected)).toHaveLength(0);
      const top = projected.children.find((c: Loose) => c.name === 'top');
      expect(top.style.lineDash).toEqual([0, expect.any(Number)]);
      expect(top.shape.points).toHaveLength(l.projected.length);
      // The line is as it is with the wash.
      expect(lineOf(item(SERIES.lines, l.id)).shape.points).toHaveLength(
        l.measured.length
      );
    }
  });

  it('draws no wash and no solid in any frame of the entrance, and the same strokes and dots as with the wash', () => {
    const m = model();
    const washed = build(m, 'wash');
    const bare = build(m, 'none');
    let edges = 0;
    let dots = 0;
    for (const t of moments(m.lines.length)) {
      for (const l of m.lines) {
        const projected = bare.at(t)(SERIES.projected, l.id);
        expect(polygons(projected)).toHaveLength(0);
        // The stroke and the dots: the same, soft edge and rise included.
        const line = lineOf(bare.at(t)(SERIES.lines, l.id));
        expect(JSON.stringify(line)).toBe(
          JSON.stringify(lineOf(washed.at(t)(SERIES.lines, l.id)))
        );
        if (typeof line.style.stroke !== 'string') {
          edges++;
        }
        const keep = (g: Loose) =>
          JSON.stringify(
            (g.children as Loose[]).filter((c) => c.type !== 'polygon')
          );
        expect(keep(projected)).toBe(
          keep(washed.at(t)(SERIES.projected, l.id))
        );
        dots += projected.children.filter(
          (c: Loose) => c.type === 'circle'
        ).length;
      }
    }
    // The soft edge was in play, and dots came in on it.
    expect(edges).toBeGreaterThan(5);
    expect(dots).toBeGreaterThan(5);
  });

  it('draws every number finite and nothing below the foot, at every frame', () => {
    const m = model();
    const { at } = build(m, 'none');
    const foot = box.y + box.h + FOOT_BELOW;
    for (const t of moments(m.lines.length, 8)) {
      for (const l of m.lines) {
        for (const name of [SERIES.lines, SERIES.projected]) {
          const group = at(t)(name, l.id);
          for (const v of numbers(group.children.map((c: Loose) => c.shape))) {
            expect(Number.isFinite(v)).toBe(true);
          }
          for (const c of group.children as Loose[]) {
            for (const [, y] of (c.shape.points ?? []) as number[][]) {
              expect(y).toBeLessThanOrEqual(foot + 1e-9);
            }
            if (c.type === 'circle') {
              expect(c.shape.cy).toBeLessThanOrEqual(foot + 1e-9);
            }
          }
        }
      }
    }
  });

  it('draws the same lines at the reduced and none levels, with no wash', () => {
    for (const level of ['reduced', 'none'] as const) {
      const m = model();
      const washed = build(m, 'wash', level);
      const bare = build(m, 'none', level);
      for (const t of [0, 60, 300]) {
        for (const l of m.lines) {
          expect(polygons(bare.at(t)(SERIES.projected, l.id))).toHaveLength(0);
          expect(JSON.stringify(bare.at(t)(SERIES.lines, l.id))).toBe(
            JSON.stringify(washed.at(t)(SERIES.lines, l.id))
          );
        }
      }
    }
  });

  it('keeps the grid, the rule and the hover columns', () => {
    const m = model();
    const washed = build(m, 'wash');
    const bare = build(m, 'none');
    for (const [name, id] of [
      [SERIES.grid, 'grid'],
      [SERIES.rule, 'rule'],
    ] as const) {
      expect(JSON.stringify(bare.at(Infinity)(name, id))).toBe(
        JSON.stringify(washed.at(Infinity)(name, id))
      );
    }
    expect(bare.option.series.find((s) => s.id === SERIES.hover)!.data).toEqual(
      washed.option.series.find((s) => s.id === SERIES.hover)!.data
    );
  });
});

describe('the legend key', () => {
  const ink = { line: '#111', wash: '#222', projected: '#111' };

  it('is the line over its wash by default, and the line alone without one', () => {
    expect(areaSwatch(ink)).toBe(areaSwatch(ink, true));
    expect(areaSwatch(ink)).toContain('<rect');
    const bare = areaSwatch(ink, false);
    expect(bare).not.toContain('<rect');
    expect(bare).toContain('<line');
  });
});
