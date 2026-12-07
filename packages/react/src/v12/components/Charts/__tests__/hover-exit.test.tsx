/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The tooltip's run, frame by frame: a first tooltip that opens, a move in
// place to the next, and a last one that closes. The animations here are
// held by the test, so a close is only as far along as the test lets it go:
// through all of it the box must hold its text, and a text and its box must
// change in the same commit.

import React, { useRef } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ChartHoverBand,
  ChartHoverLayer,
  useChartHover,
  type ChartHover,
  type ChartHoverTarget,
} from '../plot';

const target = (
  id: string,
  extra: Partial<ChartHoverTarget> = {}
): ChartHoverTarget => ({
  id,
  anchor: { x: 40, y: 30 },
  heading: `Heading ${id}`,
  rows: [{ label: 'Series A', value: `${id}1`, swatch: '<svg></svg>' }],
  rules: [{ x: 40, top: 4, bottom: 64 }],
  pips: [{ x: 40, y: 30, color: 'rgb(1, 2, 3)' }],
  band: { left: 30, top: 0, width: 20, height: 60 },
  ...extra,
});

let hover: ChartHover;

/** A plot box with its band and layer, at a motion level and direction. */
function Harness({
  level,
  dir = 'ltr',
}: {
  level?: 'full' | 'reduced' | 'none';
  dir?: 'ltr' | 'rtl';
}) {
  const plot = useRef<HTMLDivElement>(null);
  hover = useChartHover({ plot });
  return (
    <div data-motion-level={level} dir={dir}>
      <div ref={plot} data-testid="plot" dir="ltr">
        <ChartHoverBand hover={hover} />
        <ChartHoverLayer hover={hover} />
      </div>
    </div>
  );
}

const tip = () =>
  document.querySelector<HTMLElement>('.cds-chart-hover__tip') as HTMLElement;
const text = () =>
  tip().querySelector<HTMLElement>('.sel__tip-text') as HTMLElement;
const pips = () => document.querySelectorAll('.cds-chart-hover__pip').length;
const rules = () => document.querySelectorAll('.cds-chart-hover__rule').length;

/** The box is a full one: its frame is there and its text is not empty. */
function expectFull(heading: string) {
  expect(tip().querySelector('.sel__tip-frame')).not.toBeNull();
  expect(text().textContent?.trim()).not.toBe('');
  expect(text().querySelector('.cds-chart-hover__heading')?.textContent).toBe(
    heading
  );
  expect(text().querySelectorAll('.cds-chart-hover__row')).toHaveLength(1);
}

/** A Web Animation the test holds: it ends when the test says. */
interface Held {
  el: Element;
  id: string;
  done: boolean;
  finish(): void;
}

let held: Held[];
let started: number;
let clock: number;

/** Lets every animation held so far finish, and the promises that wait on them run. */
async function finishAll() {
  await act(async () => {
    held.filter((a) => !a.done).forEach((a) => a.finish());
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  });
}

/** The box's own animations still running (the band's fade is not the box's). */
const live = () => held.filter((a) => !a.done && tip()?.contains(a.el)).length;

beforeEach(() => {
  held = [];
  started = 0;
  // Far past any run another file left warm; moved on by each test.
  clock = 1_000_000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  const animate = function (
    this: Element,
    _frames: unknown,
    options?: { id?: string }
  ) {
    if (document.querySelector('.cds-chart-hover__tip')?.contains(this)) {
      started++;
    }
    let end!: () => void;
    const finished = new Promise<void>((resolve) => {
      end = resolve;
    });
    const a: Held & Record<string, unknown> = {
      el: this,
      id: options?.id ?? '',
      done: false,
      finish() {
        this.done = true;
        end();
      },
      cancel() {
        this.done = true;
        end();
      },
      finished,
      playbackRate: 1,
      currentTime: 0,
      effect: null,
    };
    held.push(a);
    return a;
  };
  const getAnimations = function (this: Element) {
    return held.filter((a) => !a.done && this.contains(a.el));
  };
  (Element.prototype as { animate?: unknown }).animate = animate;
  (Element.prototype as { getAnimations?: unknown }).getAnimations =
    getAnimations;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
});

