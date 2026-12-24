/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// Where neutral shades give way to hues, where a status mark sits, what the
// key and the plot's name hold, and what a v11 theme keeps.

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import {
  CHART_DESIGN,
  chartStatusEdge,
  paletteSeriesByMark,
  resolveChartSkin,
  roleColor,
  type ChartSeries,
} from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { barModel } from '../components/model';
import {
  barBoxes,
  clearLabel,
  fillOf,
  huedSeries,
  measuredColor,
  modelHued,
  SERIES,
  statusBoxes,
} from '../components/option';
import { statusesOf } from '../components/status';
import { installPlotDom, type PlotDom } from './plot-dom';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Kind = 'success' | 'warning' | 'danger';

const series = (
  id: string,
  kinds: Record<number, Kind> = {},
  basis: 'measured' | 'projected' = 'measured'
): ChartSeries => ({
  id,
  label: id,
  points: [40, 60, 50].map((y, x) => ({
    x,
    y,
    basis,
    ...(kinds[x] ? { kind: kinds[x] } : null),
  })),
});

const rows = (extra: Partial<BarChartProps> = {}): BarChartProps => ({
  title: 'Jobs',
  series: [series('a'), series('b')],
  layout: 'stacked',
  orientation: 'horizontal',
  categories: ['North', 'South', 'East'],
  ...extra,
});

let dom: PlotDom;

