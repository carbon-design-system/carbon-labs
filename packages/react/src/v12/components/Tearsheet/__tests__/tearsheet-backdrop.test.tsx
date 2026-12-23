/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// The dim and the blur are the shared backdrop: in on the enter role whatever
// the sheet's clock, out on the exit role held to the sheet's exit clock, so
// the dim never clears before the sheet. Reduced: the dim on the reduced
// clock, the blur at once.

import { act, render, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  motionTokens,
  levelClock,
  snapClocks,
  type EasingToken,
} from '@carbon-labs/v12-motion';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import {
  Tearsheet,
  TearsheetNarrow,
  tearsheetProfileOn,
  tearsheetSnapProfile,
} from '../index';

interface Call {
  el: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
  canceled?: boolean;
}
let calls: Call[] = [];

/** A 1312 × 852 sheet (a 1440 × 900 page), so the snap measures a box. */
const W = 1312;
const H = 852;
const proto = HTMLElement.prototype;
const had = {
  w: Object.getOwnPropertyDescriptor(proto, 'offsetWidth'),
  h: Object.getOwnPropertyDescriptor(proto, 'offsetHeight'),
};
let stubAnimate: typeof Element.prototype.animate;
beforeAll(() => {
  Object.defineProperty(proto, 'offsetWidth', {
    configurable: true,
    get: () => W,
  });
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get: () => H,
  });
  stubAnimate = Element.prototype.animate;
  Element.prototype.animate = function (
    this: Element,
    frames: Keyframe[] | PropertyIndexedKeyframes | null,
    options?: number | KeyframeAnimationOptions
  ) {
    const call: Call = {
      el: this,
      frames: frames as Keyframe[],
      options: options as KeyframeAnimationOptions,
    };
    calls.push(call);
    const a = stubAnimate.call(this, frames, options);
    const cancel = a.cancel.bind(a);
    a.cancel = () => {
      call.canceled = true;
      cancel();
    };
    return a;
  };
});
afterAll(() => {
  Element.prototype.animate = stubAnimate;
  if (had.w) Object.defineProperty(proto, 'offsetWidth', had.w);
  if (had.h) Object.defineProperty(proto, 'offsetHeight', had.h);
  setReducedMotion(true);
});
beforeEach(() => {
  calls = [];
});

const curve = (name: EasingToken) =>
  `cubic-bezier(${motionTokens.easing[name].join(', ')})`;
const overlay = () =>
  document.querySelector('.cds-tearsheet__overlay') as HTMLElement;
const blur = () => document.querySelector('.cds-modal__blur') as HTMLElement;
/** The opacity fades started on `el`. */
const fades = (el: Element) =>
  calls.filter(
    (c) => c.el === el && c.frames.length === 2 && 'opacity' in c.frames[0]
  );
/** The sheet's exit clock as the snap plays it on this size. */
const sheetOutMs = () => {
  const box = document.createElement('div');
  return snapClocks(
    tearsheetProfileOn(tearsheetSnapProfile(), box, { x: W / 2, y: H }),
    'out'
  ).ms;
};

