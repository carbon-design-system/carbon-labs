/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// On a data change no axis or region label's text is drawn over another's, at
// any point of the change: the labels are replayed from their keyframes, the
// fading ones counted while they show at all.

import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { AreaChartProps } from '../index';
import { AreaChartStory as AreaChart } from '../components/AreaChart';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type AnimateCall, type PlotDom } from './plot-dom';

const { area } = CHART_FIXTURES.area;
const { card, data, format } = area.sizes.sm;

const xs = data.series[0].points.map((p) => p.x);
const step = xs[1] - xs[0];

const first: AreaChartProps = {
  title: card.eyebrow,
  series: data.series,
  now: data.now,
  regions: data.regions,
  domain: data.domain,
  ticks: data.ticks,
  // Short enough that the labels as laid out never touch.
  format: { ...format, x: (x: number) => `t${Math.round((x - xs[0]) / step)}` },
};

/** The same chart over a span that starts later. */
function shifted(by: number): AreaChartProps {
  return {
    ...first,
    now: first.now + by,
    regions: first.regions?.map((r) => ({
      ...r,
      from: r.from + by,
      to: r.to + by,
    })),
    series: first.series.map((s) => ({
      ...s,
      points: s.points.map((p) => ({ ...p, x: p.x + by })),
    })),
  };
}

/** The same data on a value axis with other ticks. */
function rescaled(factor: number): AreaChartProps {
  const [lo, hi] = first.domain!;
  return {
    ...first,
    domain: [lo, hi * factor],
    ticks: first.ticks!.map((v) => v * factor),
  };
}

let dom: PlotDom;

beforeAll(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
});

// jsdom lays nothing out: a label sits where its style puts it, and is as wide
// as its text.
const SIZES = {
  offsetLeft: (el: HTMLElement) => parseFloat(el.style.left) || 0,
  offsetTop: (el: HTMLElement) => parseFloat(el.style.top) || 0,
  offsetWidth: (el: HTMLElement) => (el.textContent?.length ?? 0) * 7,
  offsetHeight: () => 16,
};

beforeEach(() => {
  dom = installPlotDom();
  for (const [key, read] of Object.entries(SIZES)) {
    Object.defineProperty(HTMLElement.prototype, key, {
      configurable: true,
      get(this: HTMLElement) {
        return read(this);
      },
    });
  }
  Element.prototype.getAnimations ??= () => [];
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  };
  // A stopped move leaves its label where it is laid out.
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (this: Element, ...args) {
    const animation = animate.apply(this, args);
    const call = dom.animations[dom.animations.length - 1] as Stoppable;
    animation.cancel = () => {
      call.stopped = true;
    };
    return animation;
  } as typeof Element.prototype.animate;
});
afterEach(() => {
  for (const key of Object.keys(SIZES)) {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  }
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

type Stoppable = AnimateCall & { stopped?: boolean };

/** Every pair of labels that share area somewhere along the change. */
function overprints(): string[] {
  const labels = [
    ...document.querySelectorAll<HTMLElement>(
      '.cds-area-chart__label:not(.cds-area-chart__label--probe)'
    ),
  ];
  const callOf = (el: Element) =>
    (dom.animations as Stoppable[])
      .filter((a) => a.el === el && !a.stopped)
      .at(-1);
  const at = (el: HTMLElement, p: number) => {
    const frame = callOf(el)?.keyframes[0];
    const [dx, dy] = String(frame?.translate ?? '0px 0px')
      .split(' ')
      .map(parseFloat);
    return {
      left: el.offsetLeft + dx * (1 - p),
      top: el.offsetTop + dy * (1 - p),
    };
  };
  const found = new Set<string>();
  for (let i = 1; i < 100; i++) {
    const p = i / 100;
    labels.forEach((a, n) => {
      for (const b of labels.slice(n + 1)) {
        // Two copies fading out were both there before the change.
        if ('leaving' in a.dataset && 'leaving' in b.dataset) {
          continue;
        }
        const one = at(a, p);
        const two = at(b, p);
        if (
          one.left < two.left + b.offsetWidth &&
          two.left < one.left + a.offsetWidth &&
          one.top < two.top + b.offsetHeight &&
          two.top < one.top + a.offsetHeight
        ) {
          found.add(`${a.textContent} / ${b.textContent}`);
        }
      }
    });
  }
  return [...found];
}

describe.each(['full', 'reduced'] as const)(
  'labels on a data change at the %s level',
  (level) => {
    const tree = (p: AreaChartProps) => (
      <div className="cds--v12-light">
        <div data-motion-level={level}>
          <AreaChart {...p} />
        </div>
      </div>
    );
    const changes: [string, AreaChartProps][] = [
      ...[0.5, 1, 2.5, 3.5, 5].map(
        (k) => [`shifted ${k} steps`, shifted(step * k)] as [string, never]
      ),
      ['a taller axis', rescaled(1.5)],
      ['a shorter axis', rescaled(0.75)],
    ];

    it('draws a tick that takes another’s place at once', () => {
      const view = render(tree(first));
      const ticks = () => [
        ...document.querySelectorAll<HTMLElement>(
          '.cds-area-chart__label--y[data-label]'
        ),
      ];
      const before = new Set(ticks().map((el) => el.dataset.label));
      dom.animations.length = 0;
      view.rerender(tree(rescaled(1.5)));
      // Each new value sits where an old one was, and that one went at once.
      const replaced = ticks().filter((el) => !before.has(el.dataset.label));
      expect(replaced.length).toBeGreaterThan(0);
      expect(
        document.querySelectorAll('.cds-area-chart__label--y')
      ).toHaveLength(ticks().length);
      for (const el of replaced) {
        expect(
          (dom.animations as Stoppable[]).filter(
            (a) => a.el === el && !a.stopped
          )
        ).toEqual([]);
      }
    });

    it.each(changes)('draws none over another: %s', (_, next) => {
      const view = render(tree(first));
      expect(overprints()).toEqual([]);
      dom.animations.length = 0;
      view.rerender(tree(next));
      expect(overprints()).toEqual([]);
      // The labels with room still move or fade.
      expect(
        dom.animations.filter((a) =>
          a.el.closest('.cds-area-chart__labels > [data-label]')
        ).length
      ).toBeGreaterThan(0);
    });
  }
);
