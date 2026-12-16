/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entrance reads as one flowing motion: the stack and every ring's front
// share one clock, the gaps hold on every frame, the projected arc picks up
// where the measured arc ends, the rings overlap heavily, and nothing starts
// after the stack has landed.

import { describe, expect, it } from 'vitest';
import { resolveChartSkin } from '@carbon-labs/react-charts';
import { motionTokens } from '@carbon-labs/v12-motion';
import {
  entranceAt,
  entrancePlan,
  limitShareOf,
  radialTiming,
  ringOffset,
} from '../components/entrance';
import { angleOf, layoutOf } from '../components/geometry';
import {
  limitLayout,
  radialOption,
  type RadialData,
  type RadialLook,
} from '../components/radial-plot';

const RINGS = [
  { label: 'Compute', value: 72, projected: 84, max: 100 },
  { label: 'Memory', value: 61, projected: 75, max: 100 },
  { label: 'Storage', value: 44, projected: 52, max: 100 },
];
const DATA: RadialData = {
  rings: RINGS,
  threshold: { label: 'Limit', value: 90 },
};
const FORMAT = {
  value: { style: 'unit', unit: 'percent', maximumFractionDigits: 0 },
  locale: 'en-US',
} as const;
const LOOK: RadialLook = {
  span: 'full',
  size: 'lg',
  legend: true,
  inset: 0,
  compact: false,
  format: FORMAT,
  words: {} as never,
  dim: () => 1,
};
const API = { getWidth: () => 640, getHeight: () => 186 };
const CLOCK = { duration: 0, delay: 0, easing: (t: number) => t };

/** The option the plot draws at the reveal's time `t`, as the elements each series returns. */
function drawn(t: number, data: RadialData = DATA, level = 'full') {
  const reveal = {
    t,
    travel: () => CLOCK,
    enter: () => CLOCK,
    ruleEnter: () => CLOCK,
  };
  const option = radialOption(
    data,
    {
      theme: 'light',
      skin: resolveChartSkin('light'),
      level,
      reveal,
      dissolve: () => 1,
    } as never,
    LOOK
  ) as {
    series: { id: string; renderItem: (p: unknown, a: unknown) => any }[];
  };
  const items = (id: string, count: number) => {
    const series = option.series.find((s) => s.id === id)!;
    return Array.from({ length: count }, (_, i) =>
      series.renderItem({ dataIndex: i }, API)
    );
  };
  const named = (group: any, name: string) =>
    group?.children?.find((c: any) => c.name === name);
  const n = data.rings.length;
  return {
    track: items('track', n).map((g) => named(g, 'track')),
    fill: items('rings', n).map((g) => named(g, 'fill')),
    projected: items('projected', n).map((g) => named(g, 'fill')),
    projectedEdge: items('projected', n).map((g) => named(g, 'edge')),
    limit: items('limit', n),
  };
}

const layout = layoutOf(API.getWidth(), API.getHeight(), {
  span: 'full',
  count: RINGS.length,
  size: 'lg',
  legend: true,
  ...limitLayout(DATA, LOOK),
});
const end = entrancePlan(RINGS.length, limitShareOf(RINGS, 90)).endMs;
const steps = Array.from({ length: Math.ceil(end / 8) + 1 }, (_, k) =>
  Math.min(end - 1, k * 8)
);

