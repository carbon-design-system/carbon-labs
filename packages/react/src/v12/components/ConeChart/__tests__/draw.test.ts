/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entrance's geometry: each multiple's one progress, the line's draw and
// the cone's opening.

import type { Reveal } from '@carbon-labs/react-charts/plot';
import { describe, expect, it } from 'vitest';
import {
  chainDraw,
  chainOf,
  conePoints,
  driveMultiples,
  multipleState,
  trimLine,
  type Chain,
  type Pt,
  type Settled,
} from '../components/draw';
import { CONE_MARKS } from '../components/geometry';

/** A reveal that is at a clock and gives each multiple a progress. */
function revealAt(
  progress: Record<string, number>,
  level: 'full' | 'reduced' = 'full',
  t = 100
): Reveal {
  return {
    t,
    timing: { level, measured: { ease: (k: number) => k } },
    progress: (_basis: string, key: string) => progress[key] ?? 1,
  } as unknown as Reveal;
}

const settled: Settled = {
  p0: [50, 30],
  high: [100, 10],
  low: [100, 50],
  ruleTop: 0,
  ruleBottom: 60,
  inset: 1,
  pNow: 0.5,
};

describe('multipleState', () => {
  it('draws the line over the first part of the progress, up to the now point', () => {
    const s = multipleState(revealAt({ a: 0.25 }), 'a', 0.5);
    expect(s.line).toBeCloseTo(0.5, 6);
    expect(s.proj).toBe(0);
    expect(s.done).toBe(false);
  });

  it('opens the cone and draws the rule over the rest', () => {
    const s = multipleState(revealAt({ a: 0.75 }), 'a', 0.5);
    expect(s.line).toBe(1);
    expect(s.proj).toBeCloseTo(0.5, 6);
  });

  it('lands the line and the cone together at 1', () => {
    expect(multipleState(revealAt({ a: 1 }), 'a', 0.5)).toMatchObject({
      line: 1,
      proj: 1,
      done: true,
    });
  });

  it('holds with the now point at either end', () => {
    expect(multipleState(revealAt({ a: 0.4 }), 'a', 0).line).toBe(1);
    expect(multipleState(revealAt({ a: 0.4 }), 'a', 1)).toMatchObject({
      line: 0.4,
      proj: 1,
    });
  });

  it('is landed off the full level and once the entrance is over', () => {
    expect(multipleState(revealAt({ a: 0.1 }, 'reduced'), 'a', 0.5).done).toBe(
      true
    );
    expect(
      multipleState(revealAt({ a: 0.1 }, 'full', Infinity), 'a', 0.5).done
    ).toBe(true);
  });
});

describe('conePoints', () => {
  it('is nothing while the cone is closed', () => {
    expect(conePoints(settled, 0)).toEqual({ upper: [], lower: [], solid: [] });
  });

  it('opens the settled cone about the now point', () => {
    const half = conePoints(settled, 0.5);
    const whole = conePoints(settled, 1);
    expect(half.upper.at(-1)![0]).toBeLessThan(whole.upper.at(-1)![0]);
    expect(whole.upper.at(-1)![0]).toBeCloseTo(100, 4);
    expect(half.upper.at(-1)![0]).toBeCloseTo(75, 0);
  });

  it('keeps the same points at every opening, so a tween never folds it', () => {
    expect(conePoints(settled, 0.3).upper).toHaveLength(
      conePoints(settled, 1).upper.length
    );
  });

  it('bounds the solid by the two edges', () => {
    const k = conePoints(settled, 1);
    expect(k.solid).toHaveLength(k.upper.length + k.lower.length);
    expect(k.solid[0]).toEqual(k.upper[0]);
    expect(k.solid.at(-1)).toEqual(k.lower[0]);
  });

  it('is the straight edges with no inset', () => {
    expect(conePoints({ ...settled, inset: 0 }, 1)).toMatchObject({
      upper: [settled.p0, settled.high],
      lower: [settled.p0, settled.low],
    });
  });
});

