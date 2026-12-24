/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A data change is one event on one clock: the headline's rolls take the
// clock the plot gives the card, so the text and the plot land together.

import React, { useLayoutEffect, useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { motionTokens } from '@carbon-labs/v12-motion';
import { ChartCard } from '../index';
import { useChartClock } from '../plot';

/** Every `animate` call that rolls a headline's text: its element and its timing. */
let rolls: { el: Element; duration: unknown }[];

beforeEach(() => {
  rolls = [];
  const done = {
    finished: Promise.resolve(),
    cancel() {},
    onfinish: null,
  };
  Element.prototype.getAnimations = () => [];
  Element.prototype.animate = function (
    _keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions
  ) {
    if (this.closest('.cds-roll')) {
      rolls.push({
        el: this,
        duration: typeof options === 'number' ? options : options?.duration,
      });
    }
    return { ...done } as unknown as Animation;
  } as typeof Element.prototype.animate;
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  };
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => cleanup());

/**
 * A plot that gives the card its clock when its data changes, as a chart's
 * plot does after it has set its own.
 *
 * @param props The plot's data, and the clock it gives for a change.
 * @returns The plot's element.
 */
function Plot({ data, clock }: { data: number; clock?: number }) {
  const give = useChartClock();
  const drawn = useRef(data);
  useLayoutEffect(() => {
    if (drawn.current !== data) {
      drawn.current = data;
      give(clock);
    }
  });
  return <svg data-testid="plot" />;
}

const FALLBACK = motionTokens.duration['moderate-01'];

/** A card with a plot, at a metric and a delta. */
function card(value: number, delta: number, data: number, clock?: number) {
  return (
    <ChartCard
      title="Requests"
      metric={{ value, unit: 'RPM' }}
      delta={{ value: delta, unit: '%', direction: 'up' }}>
      <Plot data={data} clock={clock} />
    </ChartCard>
  );
}

describe('the card’s headline and the plot’s clock', () => {
  it('rolls the number and the delta on the clock the plot gives', () => {
    const { rerender } = render(card(14750, 8.1, 1, 90));
    expect(rolls).toHaveLength(0);
    rerender(card(15850, 12.6, 2, 90));
    expect(rolls.length).toBeGreaterThan(0);
    // The number and the delta are both in the set, and every roll runs on one clock.
    const hosts = new Set(
      rolls.map((r) => r.el.closest('.cds-roll')!.parentElement!.className)
    );
    expect(hosts.size).toBeGreaterThan(1);
    expect(new Set(rolls.map((r) => r.duration))).toEqual(new Set([90]));
  });

  it('rolls on its own step when the plot gives none', () => {
    const { rerender } = render(card(14750, 8.1, 1));
    rerender(card(14750, 12.6, 2));
    expect(rolls.length).toBeGreaterThan(0);
    expect(new Set(rolls.map((r) => r.duration))).toEqual(new Set([FALLBACK]));
  });

  it('rolls on its own step when the headline changes and the plot doesn’t', () => {
    const { rerender } = render(card(14750, 8.1, 1, 90));
    rerender(card(14750, 12.6, 2, 90));
    rolls.length = 0;
    // The plot draws nothing new, so nothing gives a clock: the last event's is not kept.
    rerender(card(14750, 9.4, 2, 90));
    expect(rolls.length).toBeGreaterThan(0);
    expect(new Set(rolls.map((r) => r.duration))).toEqual(new Set([FALLBACK]));
  });

  it('says the new headline at once, without a render that shows the old one', () => {
    const { container, rerender } = render(card(14750, 8.1, 1, 90));
    const spoken = () =>
      container.querySelector('.cds-chart-card__spoken')!.textContent;
    expect(spoken()).toContain('14,750');
    rerender(card(15850, 12.6, 2, 90));
    expect(spoken()).toContain('15,850');
    expect(spoken()).toContain('12.6%');
  });

  it('shows a headline that comes back from a message without rolling it', () => {
    const { rerender } = render(card(14750, 8.1, 1, 90));
    rerender(
      <ChartCard
        title="Requests"
        state="empty"
        metric={{ value: 14750 }}
        delta={{ value: 8.1, unit: '%', direction: 'up' }}
      />
    );
    rolls.length = 0;
    rerender(card(15850, 12.6, 1, 90));
    expect(rolls).toHaveLength(0);
  });
});
