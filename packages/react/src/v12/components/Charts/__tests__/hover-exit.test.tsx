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
// change in the same commit. The last exit also keeps the rules and pips in
// their places and fades them on the box's own clock.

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
import { resolveChartMotion } from '../components/motion';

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
  glide = false,
}: {
  level?: 'full' | 'reduced' | 'none';
  dir?: 'ltr' | 'rtl';
  glide?: boolean;
}) {
  const plot = useRef<HTMLDivElement>(null);
  hover = useChartHover({ plot });
  return (
    <div data-motion-level={level} dir={dir}>
      <div ref={plot} data-testid="plot" dir="ltr">
        <ChartHoverBand hover={hover} />
        <ChartHoverLayer hover={hover} glide={glide} />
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
const pipEl = () =>
  document.querySelector<HTMLElement>('.cds-chart-hover__pip') as HTMLElement;
const ruleEl = () =>
  document.querySelector<HTMLElement>('.cds-chart-hover__rule') as HTMLElement;

/** The animations running on an element, by id. */
const on = (el: Element, id: string) =>
  held.filter((a) => !a.done && a.el === el && a.id === id);
const EXIT = 'chart-hover-exit';
const RETURN = 'chart-hover-return';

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
  frames: Record<string, unknown>[];
  options: KeyframeAnimationOptions;
  finish(): void;
}

let held: Held[];
let started: number;
let clock: number;
/** The opacity an element has now, where a test says (the page's style gives none). */
let opacities: Map<Element, number>;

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
  opacities = new Map();
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation(
    (el: Element, pseudo?: string | null) => {
      const style = real(el, pseudo);
      if (!opacities.has(el)) {
        return style;
      }
      return new Proxy(style, {
        get(t, k) {
          if (k === 'opacity') {
            return String(opacities.get(el));
          }
          const v = Reflect.get(t, k);
          return typeof v === 'function' ? v.bind(t) : v;
        },
      });
    }
  );
  started = 0;
  // Far past any run another file left warm; moved on by each test.
  clock = 1_000_000;
  vi.spyOn(performance, 'now').mockImplementation(() => clock);
  const animate = function (
    this: Element,
    frames: unknown,
    options?: KeyframeAnimationOptions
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
      frames: Array.isArray(frames) ? frames : [],
      options: options ?? {},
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
  it('keeps its text until the box has closed, and the rules and pips stay where they are and fade with it', async () => {
    render(<Harness level="full" />);
    // Enter: the first tooltip of a run snaps in.
    act(() => hover.show(target('a')));
    expect(started).toBeGreaterThan(0);
    expectFull('Heading a');
    await finishAll();

    // The last one leaves: the box closes, and nothing in it is gone yet.
    // The rule and the pip stay drawn where they were.
    const pipAt = pipEl().style.left;
    const ruleAt = ruleEl().style.left;
    started = 0;
    act(() => hover.show(null));
    expect(started).toBeGreaterThan(0);
    expect(tip().dataset.leaving).toBe('');
    expect(tip().hidden).toBe(false);
    expectFull('Heading a');
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);
    expect(pipEl().style.left).toBe(pipAt);
    expect(ruleEl().style.left).toBe(ruleAt);

    // It stays full while it closes, through every frame the test steps and
    // through a render the plot makes meanwhile.
    for (let frame = 0; frame < 5; frame++) {
      clock += 17;
      act(() => {});
      expect(live()).toBeGreaterThan(0);
      expectFull('Heading a');
    }
    expect(tip().hidden).toBe(false);

    // Still drawn, and still where they were, through every frame.
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);
    expect(pipEl().style.left).toBe(pipAt);

    // The close finishes: the box is hidden, and the rule and pip have gone.
    await finishAll();
    expect(tip().hidden).toBe(true);
    expect(tip().dataset.leaving).toBeUndefined();
    expect(pips()).toBe(0);
    expect(rules()).toBe(0);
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

  it('fades the pips and the rule on the box’s own clock: the same time, the same hold, the same fade', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    // The box's opacity: a fade the surface runs on the box itself.
    const box = held.find(
      (a) =>
        !a.done &&
        a.el === tip() &&
        a.frames.some((f) => 'opacity' in f && 'offset' in f)
    );
    expect(box).toBeDefined();
    const [pip] = on(pipEl(), EXIT);
    const [rule] = on(ruleEl(), EXIT);
    for (const a of [pip, rule]) {
      expect(a).toBeDefined();
      expect(a.options.duration).toBe(box!.options.duration);
      expect(a.options.easing).toBe('linear');
      expect(a.options.fill).toBe('forwards');
      expect(a.frames).toEqual(box!.frames);
    }
    // And that is a real clock: the step the tooltip's snap takes out.
    expect(Number(box!.options.duration)).toBeGreaterThan(0);
    // Their ends fall to nothing.
    expect(pip.frames.at(-1)).toMatchObject({ opacity: 0 });
  });

  it('moves between readings with no animation on the rule or the pip: only the last exit changes', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    held = [];
    act(() =>
      hover.show(
        target('b', {
          anchor: { x: 120, y: 50 },
          pips: [{ x: 120, y: 50, color: 'rgb(1, 2, 3)' }],
          rules: [{ x: 120, top: 4, bottom: 64 }],
        })
      )
    );
    expect(
      held.filter(
        (a) => a.el === pipEl() || a.el === ruleEl() || tip().contains(a.el)
      )
    ).toHaveLength(0);
  });

  it('starts nothing on the rule or the pip when a tooltip first opens', () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    expect(held.some((a) => a.el === pipEl() || a.el === ruleEl())).toBe(false);
  });

  it('takes a reading that returns mid-fade from the opacity they have: no flash to full', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    expect(on(pipEl(), EXIT)).toHaveLength(1);

    // Partway through the fade the pointer comes back, inside the window.
    opacities.set(pipEl(), 0.4);
    opacities.set(ruleEl(), 0.4);
    opacities.set(tip(), 0.4);
    clock += 30;
    act(() => hover.show(target('a')));
    expect(on(pipEl(), EXIT)).toHaveLength(0);
    expect(on(ruleEl(), EXIT)).toHaveLength(0);
    const [back] = on(pipEl(), RETURN);
    expect(back.frames).toEqual([{ opacity: 0.4 }, { opacity: 1 }]);
    expect(on(ruleEl(), RETURN)[0].frames).toEqual([
      { opacity: 0.4 },
      { opacity: 1 },
    ]);
    // The box ramps too, from the opacity it has, on the same clock as the
    // pips and rules: not a jump to full.
    const [box] = on(tip(), RETURN);
    expect(box.frames).toEqual([{ opacity: 0.4 }, { opacity: 1 }]);
    expect(box.options.duration).toBe(back.options.duration);
    expect(box.options.easing).toBe(back.options.easing);
    expect(box.options.duration).toBeGreaterThan(0);
    // Neither is drawn gone, and the box is whole.
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);
    expect(tip().hidden).toBe(false);
    await finishAll();
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);

    // A second exit starts from where they were, not from full.
    opacities.set(pipEl(), 0.7);
    act(() => hover.show(null));
    expect(on(pipEl(), EXIT)[0].frames[0]).toMatchObject({ opacity: 0.7 });
  });

  it('does not ramp the box when it was not closing: one that opens warm, after its exit ended, starts at full', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    await finishAll();
    clock += 100;
    // The page's style would give full opacity here; a stale reading of the
    // closed box must not be taken for a mid-exit one.
    opacities.set(tip(), 0.4);
    act(() => hover.show(target('b')));
    expect(held.some((a) => a.id === RETURN)).toBe(false);
  });

  it('lets a fade finish when the layer’s props change while it runs', async () => {
    const { rerender } = render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    expect(on(pipEl(), EXIT)).toHaveLength(1);
    // A prop the layer's effect reads changes mid-fade: the fade runs on.
    rerender(<Harness level="full" glide />);
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);
    expect(on(pipEl(), EXIT)).toHaveLength(1);
    expect(on(ruleEl(), EXIT)).toHaveLength(1);
    await finishAll();
    expect(pips()).toBe(0);
    expect(rules()).toBe(0);
  });

  // The `mounted` guard on the redraw is not observable here: React 18 warns
  // of no state set after unmount, and the cancelled fades' `exitSeq` bump
  // already stops the call, so there is nothing to assert without a spy on
  // internals. What can be seen is that every fade is cancelled and that the
  // promises they leave behind settle without throwing.
  it('puts the fade away on unmount', async () => {
    const { unmount } = render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    const fades = held.filter(
      (a) => !a.done && (a.id === EXIT || a.id === RETURN)
    );
    expect(fades.length).toBeGreaterThan(0);
    unmount();
    expect(
      held.filter((a) => !a.done && (a.id === EXIT || a.id === RETURN))
    ).toHaveLength(0);
    await expect(finishAll()).resolves.toBeUndefined();
  });

  it('a reading that returns once they have gone opens them as a cold or warm one does, with no climb', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    act(() => hover.show(null));
    await finishAll();
    expect(pips()).toBe(0);
    clock += 100;
    act(() => hover.show(target('b')));
    expect(pips()).toBe(1);
    expect(held.some((a) => a.id === RETURN && !a.done)).toBe(false);
  });

  it('at the reduced level, fades them in place on the reduced clock, the box going at once', async () => {
    render(<Harness level="reduced" />);
    act(() => hover.show(target('a')));
    expect(tip().hidden).toBe(false);
    expectFull('Heading a');
    const pipAt = pipEl().style.left;
    act(() => hover.show(null));
    expect(tip().hidden).toBe(true);
    // They stay, in place, while they fade.
    expect(pips()).toBe(1);
    expect(rules()).toBe(1);
    expect(pipEl().style.left).toBe(pipAt);
    const fade = resolveChartMotion('reduced').fade;
    for (const el of [pipEl(), ruleEl()]) {
      const [a] = on(el, EXIT);
      expect(a.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
      expect(a.options.duration).toBe(fade.durationMs);
      expect(a.options.easing).toBe(fade.css);
    }
    await finishAll();
    expect(pips()).toBe(0);
    expect(rules()).toBe(0);
    // And it opens at once again.
    act(() => hover.show(target('b')));
    expect(tip().hidden).toBe(false);
    expectFull('Heading b');
  });

  it('at none, goes at once with its rule and pip, and opens at once', async () => {
    render(<Harness level="none" />);
    act(() => hover.show(target('a')));
    expect(tip().hidden).toBe(false);
    expectFull('Heading a');
    act(() => hover.show(null));
    expect(tip().hidden).toBe(true);
    expect(pips()).toBe(0);
    expect(rules()).toBe(0);
    // Nothing is left running for a close to wait on.
    expect(live()).toBe(0);
    expect(held.some((a) => a.id === EXIT)).toBe(false);
    act(() => hover.show(target('b')));
    expect(tip().hidden).toBe(false);
    expectFull('Heading b');
  });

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

  it('fades the band out while the tooltip closes, and a pip only ever fades, never moves', async () => {
    render(<Harness level="full" />);
    act(() => hover.show(target('a')));
    await finishAll();
    const band = document.querySelector<HTMLElement>(
      '.cds-chart-hover__band'
    ) as HTMLElement;
    expect(band.style.opacity).toBe('1');
    act(() => hover.show(null));
    expect(band.style.opacity).toBe('0');
    const marks = held.filter(
      (a) =>
        a.el.classList.contains('cds-chart-hover__pip') ||
        a.el.classList.contains('cds-chart-hover__rule')
    );
    expect(marks.length).toBeGreaterThan(0);
    for (const a of marks) {
      expect(a.id).toBe(EXIT);
      expect(
        a.frames.every((f) =>
          Object.keys(f).every((k) => k === 'opacity' || k === 'offset')
        )
      ).toBe(true);
    }
  });
});
