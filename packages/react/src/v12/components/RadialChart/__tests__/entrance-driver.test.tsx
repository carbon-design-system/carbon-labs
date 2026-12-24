/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The entrance's frame driver on a mounted chart: it plays once, with the
// first draw; a ring added after it has settled enters and moves as the plot
// does, and lands where a fresh draw rests; and unmounting mid-entrance leaves
// no frame handler behind.

import React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RadialChart } from '../index';
import { childNamed, itemElement } from '../components/shared/chart-items';
import { installPlotDom, type PlotDom } from '../../Charts/__tests__/plot-dom';

// By class: a status mark in the key is an image too.
const plotOf = () => document.querySelector<HTMLElement>('.cds-chart-plot')!;

const FORMAT = {
  value: { style: 'unit', unit: 'percent', maximumFractionDigits: 0 },
  locale: 'en-US',
} as const;
const LIMIT = { value: 90, label: 'Limit' };

/** Rings that each have a projection. */
const ringsOf = (count: number) =>
  Array.from({ length: count }, (_, i) => ({
    label: `Ring ${i + 1}`,
    value: 70 - i * 10,
    projected: 80 - i * 8,
    max: 100,
  }));

const tree = (count: number) => (
  <div className="cds--v12-light">
    <div>
      <RadialChart
        title="Cluster capacity"
        metric={{ value: 72, unit: '% compute load' }}
        format={FORMAT}
        rings={ringsOf(count)}
        threshold={LIMIT}
        size="lg"
      />
    </div>
  </div>
);

let dom: PlotDom;

beforeEach(() => {
  dom = installPlotDom({ width: 405, height: 186 });
  Element.prototype.getAnimations = () => [];
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
  });
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

/** Real time, in the act scope: the reveal runs on the page's own clock. */
const pass = (ms: number) =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, ms));
  });
/** The longest entrance (three or more rings) and a margin; never waited on alone. */
const ENTRANCE = 800;
/** How often a wait reads the chart again, and the most it waits. */
const POLL = 120;
const WAIT_CAP = 6000;

/** Where each ring's arc ends now, rad, for a series. */
const endsOf = (series: 'rings' | 'projected', count: number) => {
  const chart = getInstanceByDom(plotOf())!;
  return Array.from({ length: count }, (_, i) => {
    const fill = childNamed(itemElement(chart, series, i), 'fill');
    return fill!.shape.endAngle as number;
  });
};

/**
 * Waits until the chart has stopped moving: at least one entrance has passed,
 * and two reads of every arc, `POLL` ms apart, are the same. A fixed wait is
 * not enough on a busy machine, where the page's clock starts late.
 */
async function untilStill(count: number) {
  const read = () =>
    JSON.stringify([endsOf('rings', count), endsOf('projected', count)]);
  await pass(ENTRANCE);
  let last = read();
  for (let waited = ENTRANCE; waited < WAIT_CAP; waited += POLL) {
    await pass(POLL);
    const next = read();
    if (next === last) {
      return;
    }
    last = next;
  }
  throw new Error(`the chart was still moving after ${WAIT_CAP} ms`);
}

/** The chart with `count` rings, drawn and at rest. */
async function atRest(count: number) {
  const view = render(tree(count));
  await untilStill(count);
  const ends = {
    rings: endsOf('rings', count),
    projected: endsOf('projected', count),
  };
  view.unmount();
  return ends;
}

describe('a ring added after the entrance has settled', () => {
  for (const [from, to] of [
    [1, 2],
    [2, 3],
  ]) {
    it(`goes from ${from} rings to ${to}: the last enters, and every arc lands at rest`, async () => {
      const rest = await atRest(to);
      const view = render(tree(from));
      await untilStill(from);
      view.rerender(tree(to));
      // The new ring's measured arc is entering: drawn short of rest, not
      // already there.
      const entering = endsOf('rings', to)[to - 1];
      expect(entering).toBeLessThan(rest.rings[to - 1] - 0.5);
      await untilStill(to);
      const now = {
        rings: endsOf('rings', to),
        projected: endsOf('projected', to),
      };
      for (let i = 0; i < to; i++) {
        expect(now.rings[i]).toBeCloseTo(rest.rings[i], 6);
        expect(now.projected[i]).toBeCloseTo(rest.projected[i], 6);
      }
    }, 20000);
  }
});

describe('unmounting mid-entrance', () => {
  /** Frame handlers left on the chart's clock after an unmount `ms` in. */
  async function leftAfter(ms: number | 'still') {
    const view = render(tree(3));
    const chart = getInstanceByDom(plotOf())!;
    const animation = chart.getZr().animation as unknown as {
      _$handlers?: { frame?: unknown[] };
    };
    const frames = () => animation._$handlers?.frame?.length ?? 0;
    await (ms === 'still' ? untilStill(3) : pass(ms));
    const during = frames();
    view.unmount();
    await pass(200);
    return { during, left: frames() };
  }

  it('leaves no frame handler and no console error', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    // Settled, the chart's own handlers are all that remain.
    const settled = await leftAfter('still');
    const mid = await leftAfter(80);
    // Mid-entrance the driver's handler is live; after the unmount it is gone.
    expect(mid.during).toBeGreaterThan(settled.during);
    expect(mid.left).toBe(settled.left);
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });
});
