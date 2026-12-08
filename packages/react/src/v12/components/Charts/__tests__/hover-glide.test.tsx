/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The tooltip's glide (`glide` on the layer, off by default): a warm move
// takes the box, its text swap and a slid pip on one clock, the step for the
// distance; a move that turns mid-move starts from where the box is and takes
// the step of what is left; reduced crosses the text over in place and none
// lands at once. The first tooltip and the last still snap in and out, and
// the exit keeps its text. The animations here are held by the test.

import React, { useRef } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motionTokens } from '@carbon-labs/v12-motion';
import {
  ChartHoverBand,
  ChartHoverLayer,
  ChartHoverRules,
  useChartHover,
  type ChartHover,
  type ChartHoverTarget,
  type ChartPipMotion,
} from '../plot';
import { glideMs } from '../components/plot/ChartHoverLayer';

const target = (
  id: string,
  x: number,
  extra: Partial<ChartHoverTarget> = {}
): ChartHoverTarget => ({
  id,
  anchor: { x, y: 30 },
  heading: `Heading ${id}`,
  rows: [{ label: 'Series A', value: `${id}1`, swatch: '<svg></svg>' }],
  rules: [{ x, top: 4, bottom: 64 }],
  pips: [{ x, y: 30, color: 'rgb(1, 2, 3)' }],
  band: { left: x - 10, top: 0, width: 20, height: 60 },
  ...extra,
});

let hover: ChartHover;

function Harness({
  level,
  glide = true,
  pips,
  rules,
}: {
  level?: 'full' | 'reduced' | 'none';
  glide?: boolean;
  pips?: ChartPipMotion;
  rules?: boolean;
}) {
  const plot = useRef<HTMLDivElement>(null);
  hover = useChartHover({ plot });
  return (
    <div data-motion-level={level}>
      <div ref={plot} data-testid="plot" dir="ltr">
        <ChartHoverRules hover={hover} />
        <ChartHoverBand hover={hover} />
        <ChartHoverLayer
          hover={hover}
          glide={glide}
          pips={pips}
          rules={rules}
        />
      </div>
    </div>
  );
}

const tip = () =>
  document.querySelector<HTMLElement>('.cds-chart-hover__tip') as HTMLElement;
const text = () =>
  tip().querySelector<HTMLElement>('.sel__tip-text') as HTMLElement;
const heading = () =>
  text().querySelector('.cds-chart-hover__heading')?.textContent;

/** A Web Animation the test holds. */
interface Held {
  el: Element;
  id: string;
  options: KeyframeAnimationOptions;
  keyframes: unknown;
  done: boolean;
  finish(): void;
}

let held: Held[];
let clock: number;
let runs = 0;
/** Where a box in mid-move is, from where it is laid, viewport px. */
let midShift: { x: number; y: number };
/** Where the plot is in the viewport: a scroll moves it. */
let plotX: number;

const live = (id?: string, within?: Element) =>
  held.filter(
    (a) => !a.done && (!id || a.id === id) && (!within || within.contains(a.el))
  );
const glides = () => live('chart-hover-glide', tip());
const swaps = () => live('chart-hover-swap', tip());
const slides = () =>
  live('chart-hover-pip').filter((a) =>
    Object.keys(a.keyframes as object).includes('translate')
  );

async function finishAll() {
  await act(async () => {
    held.filter((a) => !a.done).forEach((a) => a.finish());
    for (let i = 0; i < 6; i++) {
      await Promise.resolve();
    }
  });
}

beforeEach(() => {
  held = [];
  // Far past any run another test left warm.
  clock = 1_000_000 + 100_000 * ++runs;
  midShift = { x: 0, y: 0 };
  plotX = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  Element.prototype.animate = function (
    this: Element,
    keyframes: unknown,
    options?: KeyframeAnimationOptions
  ) {
    let end!: () => void;
    const finished = new Promise<void>((resolve) => {
      end = resolve;
    });
    const a = {
      el: this,
      id: options?.id ?? '',
      options: options ?? {},
      keyframes,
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
    };
    held.push(a as unknown as Held);
    return a as unknown as Animation;
  } as typeof Element.prototype.animate;
  Element.prototype.getAnimations = function (this: Element) {
    return held.filter((a) => !a.done && this.contains(a.el));
  } as unknown as typeof Element.prototype.getAnimations;
  // A box 100 by 40, laid where its style says; mid-move, off by the shift.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const el = this as HTMLElement;
      if (el.dataset.testid === 'plot') {
        return new DOMRect(plotX, 0, 100, 40);
      }
      const moving = held.some(
        (a) => !a.done && a.id === 'chart-hover-glide' && el.contains(a.el)
      );
      const x = (parseFloat(el.style.left) || 0) + (moving ? midShift.x : 0);
      const y = (parseFloat(el.style.top) || 0) + (moving ? midShift.y : 0);
      return new DOMRect(x, y, 100, 40);
    }
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
  delete (Element.prototype as { getAnimations?: unknown }).getAnimations;
});

