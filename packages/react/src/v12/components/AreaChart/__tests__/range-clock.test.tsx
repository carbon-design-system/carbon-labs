/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A range or data change is one event on one clock: the headline's rolls, the
// plot's labels (the axis ticks too) and the plot run on the plot's travel
// clock. A tick that stays moves with the plot, one that comes fades in and one
// that goes fades out where it was. Reduced: the ticks fade on the reduced
// clock. None: they land at once.

import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { resolveChartMotion } from '@carbon-labs/react-charts';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AreaChartProps } from '../index';
import { AreaChartStory as AreaChart } from '../components/AreaChart';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { area } = CHART_FIXTURES.area;

/** A fixture as the chart's props, with a metric and a delta that follow it. */
function propsOf(fixture: typeof area.sizes.sm, delta: number): AreaChartProps {
  const { card, data, format } = fixture;
  return {
    title: card.eyebrow,
    metric: { value: 1000 + delta * 100 },
    delta: { value: delta, unit: '%', direction: 'up' },
    series: data.series,
    now: data.now,
    regions: data.regions,
    domain: data.domain,
    ticks: data.ticks,
    format: { ...format, x: (x: number) => `t${x}` },
  };
}

let dom: PlotDom;

// The delta's motion icon observes its size after the plot's stand-ins are gone.
beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

// jsdom lays nothing out: a label sits where its style puts it.
const placed = (side: 'left' | 'top') => ({
  configurable: true,
  get(this: HTMLElement) {
    return parseFloat(this.style[side]) || 0;
  },
});

beforeEach(() => {
  dom = installPlotDom();
  Object.defineProperty(HTMLElement.prototype, 'offsetLeft', placed('left'));
  Object.defineProperty(HTMLElement.prototype, 'offsetTop', placed('top'));
  Element.prototype.getAnimations ??= () => [];
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  };
});
afterEach(() => {
  delete (HTMLElement.prototype as Partial<HTMLElement>).offsetLeft;
  delete (HTMLElement.prototype as Partial<HTMLElement>).offsetTop;
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

/** The same chart over a span that starts later: every tick is at a new time. */
function shifted(props: AreaChartProps, by: number): AreaChartProps {
  return {
    ...props,
    metric: { value: 1200 },
    delta: { value: 12, unit: '%', direction: 'up' },
    now: props.now + by,
    regions: props.regions?.map((r) => ({
      ...r,
      from: r.from + by,
      to: r.to + by,
    })),
    series: props.series.map((s) => ({
      ...s,
      points: s.points.map((p) => ({ ...p, x: p.x + by })),
    })),
  };
}

/** Renders the chart at a motion level; returns a way to change what it shows. */
function mount(level: 'full' | 'reduced' | 'none') {
  const first = propsOf(area.sizes.sm, 8);
  const xs = first.series[0].points.map((p) => p.x);
  const step = xs[1] - xs[0];
  const tree = (p: AreaChartProps) => (
    <div className="cds--v12-light">
      <div data-motion-level={level}>
        <AreaChart {...p} />
      </div>
    </div>
  );
  const view = render(tree(first));
  return {
    change: () => view.rerender(tree(shifted(first, step * 3.5))),
    // A shorter span from the same start: the ticks that stay sit at new places.
    shorten: () =>
      view.rerender(
        tree({
          ...first,
          series: first.series.map((s) => ({
            ...s,
            points: s.points.slice(0, Math.ceil(s.points.length * 0.6)),
          })),
        })
      ),
  };
}

const ticks = () =>
  [
    ...document.querySelectorAll<HTMLElement>(
      '.cds-area-chart__label--x[data-label]'
    ),
  ].map((el) => el.dataset.label);
const labelCalls = () =>
  dom.animations.filter((a) => a.el.closest('.cds-area-chart__labels'));
const rollCalls = () => dom.animations.filter((a) => a.el.closest('.cds-roll'));
const durationOf = (a: { options: KeyframeAnimationOptions }) =>
  a.options.duration;

describe('a data change on one clock', () => {
  it('keys each tick, so it can travel with its place', () => {
    mount('full');
    const keys = ticks();
    expect(keys.length).toBeGreaterThan(0);
    expect(keys.every((k) => k?.startsWith('x:'))).toBe(true);
  });

  it('runs the headline’s rolls, and every label, on the plot’s clock', () => {
    const { change } = mount('full');
    dom.animations.length = 0;
    change();
    const rolls = rollCalls();
    const labels = labelCalls();
    expect(rolls.length).toBeGreaterThan(0);
    expect(labels.length).toBeGreaterThan(0);
    // The ticks that came or went are among the labels.
    expect(
      labels.some((a) => (a.el as HTMLElement).dataset.leaving !== undefined)
    ).toBe(true);
    const clocks = new Set([...rolls, ...labels].map(durationOf));
    expect([...clocks]).toHaveLength(1);
    expect(Number(durationOf(rolls[0]))).toBeGreaterThan(0);
  });

  it('fades a tick that leaves where it was, and fades one that comes in', () => {
    const { change } = mount('full');
    const before = new Set(ticks());
    dom.animations.length = 0;
    change();
    const now = new Set(ticks());
    const leaving = [...before].filter((k) => !now.has(k));
    const coming = [...now].filter((k) => !before.has(k));
    expect(leaving.length + coming.length).toBeGreaterThan(0);
    const gone = document.querySelectorAll('[data-leaving]');
    expect(gone).toHaveLength(leaving.length);
    for (const el of gone) {
      const call = dom.animations.find((a) => a.el === el)!;
      // From what the tick shows, which at rest is all of it.
      expect(call.keyframes).toEqual([{ opacity: 0 }]);
    }
    for (const key of coming) {
      const el = document.querySelector(`[data-label="${key}"]`)!;
      const call = dom.animations.find((a) => a.el === el)!;
      expect(call.keyframes).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    }
  });

  it('moves a tick that stays with its place, on the same clock', () => {
    const { shorten } = mount('full');
    const before = ticks();
    dom.animations.length = 0;
    shorten();
    const stayed = ticks().filter((k) => before.includes(k));
    expect(stayed.length).toBeGreaterThan(0);
    const moved = stayed.map((key) =>
      dom.animations.find((a) => (a.el as HTMLElement).dataset.label === key)
    );
    const clock = durationOf(rollCalls()[0] ?? labelCalls()[0]);
    for (const call of moved.filter(Boolean)) {
      expect(Object.keys(call!.keyframes[0])).toEqual(['translate']);
      expect(call!.options.duration).toBe(clock);
    }
    expect(moved.filter(Boolean).length).toBeGreaterThan(0);
  });

  it('takes a fade’s copy away with the next change, and keeps none among the labels', () => {
    const { change } = mount('full');
    change();
    expect(
      document.querySelectorAll('[data-leaving][data-label]')
    ).toHaveLength(0);
  });

  it('fades the ticks in place on the reduced clock', () => {
    const { change } = mount('reduced');
    dom.animations.length = 0;
    change();
    const { fade } = resolveChartMotion('reduced');
    const labels = labelCalls();
    expect(labels.length).toBeGreaterThan(0);
    for (const a of labels) {
      expect(a.options.duration).toBe(fade.durationMs);
      // In place: an opacity change, no travel.
      expect(Object.keys(a.keyframes[0])).toEqual(['opacity']);
    }
  });

  it('lands the ticks at once at none', () => {
    const { change } = mount('none');
    dom.animations.length = 0;
    change();
    expect(labelCalls()).toHaveLength(0);
    expect(document.querySelectorAll('[data-leaving]')).toHaveLength(0);
  });
});
