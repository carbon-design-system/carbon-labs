/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart's entrance as its option states it: one front across the
// measured and the projected bars with no gap, the limit's line sweeping with
// it, the now rule at the split, stacked layers within the multi-body cap;
// the range pills opening in place and out of sight until their turn; the
// short stacked segments and the projected slivers that are not hairlines or
// dashes.

import { describe, expect, it } from 'vitest';
import { MULTI_BODY_CAP, motionTokens } from '@carbon-labs/v12-motion';
import {
  chartCurve,
  contrastRatio,
  resolveChartMotion,
  resolveChartSkin,
} from '@carbon-labs/react-charts';
import type { PlotContext } from '@carbon-labs/react-charts/plot';
import {
  createReveal,
  planReveal,
  revealTiming,
  type Reveal,
} from '../../Charts/components/plot/reveal';
import { revealLayout } from '../../Charts/components/plot/usePlot';
import {
  BAR_ENTRANCE_EASING,
  barTiming,
  layerStagger,
  sweepClock,
} from '../components/entrance';
import { barModel, plotMarks, type BarModel } from '../components/model';
import {
  barFrame,
  barOption,
  fillOf,
  markSpan,
  shortProjected,
  SERIES,
} from '../components/option';
import type { BarChartData } from '../components/types';

const ms = motionTokens.duration;
const CAP = ms[MULTI_BODY_CAP];

/** Measured then projected points of one series. */
const points = (measured: number[], projected: number[]) => [
  ...measured.map((y, x) => ({ x, y })),
  ...projected.map((y, i) => ({
    x: measured.length + i,
    y,
    basis: 'projected' as const,
  })),
];

const single: BarChartData = {
  series: [
    {
      id: 'jobs',
      label: 'Jobs',
      points: points([10, 20, 30, 40, 50, 60], [62, 64, 66]),
    },
  ],
  reference: { value: 55, label: 'Planned limit' },
};

/** A reveal for a model on the bar chart's clocks. */
function revealOf(model: BarModel, layers = 1): Reveal {
  return createReveal(
    barTiming('full', layers),
    revealLayout(plotMarks(model), 'whole')
  );
}

/** What the option builder reads from the plot. */
function contextOf(model: BarModel, reveal: Reveal): PlotContext {
  return {
    theme: 'light',
    skin: resolveChartSkin('light'),
    level: 'full',
    reveal,
    dissolve: () => 1,
  };
}

/** A fake of the chart library's `api`, for a plot of `width` by `height`. */
function apiOf(model: BarModel, width = 600, height = 200) {
  const frame = barFrame(model);
  const [low, high] = model.domain;
  const inner = height - frame.top - frame.bottom;
  return {
    getWidth: () => width,
    getHeight: () => height,
    coord: ([x, v]: number[]) =>
      model.orientation === 'horizontal'
        ? [frame.left + ((v - low) / (high - low)) * (width - frame.left), 0]
        : [x, frame.top + inner - ((v - low) / (high - low)) * inner],
  };
}

/** The option and what each series draws for item `i`. */
function drawn(data: BarChartData, layers = 1, classic = false) {
  const model = barModel(data);
  const reveal = revealOf(model, layers);
  const context = contextOf(model, reveal);
  const option = barOption(
    model,
    classic
      ? { ...context, skin: resolveChartSkin('light', undefined, true) }
      : context,
    { frame: barFrame(model) }
  ) as unknown as {
    series: {
      id: string;
      z?: number;
      renderItem: (p: { dataIndex: number }, api: unknown) => never;
    }[];
  };
  const api = apiOf(model);
  const item = (id: string, i = 0) => {
    const found = option.series.find((s) => s.id === id);
    if (!found) {
      throw new Error(`no series ${id}`);
    }
    return found.renderItem({ dataIndex: i }, api) as unknown as Record<
      string,
      any
    >;
  };
  return { model, reveal, item, api, series: option.series };
}

