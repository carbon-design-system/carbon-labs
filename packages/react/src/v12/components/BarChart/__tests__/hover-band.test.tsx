/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The column band between slots: with the hover layer's glide clock it goes
// from where it is drawn to the next column on that clock (time, curve and
// lead), turned mid-move from where it is; without one (a layer that does not
// glide) it jumps; reduced and none land at once, as the box does. The first landing and the leaving fade as they did.

import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChartGlideClock } from '@carbon-labs/react-charts/plot';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { useMarkHover } from '../components/shared/useMarkHover';

/** The plot's width, px: a column's share is read against it. */
const WIDTH = 600;
const COLUMNS = 5;
const column = (i: number) => ({ start: i / COLUMNS, end: (i + 1) / COLUMNS });

interface Run {
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  currentTime: number | null;
  cancelled: boolean;
}

let runs: Run[];
/** How far a move in hand has the band from where it is laid, px. */
let inFlight: number;

beforeEach(() => {
  runs = [];
  inFlight = 0;
  Element.prototype.animate = function (
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes,
    options?: KeyframeAnimationOptions
  ) {
    const run: Run = {
      keyframes: keyframes as Keyframe[],
      options: options ?? {},
      currentTime: null,
      cancelled: false,
    };
    runs.push(run);
    return {
      get currentTime() {
        return run.currentTime;
      },
      set currentTime(v: number | null) {
        run.currentTime = v;
      },
      cancel() {
        run.cancelled = true;
      },
    } as unknown as Animation;
  } as typeof Element.prototype.animate;
  // A band as the page lays it: where its style says, off by the move in hand.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const el = this as HTMLElement;
      const share = (v: string) => (parseFloat(v) || 0) / 100;
      // A move not yet cancelled has the band off its place by `inFlight`.
      const mid = runs.some(
        (r) => 'transform' in (r.keyframes[0] ?? {}) && !r.cancelled
      );
      return new DOMRect(
        share(el.style.insetInlineStart) * WIDTH + (mid ? inFlight : 0),
        0,
        share(el.style.inlineSize) * WIDTH,
        100
      );
    }
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
});

function setup(
  level: MotionLevel,
  clock?: { current: ChartGlideClock | null }
) {
  const band = document.createElement('span');
  const chart = {
    isDisposed: () => false,
    on: () => {},
    off: () => {},
  };
  const view = renderHook(
    ({ shown }: { shown: number | null }) =>
      useMarkHover({
        chart: chart as never,
        series: 'hover',
        band: { current: band },
        columnAt: column,
        level,
        clock,
        shown,
        onColumn: () => {},
      }),
    { initialProps: { shown: null as number | null } }
  );
  return {
    band,
    show: (shown: number | null) => view.rerender({ shown }),
  };
}

const moves = () => runs.filter((r) => 'transform' in (r.keyframes[0] ?? {}));
const fades = () => runs.filter((r) => 'opacity' in (r.keyframes[0] ?? {}));
const glide = (over: Partial<ChartGlideClock> = {}): ChartGlideClock => ({
  ms: 160,
  easing: 'glide-curve',
  lead: 0,
  ...over,
});

describe("the band between columns, with the layer's clock", () => {
  it('lands where it first comes with a fade, and slides on the next reading from where it is', () => {
    const clock = { current: null as ChartGlideClock | null };
    const { band, show } = setup('full', clock);
    show(1);
    expect(fades()).toHaveLength(1);
    expect(moves()).toHaveLength(0);
    clock.current = glide();
    show(3);
    const [move] = moves();
    // Two columns on: the band is laid at the new column and the move takes it back.
    expect(band.style.insetInlineStart).toBe('60%');
    expect(move.keyframes[0].transform).toBe(
      `translateX(${-2 * (WIDTH / COLUMNS)}px)`
    );
    expect(move.keyframes[1].transform).toBe('translateX(0)');
    // The layer's clock, whole: its time and its curve.
    expect(move.options.duration).toBe(160);
    expect(move.options.easing).toBe('glide-curve');
    expect(move.currentTime).toBeNull();
    // The clock is taken once.
    expect(clock.current).toBeNull();
  });

  it('turns a move in hand from where the band is, a frame in, on the carrying clock', () => {
    const clock = { current: null as ChartGlideClock | null };
    const { show } = setup('full', clock);
    show(1);
    clock.current = glide();
    show(3);
    // The band is 30px short of its column, mid-move, when the next reading comes.
    inFlight = -30;
    clock.current = glide({ ms: 120, easing: 'carry', lead: 16 });
    show(2);
    const [first, second] = moves();
    expect(first.cancelled).toBe(true);
    expect(second.cancelled).toBe(false);
    // From where it was drawn (column 3's place less 30px) to column 2's.
    expect(second.keyframes[0].transform).toBe(
      `translateX(${(WIDTH / COLUMNS) * 1 - 30}px)`
    );
    expect(second.options.duration).toBe(120);
    expect(second.options.easing).toBe('carry');
    expect(second.currentTime).toBe(16);
  });

  it("keeps the band's width on the move, from the old width to the new", () => {
    const clock = { current: null as ChartGlideClock | null };
    const { show } = setup('full', clock);
    show(1);
    clock.current = glide();
    show(2);
    const [move] = moves();
    expect(move.keyframes[0].inlineSize).toBe(`${WIDTH / COLUMNS}px`);
    expect(move.keyframes[1].inlineSize).toBe(`${WIDTH / COLUMNS}px`);
  });

  it('fades out where it is when the hover leaves, a step faster than it came', () => {
    const clock = { current: null as ChartGlideClock | null };
    const { band, show } = setup('full', clock);
    show(1);
    const inMs = fades()[0].options.duration as number;
    show(null);
    expect(band.style.opacity).toBe('0');
    const out = fades().at(-1)!;
    expect(out.options.duration).toBeLessThan(inMs);
    expect(moves()).toHaveLength(0);
  });
});

describe("the band without the layer's clock, reduced and none", () => {
  it('jumps where the layer does not glide: the next column in place, nothing animated', () => {
    const clock = { current: null as ChartGlideClock | null };
    const { band, show } = setup('full', clock);
    show(1);
    const before = runs.length;
    show(4);
    expect(band.style.insetInlineStart).toBe('80%');
    expect(runs).toHaveLength(before);
  });

  it('jumps without a clock at all (a plot whose layer is not wired)', () => {
    const { band, show } = setup('full');
    show(1);
    const before = runs.length;
    show(4);
    expect(band.style.insetInlineStart).toBe('80%');
    expect(runs).toHaveLength(before);
  });

  it('reduced: the band is at the next column at once, as the box, text, pips and rules are: nothing animated', () => {
    const clock = { current: null as ChartGlideClock | null };
    const { band, show } = setup('reduced', clock);
    show(1);
    runs.length = 0;
    show(4);
    expect(band.style.insetInlineStart).toBe('80%');
    expect(band.style.opacity).toBe('1');
    expect(runs).toHaveLength(0);
    // A clock left over from a full-level glide is not taken up at reduced.
    clock.current = glide();
    show(2);
    expect(runs).toHaveLength(0);
  });

  it('none: at the next column at once, nothing animated', () => {
    const { band, show } = setup('none');
    show(1);
    show(4);
    expect(band.style.insetInlineStart).toBe('80%');
    expect(band.style.opacity).toBe('1');
    expect(runs).toHaveLength(0);
  });
});