describe('the entrance’s plan', () => {
  const share = limitShareOf(RINGS, 90);

  it('runs the whole entrance inside one sweep, the track’s lead and the rings’ window', () => {
    const most =
      motionTokens.duration['slow-02'] +
      motionTokens.duration['fast-00'] +
      motionTokens.duration['fast-02'];
    for (const count of [1, 2, 3, 4, 6]) {
      const plan = entrancePlan(count, share);
      expect(plan.sweepMs).toBe(motionTokens.duration['slow-02']);
      expect(plan.stackMs).toBe(motionTokens.duration['slow-02']);
      expect(plan.endMs).toBeLessThanOrEqual(most);
    }
  });

  it('starts every ring’s front before the stack has landed, and the limit’s tick as it lands', () => {
    for (const count of [1, 2, 3, 4, 6]) {
      const plan = entrancePlan(count, share);
      const lastFront = plan.frontAfterMs + (count - 1) * plan.offsetMs;
      expect(lastFront).toBeLessThan(plan.stackMs);
      // The limit's tick turns in over the library's rule clock; as that shortens it may start as the stack lands.
      expect(plan.tickStartMs).toBeLessThanOrEqual(plan.stackMs);
    }
  });

  it('overlaps the rings heavily: the last starts a small share into the first', () => {
    for (const count of [2, 3, 4, 6]) {
      const plan = entrancePlan(count, share);
      const spread = (count - 1) * plan.offsetMs;
      expect(spread / plan.sweepMs).toBeLessThanOrEqual(0.3);
    }
  });

  it('compresses the step as rings are added', () => {
    expect(ringOffset(1)).toBe(0);
    expect(ringOffset(6)).toBeLessThan(ringOffset(3));
    expect(ringOffset(3)).toBeLessThanOrEqual(ringOffset(2));
  });

  it('runs the reveal to the entrance’s end on one clock, off the full level at once or a fade', () => {
    const timing = radialTiming('full', 3, share);
    expect(timing.measured.moveMs).toBe(end);
    expect(timing.unified).toBe(true);
    expect(radialTiming('none', 3, share).level).toBe('none');
    expect(radialTiming('none', 3, share).fade.durationMs).toBe(0);
    expect(radialTiming('reduced', 3, share).fade.durationMs).toBeGreaterThan(
      0
    );
    expect(radialTiming('reduced', 3, share).unified).toBeUndefined();
  });

  it('lands the limit’s tick with the last front, over drawn track', () => {
    const frontsEnd = (count: number) => {
      const plan = entrancePlan(count, share);
      return plan.frontAfterMs + (count - 1) * plan.offsetMs + plan.sweepMs;
    };
    for (const count of [2, 3, 4, 6]) {
      const plan = entrancePlan(count, share);
      expect(plan.tickStartMs + plan.tickMs).toBe(frontsEnd(count));
    }
    // One ring has no step to wait for: the tick, which cannot start before
    // the track reaches it, ends with the front or a little after it.
    const one = entrancePlan(1, share);
    expect(one.tickStartMs + one.tickMs).toBeGreaterThanOrEqual(frontsEnd(1));
    expect(one.tickStartMs + one.tickMs - frontsEnd(1)).toBeLessThan(
      motionTokens.duration['moderate-01']
    );
    const plan = entrancePlan(3, share);
    const at = entranceAt(plan, plan.tickStartMs);
    expect(at.stack).toBeGreaterThanOrEqual(share as number);
  });
});

describe('the stack and the fronts share one clock', () => {
  const plan = entrancePlan(3, 0.9);

  it('runs every front on the stack’s curve, a fixed step apart', () => {
    for (const t of steps) {
      const frame = entranceAt(plan, t);
      const lead = entranceAt(plan, t - plan.offsetMs);
      expect(frame.fronts[1]).toBeCloseTo(lead.fronts[0], 12);
      expect(frame.fronts[0]).toBeCloseTo(
        plan.ease(
          Math.min(1, Math.max(0, (t - plan.frontAfterMs) / plan.sweepMs))
        ),
        12
      );
    }
  });

  it('never lets a front outrun the track that is drawn under it', () => {
    for (const t of steps) {
      const frame = entranceAt(plan, t);
      for (const front of frame.fronts) {
        expect(front).toBeLessThanOrEqual(frame.stack + 1e-12);
      }
    }
  });

  it('lands the stack and every front at their ends', () => {
    const last = entranceAt(plan, plan.endMs);
    expect(last.stack).toBe(1);
    expect(last.fronts).toEqual([1, 1, 1]);
    expect(last.tick).toBe(1);
    expect(last.tickOpacity).toBe(1);
  });
});