describe('the bar chart entrance clocks', () => {
  it('puts the projected bars on the measured bars’ front, with no gap', () => {
    const model = barModel(single);
    const t = barTiming('full');
    expect(t.unified).toBe(true);
    expect(t.projected.afterMs).toBe(0);
    expect(t.projected.frontMs).toBe(t.measured.frontMs);
    expect(t.projected.moveMs).toBe(CAP);
    expect(t.projected.dissolveMs).toBe(CAP);
    const plan = planReveal(t, revealLayout(plotMarks(model), 'whole'));
    const m = [...plan.measured.values()];
    const p = [...plan.projected.values()];
    // One run of starts, in order, each a step on the last: the first
    // projected bar starts no later than the next bar would have.
    expect(m[0]).toBe(0);
    expect([...m, ...p]).toEqual([...m, ...p].sort((a, b) => a - b));
    const steps = [...m, ...p].map((v, i, all) => (i ? v - all[i - 1] : 0));
    expect(p[0] - m[m.length - 1]).toBeLessThanOrEqual(Math.max(...steps));
    // The last bar lands when the front ends: slow-03 (660 ms), no later.
    expect(p[p.length - 1] + CAP).toBeCloseTo(t.measured.frontMs, 6);
    expect(plan.end).toBeCloseTo(t.measured.frontMs, 6);
  });

  // Catches per-bar easing drifting off entrance-productive (or stagger ease changing).
  it('enters measured and projected bars on entrance-productive while keeping the front stagger', () => {
    const t = barTiming('full');
    const base = revealTiming('full');
    const expected = chartCurve(BAR_ENTRANCE_EASING).ease;
    expect(BAR_ENTRANCE_EASING).toEqual({
      name: 'entrance',
      mode: 'productive',
    });
    for (const u of [0.1, 0.25, 0.5, 0.75]) {
      expect(t.measured.ease(u)).toBeCloseTo(expected(u), 6);
      expect(t.projected.ease(u)).toBeCloseTo(expected(u), 6);
    }
    // Entrance launches faster than standard-productive at u=0.25.
    expect(t.measured.ease(0.25)).toBeGreaterThan(base.measured.ease(0.25));
    // Stagger front curve stays untouched.
    for (const u of [0.1, 0.25, 0.5, 0.75]) {
      expect(t.measured.frontEase?.(u)).toBeCloseTo(
        base.measured.frontEase?.(u) ?? 0,
        6
      );
      expect(t.projected.frontEase?.(u)).toBeCloseTo(
        base.measured.frontEase?.(u) ?? 0,
        6
      );
    }
  });

  it('drops the now rule where the front crosses to the projected bars, on moderate-01', () => {
    const model = barModel(single);
    const t = barTiming('full');
    const plan = planReveal(t, revealLayout(plotMarks(model), 'whole'));
    const lastMeasured = Math.max(...plan.measured.values());
    const firstProjected = Math.min(...plan.projected.values());
    expect(plan.rule).toBeCloseTo((lastMeasured + firstProjected) / 2, 6);
    expect(plan.rule).toBeGreaterThan(lastMeasured);
    expect(plan.rule).toBeLessThan(firstProjected);
    expect(t.rule.durationMs).toBe(ms['moderate-01']);
    expect(t.rule.durationMs).toBe(
      resolveChartMotion('full').nowRule.durationMs
    );
    // The rule has landed before the last bar does.
    expect(plan.rule + t.rule.durationMs).toBeLessThan(plan.end);
  });

  it('starts each layer a stagger after the one before, all within the multi-body cap', () => {
    expect(layerStagger(1, 160)).toBe(0);
    expect(layerStagger(2, 160)).toBe(160);
    expect(layerStagger(3, 160)).toBe(CAP / 2);
    expect(layerStagger(12, 160)).toBeCloseTo(CAP / 11, 9);
    for (const layers of [2, 5, 10, 12]) {
      expect(layerStagger(layers, 160) * (layers - 1)).toBeLessThanOrEqual(CAP);
    }
    const stacked: BarChartData = {
      layout: 'stacked',
      series: Array.from({ length: 12 }, (_, k) => ({
        id: `s${k}`,
        label: `S${k}`,
        points: points([10, 12, 14], [15]),
      })),
    };
    const model = barModel(stacked);
    const t = barTiming('full', model.series.length);
    const plan = planReveal(t, revealLayout(plotMarks(model), 'whole'));
    const starts = [...plan.measured.values(), ...plan.projected.values()];
    // The twelve layers' last bar lands 880 ms in: the front and one cap.
    expect(Math.max(...starts) + CAP).toBeCloseTo(t.measured.frontMs + CAP, 6);
    expect(plan.end).toBeCloseTo(ms['slow-03'] + CAP, 6);
  });

  it('keeps the base clocks off the full level', () => {
    for (const level of ['reduced', 'none'] as const) {
      const t = barTiming(level, 12);
      expect(t.unified).toBeUndefined();
      expect(t.projected.afterMs).toBe(barTiming(level).projected.afterMs);
    }
    const reveal = createReveal(barTiming('none'), {
      measured: [],
      projected: [],
    });
    expect(sweepClock(reveal)).toMatchObject({ duration: 0, delay: 0 });
  });
});

