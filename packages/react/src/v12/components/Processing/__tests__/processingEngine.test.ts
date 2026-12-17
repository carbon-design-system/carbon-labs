/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { motionTokens } from '@carbon-labs/v12-motion';
import {
  PROCESSING_MOTION,
  PROCESSING_GEOMETRY,
  createProcessingEngine,
  processingInkInset,
  processingOffset,
} from '../components/processingEngine';

/* The engine on stand-in elements, on a hand-driven clock: each element
   records its inline transform, its attributes and the animations started on
   it, so the still pictures and the clocks can be read without a browser. */

interface Anim {
  frames: Keyframe[];
  timing: KeyframeAnimationOptions;
  startTime: number | null;
  cancelled: boolean;
}

class FakeSvg {
  style: Record<string, string> = {};
  attrs: Record<string, string> = {};
  parentNode: FakeSvg | null = null;
  children: FakeSvg[] = [];
  anims: Anim[] = [];
  constructor(public tagName = 'g') {}
  setAttribute(k: string, v: string) {
    this.attrs[k] = v;
  }
  querySelectorAll(tags: string): FakeSvg[] {
    const want = tags.split(',').map((x) => x.trim());
    return this.children.flatMap((c) => [
      ...(want.includes(c.tagName) ? [c] : []),
      ...c.querySelectorAll(tags),
    ]);
  }
  getAttribute(k: string) {
    return this.attrs[k] ?? null;
  }
  append(child: FakeSvg) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  animate(frames: Keyframe[], timing: KeyframeAnimationOptions) {
    const record: Anim = { frames, timing, startTime: null, cancelled: false };
    this.anims.push(record);
    return {
      get startTime() {
        return record.startTime;
      },
      set startTime(t: number | null) {
        record.startTime = t;
      },
      effect: { updateTiming: () => {} },
      onfinish: null,
      cancel: () => {
        record.cancelled = true;
      },
    };
  }
  /** The animations still running. */
  get live() {
    return this.anims.filter((a) => !a.cancelled);
  }
}

// The page's clock, moved by hand; frames run as it moves.
let clock = 0;
let queue: FrameRequestCallback[] = [];
const advance = (ms: number, step = 16) => {
  for (let t = 0; t < ms; t += step) {
    clock += Math.min(step, ms - t);
    const run = queue;
    queue = [];
    run.forEach((f) => f(clock));
  }
};

beforeAll(() => {
  const g = globalThis as Record<string, unknown>;
  g.SVGCircleElement ??= class {};
  g.requestAnimationFrame = (f: FrameRequestCallback) => {
    queue.push(f);
    return queue.length;
  };
  g.cancelAnimationFrame = () => {};
  g.document ??= {
    timeline: {
      get currentTime() {
        return clock;
      },
    },
  };
  g.window ??= globalThis;
});
afterEach(() => {
  vi.useRealTimers();
});

/** A drawing as the component draws it: four dots, each its wave group of five rings, and its tile. */
function drawing(size?: 16 | 20 | 24 | 32) {
  const group = new FakeSvg();
  const dots = [0, 1, 2, 3].map(() => {
    const dot = group.append(new FakeSvg());
    const wave = dot.append(new FakeSvg());
    for (let k = 0; k < 5; k++) {
      // As the component draws them: round rects, an outer radius growing ring by ring.
      const ring = wave.append(new FakeSvg('rect'));
      ring.setAttribute('width', `${2 * (1 + k)}`);
      ring.setAttribute('rx', `${1 + k}`);
    }
    dot.append(new FakeSvg('rect'));
    return dot;
  });
  const square = group.append(new FakeSvg('rect'));
  const engine = createProcessingEngine(
    group as unknown as SVGGElement,
    dots as unknown as SVGElement[],
    { size }
  );
  const waves = dots.map((d) => d.children[0]!);
  const tiles = dots.map((d) => d.children[1]!);
  return { engine, dots, waves, tiles, square };
}

const num = (s: string | undefined, re: RegExp) =>
  (re.exec(s ?? '')?.slice(1) ?? []).map(Number);