describe('the tooltip’s exit', () => {
  it('keeps its text until the box has closed, and the rules and pips go with the pointer', async () => {
    render(<Harness level="full" />);
    // Enter: the first tooltip of a run snaps in.
    act(() => hover.show(target('a')));
    expect(started).toBeGreaterThan(0);
    expectFull('Heading a');
    await finishAll();

    // The last one leaves: the box closes, and nothing in it is gone yet.
    // The rules and pips go with the pointer, as they always have.
    started = 0;
    act(() => hover.show(null));
    expect(started).toBeGreaterThan(0);
    expect(tip().dataset.leaving).toBe('');
    expect(tip().hidden).toBe(false);
    expectFull('Heading a');
    expect(pips()).toBe(0);
    expect(rules()).toBe(0);

    // It stays full while it closes, through every frame the test steps and
    // through a render the plot makes meanwhile.
    for (let frame = 0; frame < 5; frame++) {
      clock += 17;
      act(() => {});
      expect(live()).toBeGreaterThan(0);
      expectFull('Heading a');
    }
    expect(tip().hidden).toBe(false);

    // The close finishes: the box is hidden.
    await finishAll();
    expect(tip().hidden).toBe(true);
    expect(tip().dataset.leaving).toBeUndefined();
  });

  it('holds the text through a render the plot makes while the box closes', async () => {
    const { rerender } = render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    rerender(<Harness level="full" />);
    expectFull('Heading a');
    await finishAll();
    expect(tip().hidden).toBe(true);
    // Once hidden, a render draws the box with nothing in it: a stale text is
    // not kept for the next run.
    rerender(<Harness level="full" />);
    expect(text().textContent).toBe('');
  });

  it('moves between two points in place, text and box in one commit', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a', { anchor: { x: 40, y: 30 } })));
    await finishAll();
    const at = tip().style.left;

    // Warm: a tooltip is up, so the next one appears in place.
    const pipAt = () =>
      document.querySelector<HTMLElement>('.cds-chart-hover__pip')?.style.left;
    const pipBefore = pipAt();
    started = 0;
    act(() =>
      hover.show(
        target('b', {
          anchor: { x: 120, y: 50 },
          pips: [{ x: 120, y: 50, color: 'rgb(1, 2, 3)' }],
          rules: [{ x: 120, top: 4, bottom: 64 }],
        })
      )
    );
    expect(started).toBe(0);
    expectFull('Heading b');
    expect(tip().hidden).toBe(false);
    expect(tip().dataset.leaving).toBeUndefined();
    // Its place changed in that commit too, with the text: no frame has
    // the new text in the old place. So did the pip and the rule.
    expect(tip().style.left).not.toBe(at);
    expect(pipAt()).not.toBe(pipBefore);
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);

    // Mid-open (the first tooltip's snap is still running): a move lands the
    // box whole and at once, with no animation left on it.
    cleanup();
    held = [];
    clock += 10_000;
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    expect(live()).toBeGreaterThan(0);
    act(() => hover.show(target('b', { anchor: { x: 90, y: 30 } })));
    expect(live()).toBe(0);
    expectFull('Heading b');
  });

  it('takes the next tooltip while the last one closes, in place and full', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    expect(tip().dataset.leaving).toBe('');
    expectFull('Heading a');

    // Back within the stillness window: the close is dropped, and the box
    // shows the next reading in place, never empty.
    clock += 100;
    started = 0;
    act(() => hover.show(target('c', { anchor: { x: 70, y: 30 } })));
    expect(started).toBe(0);
    expect(live()).toBe(0);
    expect(tip().hidden).toBe(false);
    expect(tip().dataset.leaving).toBeUndefined();
    expectFull('Heading c');
    await finishAll();
    expect(tip().hidden).toBe(false);
    expectFull('Heading c');
    expect(pips()).toBe(1);
  });

  it('closes whole and then opens with an animation again, once the run has gone cold', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    await finishAll();
    expect(tip().hidden).toBe(true);

    // Well past the stillness window: a cold open.
    clock += 5_000;
    started = 0;
    act(() => hover.show(target('b')));
    expect(started).toBeGreaterThan(0);
    expectFull('Heading b');
  });

  it.each(['reduced', 'none'] as const)(
    'at the %s level, goes at once with its rules and pips, and opens at once',
    async (level) => {
      render(<Harness level={level} />);
      act(() => hover.show(target('a')));
      expect(tip().hidden).toBe(false);
      expectFull('Heading a');
      started = 0;
      act(() => hover.show(null));
      expect(tip().hidden).toBe(true);
      expect(pips()).toBe(0);
      expect(rules()).toBe(0);
      // Nothing is left running for a close to wait on.
      expect(live()).toBe(0);
      act(() => hover.show(target('b')));
      expect(tip().hidden).toBe(false);
      expectFull('Heading b');
    }
  );

  it('keeps the page’s direction on the box while it closes', async () => {
    render(<Harness level="full" dir="rtl" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    expect(tip().getAttribute('dir')).toBe('rtl');
    expect(tip().closest('[data-testid="plot"]')?.getAttribute('dir')).toBe(
      'ltr'
    );
    expectFull('Heading a');
    await finishAll();
    expect(tip().hidden).toBe(true);
  });

  it('fades the band out while the tooltip closes, and never moves a pip', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    const band = document.querySelector<HTMLElement>(
      '.cds-chart-hover__band'
    ) as HTMLElement;
    expect(band.style.opacity).toBe('1');
    act(() => hover.show(null));
    expect(band.style.opacity).toBe('0');
    expect(
      held.some(
        (a) =>
          a.el.classList.contains('cds-chart-hover__pip') ||
          a.el.classList.contains('cds-chart-hover__rule')
      )
    ).toBe(false);
  });
});