describe('chainDraw', () => {
  const line: Pt[] = [
    [0, 10],
    [30, 20],
    [60, 10],
  ];
  const chain = chainOf(line, 0, '#000000', settled, 1);

  it('measures the line’s arc', () => {
    expect(chain.arc[0]).toBe(0);
    expect(chain.length).toBeCloseTo(2 * Math.hypot(30, 10), 6);
  });

  it('runs the tip past the end by the longer of the soft edge and the rise’s reach', () => {
    expect(chain.reach).toBeCloseTo(chain.length + CONE_MARKS.soften, 6);
    const part = chainDraw(chain, 0.2);
    expect(part.line).toBeGreaterThan(0);
    expect(part.line).toBeLessThan(1);
    expect(chainDraw(chain, 0).line).toBe(0);
    expect(chainDraw(chain, 1)).toEqual({ tip: Infinity, line: 1 });
  });

  it('draws a line of no length at once', () => {
    const dot = chainOf([[5, 5]], 0, '#000000', settled, 1);
    expect(chainDraw(dot, 0.2).line).toBe(1);
  });
});

describe('driveMultiples', () => {
  /** A live element that records what is set on it. */
  const element = () => {
    const calls: { shape: unknown[]; style: Record<string, unknown>[] } = {
      shape: [],
      style: [],
    };
    return {
      calls,
      setShape: (s: unknown) => calls.shape.push(s),
      setStyle: (s: Record<string, unknown>) => calls.style.push(s),
    };
  };
  const group = () => {
    const els = Object.fromEntries(
      ['line', 'rule', 'upper', 'lower', 'solid'].map((n) => [n, element()])
    );
    return { els, childOfName: (n: string) => els[n] ?? null };
  };
  const chainFor = (): Chain =>
    chainOf(
      [
        [0, 10],
        [30, 20],
        [50, 30],
      ],
      0,
      '#000000',
      settled,
      1
    );

  it('sets the line, rule and cone mid-entrance and fades the label with the progress', () => {
    const g = group();
    const label = { style: { opacity: '' } } as unknown as HTMLElement;
    const driven = new Set<string>();
    driveMultiples(
      [{ key: 'a', chain: chainFor(), group: g }],
      revealAt({ a: 0.75 }),
      driven,
      () => label
    );
    expect(driven.has('a')).toBe(true);
    expect(g.els.rule.calls.shape.at(-1)).toMatchObject({
      y2: expect.any(Number),
    });
    const rule = (g.els.rule.calls.shape.at(-1) as { y2: number }).y2;
    expect(rule).toBeCloseTo(30, 6);
    expect(g.els.solid.calls.shape).toHaveLength(1);
    expect(label.style.opacity).toBe('0.75');
  });

  it('puts the settled geometry back once, then leaves the elements alone', () => {
    const g = group();
    const driven = new Set(['a']);
    const target = { key: 'a', chain: chainFor(), group: g };
    driveMultiples([target], revealAt({ a: 1 }), driven, () => null);
    expect(driven.has('a')).toBe(false);
    expect(g.els.rule.calls.shape.at(-1)).toEqual({ y2: 60 });
    const calls = g.els.line.calls.shape.length;
    driveMultiples([target], revealAt({ a: 1 }), driven, () => null);
    expect(g.els.line.calls.shape).toHaveLength(calls);
  });

  it('skips a multiple that isn’t drawn yet', () => {
    expect(() =>
      driveMultiples(
        [{ key: 'a', chain: undefined, group: null }],
        revealAt({}),
        new Set(),
        () => null
      )
    ).not.toThrow();
  });
});

describe('trimLine', () => {
  /** A chart with one series whose item is a group with a line. */
  const chartWith = (points: number[][]) => {
    const line = {
      shape: { points },
      dirty: 0,
      dirtyShape() {
        this.dirty += 1;
      },
    };
    const group = { childOfName: (n: string) => (n === 'line' ? line : null) };
    const chart = {
      isDisposed: () => false,
      getModel: () => ({
        getSeries: () => [
          { id: 'a', getData: () => ({ getItemGraphicEl: () => group }) },
        ],
      }),
    } as unknown as Parameters<typeof trimLine>[0];
    return { chart, line };
  };

  it('takes points off the start of the drawn line', () => {
    const { chart, line } = chartWith([[0], [1], [2], [3]]);
    trimLine(chart, 'a', 2);
    expect(line.shape.points).toEqual([[2], [3]]);
    expect(line.dirty).toBe(1);
  });

  it('takes none for none, and leaves a line it would empty', () => {
    const { chart, line } = chartWith([[0], [1]]);
    trimLine(chart, 'a', 0);
    trimLine(chart, 'a', 2);
    trimLine(chart, 'missing', 1);
    expect(line.shape.points).toEqual([[0], [1]]);
  });
});
