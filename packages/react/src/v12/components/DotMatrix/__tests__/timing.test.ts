/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entrance's clocks: a diagonal sweep on the family's tokens.

import { CHART_DESIGN } from '@carbon-labs/react-charts';
import { revealTiming } from '@carbon-labs/react-charts/plot';
import { motionTokens } from '@carbon-labs/v12-motion';
import { describe, expect, it } from 'vitest';
import { planReveal, revealSlots } from '../../Charts/components/plot/reveal';
import { marksOf } from '../components/geometry';
import { buildModel } from '../components/model';
import { matrixTiming } from '../components/option';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';

const { data } = CHART_FIXTURES.dotMatrix.dotMatrix.sizes.sm;
const model = buildModel(data);
const marks = marksOf(model.parts, model.domain);
const layout = {
  measured: revealSlots(marks.filter((m) => m.basis === 'measured')),
  projected: revealSlots(marks.filter((m) => m.basis === 'projected')),
};
const t = (token: keyof typeof motionTokens.duration) =>
  motionTokens.duration[token];

describe('matrixTiming', () => {
  const c3 = CHART_DESIGN.motion.c3;

  it('sweeps each phase over the sweep token, each dot entering on its own clock', () => {
    const timing = matrixTiming('full');
    expect(timing.measured.frontMs).toBe(t(c3.sweep));
    expect(timing.measured.moveMs).toBe(t(c3.enter));
    expect(timing.projected.frontMs).toBe(t(c3.sweep));
    expect(timing.projected.dissolveMs).toBe(t(c3.enter));
  });

  it('lands the last measured dot when the sweep ends', () => {
    const plan = planReveal(matrixTiming('full'), layout);
    const last = Math.max(...plan.measured.values());
    expect(last + t(c3.enter)).toBeCloseTo(t(c3.sweep), 6);
    expect(Math.min(...plan.measured.values())).toBe(0);
  });

  it('starts the projected dots and the rule a beat after the first dot starts', () => {
    const plan = planReveal(matrixTiming('full'), layout);
    expect(Math.min(...plan.projected.values())).toBeCloseTo(
      t(c3.projectedAfter),
      6
    );
    expect(plan.rule).toBeCloseTo(t(c3.projectedAfter), 6);
  });

  it('sends the dots on a diagonal off together', () => {
    const plan = planReveal(matrixTiming('full'), layout);
    expect(plan.measured.get('1-0')).toBe(plan.measured.get('0-1'));
    expect(plan.measured.get('0-0')!).toBeLessThan(plan.measured.get('1-0')!);
    expect(plan.measured.get('1-0')!).toBeLessThan(plan.measured.get('1-1')!);
  });

  it('is the family’s own off the full level', () => {
    for (const level of ['reduced', 'none'] as const) {
      expect(JSON.stringify(matrixTiming(level))).toBe(
        JSON.stringify(revealTiming(level))
      );
    }
  });
});
