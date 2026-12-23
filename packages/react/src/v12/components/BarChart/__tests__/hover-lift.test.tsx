/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A hovered bar: the lift (a step on the fill, nothing dimmed, nothing
// grown) and the pip on its far end, on every layout; the lift's hook on the
// chart's drawn bars, and its one frame at the reduced level.

import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseCssColor } from '@carbon-labs/react-util';
import { fitPip } from '@carbon-labs/react-charts/plot';
import { barModel, type BarModel } from '../components/model';
import { barFrame, fillOf, SERIES } from '../components/option';
import {
  hoverPips,
  liftColor,
  mixColor,
  pillExtent,
  pipMarks,
  pipValue,
} from '../components/shared/hoverMark';
import {
  liftedColor,
  paintLift,
  useLift,
  type LiftState,
} from '../components/shared/useLift';
import type { BarChartData } from '../components/types';

const SURFACE_LIGHT = '#ffffff';
const SURFACE_DARK = '#161616';

/** Measured then projected points of one series. */
const points = (measured: number[], projected: number[]) => [
  ...measured.map((y, x) => ({ x, y })),
  ...projected.map((y, i) => ({
    x: measured.length + i,
    y,
    basis: 'projected' as const,
  })),
];

const data = (extra: Partial<BarChartData> = {}): BarChartData => ({
  series: [
    { id: 'a', label: 'A', points: points([10, 20, 30], [40]) },
    { id: 'b', label: 'B', points: points([5, 10, 15], [20]) },
  ],
  ...extra,
});

/** Where the pips go on a plot 600 by 300. */
function pipsOf(model: BarModel, slot: number) {
  const horizontal = model.orientation === 'horizontal';
  const frame = barFrame(model, horizontal ? 80 : 0, horizontal ? 40 : 0);
  return hoverPips(model, slot, {
    horizontal,
    width: 600,
    height: 300,
    frame,
    fill: fillOf(model, 'light'),
    color: (m) => (m.projected ? '#aa0000' : '#0000aa'),
  });
}