describe('the bar chart entrance in its option', () => {
  it('sweeps the planned limit’s line along the front', () => {
    const { item, reveal } = drawn(single);
    const line = item(SERIES.reference);
    const t = reveal.timing.measured;
    // It starts at its first dot and draws to the right, on the front's
    // curve, over the front's travel, meeting each bar half way up its grow.
    const r = line.style.lineWidth / 2;
    expect(line.enterFrom).toEqual({ shape: { x2: r } });
    expect(line.enterAnimation.duration).toBe(t.frontMs - t.moveMs);
    expect(line.enterAnimation.delay).toBe(t.moveMs / 2);
    expect(line.enterAnimation.easing).toBe(t.frontEase);
    // The sweep is one with the bars: the same front as the bars' starts.
    expect(
      line.enterAnimation.duration + line.enterAnimation.delay
    ).toBeLessThan(t.frontMs);
  });

  it('runs the planned limit in whole dots, with no halo, behind the bars', () => {
    const { item, series } = drawn(single);
    const line = item(SERIES.reference);
    // One line: a ring of the surface round each dot read as hollow on a bar.
    expect(line.type).toBe('line');
    const r = line.style.lineWidth / 2;
    const [dot, space] = line.style.lineDash;
    // The first dot sits its radius in, and the run ends on a whole dot.
    expect(line.shape.x1).toBe(r);
    expect((line.shape.x2 - line.shape.x1) % (dot + space)).toBe(0);
    // Under the bars, whose z is the library's 2, so they draw the crossing.
    expect(series.find((s) => s.id === SERIES.reference)!.z).toBeLessThan(2);
  });

  it.each(['vertical', 'horizontal'] as const)(
    'draws the dots that cross a solid bar over it, in a color that stands out, %s',
    (orientation) => {
      const skin = resolveChartSkin('light');
      const { item, model } = drawn({
        layout: 'stacked',
        orientation,
        series: ['a', 'b', 'c', 'd'].map((id) => ({
          id,
          label: id,
          points: [{ x: 0, y: 20 }],
        })),
        reference: { value: 50, label: 'Planned limit' },
      });
      const line = item(SERIES.reference);
      const [dot, space] = line.style.lineDash;
      const strokes = model.marks.map((_, i) => {
        const bar = item(SERIES.bars, i);
        const rect = bar.children[0];
        const dots = bar.children.at(-1);
        expect(dots.type).toBe('line');
        // Cut to the bar, and grown with it.
        expect(dots.clipPath.shape).toEqual(rect.shape);
        expect(dots.clipPath.enterFrom).toEqual(rect.enterFrom);
        const paint = rect.style.fill;
        expect(dots.style.stroke).toBe(
          contrastRatio(skin.layer, paint) > contrastRatio(skin.ink, paint)
            ? skin.layer
            : skin.ink
        );
        // On the limit, and on the beat of the dots between the bars.
        const [along, cross, place] =
          orientation === 'vertical'
            ? (['x', 'y', bar.x] as const)
            : (['y', 'x', bar.y] as const);
        expect(dots.shape[`${cross}1`]).toBe(line[cross]);
        const head = place + dots.shape[`${along}1`];
        expect((head - line.shape[`${along}1`]) % (dot + space)).toBeCloseTo(0);
        expect(dots.shape[`${along}1`]).toBeLessThanOrEqual(
          rect.shape[along] + line.style.lineWidth
        );
        expect(dots.shape[`${along}2`]).toBeGreaterThanOrEqual(
          rect.shape[along] + rect.shape[along === 'x' ? 'width' : 'height']
        );
        return dots.style.stroke;
      });
      // The ramp runs from dark to light, so both colors are used.
      expect(new Set(strokes).size).toBe(2);
    }
  );

  it.each(['vertical', 'horizontal'] as const)(
    'clears a textured bar’s dots from round the limit’s with a ring, %s',
    (orientation) => {
      const skin = resolveChartSkin('light');
      const { item, model, reveal } = drawn({ ...single, orientation });
      const line = item(SERIES.reference);
      const pending = item(SERIES.bars, 6);
      expect(model.marks[6].projected).toBe(true);
      const crossing = pending.children.at(-1);
      expect(crossing.type).toBe('group');
      const [ring, dots] = crossing.children;
      // The line's own dots, each on a wider one of the surface.
      expect(dots.style).toEqual(line.style);
      expect(ring.style).toEqual({
        ...line.style,
        stroke: skin.layer,
        lineWidth: ring.style.lineWidth,
      });
      expect(ring.style.lineWidth).toBeGreaterThan(line.style.lineWidth);
      expect(ring.shape).toEqual(dots.shape);
      // They come in as the line's sweep gets there, not ahead of it.
      const clock = reveal.enter('projected', model.marks[6].key, 'dissolve');
      expect(dots.enterAnimation.delay).toBe(
        clock.delay + reveal.timing.projected.moveMs / 2
      );
      expect(ring.enterAnimation).toEqual(dots.enterAnimation);
      // Both cut to the bar, so nothing round a solid bar or a gap changes.
      const bar = pending.children[1].shape;
      expect(ring.clipPath.shape).toEqual(bar);
      expect(dots.clipPath.shape).toEqual(bar);
      // A solid bar keeps its plain dots, no ring.
      expect(item(SERIES.bars, 0).children.at(-1).type).toBe('line');
    }
  );

  it('draws a v11 theme’s limit as one line over the whole plot', () => {
    const { item, series } = drawn(single, 1, true);
    const line = item(SERIES.reference);
    expect(line.shape).toEqual({ x1: 0, y1: 0, x2: 600, y2: 0 });
    expect(line.enterFrom).toEqual({ shape: { x2: 0 } });
    expect(series.find((s) => s.id === SERIES.reference)!.z).toBe(4);
    expect(item(SERIES.bars, 0).children.at(-1).type).toBe('rect');
    expect(item(SERIES.bars, 6).children.at(-1).type).toBe('rect');
  });

  it('draws the gridlines itself, on the change clock, not by the axis', () => {
    // A data change is one motion: the value axis' gridlines move with the
    // marks, not with the axis, which redraws at once.
    const model = barModel(single);
    const reveal = revealOf(model);
    const option = barOption(model, contextOf(model, reveal), {
      frame: barFrame(model),
    }) as unknown as { yAxis: { splitLine: { show: boolean } } };
    expect(option.yAxis.splitLine.show).toBe(false);
    const { item } = drawn(single);
    const lines = item(SERIES.grid).children as Record<string, any>[];
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) {
      expect(line.type).toBe('line');
      expect(line.transition).toEqual(['shape']);
      expect(line.updateAnimation).toEqual(reveal.travel());
    }
  });

  it('keeps a gridline at the top of the range when the ticks stop short', () => {
    const { item } = drawn({
      ...single,
      domain: [0, 600],
      ticks: [0, 200, 400],
    });
    const lines = item(SERIES.grid).children as Record<string, any>[];
    expect(lines).toHaveLength(4);
  });

  it('draws no gridline for a tick outside the range', () => {
    const { item } = drawn({
      ...single,
      domain: [0, 100],
      ticks: [-5, 0, 50, 105],
    });
    const lines = item(SERIES.grid).children as Record<string, any>[];
    // The range's ends and the one tick between them.
    expect(lines).toHaveLength(3);
  });

  it('keeps the stack’s gap between segments, projected ones too', () => {
    const stacked: BarChartData = {
      layout: 'stacked',
      series: [
        { id: 'a', label: 'A', points: points([37], [41]) },
        { id: 'b', label: 'B', points: points([29], [43]) },
      ],
    };
    const { item, model } = drawn(stacked);
    const span = (slot: number, series: string) => {
      const i = model.marks.findIndex(
        (m) => m.slot === slot && m.seriesId === series
      );
      const { y, height } = item(SERIES.bars, i).children[1].shape;
      return { top: y as number, bottom: (y as number) + (height as number) };
    };
    // Measured in slot 0, projected in slot 1: the split between the series
    // shows in both.
    for (const slot of [0, 1]) {
      const [lower, upper] = [span(slot, 'a'), span(slot, 'b')];
      expect(lower.top - upper.bottom).toBeCloseTo(2, 6);
    }
  });

  it('draws each bar from its baseline over the cap, measured or projected', () => {
    const { item, model } = drawn(single);
    const measured = item(SERIES.bars, 0).children;
    const projected = item(SERIES.bars, model.marks.length - 1).children;
    // A measured bar grows from the baseline.
    expect(measured[0].enterFrom.shape.height).toBe(0);
    expect(measured[0].enterAnimation.duration).toBe(CAP);
    // A projected bar's texture and outline come in on the same cap.
    expect(projected[1].enterAnimation.duration).toBe(CAP);
    expect(projected[2].enterAnimation.duration).toBe(CAP);
    // Its delay is its place on the one front: later than the last
    // measured bar's, and on the same clock, with nothing in between.
    const lastMeasured = item(SERIES.bars, 5).children[0].enterAnimation.delay;
    const firstProjected = item(SERIES.bars, 6).children[1].enterAnimation
      .delay;
    expect(firstProjected).toBeGreaterThan(lastMeasured);
    expect(firstProjected - lastMeasured).toBeLessThan(lastMeasured / 5);
  });

  it('brings a target’s tick in with its bar', () => {
    const data: BarChartData = {
      layout: 'stacked',
      series: [
        { id: 'a', label: 'A', points: points([10, 20, 30], [32]) },
        { id: 'b', label: 'B', points: points([5, 6, 7], [8]) },
      ],
      target: [
        { x: 0, value: 20 },
        { x: 2, value: 40 },
      ],
    };
    const { item, model } = drawn(data, 2);
    const first = model.marks.findIndex((m) => m.slot === 2);
    const bar = item(SERIES.bars, first).children[0].enterAnimation;
    const tick = item(SERIES.target, 1);
    expect(tick.enterAnimation.delay).toBe(bar.delay);
    expect(tick.enterAnimation.duration).toBe(CAP);
    expect(item(SERIES.target, 0).enterAnimation.delay).toBeLessThan(
      tick.enterAnimation.delay
    );
  });
});