/** A dot's place on the drawing, from its transform: polar (a formation) or straight (converge). */
function placeOf(dot: FakeSvg) {
  const tf = dot.style.transform ?? '';
  const polar = num(
    tf,
    /translate\(([\d.-]+)px, ([\d.-]+)px\) rotate\(([\d.-]+)deg\) translate\(([\d.-]+)px\) scale\(([\d.-]+)\)/
  );
  if (polar.length) {
    const [cx, cy, deg, r, p] = polar as [
      number,
      number,
      number,
      number,
      number,
    ];
    const a = (deg * Math.PI) / 180;
    return {
      x: cx + r * Math.cos(a),
      y: cy + r * Math.sin(a),
      deg,
      p,
      upright: false,
    };
  }
  const [x, y, p] = num(
    tf,
    /translate\(([\d.-]+)px, ([\d.-]+)px\) scale\(([\d.-]+)\)/
  ) as [number, number, number];
  return { x, y, deg: 0, p, upright: true };
}
/** A wave group's shift, turned by its dot's angle onto the page. */
function waveOnPage(wave: FakeSvg, deg: number) {
  const [x = 0, y = 0] = num(
    wave.style.transform,
    /translate\(([\d.-]+)px, ([\d.-]+)px\)/
  );
  const a = (deg * Math.PI) / 180;
  return {
    x: x * Math.cos(a) - y * Math.sin(a),
    y: x * Math.sin(a) + y * Math.cos(a),
  };
}

/** A resting dot's width at 32px, the default: 4, in a 32-unit drawing. */
const DOT = 4;
const PERIOD = PROCESSING_MOTION.periodMs;

/** The sizes drawn on their own whole-pixel grid; 24 and 20px are the 32px drawing scaled. */
const WHOLE = [32, 16] as const;

describe('Processing engine: the wave', () => {
  it('holds still under reduced motion, the line caught across its baseline, up and down', async () => {
    const { engine, dots, waves } = drawing();
    await engine.setWave(true);
    await engine.run('loading', true, true);
    const shifts = [0, 1, 2].map((i) =>
      waveOnPage(waves[i]!, placeOf(dots[i]!).deg)
    );
    shifts.forEach((s) => {
      // Straight up or down on the page, never more than half a dot's width.
      expect(Math.abs(s.x)).toBeLessThan(1e-3);
      expect(Math.abs(s.y)).toBeLessThanOrEqual(DOT / 2 + 1e-3);
    });
    // The first dot at the top of its travel; one of the others below the line.
    expect(shifts[0]!.y).toBeCloseTo(-DOT / 2, 3);
    expect(Math.max(...shifts.map((s) => s.y))).toBeGreaterThan(0);
  });

  it('is the line’s only: a shape holds still with no wave', async () => {
    const { engine, waves } = drawing();
    await engine.setWave(true);
    await engine.run('square', true, true);
    // No shift: only the rings' tilt, which a round pulse doesn't show.
    waves.forEach((w) => expect(w.style.transform).toBe('rotate(45deg)'));
  });

  it('grows out into a shape, the shape pulsing, and back in in the line', () => {
    const { engine, dots, waves } = drawing();
    void engine.setWave(true);
    void engine.run('loading', true, false);
    advance(1200);
    void engine.toSquare();
    advance(2500);
    waves.forEach((w) => {
      expect(w.live).toHaveLength(0);
      expect(w.style.transform).toBe('rotate(45deg)');
    });
    expect(dots[0]!.querySelectorAll('rect')[0]!.live.length).toBeGreaterThan(
      0
    );
    void engine.toLoading();
    advance(2500);
    expect(waves[0]!.live.length).toBeGreaterThan(0);
  });

  it('holds off for the wiggle: grows out, the bob, then grows back in', async () => {
    const { engine, dots, waves } = drawing();
    void engine.setWave(true);
    void engine.run('loading', true, false);
    advance(1200);
    let bobbed: boolean | null = null;
    void engine.wiggle().then((b) => (bobbed = b));
    // The wave's grow-out first: no bob until it has gone.
    advance(motionTokens.duration[PROCESSING_MOTION.waveOut] - 20);
    expect(Math.abs(placeOf(dots[0]!).y - 16)).toBeLessThan(1e-3);
    advance(2000);
    await Promise.resolve();
    expect(bobbed).toBe(true);
    // And back.
    expect(waves[0]!.live.length).toBeGreaterThan(0);
  });

  it('runs as one loop a loading period long, a third apart round the line, with no pulse', () => {
    const { engine, dots, waves } = drawing();
    void engine.setWave(true);
    void engine.run('loading', true, false);
    advance(1200); // grown in and landed: the loops take over
    dots.forEach((d) =>
      d
        .querySelectorAll('rect')
        .forEach((ring) => expect(ring.live).toHaveLength(0))
    );
    const loops = waves.map((w) => w.live.at(-1)!);
    loops.slice(0, 3).forEach((a) => {
      expect(a.timing.duration).toBe(PERIOD);
      expect(a.timing.iterations).toBe(Infinity);
      // From one end to the other and back: no rest.
      expect(a.frames.map((f) => f.offset ?? null)).toEqual([null, 0.5, null]);
    });
    const phase = (k: number) =>
      (((loops[k]!.startTime! % PERIOD) + PERIOD) % PERIOD) / PERIOD;
    const gap = (a: number, b: number) => (((phase(a) - phase(b)) % 1) + 1) % 1;
    // Each dot a third of the loop behind the one before it.
    expect(gap(1, 0)).toBeCloseTo(1 / 3, 6);
    expect(gap(2, 1)).toBeCloseTo(1 / 3, 6);
  });

  it('turned off, grows out and hands back to the pulse', () => {
    const { engine, dots, waves } = drawing();
    void engine.setWave(true);
    void engine.run('loading', true, false);
    advance(1200);
    void engine.setWave(false);
    advance(motionTokens.duration[PROCESSING_MOTION.waveOut] + 100);
    waves.forEach((w) => {
      expect(w.live).toHaveLength(0);
      expect(w.style.transform ?? '').toBe('');
    });
    // The pulses are set going again, on the next set of the page's clock.
    expect(dots[0]!.querySelectorAll('rect')[0]!.live.length).toBeGreaterThan(
      0
    );
  });
});