beforeEach(() => {
  dom = installPlotDom();
  Element.prototype.getAnimations ??= () => [];
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  };
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

const api = {
  coord: ([x, y]: number[]) => [x * 3, 300 - y * 3],
  getWidth: () => 400,
  getHeight: () => 300,
};

function bars(): Loose[] {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const drawn = (chart.getOption() as Loose).series.find(
    (s: Loose) => s.id === SERIES.bars
  );
  return drawn.data.map((_: unknown, dataIndex: number) =>
    drawn.renderItem({ dataIndex }, api)
  );
}

const mount = (props: BarChartProps, theme = 'cds--v12-light') =>
  render(
    <div className={theme}>
      <BarChart {...props} />
    </div>
  );

/** The theme as a v11 one, as the chart reads it from the stylesheet. */
function v11() {
  const style = document.createElement('style');
  style.textContent = '* { --cds-chart-classic: none; }';
  document.head.appendChild(style);
}

describe('neutral shades and hues', () => {
  it('gives horizontal stacks hues only where a projection is drawn', () => {
    const hued = (projected: boolean) =>
      huedSeries('stacked', 'horizontal', 2, { projected });
    expect(hued(false)).toBe(false);
    expect(hued(true)).toBe(true);

    const model = (basis: 'measured' | 'projected') =>
      barModel({
        series: [series('a'), series('b', {}, basis)],
        layout: 'stacked',
        orientation: 'horizontal',
      });
    expect(modelHued(model('measured'))).toBe(false);
    expect(modelHued(model('projected'))).toBe(true);
    // A v11 theme takes the hues either way.
    const classic = resolveChartSkin('light', undefined, true);
    expect(modelHued(model('measured'), classic)).toBe(true);
  });

  it('leaves the hues that read as a status out of a chart that shows one', () => {
    const four = (kinds: Record<number, Kind>) =>
      barModel({
        series: [series('a', kinds), series('b'), series('c'), series('d')],
        layout: 'grouped',
      });
    const skin = resolveChartSkin('light');
    const inks = (kinds: Record<number, Kind>) =>
      [1, 2, 3].map((i) =>
        measuredColor(four(kinds), undefined, skin, 'light', i)
      );
    const plain = paletteSeriesByMark('light', 4).large.slice(1);
    const clear = paletteSeriesByMark('light', 4, {
      showsStatus: true,
    }).large.slice(1);
    expect(clear).not.toEqual(plain);
    expect(inks({})).toEqual(plain);
    expect(inks({ 1: 'danger' })).toEqual(clear);
  });
});

describe('the projected color', () => {
  it('is the muted text color in v12, and the accent in v11', () => {
    const v12 = resolveChartSkin('light');
    const old = resolveChartSkin('light', () => ' none ');
    expect(roleColor(v12, CHART_DESIGN.color.projected)).not.toBe(v12.accent);
    expect(roleColor(v12, CHART_DESIGN.color.projected)).toBe(v12.inkSoft);
    expect(roleColor(old, CHART_DESIGN.color.projected)).toBe(old.accent);
  });
});

describe('a warning’s edge', () => {
  it('is drawn on a light card only, and not in v11', () => {
    const v12 = resolveChartSkin('light');
    const old = resolveChartSkin('light', undefined, true);
    expect(chartStatusEdge('warning', 'light', v12)).not.toBeNull();
    expect(chartStatusEdge('warning', 'dark', v12)).toBeNull();
    expect(chartStatusEdge('danger', 'light', v12)).toBeNull();
    expect(chartStatusEdge('warning', 'light', old)).toBeNull();
  });
});

describe('a status mark in a stack', () => {
  it.each(['vertical', 'horizontal'] as const)(
    'sits inside its own segment, %s',
    (orientation) => {
      mount(
        rows({
          orientation,
          series: [series('a', { 1: 'danger' }), series('b')],
        })
      );
      const marked = bars().find(
        (bar) => !bar.children[3].children[1].invisible
      )!;
      const rect = marked.children[0].shape;
      for (const [x, y] of marked.children[3].children[1].shape.points) {
        expect(x).toBeGreaterThanOrEqual(rect.x);
        expect(x).toBeLessThanOrEqual(rect.x + rect.width);
        expect(y).toBeGreaterThanOrEqual(rect.y);
        expect(y).toBeLessThanOrEqual(rect.y + rect.height);
      }
    }
  );
});

describe('a status mark on a bar too short to hold it', () => {
  /** The status shapes drawn, and their bars' rects: slot 0's alone here. */
  const shortOnes = () =>
    bars()
      .filter((bar) => !bar.children[3].children[1].invisible)
      .map((bar) => ({
        rect: bar.children[0].shape,
        points: bar.children[3].children[1].shape.points as number[][],
      }));
  const short = (id: string, value: number, kinds = true): ChartSeries => ({
    id,
    label: id,
    points: [value, 60, 50].map((y, x) => ({
      x,
      y,
      ...(kinds && x === 0 ? { kind: 'danger' as const } : null),
    })),
  });
  /** A shape's span along the value axis. */
  const span = (points: number[][], axis: number) => {
    const at = points.map((p) => p[axis]);
    return [Math.min(...at), Math.max(...at)];
  };

  it.each([
    ['vertical', 1],
    ['vertical', -1],
    ['horizontal', 1],
  ] as const)('sits past its end, %s %d', (orientation, sign) => {
    // Room under a bar below zero: at the domain's floor the labels are.
    const domain = sign < 0 ? ([-20, 60] as const) : undefined;
    mount(rows({ orientation, domain, series: [short('a', sign)] }));
    const [{ rect, points }] = shortOnes();
    const [lo, hi] = span(points, orientation === 'vertical' ? 1 : 0);
    if (orientation === 'horizontal') {
      expect(lo).toBeGreaterThan(rect.x + rect.width);
    } else if (sign > 0) {
      expect(hi).toBeLessThan(rect.y);
    } else {
      expect(lo).toBeGreaterThan(rect.y + rect.height);
    }
  });

  describe('a planned limit past the bar’s end', () => {
    /**
     * The shapes' spans and their column's end, all outward from the baseline
     * in px, and the limit: `ratio` times the values' sum.
     */
    const drawn = (
      orientation: 'vertical' | 'horizontal',
      values: number[],
      ratio: number
    ) => {
      const sum = values.reduce((a, b) => a + b, 0);
      mount(
        rows({
          orientation,
          layout: values.length > 1 ? 'stacked' : 'single',
          // Room under a bar below zero: at the domain's floor the labels are.
          domain: sum < 0 ? [-20, 60] : undefined,
          series: values.map((value, i) => short(`s${i}`, value)),
          reference: { value: sum * ratio, label: 'Planned limit' },
        })
      );
      const shapes = shortOnes();
      const axis = orientation === 'vertical' ? 1 : 0;
      // Up and rightward are outward, down and leftward for a value below 0.
      const way = (axis ? -1 : 1) * Math.sign(sum);
      const out = (points: number[][]) =>
        span(points, axis)
          .map((px) => way * px)
          .sort((a, b) => a - b);
      const edges = (rect: (typeof shapes)[number]['rect']) =>
        (axis
          ? [rect.y, rect.y + rect.height]
          : [rect.x, rect.x + rect.width]
        ).map((px) => way * px);
      const base = Math.min(...shapes.flatMap(({ rect }) => edges(rect)));
      const end = Math.max(...shapes.flatMap(({ rect }) => edges(rect))) - base;
      return {
        end,
        line: end * ratio,
        spans: shapes.map(({ points }) => out(points).map((v) => v - base)),
      };
    };

    it.each([
      ['vertical', 3],
      ['vertical', -3],
      ['horizontal', 3],
      ['horizontal', -3],
    ] as const)(
      'keeps a short bar’s shape on it, short of the line, %s %d',
      (orientation, value) => {
        // The line is one bar's length past the end.
        const { spans, end, line } = drawn(orientation, [value], 2);
        const [[lo, hi]] = spans;
        expect((lo + hi) / 2).toBeLessThanOrEqual(end + 0.5);
        expect(hi).toBeLessThan(line);
      }
    );

    it.each(['vertical', 'horizontal'] as const)(
      'keeps both shapes of a stack on their segments, %s',
      (orientation) => {
        const { spans, end } = drawn(orientation, [2, 2], 2);
        expect(spans).toHaveLength(2);
        for (const [lo, hi] of spans) {
          expect((lo + hi) / 2).toBeLessThanOrEqual(end);
        }
      }
    );

    it.each(['vertical', 'horizontal'] as const)(
      'sends past a stack only what fits under the line, %s',
      (orientation) => {
        // 12px of column, and 36px to the line: room for one shape past it.
        const { spans, end, line } = drawn(orientation, [2, 2], 3);
        const past = spans.filter(([lo, hi]) => (lo + hi) / 2 > end);
        expect(past).toHaveLength(1);
        for (const [, hi] of spans) {
          expect(hi).toBeLessThan(line);
        }
      }
    );
  });

  it('stacks the shapes of two short segments past the column', () => {
    mount(
      rows({ orientation: 'vertical', series: [short('a', 1), short('b', 1)] })
    );
    const [first, second] = shortOnes();
    const [low] = span(first.points, 1);
    const [, high] = span(second.points, 1);
    expect(high).toBeLessThan(low);
    // Past the column's end, not the segment's own.
    expect(span(first.points, 1)[1]).toBeLessThan(second.rect.y);
  });

  it.each([
    ['a taller segment', 1, 60, 30, {}],
    ['a short one with no shape', 1, 1, 30, {}],
    ['a segment too long for it, at the line', 4.5, 60, 4.5, {}],
  ] as const)('stays on its segment under %s', (_name, a, b, value) => {
    mount(
      rows({
        orientation: 'vertical',
        series: [short('a', a), short('b', b, false)],
        reference: { value, label: 'Planned limit' },
      })
    );
    const [{ rect, points }] = shortOnes();
    const [lo, hi] = span(points, 1);
    expect((lo + hi) / 2).toBeGreaterThanOrEqual(rect.y);
    expect((lo + hi) / 2).toBeLessThanOrEqual(rect.y + rect.height);
  });

  it('leaves a short segment at the top of a taller one', () => {
    mount(
      rows({
        orientation: 'vertical',
        series: [short('a', 60, false), short('b', 1)],
      })
    );
    const [{ rect, points }] = shortOnes();
    expect(span(points, 1)[1]).toBeLessThan(rect.y);
  });

  describe.each(['vertical', 'horizontal'] as const)(
    'a longer bar ending near the limit, %s',
    (orientation) => {
      const axis = orientation === 'vertical' ? 1 : 0;
      /** The shape's span outward from the baseline, and a value's px so. */
      const drawn = (value: number, limit: number) => {
        mount(
          rows({
            orientation,
            // Single bars: the shape is centered on the end by default.
            layout: 'single',
            series: [short('a', value)],
            reference: { value: limit, label: 'Planned limit' },
          })
        );
        const [{ points }] = shortOnes();
        const out = (px: number) => (axis ? 300 - px : px);
        const [lo, hi] = span(points, axis)
          .map(out)
          .sort((p, q) => p - q);
        return { lo, hi, end: value * 3, line: limit * 3 };
      };

      it('has its shape inside it, clear of the line', () => {
        // The line is 3px past a 30px bar's end.
        const { lo, hi, end, line } = drawn(10, 11);
        expect(hi).toBeLessThanOrEqual(end);
        expect(lo).toBeGreaterThan(0);
        expect(hi).toBeLessThan(line - 1.5);
      });

      it('keeps its shape on it where the line is at its end', () => {
        // 13.5px: too short to hold the shape inside, clear of the line.
        const { lo, hi, end, line } = drawn(4.5, 4.5);
        expect((lo + hi) / 2).toBeCloseTo(end / 2);
        expect(hi).toBeLessThan(line + 1);
      });

      it('has its shape past a line it is already over', () => {
        // 15px, with the line 1px inside its end.
        const { lo, end, line } = drawn(5, 4.7);
        expect(lo).toBeGreaterThan(line + 1.5);
        expect(lo).toBeGreaterThan(end);
      });
    }
  );

  describe('with no room past the bar', () => {
    const stack = (orientation: 'vertical' | 'horizontal', values: number[]) =>
      rows({
        orientation,
        domain: [0, 100],
        series: values.map((value, i) =>
          short(`s${i}`, value, i > 0 || values.length === 1)
        ),
      });

    it('keeps a row’s shape on its segment, its value in the card', () => {
      mount(stack('horizontal', [99, 1]));
      const [{ rect, points }] = shortOnes();
      const [lo, hi] = span(points, 0);
      expect((lo + hi) / 2).toBeLessThanOrEqual(rect.x + rect.width);
      // The value starts where it would with no shape in the row.
      const left = () =>
        document.querySelector<HTMLElement>('[data-label="value:0"]')!.style
          .left;
      const marked = left();
      cleanup();
      mount(
        rows({
          domain: [0, 100],
          series: [short('s0', 99, false), short('s1', 1, false)],
        })
      );
      expect(marked).toBe(left());
    });

    it.each(['vertical', 'horizontal'] as const)(
      'takes the outermost shapes past a column, as many as fit, %s',
      (orientation) => {
        mount(stack(orientation, [85, 3, 3, 3, 3]));
        const axis = orientation === 'vertical' ? 1 : 0;
        // Outward px: the domain's end is 300, and there is 20px of room
        // over a column, 7 beside a row.
        const out = (px: number) => (axis ? 300 - px : px);
        const drawn = shortOnes().map(({ points }) =>
          span(points, axis)
            .map(out)
            .sort((a, b) => a - b)
        );
        expect(drawn).toHaveLength(4);
        const room = axis ? 20 : 7;
        for (const [, hi] of drawn) {
          expect(hi).toBeLessThanOrEqual(300 + room);
        }
        // Their order is the stack's.
        const middles = drawn.map(([lo, hi]) => (lo + hi) / 2);
        expect(middles).toEqual([...middles].sort((a, b) => a - b));
      }
    );
  });

  it('leaves a pill’s shape on the pill', () => {
    mount(
      rows({
        orientation: 'vertical',
        projection: 'range',
        series: [short('a', 1)],
      })
    );
    const [{ rect, points }] = shortOnes();
    const [lo, hi] = span(points, 1);
    expect((lo + hi) / 2).toBeCloseTo(rect.y + rect.height / 2);
  });

  it('starts a row’s value past the shape', () => {
    const value = (kinds: boolean) => {
      mount(rows({ series: [short('a', 1, kinds)] }));
      const label = document.querySelector<HTMLElement>(
        '[data-label="value:0"]'
      )!;
      const left = parseFloat(label.style.left);
      cleanup();
      return left;
    };
    expect(value(true)).toBeGreaterThan(value(false));
  });
});

describe('the key and the name', () => {
  it('lists the statuses of the series shown', () => {
    const both = [series('a', { 0: 'danger' }), series('b', { 0: 'warning' })];
    expect(statusesOf(both, 'grouped')).toEqual(['warning', 'danger']);
    expect(statusesOf(both, 'grouped', undefined, new Set(['a']))).toEqual([
      'warning',
    ]);
  });

  it('adds the statuses to a name the caller gave', () => {
    mount(
      rows({
        label: 'Jobs by region.',
        series: [series('a', { 1: 'danger' }), series('b')],
      })
    );
    expect(screen.getByRole('img').getAttribute('aria-label')).toMatch(
      /^Jobs by region\. Critical: South\b.*\.$/
    );
  });
});

describe('the reference’s label', () => {
  // A label 80 by 16 that usually ends at 300, on a line 100px down a 400px
  // plot whose bottom is 160px down.
  type Boxes = Parameters<typeof clearLabel>[5];
  const place = (
    shapes: Boxes,
    bars: Boxes = [],
    plot: Partial<Parameters<typeof clearLabel>[4]> = {},
    end = 300
  ) =>
    clearLabel(
      end,
      100,
      80,
      16,
      { width: 400, floor: 160, ...plot },
      shapes,
      bars
    );
  const box = (x: number, y: number) => ({
    x: x - 10,
    y: y - 10,
    width: 20,
    height: 20,
  });
  // Where the label can go: over or under the line, at either of its ends.
  const spots = {
    over: box(260, 90),
    under: box(260, 112),
    farOver: box(40, 90),
    farUnder: box(40, 112),
  };
  const all = Object.values(spots);
  const at = (end: number | null, top: number, backed = false) => ({
    end,
    top,
    backed,
    line: 100,
  });

  it('takes the first spot clear of status shapes', () => {
    expect(place([])).toEqual(at(300, 100));
    // A shape far over the line, or past the label's ends, is not in its way.
    expect(place([box(260, 40), box(330, 90)])).toEqual(at(300, 100));
    expect(place([spots.over])).toEqual(at(300, 120));
    expect(place([spots.over, spots.under])).toEqual(at(null, 100));
    expect(place([spots.over, spots.under, spots.farOver])).toEqual(
      at(null, 120)
    );
  });

  it('prefers a spot clear of bars too, and is backed over one', () => {
    expect(place([], [spots.over])).toEqual(at(300, 120));
    expect(place([spots.under], [spots.over])).toEqual(at(null, 100));
    // None clear of both: the first clear of the shapes.
    expect(place([spots.over], all)).toEqual(at(300, 120, true));
  });

  it('stays at its usual spot, backed, with no spot clear of shapes', () => {
    expect(place(all)).toEqual(at(300, 100, true));
    // Under a line near the plot's bottom is the axis' room, not the label's.
    expect(place([spots.over, spots.farOver], [], { floor: 110 })).toEqual(
      at(300, 100, true)
    );
  });

  it('counts a spot that leaves the plot as taken', () => {
    // It usually ends 50px in, too near the start for its width.
    expect(place([], [], {}, 50)).toEqual(at(null, 100));
  });

  it('counts a spot over the plot’s top as taken', () => {
    // A line 10px down leaves no room for 16px of label over it.
    expect(
      clearLabel(300, 10, 80, 16, { width: 400, floor: 160 }, [], [])
    ).toEqual({ end: 300, top: 30, backed: false, line: 10 });
  });

  // The rule's label after a rule 50px in, at the plot's top.
  const now = { x: 50, y: 0, width: 30, height: 16 };

  it('counts a spot over the rule’s label as taken', () => {
    // It usually ends 44px in, too near the start; over the line's start it
    // would run into the rule's label.
    expect(
      clearLabel(44, 30, 80, 16, { width: 400, floor: 160, now }, [], [])
    ).toEqual({ end: null, top: 50, backed: false, line: 30 });
  });

  it('falls back to a spot inside the plot, off the rule’s label', () => {
    const starts = [spots.farOver, spots.farUnder];
    expect(place(starts, [], {}, 50)).toEqual(at(null, 100, true));
    // The rule's label is over the line's start: under it there.
    const high = { ...now, y: 80 };
    expect(place(starts, [], { now: high }, 50)).toEqual(at(null, 120, true));
    // No spot fits a plot narrower than the label: the usual one.
    expect(place([], [], { width: 60 }, 50)).toEqual(at(50, 100, true));
  });

  it('keeps one bare spot in a v11 theme with no status', () => {
    expect(place([], all, { classic: true })).toEqual({
      end: 300,
      top: 100,
      backed: false,
    });
    expect(place([spots.over], [], { classic: true })).toEqual(at(300, 120));
  });

  it('boxes every bar, and the status shapes of those with one', () => {
    const model = (kinds: Record<number, Kind>) =>
      barModel({ series: [series('a', kinds)] });
    const boxes = (kinds: Record<number, Kind>) =>
      statusBoxes(model(kinds), 300, fillOf(model(kinds), 'light'), 200);
    const plain = model({});
    expect(barBoxes(plain, 300, fillOf(plain, 'light'), 200)).toHaveLength(3);
    expect(boxes({})).toEqual([]);
    const [shape, ...rest] = boxes({ 1: 'danger' });
    expect(rest).toEqual([]);
    // Half size 4, halo 2, a quarter more for a diamond, 2px of room.
    expect(shape.width).toBe(19);
    expect(shape.height).toBe(19);
  });

  // Drawn: a 200px plot's value axis runs 156px down from 20px.
  const load = (
    ys: number[],
    value = 30,
    kind: Kind | null = 'success'
  ): BarChartProps => ({
    title: 'Load',
    series: [
      {
        id: 'a',
        label: 'a',
        points: ys.map((y, x) => ({
          x,
          y,
          basis: 'measured' as const,
          ...(kind ? { kind } : null),
        })),
      },
    ],
    reference: { value, label: 'Planned limit' },
    domain: [0, 100],
  });
  const reference = () =>
    document.querySelector<HTMLElement>('.cds-bar-chart__label--reference')!;
  const drawn = (props: BarChartProps, width = 390, theme?: string) => {
    dom.restore();
    dom = installPlotDom({ width, height: 200 });
    mount(props, theme);
    const label = reference();
    return {
      text: label.textContent,
      left: label.style.left,
      right: label.style.right,
      top: Math.round(parseFloat(label.style.top)),
      backed: label.classList.contains('cds-bar-chart__label--backed'),
    };
  };
  // A line `value` up the axis, px from the top.
  const lineAt = (value: number) => Math.round(20 + (1 - value / 100) * 156);

  it('stays on a low line, backed, with tall bars the length of it', () => {
    expect(drawn(load([82, 90, 86, 95, 88, 92]), 600)).toEqual({
      text: 'Planned limit',
      left: '',
      right: '0px',
      top: lineAt(30),
      backed: true,
    });
  });

  it('goes under its line at 390 wide, for a shape just over it', () => {
    expect(drawn(load([60, 70, 80, 75, 65, 40]))).toMatchObject({
      right: '0px',
      top: lineAt(30) + 20,
      backed: true,
    });
  });

  it('stays at its usual spot, backed, on a crowded line', () => {
    expect(drawn(load([32, 32, 32, 32, 32, 32]))).toMatchObject({
      right: '0px',
      top: lineAt(30),
      backed: true,
    });
  });

  it('keeps off the rule’s label with an early rule', () => {
    // The rule after the first slot leaves no room before it, and the line
    // is near enough the top for the rule's label to be over its start.
    const measured = load([60, 70, 80, 75, 65, 40], 92, null);
    const [{ points, ...first }] = measured.series;
    const early: BarChartProps = {
      ...measured,
      now: 0,
      series: [
        {
          ...first,
          points: points.map((p, i) =>
            i ? { ...p, basis: 'projected' as const } : p
          ),
        },
      ],
    };
    expect(drawn(early)).toMatchObject({
      left: '0px',
      top: lineAt(92) + 20,
    });
  });

  it('goes to the line’s start for shapes at its end', () => {
    expect(drawn(load([5, 5, 5, 5, 32, 32]))).toMatchObject({
      left: '0px',
      right: '',
      top: lineAt(30),
      backed: false,
    });
  });

  it('leaves bars for a clear spot, but not in a v11 theme', () => {
    const tall = load([5, 5, 5, 5, 60, 70], 30, null);
    expect(drawn(tall)).toMatchObject({ left: '0px', backed: false });
    cleanup();
    v11();
    expect(drawn(tall, 390, 'cds--white')).toMatchObject({
      right: '0px',
      top: lineAt(30),
      backed: false,
    });
  });

  it('changes ends with no travel, and travels only as its line does', () => {
    dom.restore();
    dom = installPlotDom({ width: 390, height: 200 });
    const view = mount(load([60, 70, 80, 75, 65, 40]));
    const redraw = (props: BarChartProps) =>
      view.rerender(
        <div className="cds--v12-light">
          <BarChart {...props} />
        </div>
      );
    const label = reference();
    // jsdom lays nothing out: the label's place is read off its style.
    Object.defineProperties(label, {
      offsetLeft: { get: () => (label.style.left ? 0 : 290) },
      offsetTop: { get: () => parseFloat(label.style.top) },
    });
    redraw(load([60, 70, 80, 75, 65, 40]));
    dom.animations.length = 0;
    redraw(load([5, 5, 5, 5, 42, 42], 40));
    expect(label.style.left).toBe('0px');
    const moves = dom.animations.filter(
      (a) => a.el === label && 'translate' in a.keyframes[0]
    );
    expect(moves).toHaveLength(1);
    const [x, y] = String(moves[0].keyframes[0].translate).split(' ');
    expect(x).toBe('0px');
    expect(parseFloat(y)).toBeCloseTo(15.6);
  });
});

describe('a v11 theme', () => {
  it('keys no status of the chart’s own', () => {
    v11();
    mount(
      { title: 'Jobs', series: [series('a')], kind: 'danger' },
      'cds--white'
    );
    expect(document.querySelector('.cds-bar-chart__statuses li')).toBeNull();
  });
});
