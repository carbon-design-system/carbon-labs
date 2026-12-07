/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entrance's clocks: one eased timeline for each multiple, a stagger
// apart, on the family's tokens.

import { CHART_DESIGN } from '@carbon-labs/react-charts';
import { revealTiming } from '@carbon-labs/react-charts/plot';
import { motionTokens } from '@carbon-labs/v12-motion';
import { describe, expect, it } from 'vitest';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { planReveal, revealSlots } from '../../Charts/components/plot/reveal';
import { buildModel } from '../components/model';
import { coneTiming, marksOf } from '../components/option';

const model = buildModel(CHART_FIXTURES.cone.cones.sizes.sm.data);
const marks = marksOf(model);
const layout = {
  measured: revealSlots(marks),
  projected: [],
};
const t = (token: keyof typeof motionTokens.duration) =>
  motionTokens.duration[token];

describe('coneTiming', () => {
  const c5 = CHART_DESIGN.motion.c5;

  it('runs each multiple on one timeline of the reveal token', () => {
    const timing = coneTiming('full');
    expect(timing.measured.moveMs).toBe(t(c5.reveal));
    expect(timing.measured.frontMs).toBe(t(c5.reveal));
    expect(timing.measured.staggerMs).toBe(t(c5.stagger));
  });

  it('starts each multiple a stagger after the one before, in reading order', () => {
    const plan = planReveal(coneTiming('full'), layout);
    const starts = model.regions.map((r) => plan.measured.get(r.key)!);
    expect(starts[0]).toBe(0);
    starts.slice(1).forEach((s, i) => {
      expect(s - starts[i]).toBeCloseTo(t(c5.stagger), 6);
    });
  });

  it('ends when the last multiple lands, with no beat after it', () => {
    const plan = planReveal(coneTiming('full'), layout);
    expect(plan.end).toBeCloseTo(
      (model.regions.length - 1) * t(c5.stagger) + t(c5.reveal),
      6
    );
  });

  it('is the family’s own off the full level', () => {
    for (const level of ['reduced', 'none'] as const) {
      expect(JSON.stringify(coneTiming(level))).toBe(
        JSON.stringify(revealTiming(level))
      );
    }
  });
});

describe('marksOf', () => {
  it('gives each multiple one measured mark in its own group, at one place across the reveal', () => {
    expect(marks).toHaveLength(model.regions.length);
    expect(marks.every((m) => m.basis === 'measured')).toBe(true);
    expect(marks.map((m) => m.group)).toEqual(marks.map((_, i) => i));
    expect(layout.measured.every((s) => s.u === 0)).toBe(true);
  });

  it('puts a mark where the window slides its now point', () => {
    const later = marksOf(buildModel(CHART_FIXTURES.cone.cones.next.sm.data));
    expect(later.map((m) => m.key)).toEqual(marks.map((m) => m.key));
    // The window keeps its horizon ahead of the last reading, so the point
    // stays where it is across the plot; what moved is its value.
    expect(later.map((m) => m.y)).not.toEqual(marks.map((m) => m.y));
  });
});