/** A tooltip up and still, in a warm run. */
async function openAt(props: React.ComponentProps<typeof Harness> = {}) {
  render(<Harness level="full" {...props} />);
  act(() => hover.show(target('a', 40)));
  await finishAll();
  return tip().style.left;
}

describe('the glide of a warm move', () => {
  it('moves the box, its text swap and the text on one clock: the step for the distance', async () => {
    const from = parseFloat(await openAt());
    act(() => hover.show(target('b', 120)));
    const to = parseFloat(tip().style.left);
    const distance = Math.abs(to - from);
    expect(distance).toBeGreaterThan(24);

    const box = glides();
    expect(box).toHaveLength(1);
    // One clock: the step for the distance, from the lane's tokens, on the
    // hover's slide curve.
    const ms = glideMs(distance);
    expect(ms).toBe(
      motionTokens.duration[distance < 120 ? 'moderate-01' : 'moderate-02']
    );
    expect(box[0].options.duration).toBe(ms);
    expect(String(box[0].options.easing)).toMatch(/^cubic-bezier\(/);
    // The box starts where it was, the shift taking it back there.
    const frames = box[0].keyframes as Record<string, string[]>;
    expect(frames.translate).toEqual([`${from - to}px 0px`, '0px 0px']);
    expect(frames.width.at(-1)).toBe('100px');
    // The text leaves over the first half and the next comes in over the
    // second: both on the same clock.
    const [out, enter] = swaps();
    expect(out.options.duration).toBe(ms / 2);
    expect(out.options.delay ?? 0).toBe(0);
    expect(enter.options.duration).toBe(ms / 2);
    expect(enter.options.delay).toBe(ms / 2);
    // The text and the box change in one commit.
    expect(heading()).toBe('Heading b');
    expect(tip().hidden).toBe(false);
    expect(tip().dataset.gliding).toBe('');
    await finishAll();
    expect(tip().dataset.gliding).toBeUndefined();
    expect(heading()).toBe('Heading b');
  });

  it('takes a short step for a short move, and never more than the multi-part cap', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a', 300)));
    await finishAll();
    act(() => hover.show(target('b', 312)));
    expect(glides()[0].options.duration).toBe(glideMs(12));
    expect(glideMs(12)).toBeLessThanOrEqual(
      motionTokens.duration['moderate-02']
    );
    expect(glideMs(2000)).toBe(motionTokens.duration['moderate-02']);
    for (const d of [0, 10, 100, 300, 2000]) {
      expect(glideMs(d)).toBeLessThanOrEqual(
        motionTokens.duration['moderate-02']
      );
    }
  });

  it('turns round from where the box is, and takes the step of the distance left', async () => {
    const from = parseFloat(await openAt());
    act(() => hover.show(target('b', 240)));
    const first = glides();
    expect(first).toHaveLength(1);
    const long = first[0].options.duration as number;

    // Mid-move, 10px from where it is laid for the first target; the pointer
    // comes back to a target 30px past that.
    midShift = { x: 10, y: 0 };
    const away = parseFloat(tip().style.left);
    act(() => hover.show(target('c', 100)));
    const turned = parseFloat(tip().style.left);
    // The first move is stopped and one new move runs, from the box's place.
    expect(first[0].done).toBe(true);
    const next = glides();
    expect(next).toHaveLength(1);
    const left = Math.hypot(away + 10 - turned, 0);
    expect(next[0].options.duration).toBe(glideMs(left));
    expect(next[0].options.duration).not.toBe(undefined);
    expect(long).toBeGreaterThanOrEqual(next[0].options.duration as number);
    const frames = next[0].keyframes as Record<string, string[]>;
    expect(frames.translate[0]).toBe(`${away + 10 - turned}px 0px`);
    expect(from).not.toBe(away);
    // The text is the newest, once, whole, and the leaving text restarts.
    expect(heading()).toBe('Heading c');
    expect(swaps().length).toBeGreaterThan(0);
    expect(swaps().every((a) => !a.done)).toBe(true);
    await finishAll();
    expect(heading()).toBe('Heading c');
    expect(tip().dataset.gliding).toBeUndefined();
  });

  it('keeps its text through the exit, and the glide stops with the last tooltip', async () => {
    await openAt();
    act(() => hover.show(target('b', 200)));
    expect(glides()).toHaveLength(1);
    const move = glides()[0];
    act(() => hover.show(null));
    expect(move.done).toBe(true);
    expect(tip().dataset.leaving).toBe('');
    expect(tip().hidden).toBe(false);
    expect(heading()).toBe('Heading b');
    expect(text().querySelectorAll('.cds-chart-hover__row')).toHaveLength(1);
    await finishAll();
    expect(tip().hidden).toBe(true);
  });

  it('opens the first tooltip of a run as it always has: no glide', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a', 40)));
    expect(glides()).toHaveLength(0);
    expect(swaps()).toHaveLength(0);
    expect(heading()).toBe('Heading a');
  });

  it('is off unless asked for: a move is in place, as before', async () => {
    await openAt({ glide: false });
    act(() => hover.show(target('b', 200)));
    expect(live()).toHaveLength(0);
    expect(tip().querySelector('.cds-chart-hover__ghost')).toBeNull();
    expect(tip().hasAttribute('data-glide')).toBe(false);
    expect(heading()).toBe('Heading b');
  });
});

