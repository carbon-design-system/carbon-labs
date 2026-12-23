/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The reveal: its clocks at each motion level, its plan, a data change's
// clock, and the controller on a chart whose frames the test steps.

import {
  chartRevealTokens,
  motionTokens,
  MULTI_BODY_CAP,
} from '@carbon-labs/v12-motion';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createReveal,
  enterFrom,
  planReveal,
  replayReveal,
  revealSlots,
  revealTiming,
  travelClock,
  type RevealLayout,
} from '../components/plot/reveal';
import {
  mountPlot,
  registerBarPlot,
  type PlotChart,
} from '../components/plot/runtime';
import { CHART_DESIGN } from '../components/design';
import { chartCurve, resolveChartMotion } from '../components/motion';
import { installPlotDom, type PlotDom } from './plot-dom';

const ms = motionTokens.duration;
const T = chartRevealTokens;

const layout = (measured: number, projected: number): RevealLayout => ({
  measured: revealSlots(
    Array.from({ length: measured }, (_, i) => ({ key: `m${i}`, x: i }))
  ),
  projected: revealSlots(
    Array.from({ length: projected }, (_, i) => ({ key: `p${i}`, x: i }))
  ),
});

describe('revealTiming', () => {
  it('runs the measured front on the family clock: slow-03, 660ms', () => {
    const t = revealTiming('full');
    expect(CHART_DESIGN.motion.measured.front).toBe('slow-03');
    expect(t.measured.frontMs).toBe(ms['slow-03']);
    expect(t.measured.frontMs).toBe(660);
    expect(t.measured.frontMs).toBe(
      resolveChartMotion('full').measured.frontMs
    );
  });

  it('reads every other clock from the chart reveal tokens at the full level', () => {
    const t = revealTiming('full');
    expect(t.measured.moveMs).toBe(ms[T.move.duration]);
    expect(t.projected.frontMs).toBe(ms[T.projectedFront.duration]);
    expect(t.projected.dissolveMs).toBe(ms[T.dissolve.duration]);
    expect(t.projected.afterMs).toBe(ms[T.phaseGap.duration]);
    expect(t.rule.durationMs).toBe(ms[T.rule.duration]);
    expect(t.fade.durationMs).toBe(0);
  });

  it("leaves only the family's one reduced fade at the reduced level: 80ms", () => {
    const t = revealTiming('reduced');
    expect(t.fade.durationMs).toBe(
      resolveChartMotion('reduced').fade.durationMs
    );
    expect(t.fade.durationMs).toBe(ms['fast-01']);
    expect(t.fade.durationMs).toBe(80);
    expect(t.fade.ease(0.3)).toBe(0.3);
  });

  it('has no clock at all at none', () => {
    expect(revealTiming('none').fade.durationMs).toBe(0);
  });
});