describe('Processing engine: converge', () => {
  const STROKE = 2;
  /** At its largest 10 outside at 32px, a pixel past the peak each side, in the open ring's line. */
  const SIDE = 10 - STROKE;

  it('moves every dot straight to the center, all arriving together, settling to a resting dot', () => {
    const { engine, dots, tiles } = drawing();
    void engine.run('loading', true, false);
    advance(1200);
    const before = dots.map(placeOf);
    void engine.converge();
    const samples: ReturnType<typeof placeOf>[][] = [];
    const sizes: number[][] = [];
    for (let t = 0; t < 600; t += 16) {
      advance(16);
      samples.push(dots.map(placeOf));
      sizes.push(
        tiles.map(
          (tl) => Number(tl.attrs.width) + Number(tl.attrs['stroke-width'])
        )
      );
    }
    // The first frame all three shown dots are at the center: every one of them, at once.
    const met = samples.findIndex((s) =>
      [0, 1, 2].every((i) => Math.hypot(s[i]!.x - 16, s[i]!.y - 16) < 1e-3)
    );
    expect(met).toBeGreaterThan(0);
    // The ends (the center dot starts there): neither there a frame sooner.
    [0, 2].forEach((i) =>
      expect(
        Math.hypot(samples[met - 1]![i]!.x - 16, samples[met - 1]![i]!.y - 16)
      ).toBeGreaterThan(0)
    );
    // On straight lines from where they were.
    samples.slice(0, met).forEach((s) =>
      [0, 2].forEach((i) => {
        const d = s[i]!;
        const cross =
          (16 - before[i]!.x) * (d.y - before[i]!.y) -
          (16 - before[i]!.y) * (d.x - before[i]!.x);
        expect(Math.abs(cross)).toBeLessThan(2e-2);
      })
    );
    // At the center, each a resting dot.
    sizes[met]!.slice(0, 3).forEach((w) => expect(w).toBeCloseTo(DOT, 3));
  });

  it('becomes one outlined square in the open ring’s stroke, then reverses back to the formation', async () => {
    const { engine, dots, tiles, square } = drawing();
    void engine.run('square', true, false);
    advance(2400);
    let landed: boolean | null = null;
    void engine.converge().then((l) => (landed = l));
    const shown: { side: number; rx: number; stroke: number; deg: number }[] =
      [];
    for (let t = 0; t < 2000; t += 8) {
      advance(8, 8);
      if (square.attrs.opacity === '1') {
        shown.push({
          side: Number(square.attrs.width),
          rx: Number(square.attrs.rx),
          stroke: Number(square.attrs['stroke-width']),
          deg: num(square.style.transform, /rotate\(([\d.-]+)deg\)/)[0] ?? 0,
        });
      }
    }
    // The dot become a square in place: a resting dot's size outside, sharp, and outlined.
    expect(shown[0]!.side + STROKE).toBeLessThan(DOT + 0.5);
    shown.forEach((f) => {
      expect(f.rx).toBe(0);
      expect(f.stroke).toBe(STROKE);
    });
    // Full size: the peak's.
    const full = shown.filter((f) => Math.abs(f.side - SIDE) < 1e-3);
    expect(full.length).toBeGreaterThan(0);
    // It grows over moderate-02: from appearing to full size.
    const growMs = (shown.indexOf(full[0]!) + 1) * 8;
    const growClock =
      motionTokens.duration[PROCESSING_MOTION.squareGrowDuration];
    expect(growMs).toBeGreaterThan(growClock - 30);
    expect(growMs).toBeLessThan(growClock + 30);
    // Held: moderate-03.
    const holdMs = motionTokens.duration[PROCESSING_MOTION.convergeHold];
    expect(full.length * 8).toBeGreaterThan(holdMs - 30);
    expect(full.length * 8).toBeLessThan(holdMs + 30);
    // Turning clockwise as the shapes do (one turn in ten loading periods, 36°/s), from upright.
    expect(Math.abs(shown[0]!.deg)).toBeLessThan(1);
    const rate = (full.at(-1)!.deg - full[0]!.deg) / ((full.length - 1) * 8);
    expect(rate).toBeCloseTo(360 / (10 * PERIOD), 3);
    await Promise.resolve();
    expect(landed).toBe(true);
    expect(square.attrs.opacity).toBe('0');
    tiles.forEach((t) => expect(t.attrs.opacity).toBe('0'));
    // Back in the formation: polar places again, each at its vertex's radius.
    dots.map(placeOf).forEach((d) => {
      expect(d.upright).toBe(false);
      expect(Math.hypot(d.x - 16, d.y - 16)).toBeCloseTo(5 * Math.SQRT2, 2);
    });
  });

  it('starts at once, whenever it is asked, each dot from where it is', () => {
    const { engine, dots, tiles } = drawing();
    void engine.run('loading', true, false);
    advance(1200);
    for (const after of [0, 250, 500, 750]) {
      advance(after);
      const before = dots.map(placeOf);
      void engine.converge();
      tiles.forEach((t) => expect(t.attrs.opacity).toBe('1'));
      dots.map(placeOf).forEach((d, i) => {
        if (before[i]!.p < 0.5) {
          return;
        }
        expect(d.x).toBeCloseTo(before[i]!.x, 2);
        expect(d.y).toBeCloseTo(before[i]!.y, 2);
      });
      advance(2500);
    }
  });

  it('stops the wave where it is, and the wave grows back in after', async () => {
    const { engine, waves } = drawing();
    void engine.setWave(true);
    void engine.run('loading', true, false);
    advance(1200);
    let landed: boolean | null = null;
    void engine.converge().then((l) => (landed = l));
    advance(16);
    waves.forEach((w) => expect(w.style.transform ?? '').toBe(''));
    advance(4000);
    await Promise.resolve();
    expect(landed).toBe(true);
    expect(waves[0]!.live.length).toBeGreaterThan(0);
  });

  it('under reduced motion shows the square at once, then the still picture again', async () => {
    vi.useFakeTimers();
    const { engine, dots, square } = drawing();
    await engine.run('triangle', true, true);
    const done = engine.converge();
    expect(square.attrs.opacity).toBe('1');
    expect(Number(square.attrs.width)).toBeCloseTo(SIDE, 3);
    expect(square.attrs.rx).toBe('0');
    vi.advanceTimersByTime(5000);
    await expect(done).resolves.toBe(true);
    expect(square.attrs.opacity).toBe('0');
    expect(dots.map(placeOf).every((d) => !d.upright)).toBe(true);
  });
});

