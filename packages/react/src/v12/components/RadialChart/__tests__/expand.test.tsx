/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// An expandable radial chart: closed it is a compact half ring, open it is
// full rings with the legend and the description. The change glides on the
// seam's clocks, fades in place at the reduced level and lands at once at
// none, and a card asked to change again mid-move settles the first.

import React, { useState } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { motionTokens, type MotionLevel } from '@carbon-labs/v12-motion';
import { resolveChartMotion } from '@carbon-labs/react-charts';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RadialChart, type RadialChartProps } from '../index';
import { EXIT_BY, expandClocks } from '../components/expand';
import { installPlotDom, type PlotDom } from '../../Charts/__tests__/plot-dom';

// By class: a status mark in the key is an image too.
const plotOf = () => document.querySelector<HTMLElement>('.cds-chart-plot')!;

const RINGS = [
  { label: 'Compute', value: 72, projected: 84, max: 100 },
  { label: 'Memory', value: 61, projected: 65, max: 100 },
  { label: 'Storage', value: 44, max: 100 },
];

let dom: PlotDom;

beforeEach(() => {
  dom = installPlotDom({ width: 405, height: 186 });
  Element.prototype.getAnimations = () => [];
  const computed = window.getComputedStyle.bind(window);
  window.getComputedStyle = (el: Element) => computed(el);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
  });
});
afterEach(async () => {
  cleanup();
  // The motion icons' own frames finish before the stand-ins go.
  await new Promise((resolve) => setTimeout(resolve, 80));
  dom.restore();
  document.body.innerHTML = '';
});

/** A controlled card, as a story holds it. */
function Held({
  level,
  onChange,
  ...props
}: {
  level?: MotionLevel;
  onChange?: (open: boolean) => void;
} & Partial<RadialChartProps>) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cds--v12-light" data-motion-level={level}>
      <RadialChart
        title="Cluster capacity"
        rings={RINGS}
        threshold={{ value: 90, label: 'Limit' }}
        description="Each ring is load now, then two hours out."
        headline="Compute stays under its limit"
        size="md"
        expanded={open}
        onExpandedChange={(next) => {
          onChange?.(next);
          setOpen(next);
        }}
        {...props}
      />
    </div>
  );
}

const button = () =>
  screen.getByRole('button', { name: /^(expand|collapse)$/i });
const span = () =>
  document.querySelector('.cds-radial-chart')!.getAttribute('data-span');
const host = () =>
  document.querySelector('.cds-radial-chart-host') as HTMLElement;
/** The calls that animated the host's box. */
const boxes = () =>
  dom.animations.filter(
    (a) => a.el === host() && 'inlineSize' in (a.keyframes[0] ?? {})
  );