describe('the range version’s entrance', () => {
  const range: BarChartData = {
    projection: 'range',
    series: [
      {
        id: 'users',
        label: 'Users',
        points: [
          { x: 0, y: 30 },
          { x: 1, y: 34 },
          { x: 2, y: 36, basis: 'projected', low: 30, high: 42 },
          { x: 3, y: 38, basis: 'projected', low: 28, high: 48 },
        ],
      },
    ],
  };

  it('opens every pill and range in place from a sliver, out of sight until its turn', () => {
    const { item, model } = drawn(range);
    model.marks.forEach((mark, i) => {
      const group = item(SERIES.bars, i);
      // The pill's or range's own part: the measured bar, or the fill.
      const part = mark.projected ? group.children[1] : group.children[0];
      const from = part.enterFrom;
      expect(from.style).toEqual({ opacity: 0 });
      // The sliver sits about the final shape's middle, not below it.
      const to = part.shape;
      expect(from.shape.y + from.shape.height / 2).toBeCloseTo(
        to.y + to.height / 2,
        6
      );
      expect(from.shape.height).toBeLessThanOrEqual(3);
      expect(from.shape.x + from.shape.width / 2).toBeCloseTo(
        to.x + to.width / 2,
        6
      );
      expect(from.shape.width).toBeGreaterThanOrEqual(to.width);
    });
  });

  it('delays the projected ranges to their place on the one front', () => {
    const { item, model } = drawn(range);
    const delays = model.marks.map(
      (m, i) =>
        (m.projected
          ? item(SERIES.bars, i).children[1]
          : item(SERIES.bars, i).children[0]
        ).enterAnimation.delay
    );
    expect(delays).toEqual([...delays].sort((a, b) => a - b));
    expect(new Set(delays).size).toBe(delays.length);
  });
});