describe('Processing engine: converge’s options', () => {
  const track = (dots: FakeSvg[], tiles: FakeSvg[], square: FakeSvg) => {
    const frames: {
      t: number;
      tiles: boolean;
      square: boolean;
      r: number[];
    }[] = [];
    let t = 0;
    return {
      frames,
      run: (ms: number) => {
        for (let k = 0; k < ms; k += 8) {
          advance(8, 8);
          t += 8;
          frames.push({
            t,
            tiles: tiles.some((tl) => tl.attrs.opacity === '1'),
            square: square.attrs.opacity === '1',
            r: dots
              .map(placeOf)
              .map((d) => (d.p > 0.5 ? Math.hypot(d.x - 16, d.y - 16) : -1)),
          });
        }
      },
    };
  };
  const d = motionTokens.duration;

  it('without its hold, shrinks the square as soon as it has grown', async () => {
    const { engine, dots, tiles, square } = drawing();
    void engine.run('square', true, false);
    advance(2400);
    let landed: boolean | null = null;
    void engine.converge({ hold: false }).then((l) => (landed = l));
    const log = track(dots, tiles, square);
    log.run(1600);
    const on = log.frames.filter((f) => f.square).length * 8;
    const clock =
      d[PROCESSING_MOTION.squareGrowDuration] +
      d[PROCESSING_MOTION.squareShrinkDuration];
    expect(on).toBeGreaterThan(clock - 30);
    expect(on).toBeLessThan(clock + 30);
    const over = log.frames.findIndex((f, i) => i > 0 && !f.tiles && !f.square);
    const whole = 2 * d[PROCESSING_MOTION.convergeMove] + clock;
    expect(log.frames[over]!.t).toBeGreaterThan(whole - 30);
    expect(log.frames[over]!.t).toBeLessThan(whole + 30);
    await Promise.resolve();
    expect(landed).toBe(true);
  });

  it('goes out from the center into another formation, standing as it appears on its own', async () => {
    const { engine, dots, tiles, square } = drawing();
    void engine.run('square', true, false);
    advance(2400);
    let landed: boolean | null = null;
    void engine
      .converge({ hold: false, into: 'triangle' })
      .then((l) => (landed = l));
    const log = track(dots, tiles, square);
    log.run(1200);
    await Promise.resolve();
    expect(landed).toBe(true);
    // The way out: from the center, each shown dot straight out, growing to the vertex circle.
    const out = log.frames.filter((f) => f.tiles && !f.square && f.t > 200);
    expect(out.length).toBeGreaterThan(3);
    // Three dots shown at the end, on the triangle's circle, one of them straight up.
    const places = dots.map(placeOf).filter((p) => p.p > 0.5);
    expect(places).toHaveLength(3);
    places.forEach((p) =>
      expect(Math.hypot(p.x - 16, p.y - 16)).toBeCloseTo(5 * Math.SQRT2, 2)
    );
    // No swing after: a mode change to the triangle lands at once.
    let reached: boolean | null = null;
    void engine.setMode('triangle', true, false).then((l) => (reached = l));
    advance(32);
    await Promise.resolve();
    expect(reached).toBe(true);
  });

  it('under reduced motion shows the square, then the new formation’s still picture', async () => {
    vi.useFakeTimers();
    const { engine, dots, square } = drawing();
    await engine.run('square', true, true);
    const done = engine.converge({ hold: false, into: 'loading' });
    expect(square.attrs.opacity).toBe('1');
    vi.advanceTimersByTime(
      2 * d[PROCESSING_MOTION.convergeMove] +
        d[PROCESSING_MOTION.squareGrowDuration] +
        d[PROCESSING_MOTION.squareShrinkDuration] -
        10
    );
    expect(square.attrs.opacity).toBe('1');
    vi.advanceTimersByTime(20);
    await expect(done).resolves.toBe(true);
    expect(square.attrs.opacity).toBe('0');
    // The line: three dots on one row.
    const shown = dots.map(placeOf).filter((p) => p.p > 0.5);
    expect(shown).toHaveLength(3);
    shown.forEach((p) => expect(p.y).toBeCloseTo(16, 3));
  });
});