describe('planReveal', () => {
  it('runs measured marks on one front, then the rule, then projected marks', () => {
    const t = revealTiming('full');
    const plan = planReveal(t, layout(11, 3));
    const starts = [...plan.measured.values()];
    expect(starts[0]).toBe(0);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    // The last measured mark lands when the front ends.
    const landed = starts[10] + t.measured.moveMs;
    expect(landed).toBeCloseTo(t.measured.frontMs, 6);
    expect(plan.rule).toBeCloseTo(landed, 6);
    const projected = [...plan.projected.values()];
    expect(projected[0]).toBeCloseTo(landed + t.projected.afterMs, 6);
    expect(plan.end).toBeCloseTo(
      projected[2] + Math.max(t.projected.moveMs, t.projected.dissolveMs),
      6
    );
  });

  it('puts projected marks on the measured front when unified', () => {
    const t = { ...revealTiming('full'), unified: true };
    // Six marks on one front, the last two projected.
    const all = revealSlots(
      Array.from({ length: 6 }, (_, i) => ({ key: `k${i}`, x: i }))
    );
    const plan = planReveal(t, {
      measured: all.slice(0, 4),
      projected: all.slice(4),
    });
    const m = [...plan.measured.values()];
    const p = [...plan.projected.values()];
    // Both start from 0 and the projected marks follow the measured ones.
    expect(m[0]).toBe(0);
    expect(p[0]).toBeGreaterThanOrEqual(0);
    expect(p[0]).toBeLessThan(t.measured.frontMs);
    // The rule starts where the front crosses to the projected marks.
    expect(plan.rule).toBeGreaterThanOrEqual(m[3]);
    expect(plan.rule).toBeLessThanOrEqual(p[0] + 1e-6);
    expect(plan.rule).toBeLessThan(m[3] + t.measured.moveMs);
  });

  it('keeps the three phases when not unified', () => {
    const t = revealTiming('full');
    expect(t.unified).toBeUndefined();
    const plan = planReveal(t, layout(4, 2));
    const landed = Math.max(...plan.measured.values()) + t.measured.moveMs;
    expect(plan.rule).toBeCloseTo(landed + t.rule.afterMs, 6);
    expect(Math.min(...plan.projected.values())).toBeCloseTo(
      landed + t.projected.afterMs,
      6
    );
  });

  it('starts each group a stagger after the one before', () => {
    const t = revealTiming('full');
    const plan = planReveal(t, {
      measured: [
        { key: 'a', u: 0, group: 0 },
        { key: 'b', u: 0, group: 2 },
      ],
      projected: [],
    });
    expect(plan.measured.get('b')! - plan.measured.get('a')!).toBe(
      2 * t.measured.staggerMs
    );
  });

  it('starts everything at once off the full level', () => {
    for (const level of ['reduced', 'none'] as const) {
      const t = revealTiming(level);
      const plan = planReveal(t, layout(5, 2));
      expect(
        new Set([...plan.measured.values(), ...plan.projected.values()])
      ).toEqual(new Set([0]));
      expect(plan.rule).toBe(0);
      expect(plan.end).toBe(t.fade.durationMs);
    }
  });
});

describe('travelClock', () => {
  it('takes the step of the farthest travel', () => {
    expect(travelClock([10]).durationMs).toBe(ms['fast-02']);
    expect(travelClock([100]).durationMs).toBe(ms['moderate-01']);
    expect(travelClock([600]).durationMs).toBe(ms['moderate-03']);
  });

  it("caps a change of more than one mark at the seam's multi-body cap", () => {
    expect(travelClock([600, 20]).durationMs).toBe(ms[MULTI_BODY_CAP]);
    expect(travelClock([600, 20]).durationMs).toBe(ms['moderate-02']);
    expect(travelClock([600, 0, 0]).durationMs).toBe(ms['moderate-03']);
    expect(travelClock([30, 20]).durationMs).toBe(ms['moderate-01']);
  });

  it("runs a mark that stays and one that enters on one easing, the reveal's move", () => {
    const clock = travelClock([600, 20]);
    const move = chartCurve(T.move.easing).ease;
    for (const t of [0.1, 0.25, 0.5, 0.75, 0.9]) {
      expect(clock.enterEase(t)).toBe(clock.ease(t));
      expect(clock.ease(t)).toBeCloseTo(move(t), 6);
    }
  });

  it('moves nothing off the full level', () => {
    expect(travelClock([600, 20], 'reduced').durationMs).toBe(0);
    expect(travelClock([600, 20], 'none').durationMs).toBe(0);
  });
});