describe('the glide after the page moves', () => {
  it('starts from where a scroll or a resize re-placed the box', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a', 300)));
    await finishAll();
    const laid = parseFloat(tip().style.left);
    // The page scrolls: the plot is 40px left in the viewport, the box is
    // placed again at its reading.
    plotX = -40;
    act(() => {
      window.dispatchEvent(new Event('scroll'));
    });
    const placed = parseFloat(tip().style.left);
    expect(placed).toBe(laid - 40);
    act(() => hover.show(target('b', 420)));
    const to = parseFloat(tip().style.left);
    const frames = glides()[0].keyframes as Record<string, string[]>;
    expect(frames.translate[0]).toBe(`${placed - to}px 0px`);
    expect(frames.translate[0]).not.toBe(`${laid - to}px 0px`);
    await finishAll();
    // And the same for a resize.
    plotX = -10;
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    const again = parseFloat(tip().style.left);
    act(() => hover.show(target('c', 500)));
    const end = parseFloat(tip().style.left);
    expect(
      (glides()[0].keyframes as Record<string, string[]>).translate[0]
    ).toBe(`${again - end}px 0px`);
  });
});

describe('the glide’s text', () => {
  it('puts a swap away on leave: the held text is whole for the close', async () => {
    await openAt();
    act(() => hover.show(target('b', 200)));
    // At the start of the glide: the text is out, the next not yet in.
    expect(swaps().length).toBeGreaterThan(0);
    act(() => hover.show(null));
    expect(swaps()).toHaveLength(0);
    expect(live('chart-hover-swap')).toHaveLength(0);
    expect(tip().dataset.leaving).toBe('');
    expect(heading()).toBe('Heading b');
    await finishAll();
    expect(tip().hidden).toBe(true);
  });

  it('keeps the reading it left in the leaving copy, and keeps it through a render with no change', async () => {
    const { rerender } = render(<Harness level="full" />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    act(() => hover.show(target('b', 200)));
    const ghost = () =>
      tip().querySelector('.cds-chart-hover__ghost')?.textContent ?? '';
    expect(ghost()).toContain('Heading a');
    rerender(<Harness level="full" />);
    expect(ghost()).toContain('Heading a');
    expect(heading()).toBe('Heading b');
  });
});

describe('the glide at the reduced and none levels', () => {
  it('reduced: the box is where it goes, the text crosses over on the reduced fade', async () => {
    render(<Harness level="reduced" />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    act(() => hover.show(target('b', 200)));
    expect(glides()).toHaveLength(0);
    expect(slides()).toHaveLength(0);
    expect(tip().dataset.gliding).toBeUndefined();
    const fade = swaps();
    expect(fade.length).toBeGreaterThan(0);
    const reducedMs = fade[0].options.duration as number;
    expect(reducedMs).toBeGreaterThan(0);
    // No travel, so no step for a distance: the same time however far.
    for (const a of fade) {
      expect(a.options.duration).toBe(reducedMs);
      expect(a.options.delay ?? 0).toBe(0);
    }
    expect(heading()).toBe('Heading b');
  });

  it('none: everything lands at once, nothing runs', async () => {
    render(<Harness level="none" pips="slide" />);
    act(() => hover.show(target('a', 40)));
    act(() => hover.show(target('b', 200)));
    expect(live()).toHaveLength(0);
    expect(heading()).toBe('Heading b');
    expect(tip().hidden).toBe(false);
    act(() => hover.show(null));
    expect(tip().hidden).toBe(true);
    expect(live()).toHaveLength(0);
  });
});

describe('the pips’ options', () => {
  it('slide: a pip travels with the box on the same clock, and does not pop while warm', async () => {
    await openAt({ pips: 'slide' });
    act(() => hover.show(target('b', 200)));
    const move = slides();
    expect(move).toHaveLength(1);
    expect(move[0].options.duration).toBe(glides()[0].options.duration);
    expect(move[0].options.easing).toBe(glides()[0].options.easing);
    // From where it was laid to where it is: its own shift, in plot px.
    const frames = move[0].keyframes as Record<string, string[]>;
    expect(frames.translate).toEqual(['-160px 0px', '0px 0px']);
    // No scale or fade on a warm move.
    expect(
      live('chart-hover-pip').filter((a) =>
        Object.keys(a.keyframes as object).includes('scale')
      )
    ).toHaveLength(0);
  });

  it('pop and slide: a pip scales and fades in over fast-02 as a run opens', async () => {
    for (const pips of ['pop', 'slide'] as const) {
      held = [];
      cleanup();
      clock += 10_000;
      render(<Harness level="full" pips={pips} />);
      act(() => hover.show(target('a', 40)));
      const pop = live('chart-hover-pip').filter((a) =>
        Object.keys((a.keyframes as object[])[0]).includes('scale')
      );
      expect(pop).toHaveLength(1);
      expect(pop[0].options.duration).toBe(motionTokens.duration['fast-02']);
      // It goes a step faster than it came.
      await finishAll();
      held = [];
      act(() => hover.show(null));
      const out = live('chart-hover-pip');
      expect(out).toHaveLength(1);
      expect(out[0].options.duration).toBe(motionTokens.duration['fast-01']);
      expect(out[0].options.duration as number).toBeLessThan(
        pop[0].options.duration as number
      );
    }
  });

  it('pop: a pip jumps between readings, no slide', async () => {
    await openAt({ pips: 'pop' });
    act(() => hover.show(target('b', 200)));
    expect(slides()).toHaveLength(0);
  });

  it('still: no pip animation at all, as the other families', async () => {
    render(<Harness level="full" pips="still" />);
    act(() => hover.show(target('a', 40)));
    expect(live('chart-hover-pip')).toHaveLength(0);
    act(() => hover.show(target('b', 200)));
    expect(live('chart-hover-pip')).toHaveLength(0);
    act(() => hover.show(null));
    expect(live('chart-hover-pip')).toHaveLength(0);
  });

  it('reduced: a pip fades in place on the reduced clock, none at once', async () => {
    render(<Harness level="reduced" pips="slide" />);
    act(() => hover.show(target('a', 40)));
    const fade = live('chart-hover-pip');
    expect(fade).toHaveLength(1);
    expect(fade[0].options.duration).toBeGreaterThan(0);
    expect(Object.keys((fade[0].keyframes as object[])[0])).toEqual([
      'opacity',
    ]);
    cleanup();
    held = [];
    render(<Harness level="none" pips="slide" />);
    act(() => hover.show(target('a', 40)));
    expect(live('chart-hover-pip')).toHaveLength(0);
  });
});

describe('the rule layer', () => {
  it('lays the rules under the plot’s marks when the layer’s own are off', async () => {
    render(<Harness level="full" rules={false} />);
    act(() => hover.show(target('a', 40)));
    const rules = document.querySelectorAll('.cds-chart-hover__rule');
    expect(rules).toHaveLength(1);
    // The one rule is in the under layer, before the band and the tooltip.
    const under = document.querySelector('.cds-chart-hover--under')!;
    expect(under.contains(rules[0])).toBe(true);
    expect(
      under.compareDocumentPosition(tip()) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // Where the pointer goes, the rule goes.
    act(() => hover.show(null));
    expect(document.querySelectorAll('.cds-chart-hover__rule')).toHaveLength(0);
  });
});