describe('Processing engine: the converge exit', () => {
  const MOVE = motionTokens.duration[PROCESSING_MOTION.convergeMove];

  it('sends every dot straight to the center, gone as it arrives, and leaves nothing there', async () => {
    const { engine, dots, square } = drawing();
    void engine.run('triangle', true, false);
    advance(2400);
    engine.setExit('converge');
    let landed: boolean | null = null;
    void engine.out().then((l) => (landed = l));
    // Where each set off from (the turning triangle, its spin included): drawn as it starts.
    const before = dots.map(placeOf);
    const samples: ReturnType<typeof placeOf>[][] = [];
    for (let t = 0; t < MOVE + 64; t += 8) {
      advance(8, 8);
      samples.push(dots.map(placeOf));
      expect(square.attrs.opacity ?? '0').toBe('0');
    }
    // On straight lines from where they were, toward the center.
    samples.forEach((s) =>
      [0, 1, 2].forEach((i) => {
        const d = s[i]!;
        if (d.p === 0) {
          return;
        }
        const cross =
          (16 - before[i]!.x) * (d.y - before[i]!.y) -
          (16 - before[i]!.y) * (d.x - before[i]!.x);
        expect(Math.abs(cross)).toBeLessThan(2e-2);
        expect(Math.hypot(d.x - 16, d.y - 16)).toBeLessThanOrEqual(
          Math.hypot(before[i]!.x - 16, before[i]!.y - 16) + 1e-3
        );
      })
    );
    // Whole until the way's last fast-01, all shrinking together, gone by its end.
    const shrink = motionTokens.duration[PROCESSING_MOTION.convergeExitShrink];
    const whole = Math.floor((MOVE - shrink) / 8) - 1;
    [0, 1, 2].forEach((i) => expect(samples[whole]![i]!.p).toBeCloseTo(1, 3));
    const late = samples[Math.floor((MOVE - shrink / 2) / 8)]!;
    expect(new Set([0, 1, 2].map((i) => late[i]!.p.toFixed(3))).size).toBe(1);
    const gone = samples.findIndex((s) =>
      [0, 1, 2].every((i) => s[i]!.p === 0)
    );
    expect(gone * 8).toBeGreaterThan(MOVE - 16);
    expect(gone * 8).toBeLessThan(MOVE + 16);
    for (let k = 0; k < 5; k++) {
      await Promise.resolve();
    }
    expect(landed).toBe(true);
  });

  it('turns round when a mode is asked for mid-way: back out, growing in, then that mode', async () => {
    const { engine, dots } = drawing();
    void engine.run('loading', true, false);
    advance(1200);
    engine.setExit('converge');
    void engine.out();
    advance(MOVE / 2);
    let landed: boolean | null = null;
    void engine.setMode('square', true, false).then((l) => (landed = l));
    advance(4000);
    for (let k = 0; k < 5; k++) {
      await Promise.resolve();
    }
    expect(landed).toBe(true);
    dots.map(placeOf).forEach((d) => {
      expect(d.upright).toBe(false);
      expect(d.p).toBeCloseTo(1, 3);
    });
  });

  it('shrinks in place as before when the exit is shrink', () => {
    const { engine, dots } = drawing();
    void engine.run('loading', true, false);
    advance(1200);
    const before = dots.map(placeOf);
    void engine.out();
    advance(40);
    dots
      .map(placeOf)
      .slice(0, 3)
      .forEach((d, i) => {
        expect(d.x).toBeCloseTo(before[i]!.x, 3);
        expect(d.y).toBeCloseTo(before[i]!.y, 3);
      });
  });

  it('under reduced motion hides the dots at once', async () => {
    const { engine, dots } = drawing();
    await engine.run('square', true, true);
    engine.setExit('converge');
    await expect(engine.out()).resolves.toBe(true);
    dots.map(placeOf).forEach((d) => expect(d.p).toBe(0));
  });
});