describe('the controller', () => {
  let dom: PlotDom;
  let chart: PlotChart;
  let dispose: () => void;
  /** Steps the chart's frame loop by `dt` ms. */
  const frame = (dt: number) =>
    (
      chart.getZr() as unknown as {
        animation: { trigger(type: string, dt: number): void };
      }
    ).animation.trigger('frame', dt);

  beforeEach(() => {
    dom = installPlotDom();
    const el = document.body.appendChild(document.createElement('div'));
    ({ chart, dispose } = mountPlot(el, registerBarPlot));
  });
  afterEach(() => {
    dispose();
    dom.restore();
    document.body.innerHTML = '';
  });

  it('plays the entrance once, then rests', () => {
    const onFrame = vi.fn();
    const t = revealTiming('full');
    const reveal = createReveal(t, layout(4, 2), { onFrame });
    reveal.attach(chart);
    expect(reveal.plays).toBe(0);
    reveal.play();
    expect(reveal.plays).toBe(1);
    expect(reveal.running).toBe(true);
    expect(reveal.progress('measured', 'm0')).toBe(0);
    expect(reveal.dissolve('p0')).toBe(0);
    expect(reveal.enter('measured', 'm3').delay).toBeGreaterThan(0);
    expect(reveal.enter('measured', 'm0')).toMatchObject({
      delay: 0,
      duration: t.measured.moveMs,
    });

    frame(t.measured.moveMs / 2);
    const half = reveal.progress('measured', 'm0');
    expect(half).toBeGreaterThan(0);
    expect(half).toBeLessThan(1);
    expect(reveal.progress('measured', 'm3')).toBe(0);
    expect(reveal.rule()).toBe(0);

    frame(t.measured.frontMs);
    expect(reveal.progress('measured', 'm3')).toBe(1);
    expect(reveal.rule()).toBeGreaterThan(0);

    frame(reveal.end);
    expect(reveal.running).toBe(false);
    expect(reveal.t).toBe(Infinity);
    expect(reveal.dissolve('p1')).toBe(1);
    expect(reveal.plays).toBe(1);
    expect(onFrame).toHaveBeenCalled();
    // At rest, nothing waits: a mark rendered again takes no delay.
    expect(reveal.enter('projected', 'p1', 'dissolve').delay).toBe(0);
  });

  it('answers a data change from where the marks are, without replaying', () => {
    const reveal = createReveal(revealTiming('full'), layout(4, 2));
    reveal.attach(chart);
    reveal.play();
    frame(reveal.end);
    expect(reveal.running).toBe(false);

    const clock = travelClock([40, 120]);
    reveal.update(
      {
        measured: revealSlots(
          ['m0', 'm1', 'm2', 'm3', 'p0'].map((key, x) => ({ key, x }))
        ),
        projected: revealSlots(['p1', 'p2'].map((key, x) => ({ key, x }))),
      },
      clock
    );
    expect(reveal.plays).toBe(1);
    // Marks that stay are where they were: fully in.
    expect(reveal.progress('measured', 'm0')).toBe(1);
    expect(reveal.dissolve('p1')).toBe(1);
    expect(reveal.travel()).toMatchObject({
      duration: clock.durationMs,
      delay: 0,
    });
    // The new mark, and the one whose value was just measured, enter on the
    // change's clock.
    expect(reveal.dissolve('p2')).toBe(0);
    expect(reveal.progress('measured', 'p0')).toBe(0);
    expect(reveal.enter('projected', 'p2', 'dissolve')).toMatchObject({
      duration: clock.durationMs,
      delay: 0,
    });
    expect(reveal.running).toBe(true);
    frame(clock.durationMs / 2);
    expect(reveal.dissolve('p2')).toBeGreaterThan(0);
    expect(reveal.dissolve('p2')).toBeLessThan(1);
    frame(clock.durationMs);
    expect(reveal.dissolve('p2')).toBe(1);
    expect(reveal.running).toBe(false);
    expect(reveal.plays).toBe(1);
  });

  it('keeps each mark’s start when the marks change mid-entrance', () => {
    const t = revealTiming('full');
    const reveal = createReveal(t, layout(4, 0));
    reveal.attach(chart);
    reveal.play();
    frame(100);
    const before = reveal.progress('measured', 'm0');
    reveal.update(layout(4, 1), travelClock([10]));
    expect(reveal.progress('measured', 'm0')).toBe(before);
    expect(reveal.dissolve('p0')).toBe(0);
    expect(reveal.enter('projected', 'p0').delay).toBeGreaterThan(0);
    expect(reveal.plays).toBe(1);
  });

  it('fades the plot in place at the reduced level, and moves nothing', () => {
    const t = revealTiming('reduced');
    const reveal = createReveal(t, layout(4, 2));
    reveal.attach(chart);
    reveal.play();
    expect(reveal.running).toBe(false);
    expect(reveal.progress('measured', 'm3')).toBe(1);
    expect(reveal.dissolve('p1')).toBe(1);
    expect(reveal.enter('measured', 'm3')).toMatchObject({
      duration: 0,
      delay: 0,
    });
    expect(reveal.ruleEnter().duration).toBe(0);
    expect(dom.animations).toHaveLength(1);
    const [fade] = dom.animations;
    expect(fade.el).toBe(chart.getDom());
    expect(fade.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(fade.options).toMatchObject({
      duration: t.fade.durationMs,
      easing: 'linear',
    });
  });

  it('cross-fades the old picture over a data change at the reduced level', () => {
    const t = revealTiming('reduced');
    const reveal = createReveal(t, layout(4, 2));
    reveal.attach(chart);
    reveal.play();
    const snapshot = document.createElement('canvas');
    vi.spyOn(chart, 'renderToCanvas').mockReturnValue(snapshot);
    reveal.beforeUpdate();
    expect(snapshot.parentElement).toBe(chart.getDom());
    const fade = dom.animations.at(-1)!;
    expect(fade.el).toBe(snapshot);
    expect(fade.keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(fade.options.duration).toBe(t.fade.durationMs);
    reveal.update(layout(5, 2), travelClock([50, 50], 'reduced'));
    expect(reveal.travel().duration).toBe(0);
    expect(reveal.progress('measured', 'm4')).toBe(1);
    expect(reveal.plays).toBe(1);
  });

  it('lands everything at once at none', () => {
    const reveal = createReveal(revealTiming('none'), layout(4, 2));
    reveal.attach(chart);
    reveal.play();
    expect(reveal.progress('measured', 'm3')).toBe(1);
    expect(reveal.running).toBe(false);
    reveal.beforeUpdate();
    expect(dom.animations).toHaveLength(0);
  });

  it('stops moving when the level drops mid-entrance', () => {
    const reveal = createReveal(revealTiming('full'), layout(4, 2));
    reveal.attach(chart);
    reveal.play();
    frame(50);
    reveal.setTiming(revealTiming('reduced'));
    expect(reveal.running).toBe(false);
    expect(reveal.progress('measured', 'm3')).toBe(1);
  });

  it('replays only when asked', () => {
    const reveal = createReveal(revealTiming('full'), layout(2, 1));
    reveal.attach(chart);
    reveal.play();
    frame(reveal.end);
    const clear = vi.spyOn(chart, 'clear');
    replayReveal(chart, reveal, { series: [] });
    expect(clear).toHaveBeenCalledTimes(1);
    expect(reveal.plays).toBe(2);
    expect(reveal.progress('measured', 'm0')).toBe(0);
  });

  it('stops its frame loop when disposed', () => {
    const onFrame = vi.fn();
    const reveal = createReveal(revealTiming('full'), layout(2, 1), {
      onFrame,
    });
    reveal.attach(chart);
    reveal.play();
    reveal.dispose();
    onFrame.mockClear();
    frame(100);
    expect(onFrame).not.toHaveBeenCalled();
    expect(reveal.running).toBe(false);
  });
});

describe('enterFrom', () => {
  it('gives each move its start', () => {
    expect(enterFrom.rectFromBottom({ y: 10, height: 30 })).toEqual({
      shape: { y: 40, height: 0 },
    });
    expect(enterFrom.rectFromMiddle({ y: 10, height: 30 })).toEqual({
      shape: { y: 25, height: 0 },
    });
    expect(enterFrom.sweepFrom(1)).toEqual({ shape: { endAngle: 1 } });
  });
});
