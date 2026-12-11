/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The tooltip's glide (`glide` on the layer, off by default): a warm move
// takes the box, a slid pip and the rules on one clock, the step for the
// distance, and the text changes in the first frame, never blank or half
// swapped; a move that turns mid-move starts from where the box is, takes the
// step of what is left, and carries on (the entrance's curve, a frame in);
// reduced and none land at once. The first tooltip and the last still snap in
// and out, and the exit keeps its text. The animations here are held by the
// test.

import React, { useRef } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { motionTokens } from '@carbon-labs/v12-motion';
import { CHART_DESIGN } from '../components/design';
import { chartCurve } from '../components/motion';
import {
  ChartHoverBand,
  ChartHoverLayer,
  ChartHoverRules,
  useChartHover,
  type ChartGlideClock,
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
  clock,
}: {
  level?: 'full' | 'reduced' | 'none';
  glide?: boolean;
  pips?: ChartPipMotion;
  rules?: boolean;
  clock?: { current: ChartGlideClock | null };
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
          clock={clock}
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
/** What is animating the text: nothing, in a glide. */
const textRuns = () =>
  held.filter((a) => !a.done && text().contains(a.el) && a.el !== tip());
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
  it('moves the box on one clock, the step for the distance, and changes the text at once', async () => {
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
    // The text changes in the first frame and holds still in the moving box:
    // nothing fades it, out or in.
    expect(swaps()).toHaveLength(0);
    expect(textRuns()).toHaveLength(0);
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
    // The text is the newest, once, whole.
    expect(heading()).toBe('Heading c');
    expect(swaps()).toHaveLength(0);
    // A move turned in hand does not ease in from rest: it carries on, on the
    // entrance's curve, and starts a frame in, so a reading every frame
    // does not hold the box at its first frame.
    expect(String(next[0].options.easing)).toBe(
      String(chartCurve({ name: 'entrance', mode: 'productive' }).css)
    );
    expect(String(first[0].options.easing)).toBe(
      String(chartCurve(CHART_DESIGN.hover.slideEasing).css)
    );
    expect((next[0] as unknown as { currentTime: number }).currentTime).toBe(
      motionTokens.duration.frame
    );
    expect(
      (first[0] as unknown as { currentTime?: number }).currentTime
    ).toBeUndefined();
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
  it('has the next reading’s text in the first frame, whole in every frame: no leaving copy, no fade, no blank', async () => {
    const { rerender } = render(<Harness level="full" />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    act(() => hover.show(target('b', 200)));
    // The commit that moves the box has the new text, whole, and nothing is
    // left to animate: no frame has the box empty or the text half in.
    expect(heading()).toBe('Heading b');
    expect(text().querySelectorAll('.cds-chart-hover__row')).toHaveLength(1);
    expect(tip().querySelector('.cds-chart-hover__ghost')).toBeNull();
    expect(swaps()).toHaveLength(0);
    expect(textRuns()).toHaveLength(0);
    expect(
      held.filter((a) => 'opacity' in Object.assign({}, a.keyframes as object))
    ).toHaveLength(0);
    rerender(<Harness level="full" />);
    expect(heading()).toBe('Heading b');
    // A run of readings, a frame apart, one turning the next: whole each time.
    for (const [id, x] of [
      ['c', 220],
      ['d', 240],
      ['e', 260],
      ['f', 280],
    ] as const) {
      act(() => hover.show(target(id, x)));
      expect(heading()).toBe(`Heading ${id}`);
      expect(textRuns()).toHaveLength(0);
    }
  });

  it('never has the box smaller than the text it holds: it grows to the larger of the two at once and shrinks on the clock', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    // The next reading's box is wider and taller than the last (a note line).
    const width = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get');
    const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get');
    width.mockReturnValue(140);
    height.mockReturnValue(64);
    act(() => hover.show(target('b', 200)));
    let frames = glides()[0].keyframes as Record<string, string[]>;
    expect(frames.width).toEqual(['140px', '140px']);
    expect(frames.height).toEqual(['64px', '64px']);
    await finishAll();
    // And back to a smaller one: the box shrinks to it, from the larger.
    width.mockReturnValue(100);
    height.mockReturnValue(40);
    act(() => hover.show(target('c', 320)));
    frames = glides()[0].keyframes as Record<string, string[]>;
    expect(frames.width).toEqual(['140px', '100px']);
    expect(frames.height).toEqual(['64px', '40px']);
  });

  it("remembers the box's resting size, not the first frame's of the glide that holds it larger", async () => {
    // A box in a glide measures as its animation's first frame, as a page does.
    let natural = 56;
    let tall = 40;
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(
      function (this: HTMLElement) {
        const run = held.find(
          (a) => !a.done && a.id === 'chart-hover-glide' && a.el === this
        );
        return run
          ? parseFloat((run.keyframes as Record<string, string[]>).width[0])
          : natural;
      }
    );
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(
      function (this: HTMLElement) {
        const run = held.find(
          (a) => !a.done && a.id === 'chart-hover-glide' && a.el === this
        );
        return run
          ? parseFloat((run.keyframes as Record<string, string[]>).height[0])
          : tall;
      }
    );
    render(<Harness level="full" />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    // Wide, then narrow again: the box settles at the narrow size.
    natural = 281;
    tall = 90;
    act(() => hover.show(target('b', 120)));
    await finishAll();
    natural = 56;
    tall = 40;
    act(() => hover.show(target('c', 200)));
    let frames = glides()[0].keyframes as Record<string, string[]>;
    expect(frames.width).toEqual(['281px', '56px']);
    await finishAll();
    // The next reading's glide starts from the 56 the box rests at, not the
    // 281 the last glide began with: no pop on its first frame.
    natural = 143;
    tall = 40;
    act(() => hover.show(target('d', 280)));
    frames = glides()[0].keyframes as Record<string, string[]>;
    expect(frames.width).toEqual(['143px', '143px']);
    expect(frames.height).toEqual(['40px', '40px']);
  });
});

describe('the glide at the reduced and none levels', () => {
  it('reduced: the box and the text land at once, nothing is animated', async () => {
    render(<Harness level="reduced" />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    act(() => hover.show(target('b', 200)));
    expect(glides()).toHaveLength(0);
    expect(slides()).toHaveLength(0);
    expect(tip().dataset.gliding).toBeUndefined();
    expect(swaps()).toHaveLength(0);
    expect(textRuns()).toHaveLength(0);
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

  it('slide: a pip on a turned move starts a frame in, as the box does', async () => {
    await openAt({ pips: 'slide' });
    act(() => hover.show(target('b', 240)));
    const first = slides();
    expect(first).toHaveLength(1);
    expect(
      (first[0] as unknown as { currentTime?: number }).currentTime
    ).toBeUndefined();
    midShift = { x: 10, y: 0 };
    act(() => hover.show(target('c', 100)));
    const turned = slides();
    expect(turned).toHaveLength(1);
    expect(turned[0]).not.toBe(first[0]);
    expect((turned[0] as unknown as { currentTime: number }).currentTime).toBe(
      motionTokens.duration.frame
    );
    expect(turned[0].options.easing).toBe(glides()[0].options.easing);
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

  it('slide: a reading that returns while a pip pops out takes it up from its opacity', async () => {
    await openAt({ pips: 'slide' });
    act(() => hover.show(null));
    const pip = document.querySelector('.cds-chart-hover__pip') as HTMLElement;
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
      const style = real(el, p);
      return el === pip
        ? (new Proxy(style, {
            get: (t, k) => {
              if (k === 'opacity') {
                return '0.4';
              }
              const v = Reflect.get(t, k);
              return typeof v === 'function' ? v.bind(t) : v;
            },
          }) as CSSStyleDeclaration)
        : style;
    });
    act(() => hover.show(target('a', 40)));
    expect(live('chart-hover-return', pip)[0].keyframes).toEqual([
      { opacity: 0.4 },
      { opacity: 1 },
    ]);
  });

  // Catches a pop-out that has finished (it leaves its fill, opacity 0, on the
  // pip, as a real browser's getAnimations still lists it) being taken for a
  // pop-out in hand: a reading that returns once the pips have gone appears as
  // it always did, with no climb.
  it.each(['pop', 'slide'] as const)(
    '%s: a reading that returns after the pop-out has finished appears at once, with no climb',
    async (pips) => {
      await openAt({ pips });
      const pip = document.querySelector(
        '.cds-chart-hover__pip'
      ) as HTMLElement;
      act(() => hover.show(null));
      // The pop-out ends before the box's own exit does, so the pips are
      // still drawn, hidden, when the reading comes back.
      await act(async () => {
        live('chart-hover-pip', pip).forEach((a) => a.finish());
        for (let i = 0; i < 6; i++) {
          await Promise.resolve();
        }
      });
      expect(pip.style.visibility).toBe('hidden');
      // A finished animation with a fill stays in the page's list.
      Element.prototype.getAnimations = function (this: Element) {
        return held
          .filter((a) => this.contains(a.el))
          .map((a) => {
            if (!('playState' in a)) {
              Object.defineProperty(a, 'playState', {
                get() {
                  return this.done ? 'finished' : 'running';
                },
              });
            }
            return a;
          }) as unknown as Animation[];
      };
      const real = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
        const style = real(el, p);
        return el === pip
          ? (new Proxy(style, {
              get: (t, k) => {
                if (k === 'opacity') {
                  return '0';
                }
                const v = Reflect.get(t, k);
                return typeof v === 'function' ? v.bind(t) : v;
              },
            }) as CSSStyleDeclaration)
          : style;
      });
      act(() => hover.show(target('a', 40)));
      expect(document.querySelector('.cds-chart-hover__pip')).toBe(pip);
      expect(live('chart-hover-return', pip)).toHaveLength(0);
      expect(pip.style.visibility).toBe('');
      expect(live('chart-hover-pip', pip)).toHaveLength(0);
    }
  );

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

describe('the rules in a glide', () => {
  const ruleSlides = () => live('chart-hover-rule');

  it.each([false, true])(
    'travel with the box and the pips, on the box’s clock (layer’s own rules: %s)',
    async (own) => {
      await openAt({ pips: 'slide', rules: own });
      act(() => hover.show(target('b', 200)));
      const moves = ruleSlides();
      // The harness lays the under layer's rule, and the layer's own too.
      expect(moves).toHaveLength(own ? 2 : 1);
      const box = glides()[0];
      expect(moves[0].options.duration).toBe(box.options.duration);
      expect(moves[0].options.easing).toBe(box.options.easing);
      // From where the rule was laid (40) to where it is (200).
      expect(
        (moves[0].keyframes as Record<string, string[]>).translate
      ).toEqual(['-160px 0px', '0px 0px']);
      expect(slides()[0].options.duration).toBe(moves[0].options.duration);
      // A reading that turns the move: from where the rule is (60px along its way: 200 - 120 - 60 = 20), on the carried curve.
      const real = window.getComputedStyle.bind(window);
      const style = vi.spyOn(window, 'getComputedStyle');
      const rule = document.querySelector(
        '.cds-chart-hover__rule'
      ) as HTMLElement;
      style.mockImplementation((el, p) => {
        const v = real(el, p);
        return el === rule
          ? (new Proxy(v, {
              get: (t, k) =>
                k === 'translate'
                  ? '-60px 0px'
                  : Reflect.get(t, k) instanceof Function
                    ? (Reflect.get(t, k) as () => unknown).bind(t)
                    : Reflect.get(t, k),
            }) as CSSStyleDeclaration)
          : v;
      });
      act(() => hover.show(target('c', 120)));
      expect(moves[0].done).toBe(true);
      const turned = ruleSlides();
      expect(turned.length).toBe(moves.length);
      const first = turned.find((a) => a.el === rule)!;
      expect((first.keyframes as Record<string, string[]>).translate).toEqual([
        '20px 0px',
        '0px 0px',
      ]);
      expect(turned[0].options.easing).toBe(glides()[0].options.easing);
      // The turned rules start a frame in, as the box does; the first moves, from rest, did not.
      for (const a of turned) {
        expect((a as unknown as { currentTime: number }).currentTime).toBe(
          motionTokens.duration.frame
        );
      }
      for (const a of moves) {
        expect(
          (a as unknown as { currentTime?: number }).currentTime
        ).toBeUndefined();
      }
      // The last exit puts the move away: the rule fades where it is laid.
      act(() => hover.show(null));
      expect(ruleSlides()).toHaveLength(0);
    }
  );

  it('stay where they are when the glide is off', async () => {
    await openAt({ glide: false, rules: true });
    act(() => hover.show(target('b', 200)));
    expect(ruleSlides()).toHaveLength(0);
  });
});

describe('the rule layer', () => {
  it('lays the rules under the plot’s marks when the layer’s own are off, and fades them out with the box', async () => {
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
    // Where the pointer goes, the rule stays where it is and fades with the
    // box, on the box's own clock; then it goes.
    const rule = rules[0] as HTMLElement;
    const left = rule.style.left;
    act(() => hover.show(null));
    expect(document.querySelectorAll('.cds-chart-hover__rule')).toHaveLength(1);
    expect(rule.style.left).toBe(left);
    const box = held.find(
      (a) =>
        !a.done &&
        a.el === tip() &&
        Array.isArray(a.keyframes) &&
        (a.keyframes as object[]).some((f) => 'opacity' in f)
    );
    const fade = live('chart-hover-exit', rule)[0];
    expect(box).toBeDefined();
    expect(fade).toBeDefined();
    expect(fade.options.duration).toBe(box!.options.duration);
    expect(fade.options.easing).toBe('linear');
    await finishAll();
    expect(document.querySelectorAll('.cds-chart-hover__rule')).toHaveLength(0);
  });

  it('takes a reading that returns mid-fade up from the rule’s opacity, and puts the fade away on unmount', async () => {
    const { unmount } = render(<Harness level="full" rules={false} />);
    act(() => hover.show(target('a', 40)));
    await finishAll();
    act(() => hover.show(null));
    const rule = document.querySelector(
      '.cds-chart-hover__rule'
    ) as HTMLElement;
    expect(live('chart-hover-exit', rule)).toHaveLength(1);
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, p) => {
      const style = real(el, p);
      return el === rule
        ? (new Proxy(style, {
            get: (t, k) =>
              k === 'opacity'
                ? '0.5'
                : Reflect.get(t, k) instanceof Function
                  ? (Reflect.get(t, k) as () => unknown).bind(t)
                  : Reflect.get(t, k),
          }) as CSSStyleDeclaration)
        : style;
    });
    act(() => hover.show(target('a', 40)));
    expect(live('chart-hover-exit', rule)).toHaveLength(0);
    expect(live('chart-hover-return', rule)[0].keyframes).toEqual([
      { opacity: 0.5 },
      { opacity: 1 },
    ]);
    // Leave again and unmount mid-fade: everything is put away.
    act(() => hover.show(null));
    expect(live('chart-hover-exit', rule)).toHaveLength(1);
    unmount();
    expect(live('chart-hover-exit')).toHaveLength(0);
    expect(live('chart-hover-return')).toHaveLength(0);
  });
});

describe('the clock a glide hands to the plot', () => {
  const taken = (): { current: ChartGlideClock | null } => ({ current: null });

  it("is the box's own: its time, its curve, and no lead from rest", async () => {
    const clock = taken();
    await openAt({ clock });
    expect(clock.current).toBeNull();
    act(() => hover.show(target('b', 120)));
    const box = glides()[0];
    expect(clock.current).toEqual({
      ms: box.options.duration,
      easing: String(box.options.easing),
      lead: 0,
    });
  });

  it('starts a turned move a frame in, on the carrying curve', async () => {
    const clock = taken();
    await openAt({ clock });
    act(() => hover.show(target('b', 240)));
    midShift = { x: 10, y: 0 };
    act(() => hover.show(target('c', 100)));
    expect(clock.current).toEqual({
      ms: glides()[0].options.duration,
      easing: String(chartCurve({ name: 'entrance', mode: 'productive' }).css),
      lead: motionTokens.duration.frame,
    });
  });

  it('is empty where there is no glide: the first reading, a layer that does not glide, reduced and none', async () => {
    const clock = taken();
    render(<Harness level="full" clock={clock} />);
    act(() => hover.show(target('a', 40)));
    expect(clock.current).toBeNull();
    cleanup();
    for (const props of [
      { glide: false },
      { level: 'reduced' as const },
      { level: 'none' as const },
    ]) {
      clock.current = { ms: 1, easing: 'stale', lead: 0 };
      await openAt({ ...props, clock });
      clock.current = { ms: 1, easing: 'stale', lead: 0 };
      act(() => hover.show(target('b', 200)));
      expect(clock.current).toBeNull();
      cleanup();
    }
  });

  it('is cleared when the reading goes, so no band reads a stale one', async () => {
    const clock = taken();
    await openAt({ clock });
    act(() => hover.show(target('b', 200)));
    expect(clock.current).not.toBeNull();
    act(() => hover.show(null));
    expect(clock.current).toBeNull();
  });
});