describe('Processing engine: converge’s shape', () => {
  it('meets in a circle when the pulses open into squares, in a square when they are round', async () => {
    vi.useFakeTimers();
    for (const [shape, round] of [
      ['circle', false],
      ['square', true],
    ] as const) {
      const { engine, square } = drawing();
      engine.setShape(shape);
      await engine.run('loading', true, true);
      void engine.converge();
      const side = Number(square.attrs.width);
      expect(side).toBeCloseTo(8, 3);
      expect(Number(square.attrs.rx)).toBeCloseTo(round ? side / 2 : 0, 3);
      vi.advanceTimersByTime(5000);
    }
  });

  it('grows a pixel past the peak each side at 32px, scaled at 24 and 20, on 16px’s own grid', () => {
    expect(PROCESSING_GEOMETRY[32].converge).toBe(10);
    expect(PROCESSING_GEOMETRY[24].converge).toBe(7.5);
    expect(PROCESSING_GEOMETRY[20].converge).toBe(6.25);
    expect(PROCESSING_GEOMETRY[16].converge).toBe(6);
    // Its outer edges on whole pixels at 1x where the size is drawn on its own grid.
    for (const size of WHOLE) {
      const g = PROCESSING_GEOMETRY[size];
      const edge = size / 2 + g.offset - g.converge / 2;
      expect(edge).toBe(Math.round(edge));
    }
  });
});

