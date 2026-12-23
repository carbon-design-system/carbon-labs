/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A data change is one motion: the plot's region bands and gridlines travel on
// the marks' change clock (or land at once when the change is instant), and a
// DOM label that moves rides on the marks' clock and easing.

import React, { useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chartRevealTokens } from '@carbon-labs/v12-motion';
import { chartCurve, resolveChartSkin } from '@carbon-labs/react-charts';
import type { PlotContext, RevealClock } from '@carbon-labs/react-charts/plot';
import { entrancePlan } from '../components/entrance';
import { areaModel } from '../components/model';
import { SERIES, areaOption } from '../components/option';
import { useLabelTravel } from '../components/shared/labelTravel';

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const CLOCK: RevealClock = { duration: 240, delay: 0 } as RevealClock;
const api = { getWidth: () => 400, getHeight: () => 300 };

/** The grid series' drawn group, with the change instant or not. */
function gridOf(instant: boolean) {
  const m = areaModel({
    series: [
      {
        id: 'a',
        label: 'A',
        points: [0, 10, 20, 30].map((x, i) => ({ x, y: [2, 5, 4, 6][i] })),
      },
    ],
    regions: [{ from: 10, to: 20, label: 'Rollout' }],
  });
  const context = {
    theme: 'light',
    skin: resolveChartSkin('light'),
    level: 'full',
    reveal: { t: null, travel: () => CLOCK },
    dissolve: () => 1,
  } as unknown as PlotContext;
  const option = areaOption(m, context, {
    view: m.extent,
    plan: entrancePlan(m.lines.length),
    hoverSlots: m.slots,
    instant,
  }) as unknown as { series: Loose[] };
  const grid = option.series.find((s) => s.id === SERIES.grid)!;
  return grid.renderItem({ dataIndex: 0 }, api) as Loose;
}

describe('the area chart’s grid on a data change', () => {
  it('moves its region bands and gridlines on the change clock', () => {
    const children = gridOf(false).children as Loose[];
    const bands = children.filter((c) => c.type === 'rect');
    const lines = children.filter((c) => c.type === 'line');
    expect(bands).toHaveLength(1);
    expect(lines.length).toBeGreaterThan(1);
    for (const c of children) {
      expect(c.transition).toEqual(['shape']);
      expect(c.updateAnimation).toBe(CLOCK);
    }
  });

  it('lands them at once when the change is instant', () => {
    for (const c of gridOf(true).children as Loose[]) {
      expect(c.updateAnimation).toEqual({ duration: 0 });
    }
  });
});

/** A container with one keyed label at `left`, its labels moving on `data`. */
function Labels({ data, left }: { data: unknown; left: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useLabelTravel(ref, data, 'full', () => CLOCK);
  return (
    <div ref={ref}>
      <span
        data-label="tick"
        ref={(el) => {
          if (el) {
            Object.defineProperty(el, 'offsetLeft', {
              configurable: true,
              value: left,
            });
            Object.defineProperty(el, 'offsetTop', {
              configurable: true,
              value: 0,
            });
          }
        }}>
        Mon
      </span>
    </div>
  );
}

describe('a plot’s labels on a data change', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('move on the marks’ clock and easing', () => {
    const animate = vi.fn(() => ({}) as Animation);
    HTMLElement.prototype.animate = animate as never;
    const view = render(<Labels data={[1]} left={10} />);
    expect(animate).not.toHaveBeenCalled();
    view.rerender(<Labels data={[2]} left={40} />);
    expect(animate).toHaveBeenCalledTimes(1);
    const [frames, timing] = animate.mock.calls[0] as unknown as [
      Keyframe[],
      KeyframeAnimationOptions,
    ];
    expect(frames[0]).toEqual({ translate: '-30px 0px' });
    expect(timing).toMatchObject({
      duration: CLOCK.duration,
      delay: CLOCK.delay,
      easing: chartCurve(chartRevealTokens.move.easing).css,
    });
  });
});