describe('the closed card', () => {
  it('is a compact half ring with its legend, and no description', () => {
    render(<Held />);
    expect(span()).toBe('half');
    expect(screen.getByRole('list', { name: 'Rings' })).toBeDefined();
    expect(screen.queryByText(/Each ring is load now/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Expand' })).toBe(button());
    expect(button().getAttribute('aria-expanded')).toBe('false');
  });

  it('has no button unless it can expand', () => {
    render(<RadialChart title="Cluster capacity" rings={RINGS} size="md" />);
    expect(screen.queryByRole('button', { name: /expand/i })).toBeNull();
  });
});

describe('the button’s words', () => {
  it('are the ones it is given', () => {
    render(<Held labels={{ expand: 'Ampliar', collapse: 'Reducir' }} />);
    expect(screen.getByRole('button', { name: 'Ampliar' })).toBeDefined();
    fireEvent.click(screen.getByRole('button', { name: 'Ampliar' }));
    expect(screen.getByRole('button', { name: 'Reducir' })).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Expand' })).toBeNull();
  });
});

describe('asking for the other size', () => {
  it('tells onExpandedChange, and opens when the parent says so', () => {
    const onChange = vi.fn();
    render(<Held onChange={onChange} />);
    fireEvent.click(button());
    expect(onChange).toHaveBeenCalledWith(true);
    expect(span()).toBe('full');
    expect(screen.getByText(/Each ring is load now/)).toBeDefined();
    expect(button().getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(button());
    expect(onChange).toHaveBeenLastCalledWith(false);
    expect(span()).toBe('half');
  });

  it('holds its own state with only a handler', () => {
    render(
      <div className="cds--v12-light" data-motion-level="none">
        <RadialChart
          title="Cluster capacity"
          rings={RINGS}
          size="md"
          onExpandedChange={() => {}}
        />
      </div>
    );
    fireEvent.click(button());
    expect(span()).toBe('full');
  });

  it('keeps the same chart, and does not replay', () => {
    render(<Held level="none" />);
    const chart = getInstanceByDom(plotOf())!;
    const clear = vi.spyOn(chart, 'clear');
    fireEvent.click(button());
    expect(getInstanceByDom(plotOf())).toBe(chart);
    expect(clear).not.toHaveBeenCalled();
  });
});

describe('the glide', () => {
  it('opens the host’s box on the seam’s move clock', () => {
    render(<Held />);
    fireEvent.click(button());
    const [open] = boxes();
    expect(open).toBeDefined();
    const clocks = expandClocks(true);
    expect(open.options.duration).toBe(clocks.moveMs);
    expect(open.options.duration).toBe(motionTokens.duration['moderate-02']);
    expect(open.options.easing).toBe(clocks.standard.css);
    expect(host().hasAttribute('data-moving')).toBe(true);
  });

  it('runs the rings a step longer opening than closing, outer ring first', () => {
    const opening = expandClocks(true);
    const closing = expandClocks(false);
    expect(opening.ringsMs).toBe(motionTokens.duration['slow-01']);
    expect(closing.ringsMs).toBe(motionTokens.duration['moderate-02']);
    expect(opening.ringsMs).toBeGreaterThan(closing.ringsMs);
    expect(opening.staggerMs).toBeGreaterThan(closing.staggerMs);
  });

  it('fades the description out before the status line and the buttons rise through it', () => {
    render(<Held />);
    fireEvent.click(button());
    fireEvent.click(button());
    const out = dom.animations.find(
      (a) =>
        a.el.getAttribute('aria-hidden') === 'true' &&
        a.el.classList.contains('cds-chart-card__description')
    );
    expect(out).toBeDefined();
    const gone = out!.keyframes.find((k) => k.opacity === 0);
    expect(gone?.offset).toBeDefined();
    expect(gone!.offset!).toBeLessThanOrEqual(EXIT_BY);
    expect(EXIT_BY).toBeLessThanOrEqual(0.5);
  });

  it('settles when asked to move again, and takes no pointer until then', () => {
    render(<Held />);
    fireEvent.click(button());
    expect(host().hasAttribute('data-moving')).toBe(true);
    fireEvent.click(button());
    // The first settled; the second is under way.
    expect(span()).toBe('half');
    expect(boxes().length).toBeGreaterThanOrEqual(2);
  });

  it('settles on its own, and leaves nothing pinned', async () => {
    render(<Held />);
    fireEvent.click(button());
    await vi.waitFor(
      () => expect(host().hasAttribute('data-moving')).toBe(false),
      { timeout: 4000 }
    );
    expect(host().style.backgroundColor).toBe('');
    // The chart's box is its own again.
    expect(plotOf().style.width).toBe('');
    expect(plotOf().style.left).toBe('');
  });
});

describe('the motion level', () => {
  it('fades the new card in place on the reduced fade, with no glide', () => {
    render(<Held level="reduced" />);
    fireEvent.click(button());
    expect(boxes()).toHaveLength(0);
    const fades = dom.animations.filter(
      (a) => a.el === host() && a.keyframes.some((k) => 'opacity' in k)
    );
    expect(fades).toHaveLength(1);
    expect(fades[0].options.duration).toBe(
      resolveChartMotion('reduced').fade.durationMs
    );
    expect(span()).toBe('full');
  });

  it('lands at once at none', () => {
    render(<Held level="none" />);
    fireEvent.click(button());
    expect(span()).toBe('full');
    expect(dom.animations.filter((a) => a.el === host())).toHaveLength(0);
    expect(host().hasAttribute('data-moving')).toBe(false);
  });
});

/** Where an option draws the outer ring's measured arc. */
interface RingShape {
  r: number;
  endAngle: number;
}

/**
 * What a call to `setOption` draws the outer ring as, read by running the
 * option's own render for ring 0.
 *
 * @param option The option the chart was given.
 * @returns The arc's shape, or null where the option draws no rings.
 */
function outerRing(option: unknown): RingShape | null {
  const series = (
    option as {
      series?: {
        id: string;
        renderItem: (p: unknown, api: unknown) => unknown;
      }[];
    }
  ).series?.find((s) => s.id === 'rings');
  if (!series) {
    return null;
  }
  const item = series.renderItem(
    { dataIndex: 0 },
    { getWidth: () => 405, getHeight: () => 186 }
  ) as { children: { name: string; shape: RingShape }[] };
  return item.children.find((c) => c.name === 'fill')!.shape;
}

/**
 * The outer radius of every call to a chart's `setOption`, in order, and
 * whether the call replaced the chart's contents (a move's first frame).
 *
 * @param chart The chart.
 * @returns The calls, filled as they come.
 */
function watchRadii(chart: NonNullable<ReturnType<typeof getInstanceByDom>>) {
  const calls: { ring: RingShape | null; replace: boolean }[] = [];
  const set = chart.setOption.bind(chart);
  vi.spyOn(chart, 'setOption').mockImplementation(((
    option: unknown,
    opts?: { notMerge?: boolean }
  ) => {
    calls.push({ ring: outerRing(option), replace: !!opts?.notMerge });
    return set(option as never, opts as never);
  }) as never);
  return calls;
}

describe('asking to move again mid-glide', () => {
  it('starts the second move from where the rings are, not from the first move’s end', async () => {
    render(<Held />);
    const chart = getInstanceByDom(plotOf())!;
    const calls = watchRadii(chart);
    fireEvent.click(button());
    // Let the rings get part of the way.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 150));
    });
    const framed = calls.filter((c) => c.ring != null);
    const first = framed.find((c) => c.replace)!;
    const last = framed[framed.length - 1];
    expect(first).toBeDefined();
    expect(last.ring!.r).not.toBe(first.ring!.r);
    const before = calls.length;
    fireEvent.click(button());
    const again = calls.slice(before).find((c) => c.replace)!;
    expect(again).toBeDefined();
    // The last frame drawn is where the rings were when the card was asked.
    expect(again.ring!.r).toBeCloseTo(last.ring!.r, 6);
  });
});

describe('a data change mid-glide', () => {
  it('is what the card settles on, not the data the glide began with', async () => {
    const { rerender } = render(<Held />);
    const chart = getInstanceByDom(plotOf())!;
    const calls = watchRadii(chart);
    fireEvent.click(button());
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
    });
    expect(host().hasAttribute('data-moving')).toBe(true);
    const next = RINGS.map((r, i) => (i ? r : { ...r, value: 40 }));
    rerender(<Held rings={next} />);
    await vi.waitFor(
      () => expect(host().hasAttribute('data-moving')).toBe(false),
      { timeout: 4000 }
    );
    const framed = calls.filter((c) => c.ring != null);
    const settled = framed[framed.length - 1].ring!;
    // The full ring starts at 12 o'clock: 40 of 100 is two fifths round.
    expect(settled.endAngle).toBeCloseTo(
      (3 * Math.PI) / 2 + 0.4 * 2 * Math.PI,
      6
    );
  });
});

describe('a size change with no plot on the card', () => {
  it('lands the plot at its size when it arrives, with no glide left over', () => {
    const { rerender } = render(<Held state="empty" />);
    fireEvent.click(button());
    expect(boxes()).toHaveLength(0);
    rerender(<Held state="ready" />);
    expect(span()).toBe('full');
    expect(boxes()).toHaveLength(0);
    expect(host().hasAttribute('data-moving')).toBe(false);
  });

  it('does the same for an error', () => {
    const { rerender } = render(<Held state="error" />);
    fireEvent.click(button());
    rerender(<Held state="ready" />);
    expect(boxes()).toHaveLength(0);
    expect(host().hasAttribute('data-moving')).toBe(false);
  });
});