describe('Tearsheet backdrop', () => {
  it('dims in on the enter role and clears on the sheet’s exit clock', async () => {
    setReducedMotion(false);
    const { rerender } = render(<Tearsheet title="Create" open={false} />);
    rerender(<Tearsheet title="Create" open />);
    const dim = overlay();
    const layer = blur();
    expect(dim).toBeTruthy();
    expect(layer).toBeTruthy();

    // In: role.enter, 160ms entrance-productive, not the sheet's 220ms.
    const [dimIn] = fades(dim);
    expect(dimIn.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(dimIn.options.duration).toBe(motionTokens.duration['moderate-01']);
    expect(dimIn.options.easing).toBe(curve('entrance-productive'));
    expect(fades(layer)[0].options).toMatchObject({
      duration: dimIn.options.duration,
      easing: dimIn.options.easing,
    });
    expect(dim.style.opacity).toBe('1');

    // Out: the exit role (fast-02, 120ms) is held to the sheet's 220ms exit (the library's page cap: moderate-02).
    calls = [];
    rerender(<Tearsheet title="Create" open={false} />);
    expect(sheetOutMs()).toBe(220);
    expect(motionTokens.duration['fast-02']).toBeLessThan(sheetOutMs());
    const [dimOut] = fades(dim);
    expect(dimOut.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(dimOut.options.duration).toBe(sheetOutMs());
    expect(dimOut.options.easing).toBe(curve('exit-productive'));
    expect(fades(layer)[0].options.duration).toBe(sheetOutMs());
    expect(dim.style.opacity).toBe('0');
    await waitFor(() => expect(overlay()).toBeNull());
  });

  it('slows with `timeScale`', () => {
    setReducedMotion(false);
    const { rerender } = render(
      <Tearsheet title="Create" open={false} timeScale={4} />
    );
    rerender(<Tearsheet title="Create" open timeScale={4} />);
    expect(fades(overlay())[0].options.duration).toBe(
      4 * motionTokens.duration['moderate-01']
    );
    calls = [];
    const dim = overlay();
    rerender(<Tearsheet title="Create" open={false} timeScale={4} />);
    expect(fades(dim)[0].options.duration).toBe(4 * sheetOutMs());
  });

  it('reduced: the dim fades on the reduced clock, the blur is there at once', async () => {
    setReducedMotion(true);
    const { rerender } = render(<Tearsheet title="Create" open={false} />);
    rerender(<Tearsheet title="Create" open />);
    const dim = overlay();
    const layer = blur();
    expect(fades(dim)[0].options.duration).toBe(
      motionTokens.duration['moderate-01'] * levelClock('reduced')
    );
    expect(fades(layer)).toEqual([]);
    expect(layer.style.opacity).toBe('1');
    calls = [];
    await act(async () => {
      rerender(<Tearsheet title="Create" open={false} />);
    });
    expect(fades(layer)).toEqual([]);
    expect(layer.style.opacity).toBe('0');
  });

  it('a stacked sheet’s scrim dims on the same clock as the page’s dim', async () => {
    setReducedMotion(false);
    const Stack = ({ second }: { second: boolean }) => (
      <>
        <Tearsheet title="Team" open warm={false} />
        <TearsheetNarrow title="Add" open={second} warm={false} />
      </>
    );
    const { rerender } = render(<Stack second={false} />);
    const scrim = document.querySelector(
      '.cds-tearsheet__scrim'
    ) as HTMLElement;
    calls = [];
    rerender(<Stack second />);
    const [scrimIn] = fades(scrim);
    expect(scrimIn.frames).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(scrimIn.options.duration).toBe(motionTokens.duration['moderate-01']);
    expect(scrimIn.options.easing).toBe(curve('entrance-productive'));
    calls = [];
    rerender(<Stack second={false} />);
    const [scrimOut] = fades(scrim);
    expect(scrimOut.frames).toEqual([{ opacity: 1 }, { opacity: 0 }]);
    expect(scrimOut.options.duration).toBe(sheetOutMs());
    expect(scrimOut.options.easing).toBe(curve('exit-productive'));
  });

  it('a lower sheet unmounted mid-fade stops its scrim’s fade', () => {
    setReducedMotion(false);
    const Stack = ({ second }: { second: boolean }) => (
      <>
        <Tearsheet title="Team" open warm={false} />
        <TearsheetNarrow title="Add" open={second} warm={false} />
      </>
    );
    const { rerender, unmount } = render(<Stack second={false} />);
    const scrim = document.querySelector(
      '.cds-tearsheet__scrim'
    ) as HTMLElement;
    calls = [];
    rerender(<Stack second />);
    const [scrimIn] = fades(scrim);
    expect(scrimIn.canceled).toBeUndefined();
    // Unmounted before the fade has finished: the scrim's backdrop lets it go.
    unmount();
    expect(scrimIn.canceled).toBe(true);
  });

  it('stays until the dim has cleared, though the sheet is gone first', async () => {
    setReducedMotion(true);
    const { rerender } = render(
      <Tearsheet title="Create" open={false} warm={false} />
    );
    rerender(<Tearsheet title="Create" open warm={false} />);
    const dim = overlay();
    // The dim's fade, still running: 80ms left (the sheet's own close ends a microtask later).
    const left = 80;
    const running = {
      playState: 'running',
      currentTime: 0,
      playbackRate: 1,
      effect: { getComputedTiming: () => ({ endTime: left }) },
      finished: new Promise(() => {}),
    };
    dim.getAnimations = () => [running as unknown as Animation];
    await act(async () => {
      rerender(<Tearsheet title="Create" open={false} warm={false} />);
      await new Promise((r) => setTimeout(r, left / 2));
    });
    expect(overlay()).toBe(dim);
    expect(document.querySelector('[role="dialog"]')).toBeTruthy();
    await waitFor(() => expect(overlay()).toBeNull());
  });
});