describe('the rings, frame by frame', () => {
  it('holds the resting gap between every pair on every frame', () => {
    for (const t of steps) {
      const { track } = drawn(t);
      for (let i = 0; i < track.length - 1; i++) {
        const gap = track[i].shape.r0 - track[i + 1].shape.r;
        expect(gap).toBeCloseTo(layout.gap, 9);
      }
    }
  });

  it('only grows: no edge moves back in, none passes its rest', () => {
    let before = drawn(0).track.map((s) => s.shape);
    for (const t of steps.slice(1)) {
      const now = drawn(t).track.map((s) => s.shape);
      now.forEach((shape, i) => {
        expect(shape.r0).toBeGreaterThanOrEqual(before[i].r0 - 1e-9);
        expect(shape.r).toBeGreaterThanOrEqual(before[i].r - 1e-9);
        expect(shape.r).toBeLessThanOrEqual(layout.rings[i].r1 + 1e-9);
        expect(shape.r0).toBeLessThanOrEqual(layout.rings[i].r0 + 1e-9);
      });
      before = now;
    }
  });

  it('draws the measured and projected arcs on the stack’s radii', () => {
    for (const t of steps) {
      const d = drawn(t);
      d.track.forEach((track, i) => {
        expect(d.fill[i].shape.r0).toBeCloseTo(track.shape.r0, 9);
        expect(d.fill[i].shape.r).toBeCloseTo(track.shape.r, 9);
        expect(d.projected[i].shape.r0).toBeCloseTo(track.shape.r0, 9);
        expect(d.projected[i].shape.r).toBeCloseTo(track.shape.r, 9);
      });
    }
  });

  it('grows as one stack from small, every ring on the same clock, landing together', () => {
    const early = drawn(48).track.map((s) => s.shape);
    early.forEach((shape, i) => {
      // Small and thin at the start, not at rest.
      expect(shape.r).toBeLessThan(layout.rings[i].r1 - 10);
      expect(shape.r - shape.r0).toBeLessThan(
        layout.rings[i].r1 - layout.rings[i].r0
      );
    });
    // Mid-way every ring has grown by the same share of its way.
    const mid = drawn(160).track.map((s) => s.shape);
    const shares = mid.map(
      (shape, i) =>
        (shape.r - shape.r0 - 4) / (layout.rings[i].r1 - layout.rings[i].r0 - 4)
    );
    shares.forEach((share) => expect(share).toBeCloseTo(shares[0], 9));
    // And all of them are at rest on the stack's last frame.
    const plan = entrancePlan(RINGS.length, limitShareOf(RINGS, 90));
    const landed = drawn(plan.stackMs).track.map((s) => s.shape);
    landed.forEach((shape, i) => {
      expect(shape.r0).toBeCloseTo(layout.rings[i].r0, 9);
      expect(shape.r).toBeCloseTo(layout.rings[i].r1, 9);
    });
  });

  it('has every ring’s arc under way before the outer ring’s has run half way', () => {
    const plan = entrancePlan(RINGS.length, limitShareOf(RINGS, 90));
    let half = 0;
    while (entranceAt(plan, half).fronts[0] < 0.5) {
      half += 1;
    }
    const d = drawn(half);
    const start = layout.a0;
    d.fill.forEach((fill) => {
      expect(fill.shape.endAngle).toBeGreaterThan(start + 1e-3);
    });
  });

  it('lands on the rest when the entrance is over', () => {
    const d = drawn(Infinity);
    d.track.forEach((track, i) => {
      expect(track.shape.r0).toBe(layout.rings[i].r0);
      expect(track.shape.r).toBe(layout.rings[i].r1);
      expect(d.fill[i].shape.endAngle).toBeCloseTo(
        angleOf(RINGS[i].value, 100, layout),
        12
      );
      expect(d.projected[i].shape.endAngle).toBeCloseTo(
        angleOf(RINGS[i].projected, 100, layout),
        12
      );
    });
  });

  it('draws the measured arc part way early on: nothing is at rest from the first frame', () => {
    const d = drawn(120);
    RINGS.forEach((ring, i) => {
      expect(d.fill[i].shape.endAngle).toBeLessThan(
        angleOf(ring.value, 100, layout) - 1e-3
      );
    });
  });
});