describe('Processing engine: the square shape', () => {
  const rx = (dot: FakeSvg) =>
    dot.children[0]!.querySelectorAll('rect').map(
      (r) => Number(r.attrs.rx) / (Number(r.attrs.width) / 2)
    );
  const ROUND = [1, 1, 1, 1, 1];
  const SQUARING = [1, 0.75, 0.5, 0.25, 0];

  it('opens each pulse into a square: the resting dot round, the peak ring square', async () => {
    const { engine, dots } = drawing();
    engine.setShape('square');
    await engine.run('loading', true, true);
    dots.forEach((d) => expect(rx(d)).toEqual(SQUARING));
  });

  it('pulses on the loading clock as the round line does', () => {
    const { engine, dots } = drawing();
    engine.setShape('square');
    void engine.run('loading', true, false);
    advance(1200);
    const ring = dots[0]!.querySelectorAll('rect')[0]!.live.at(-1)!;
    expect(ring.timing.duration).toBe(1.5 * PERIOD);
  });

  it('keeps the shape through every mode, and the round one back on request', () => {
    const { engine, dots } = drawing();
    void engine.run('loading', true, false);
    advance(1200);
    dots.forEach((d) => expect(rx(d)).toEqual(ROUND));
    engine.setShape('square');
    advance(200);
    dots.forEach((d) => expect(rx(d)).toEqual(SQUARING));
    for (const mode of ['triangle', 'square', 'loading'] as const) {
      void engine.setMode(mode, true, false);
      advance(3000);
      dots.forEach((d) => expect(rx(d)).toEqual(SQUARING));
    }
    engine.setShape('circle');
    advance(200);
    dots.forEach((d) => expect(rx(d)).toEqual(ROUND));
  });

  it('tilts the rings an eighth of a turn in a shape, so a square faces its neighbors side on', async () => {
    const { engine, waves } = drawing();
    await engine.run('loading', true, true);
    waves.forEach((w) => expect(w.style.transform ?? '').toBe(''));
    for (const mode of ['triangle', 'square'] as const) {
      await engine.run(mode, true, true);
      waves.forEach((w) => expect(w.style.transform).toBe('rotate(45deg)'));
    }
  });

  it('turns the tilt with the swing, from none in the line', () => {
    const { engine, waves } = drawing();
    void engine.run('loading', true, false);
    advance(1200);
    void engine.setMode('triangle', true, false);
    advance(300);
    const mid = waves.map(
      (w) => num(w.style.transform, /rotate\(([\d.-]+)deg\)/)[0] ?? 0
    );
    expect(mid.some((d) => d > 0 && d < 45)).toBe(true);
    advance(3000);
    waves.forEach((w) => expect(w.style.transform).toBe('rotate(45deg)'));
  });

  it('takes the shape in a still picture at once', async () => {
    const { engine, dots } = drawing();
    await engine.run('triangle', true, true);
    engine.setShape('square');
    dots.forEach((d) => expect(rx(d)).toEqual(SQUARING));
  });
});