describe('the lift color', () => {
  // Catches the step leaving the color alone: a lift nobody can see.
  it('moves a fill on both surfaces, to a color of its own', () => {
    for (const surface of [SURFACE_LIGHT, SURFACE_DARK]) {
      expect(liftColor('#0f62fe', surface)).not.toBe('#0f62fe');
    }
  });

  // Catches the lane's step going one way on every fill: a step darker on a
  // light fill, a step lighter on one that is already dark.
  it('steps darker on a light fill and lighter on a dark one', () => {
    const luma = (c: string) => {
      const [r, g, b] = parseCssColor(c)!;
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    expect(liftColor('#78a9ff', SURFACE_LIGHT)).toBe('#5d91e5');
    expect(luma(liftColor('#78a9ff', SURFACE_LIGHT))).toBeLessThan(
      luma('#78a9ff')
    );
    expect(liftColor('#161616', SURFACE_LIGHT)).toBe('#282828');
    expect(luma(liftColor('#161616', SURFACE_LIGHT))).toBeGreaterThan(
      luma('#161616')
    );
  });

  // Catches a color the parser can't read being turned into something else.
  it('returns a color it cannot read as it is', () => {
    expect(liftColor('not-a-color', SURFACE_LIGHT)).toBe('not-a-color');
  });

  it('mixes part of the way, and none or all of it at the ends', () => {
    expect(mixColor('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixColor('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(liftedColor('#0f62fe', SURFACE_LIGHT, 0)).toBe('#0f62fe');
    expect(liftedColor('#0f62fe', SURFACE_LIGHT, 1)).toBe(
      liftColor('#0f62fe', SURFACE_LIGHT)
    );
  });
});

describe('the pips', () => {
  // Catches a vertical bar's pip off its far (top) end or off its center.
  it('sits on the top of a vertical bar, in the series color', () => {
    const model = barModel(data({ layout: 'grouped' }));
    const pips = pipsOf(model, 1);
    expect(pips).toHaveLength(2);
    expect(pips.every((p) => p.color === '#0000aa')).toBe(true);
    expect(pips.every((p) => p.projected === undefined)).toBe(true);
    // Two series: a (20) is higher than b (10), so its pip is nearer the top.
    expect(pips[0].y).toBeLessThan(pips[1].y);
    expect(pips[0].x).toBeLessThan(pips[1].x);
    for (const p of pips) {
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(300);
    }
  });

  // Catches a horizontal bar's pip on the wrong axis.
  it('sits on the right end of a horizontal bar', () => {
    const model = barModel(
      data({ layout: 'grouped', orientation: 'horizontal' })
    );
    const [a, b] = pipsOf(model, 1);
    expect(a.x).toBeGreaterThan(b.x);
    expect(a.y).not.toBe(b.y);
    // Inside the plot's value span, between the category column and the room
    // for the values.
    expect(a.x).toBeGreaterThan(80);
    expect(a.x).toBeLessThanOrEqual(600 - 40);
  });

  // Catches ten pips on a tall stack: one for the far segment of each basis.
  it('puts one pip on a stack, on its far segment', () => {
    const model = barModel(data({ layout: 'stacked' }));
    const measured = pipsOf(model, 1);
    expect(measured).toHaveLength(1);
    const marks = pipMarks(model, 1);
    expect(marks).toHaveLength(1);
    expect(marks[0].seriesId).toBe('b');
    expect(pipValue(marks[0])).toBe(marks[0].hi);
    // The top of the stack: 20 + 10 of 40+20 on the axis.
    const top = pipsOf(model, 1)[0];
    expect(top.y).toBeLessThan(300 - 20 - 24);
  });

  // Catches the ring: a projected bar's pip must say so, with its own color.
  it('marks a projected bar with a ring', () => {
    const model = barModel(data({ layout: 'stacked' }));
    const [pip] = pipsOf(model, 3);
    expect(pip.projected).toBe(true);
    expect(pip.color).toBe('#aa0000');
  });

  // Catches a slot holding a measured and a projected stack giving only one pip.
  it('gives a slot with both bases one pip each', () => {
    const model = barModel({
      layout: 'stacked',
      series: [
        {
          id: 'a',
          label: 'A',
          points: [
            { x: 0, y: 10 },
            { x: 0, y: 5, basis: 'projected' as const },
          ],
        },
      ],
    });
    expect(
      pipMarks(model, 0)
        .map((m) => m.projected)
        .sort()
    ).toEqual([false, true]);
  });

  // Catches a pip on a bar below the baseline sitting on the baseline end.
  it('sits on the low end of a bar below the baseline', () => {
    const model = barModel({
      series: [{ id: 'a', label: 'A', points: [{ x: 0, y: -30 }] }],
    });
    const [mark] = pipMarks(model, 0);
    expect(mark.fromHigh).toBe(true);
    expect(pipValue(mark)).toBe(mark.lo);
  });

  it('gives a range its value for the pip', () => {
    const model = barModel({
      projection: 'range',
      series: [
        {
          id: 'a',
          label: 'A',
          points: [
            { x: 0, y: 10 },
            { x: 1, y: 20, low: 15, high: 25, basis: 'projected' as const },
          ],
        },
      ],
    });
    const ranged = model.marks.filter((m) => m.shape !== 'bar');
    for (const m of ranged) {
      expect(pipValue(m)).toBe(m.point.y);
    }
  });

  // Catches the 8px pip covering a thin pill: a pill's and a range's pip
  // fits them (half, at least 4px, at most 8px); a bar's stays the family's.
  describe('on a pill or a range', () => {
    const inner = 300 - 20 - 24;
    const ranged = (low: number, high: number) =>
      barModel({
        projection: 'range',
        series: [
          {
            id: 'a',
            label: 'A',
            points: [
              { x: 0, y: 10 },
              {
                x: 1,
                y: (low + high) / 2,
                low,
                high,
                basis: 'projected' as const,
              },
              { x: 2, y: 20 },
              // Pins the axis, so a range's px follow its span alone.
              { x: 3, y: 40 },
            ],
          },
        ],
      });
    const sizes = (model: BarModel, slot: number) =>
      pipsOf(model, slot).map((p) => p.size);
    const extentOf = (model: BarModel, slot: number) => {
      const [mark] = pipMarks(model, slot);
      return pillExtent(model, mark, inner)!;
    };

    it('takes half a thin pill, but never under 4px', () => {
      // The measured pill is 8px tall: its pip is half of it, 4px.
      const model = ranged(15, 25);
      expect(pipMarks(model, 0)[0].shape).toBe('pill');
      expect(extentOf(model, 0)).toBe(8);
      expect(sizes(model, 0)).toEqual([4]);
      // A range under 8px tall is thinner than that: the least, 4px.
      const thin = ranged(19.9, 20.1);
      expect(extentOf(thin, 1)).toBeLessThan(8);
      expect(sizes(thin, 1)).toEqual([4]);
      // One 12px tall takes half of it.
      const unit = extentOf(ranged(10, 20), 1) / 10;
      const mid = ranged(20, 20 + 12 / unit);
      expect(extentOf(mid, 1)).toBeCloseTo(12, 5);
      expect(sizes(mid, 1)).toEqual([6]);
    });

    it('keeps the family’s 8px on a pill or a range with room for it', () => {
      const tall = ranged(5, 35);
      expect(extentOf(tall, 1)).toBeGreaterThan(16);
      expect(sizes(tall, 1)).toEqual([8]);
      // The size is the layer's own: the number is read from one place.
      expect(fitPip(1000)).toBe(8);
      expect(fitPip(0)).toBe(4);
    });

    // Catches a horizontal range reaching the fit with the wrong length:
    // the value axis runs across the plot there, so a long range keeps 8px.
    it('fits a horizontal range to its length along the value axis', () => {
      const horizontal = (low: number, high: number) =>
        barModel({
          projection: 'range',
          orientation: 'horizontal',
          series: [
            {
              id: 'a',
              label: 'A',
              points: [
                { x: 0, y: 10 },
                {
                  x: 1,
                  y: (low + high) / 2,
                  low,
                  high,
                  basis: 'projected' as const,
                },
                { x: 2, y: 40 },
              ],
            },
          ],
        });
      const tall = horizontal(5, 35);
      const thin = horizontal(19.9, 20.1);
      expect(pipsOf(tall, 1).map((p) => p.size)).toEqual([8]);
      expect(pipsOf(thin, 1).map((p) => p.size)).toEqual([4]);
      // Its length is read along the plot's width, not its height.
      const [mark] = pipMarks(tall, 1);
      expect(pillExtent(tall, mark, 600 - 80 - 40)).toBeGreaterThan(200);
    });

    it('leaves a bar without one: the layer draws its 8px', () => {
      const model = barModel(data());
      expect(pipsOf(model, 1).every((p) => p.size === undefined)).toBe(true);
    });
  });

  // Catches a pip drawn on a plot that has no size yet.
  it('has none before the plot has a size', () => {
    const model = barModel(data());
    expect(
      hoverPips(model, 0, {
        horizontal: false,
        width: 0,
        height: 0,
        frame: barFrame(model),
        fill: fillOf(model, 'light'),
        color: () => '#000000',
      })
    ).toEqual([]);
  });
});

/** A chart whose bars are plain objects, as the library keeps them. */
function fakeBars(model: BarModel) {
  const parts = model.marks.map(() => ({
    measured: {
      shape: { width: 40, height: 100 },
      style: { fill: '' },
      redraws: 0,
    },
    texture: {
      shape: { width: 40, height: 100 },
      style: { fill: '' },
      redraws: 0,
    },
  }));
  for (const p of parts) {
    for (const part of [p.measured, p.texture]) {
      (part as { markRedraw?: () => void }).markRedraw = () => {
        part.redraws += 1;
      };
    }
  }
  let refreshes = 0;
  const chart = {
    isDisposed: () => false,
    getModel: () => ({
      getSeries: () => [
        {
          id: SERIES.bars,
          getData: () => ({
            count: () => parts.length,
            getItemGraphicEl: (i: number) => ({
              childAt: (n: number) =>
                n === 0 ? parts[i].measured : parts[i].texture,
            }),
          }),
        },
      ],
    }),
    getZr: () => ({ refresh: () => (refreshes += 1) }),
  };
  return { chart, parts, refreshes: () => refreshes };
}

const REST = (mark: { projected: boolean }) => ({
  measured: '#0f62fe',
  ink: '#0f62fe',
  fill: mark.projected ? '#78a9ff' : null,
});

describe('painting the lift', () => {
  // Catches the lift dimming or touching bars outside the hovered slot.
  it('steps only the hovered slot, and writes nothing on the others', () => {
    const model = barModel(data({ layout: 'grouped' }));
    const { chart, parts } = fakeBars(model);
    const state: LiftState = { slot: 1, amount: 1 };
    paintLift(chart as never, SERIES.bars, model, state, REST, SURFACE_LIGHT);
    model.marks.forEach((mark, i) => {
      if (mark.projected) {
        // The texture steps, the empty measured bar waits.
        expect(parts[i].measured.style.fill).toBe('');
        expect(parts[i].texture.style.fill).not.toBe('');
        return;
      }
      expect(parts[i].texture.style.fill).toBe('');
      expect(parts[i].measured.style.fill).toBe(
        mark.slot === 1 ? liftColor('#0f62fe', SURFACE_LIGHT, 56) : '#0f62fe'
      );
    });
  });

  // Catches growth: the lift must write a color and nothing about size.
  it('changes no size', () => {
    const model = barModel(data());
    const { chart, parts } = fakeBars(model);
    paintLift(
      chart as never,
      SERIES.bars,
      model,
      { slot: 0, amount: 1 },
      REST,
      SURFACE_LIGHT
    );
    for (const p of parts) {
      expect(p.measured.shape).toEqual({ width: 40, height: 100 });
    }
  });

  // Catches redrawing every bar on every frame: only a changed fill repaints.
  it('redraws only a bar whose fill changed', () => {
    const model = barModel(data());
    const { chart, parts } = fakeBars(model);
    const state: LiftState = { slot: 0, amount: 1 };
    paintLift(chart as never, SERIES.bars, model, state, REST, SURFACE_LIGHT);
    const first = parts.map((p) => p.measured.redraws);
    paintLift(chart as never, SERIES.bars, model, state, REST, SURFACE_LIGHT);
    expect(parts.map((p) => p.measured.redraws)).toEqual(first);
  });

  it('puts the rest color back when the lift is gone', () => {
    const model = barModel(data());
    const { chart, parts } = fakeBars(model);
    paintLift(
      chart as never,
      SERIES.bars,
      model,
      { slot: 0, amount: 1 },
      REST,
      SURFACE_LIGHT
    );
    paintLift(
      chart as never,
      SERIES.bars,
      model,
      { slot: null, amount: 0 },
      REST,
      SURFACE_LIGHT
    );
    const measured = model.marks
      .map((m, i) => (m.projected ? null : parts[i].measured.style.fill))
      .filter((c) => c !== null);
    expect(new Set(measured)).toEqual(new Set(['#0f62fe']));
  });

  // Catches a throw when the chart is gone or the plot has no colors yet.
  it('does nothing without a chart or colors', () => {
    const model = barModel(data());
    const { chart, parts } = fakeBars(model);
    paintLift(null, SERIES.bars, model, { slot: 0, amount: 1 }, REST, '#fff');
    paintLift(
      chart as never,
      SERIES.bars,
      model,
      { slot: 0, amount: 1 },
      () => null,
      '#fff'
    );
    expect(parts.every((p) => p.measured.style.fill === '')).toBe(true);
  });
});

describe('the lift hook', () => {
  // Catches the reduced level easing: it must be one frame each way.
  it('lands at once at the reduced level and again at none, then lets go', () => {
    for (const level of ['reduced', 'none'] as const) {
      const model = barModel(data());
      const { chart, parts } = fakeBars(model);
      const state = { current: { slot: null, amount: 0 } as LiftState };
      const view = renderHook(
        ({ slot }: { slot: number | null }) =>
          useLift({
            chart: chart as never,
            series: SERIES.bars,
            model,
            level,
            slot,
            state,
            colors: REST,
            surface: () => SURFACE_LIGHT,
          }),
        { initialProps: { slot: 1 as number | null } }
      );
      expect(state.current).toEqual({ slot: 1, amount: 1 });
      const at = model.marks.findIndex((m) => m.slot === 1 && !m.projected);
      expect(parts[at].measured.style.fill).not.toBe('#0f62fe');
      view.rerender({ slot: null });
      expect(state.current).toEqual({ slot: null, amount: 0 });
      expect(parts[at].measured.style.fill).toBe('#0f62fe');
      view.unmount();
    }
  });

  // Catches the full level jumping: the first slot eases in over frames.
  it('eases the first slot in at the full level, a step each way', async () => {
    const model = barModel(data());
    const { chart } = fakeBars(model);
    const state = { current: { slot: null, amount: 0 } as LiftState };
    const frames: ((t: number) => void)[] = [];
    const realRaf = globalThis.requestAnimationFrame;
    const realCancel = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = ((fn: (t: number) => void) =>
      frames.push(fn)) as never;
    globalThis.cancelAnimationFrame = (() => undefined) as never;
    try {
      const view = renderHook(
        ({ slot }: { slot: number | null }) =>
          useLift({
            chart: chart as never,
            series: SERIES.bars,
            model,
            level: 'full',
            slot,
            state,
            colors: REST,
            surface: () => SURFACE_LIGHT,
          }),
        { initialProps: { slot: 0 as number | null } }
      );
      // Nothing yet: it waits for a frame.
      expect(state.current.amount).toBe(0);
      expect(state.current.slot).toBe(0);
      const start = performance.now();
      frames.shift()!(start + 40);
      expect(state.current.amount).toBeGreaterThan(0);
      expect(state.current.amount).toBeLessThan(1);
      frames.shift()!(start + 10000);
      expect(state.current.amount).toBe(1);
      view.unmount();
    } finally {
      globalThis.requestAnimationFrame = realRaf;
      globalThis.cancelAnimationFrame = realCancel;
    }
  });
});
