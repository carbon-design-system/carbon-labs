/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { Tearsheet } from '../index';

/** The sheet's box (jsdom has no layout): the snap measures it for its clocks. */
const BOX = { w: 1312, h: 852 };
const sized = (h: number) => {
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => BOX.w,
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get: () => h,
  });
};

/** The durations of the opacity fades the sheet starts on its dim, by element. */
function spyDimFades() {
  const fades: { overlay: boolean; to: number; ms: number }[] = [];
  const animate = Element.prototype.animate;
  const spy = vi
    .spyOn(Element.prototype, 'animate')
    .mockImplementation(function (this: Element, keyframes, options) {
      const frames = keyframes as Keyframe[];
      if (
        this.classList.contains('cds-tearsheet__overlay') &&
        frames?.[1] &&
        'opacity' in frames[1]
      ) {
        fades.push({
          overlay: true,
          to: Number(frames[1].opacity),
          ms: Number((options as KeyframeAnimationOptions).duration),
        });
      }
      return animate.call(this, keyframes, options);
    });
  return { fades, restore: () => spy.mockRestore() };
}

describe('Tearsheet: the dim fades in on the enter role and out on the clock the snap plays', () => {
  beforeEach(() => setReducedMotion(false));
  afterEach(() => {
    setReducedMotion(true);
    delete (HTMLElement.prototype as Partial<HTMLElement>).offsetWidth;
    delete (HTMLElement.prototype as Partial<HTMLElement>).offsetHeight;
  });

  // The dim goes in on the shared backdrop's enter role (160ms, whatever the sheet's clock) and
  // clears out on the clock the snap plays (220ms, however tall the page: the profile caps the
  // page), so it never ends before the sheet does.
  for (const [h, inMs, outMs] of [
    [852, 160, 220],
    [952, 160, 220],
  ]) {
    it(`dims in over ${inMs}ms and out over ${outMs}ms on a ${h}px sheet`, () => {
      sized(h);
      const dim = spyDimFades();
      const { rerender } = render(<Tearsheet title="Create" open={false} />);
      rerender(<Tearsheet title="Create" open />);
      act(() => {
        rerender(<Tearsheet title="Create" open={false} />);
      });
      dim.restore();
      const opened = dim.fades.filter((f) => f.to === 1);
      const closed = dim.fades.filter((f) => f.to === 0);
      expect(opened.length).toBeGreaterThan(0);
      expect(closed.length).toBeGreaterThan(0);
      expect(opened[0].ms).toBe(inMs);
      expect(closed[0].ms).toBe(outMs);
    });
  }
});