describe('Processing engine: geometry', () => {
  const at = async (
    size: 16 | 20 | 24 | 32,
    mode: 'loading' | 'triangle' | 'square'
  ) => {
    const { engine, dots } = drawing(size);
    await engine.run(mode, true, true);
    // In pixels at that size: the drawing is 32 units across, moved inline by its offset.
    const k = size / 32;
    const o = PROCESSING_GEOMETRY[size].offset;
    return dots
      .map(placeOf)
      .filter((d) => d.p > 0)
      .map((d) => ({ x: d.x * k + o, y: d.y * k }));
  };

  it('spaces the line 10, 7.5, 6.25 and 5 apart, on whole pixels at 32 and 16px', async () => {
    expect(
      [32, 24, 20, 16].map((s) => PROCESSING_GEOMETRY[s as 32].line)
    ).toEqual([10, 7.5, 6.25, 5]);
    for (const size of [32, 24, 20, 16] as const) {
      const xs = (await at(size, 'loading'))
        .map((d) => d.x)
        .sort((a, b) => a - b);
      const gap = PROCESSING_GEOMETRY[size].line;
      expect(xs[1]! - xs[0]!).toBeCloseTo(gap, 3);
      expect(xs[2]! - xs[1]!).toBeCloseTo(gap, 3);
      // The middle dot on the box's center, moved by the drawing's offset (20px's).
      expect(xs[1]!).toBeCloseTo(
        size / 2 + PROCESSING_GEOMETRY[size].offset,
        3
      );
    }
    for (const size of WHOLE) {
      // Each dot's edges on whole pixels: a whole center for an even dot.
      const half = PROCESSING_GEOMETRY[size].dot / 2;
      (await at(size, 'loading')).forEach(({ x }) =>
        expect(x - half).toBeCloseTo(Math.round(x - half), 3)
      );
    }
  });

  it('puts the level square’s corners on whole pixels at 32 and 16px, the triangle on the same circle', async () => {
    for (const size of [32, 24, 20, 16] as const) {
      const half = PROCESSING_GEOMETRY[size].half;
      const cx = size / 2 + PROCESSING_GEOMETRY[size].offset;
      const c = size / 2;
      const dot = PROCESSING_GEOMETRY[size].dot / 2;
      const whole = (WHOLE as readonly number[]).includes(size);
      (await at(size, 'square')).forEach((d) => {
        expect(Math.abs(d.x - cx)).toBeCloseTo(half, 3);
        expect(Math.abs(d.y - c)).toBeCloseTo(half, 3);
        if (whole) {
          expect(d.x - dot).toBeCloseTo(Math.round(d.x - dot), 3);
          expect(d.y - dot).toBeCloseTo(Math.round(d.y - dot), 3);
        }
      });
      (await at(size, 'triangle')).forEach((d) =>
        expect(Math.hypot(d.x - cx, d.y - c)).toBeCloseTo(half * Math.SQRT2, 3)
      );
    }
  });

  it('draws a resting dot twice the stroke, so the ring’s hole starts at nothing', () => {
    for (const size of [32, 24, 20, 16] as const) {
      const g = PROCESSING_GEOMETRY[size];
      expect(g.dot).toBe(2 * g.stroke);
      expect(g.peak - 2 * g.stroke).toBeGreaterThan(0);
    }
    for (const size of WHOLE) {
      const g = PROCESSING_GEOMETRY[size];
      // Every line and peak whole at 1x.
      expect(Number.isInteger(g.stroke)).toBe(true);
      expect(Number.isInteger(g.peak)).toBe(true);
    }
  });

  it('keeps the level square two pixels wider than the peak at 32 and 16px, scaled between', () => {
    for (const size of [32, 24, 20, 16] as const) {
      const g = PROCESSING_GEOMETRY[size];
      const k = (WHOLE as readonly number[]).includes(size) ? 1 : size / 32;
      expect(2 * g.half - g.peak).toBeCloseTo(2 * k, 6);
    }
  });

  it('gives how far the resting line sits inside the box at each size', () => {
    expect(processingInkInset(32)).toBe(4);
    expect(processingInkInset(32, 'end')).toBe(4);
    expect(processingInkInset(24)).toBe(3);
    expect(processingInkInset(24, 'end')).toBe(3);
    expect(processingInkInset(20)).toBe(3);
    expect(processingInkInset(20, 'end')).toBe(2);
    expect(processingInkInset(16)).toBe(2);
    expect(processingInkInset(16, 'end')).toBe(2);
  });

  it('moves only the 20px drawing, half a pixel inline, so its line’s ink lands on whole pixels', () => {
    for (const size of [32, 24, 16] as const) {
      expect(processingOffset(size)).toBeUndefined();
    }
    expect(processingOffset(20)).toBe('translate(0.8 0)');
    // The resting line's outer edges, from the box's start: 3 and 18, whole.
    const g = PROCESSING_GEOMETRY[20];
    const start = 10 + g.offset - g.line - g.dot / 2;
    const end = 10 + g.offset + g.line + g.dot / 2;
    expect([start, end]).toEqual([3, 18]);
  });

  it('maps 24 and 20px from the 32px drawing, every dimension by size/32', () => {
    const standard = PROCESSING_GEOMETRY[32];
    for (const size of [24, 20] as const) {
      const g = PROCESSING_GEOMETRY[size];
      (Object.keys(standard) as (keyof typeof standard)[])
        // The offset is a placement, not a dimension: 20px's own half pixel.
        .filter((k) => k !== 'offset')
        .forEach((k) => expect(g[k]).toBeCloseTo((standard[k] * size) / 32, 9));
    }
    // 24px: 3px dots in a 1.5px line; 20px: 2.5px dots in a 1.25px line, opening to 5.
    expect(PROCESSING_GEOMETRY[24]).toMatchObject({
      dot: 3,
      stroke: 1.5,
      peak: 6,
    });
    expect(PROCESSING_GEOMETRY[20]).toMatchObject({
      dot: 2.5,
      stroke: 1.25,
      peak: 5,
      converge: 6.25,
      line: 6.25,
    });
  });
});