describe('legible stacks', () => {
  it('gives no gap before a segment too short to spare it', () => {
    // A stack of a tall segment, a short one (under 6 px) and a mid one.
    const data: BarChartData = {
      layout: 'stacked',
      domain: [0, 200],
      series: [
        { id: 'a', label: 'A', points: [{ x: 0, y: 100 }] },
        { id: 'b', label: 'B', points: [{ x: 0, y: 4 }] },
        { id: 'c', label: 'C', points: [{ x: 0, y: 40 }] },
      ],
    };
    const { item } = drawn(data, 3);
    const [a, b, c] = [0, 1, 2].map(
      (i) => item(SERIES.bars, i).children[0].shape
    );
    // On a 156 px axis of 200: B spans 3 px, so it touches A with no gap; C,
    // 31 px, keeps its 2 px before it.
    expect(a.y - (b.y + b.height)).toBeCloseTo(0, 6);
    expect(b.y - (c.y + c.height)).toBeCloseTo(2, 6);
  });

  it('draws a projected sliver under two dot pitches as a solid, not a row of dashes', () => {
    const data: BarChartData = {
      layout: 'stacked',
      domain: [0, 200],
      series: [
        { id: 'a', label: 'A', points: [{ x: 0, y: 100, basis: 'projected' }] },
        { id: 'b', label: 'B', points: [{ x: 0, y: 3, basis: 'projected' }] },
      ],
    };
    const { item, model } = drawn(data, 2);
    const fill = fillOf(model, 'light');
    expect(fill.solid).toBe(false);
    const length = 200 - barFrame(model).top - barFrame(model).bottom;
    const [tall, thin] = model.marks;
    expect(shortProjected(model, tall, length, fill)).toBe(false);
    expect(shortProjected(model, thin, length, fill)).toBe(true);
    expect(markSpan(model, thin, length)).toBeCloseTo((3 / 200) * 156, 6);
    const [, solid, outline] = item(SERIES.bars, 1).children;
    // The solid tone paints it, and no outline dashes round it.
    expect(solid.style.fill).not.toBe('transparent');
    expect(outline.invisible).toBe(true);
    // A bar tall enough for its dots keeps them: the fill stays clear.
    const [, dots] = item(SERIES.bars, 0).children;
    expect(dots.style.fill).toBe('transparent');
  });
});