describe('the projected arc continues the measured one', () => {
  const front = (d: ReturnType<typeof drawn>, i: number): number =>
    d.projected[i].invisible
      ? d.fill[i].shape.endAngle
      : d.projected[i].shape.endAngle;

  it('starts where it rests and picks up where the measured arc ends', () => {
    for (let i = 0; i < RINGS.length; i++) {
      const value = angleOf(RINGS[i].value, 100, layout);
      for (const t of steps) {
        const d = drawn(t);
        expect(d.projected[i].shape.startAngle).toBeCloseTo(value, 12);
        if (!d.projected[i].invisible) {
          // The projected arc is on show only once the front is through the
          // measured one: that arc is whole.
          expect(d.fill[i].shape.endAngle).toBeCloseTo(value, 12);
        }
      }
    }
  });

  it('runs one front through the join: it never pauses, restarts or jumps', () => {
    for (let i = 0; i < RINGS.length; i++) {
      const value = angleOf(RINGS[i].value, 100, layout);
      const top = angleOf(RINGS[i].projected, 100, layout);
      const start = angleOf(0, 100, layout);
      let last = start;
      let joined = false;
      let biggest = 0;
      for (let t = 0; t < end; t += 4) {
        const here = front(drawn(t), i);
        if (here > start + 1e-6 && here < top - 1e-6) {
          // On the way, the front moves every sample.
          expect(here).toBeGreaterThan(last);
          biggest = Math.max(biggest, here - last);
        }
        if (here > value + 1e-6 && last <= value + 1e-6) {
          joined = true;
          // The step across the join is as small as the steps around it.
          expect(here - last).toBeLessThanOrEqual(biggest * 1.6 + 1e-6);
        }
        last = here;
      }
      expect(joined).toBe(true);
    }
  });

  it('starts the projected arc while the measured arc’s own clock is still running', () => {
    // The old entrance began the projected arcs after every measured arc had
    // landed; here the first projected arc shows before the last ring’s
    // measured arc is whole.
    let firstProjected = Infinity;
    let lastMeasured = 0;
    for (let t = 0; t < end; t += 4) {
      const d = drawn(t);
      if (!d.projected[0].invisible) {
        firstProjected = Math.min(firstProjected, t);
      }
      if (
        d.fill[2].shape.endAngle <
        angleOf(RINGS[2].value, 100, layout) - 1e-6
      ) {
        lastMeasured = t;
      }
    }
    expect(firstProjected).toBeLessThan(lastMeasured);
  });

  it('keeps the dotted outline’s pattern while the arc grows', () => {
    const dashes = new Set<string>();
    for (const t of steps) {
      const edge = drawn(t).projectedEdge[0];
      if (!edge.invisible) {
        dashes.add(JSON.stringify(edge.style.lineDash));
      }
    }
    expect(dashes.size).toBe(1);
  });
});

describe('the limit’s tick', () => {
  it('turns in with every ring together, fading in, landing with the last front', () => {
    const plan = entrancePlan(3, 0.9);
    const before = drawn(plan.tickStartMs - 1).limit[0];
    const during = drawn(plan.tickStartMs + plan.tickMs / 2).limit[0];
    const tickOf = (g: any) => g.children.find((c: any) => c.name === 'tick');
    expect(tickOf(before).style.opacity).toBe(0);
    expect(tickOf(during).style.opacity).toBeGreaterThan(0);
    expect(drawn(Infinity).limit[0].children[1].style.opacity).toBeUndefined();
  });
});

describe('off the full level', () => {
  it('draws the rings whole at the reduced level: no entrance frame', () => {
    const d = drawn(100, DATA, 'reduced');
    expect(d.track[0].shape.r).toBe(layout.rings[0].r1);
    expect(d.fill[0].shape.endAngle).toBeCloseTo(
      angleOf(RINGS[0].value, 100, layout),
      12
    );
  });
});
