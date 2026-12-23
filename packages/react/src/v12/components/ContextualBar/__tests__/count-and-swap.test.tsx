/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

/** @jsxRuntime automatic */

// The count's label turns plural at once, and the swap's content fades in
// place: nothing in the bar moves vertically when its actions change.

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CONTENT_SWAP, motionTokens } from '@carbon-labs/v12-motion';
import { setReducedMotion } from '../../../vitest.dom';
import { ContextualBar } from '../index';

// No canvas in jsdom: what measures text with one gets none.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

// jsdom computes no opacity or transform: an element at rest is opaque, untransformed.
const computed = window.getComputedStyle;
window.getComputedStyle = ((el: Element) => {
  const cs = computed(el);
  return new Proxy(cs, {
    get(target, key) {
      if (key === 'opacity') {
        return target.opacity || '1';
      }
      if (key === 'transform') {
        return target.transform || 'none';
      }
      const v = Reflect.get(target, key);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}) as typeof window.getComputedStyle;

// jsdom has no DOMMatrix: every transform here is at rest.
(globalThis as Record<string, unknown>).DOMMatrixReadOnly ??= class {
  m41 = 0;
  m42 = 0;
};

/** Every animation started, with its element, keyframes and options. */
let played: {
  el: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
}[] = [];
const animate = Element.prototype.animate;
Element.prototype.animate = function (
  this: Element,
  frames: Keyframe[] | PropertyIndexedKeyframes | null,
  options?: number | KeyframeAnimationOptions
) {
  played.push({
    el: this,
    frames: (frames ?? []) as Keyframe[],
    options: (typeof options === 'number'
      ? { duration: options }
      : options) as KeyframeAnimationOptions,
  });
  return animate.call(this, frames, options);
};

beforeEach(() => {
  played = [];
});
afterEach(() => {
  cleanup();
  setReducedMotion(true);
});

const plural = (n: number) => (n === 1 ? 'item selected' : 'items selected');

describe('the count’s label', () => {
  it.each([false, true])(
    'turns plural and back at once, with no motion (reduced: %s)',
    (reduced) => {
      setReducedMotion(reduced);
      const { container, rerender } = render(
        <ContextualBar.Count value={1} label={plural} />
      );
      const label = container.querySelector(
        '.cds-contextual-bar__count-label'
      )!;
      expect(label.textContent).toBe(' item selected');

      played = [];
      act(() => rerender(<ContextualBar.Count value={2} label={plural} />));
      // The same node, its text changed in place.
      expect(container.querySelector('.cds-contextual-bar__count-label')).toBe(
        label
      );
      expect(label.textContent).toBe(' items selected');
      expect(played.filter((p) => p.el.contains(label))).toEqual([]);

      act(() => rerender(<ContextualBar.Count value={1} label={plural} />));
      expect(label.textContent).toBe(' item selected');
      expect(played.filter((p) => p.el.contains(label))).toEqual([]);
    }
  );
});

describe('the swap', () => {
  const swap = (key: string, axis?: 'x' | 'y') => (
    <ContextualBar.Swap swapKey={key} axis={axis}>
      <button type="button">{key}</button>
    </ContextualBar.Swap>
  );
  const transforms = () =>
    played.flatMap((p) => p.frames.map((f) => String(f.transform ?? '')));

  it('fades its content out, then in, in place: no vertical travel, on the swap’s clocks', () => {
    setReducedMotion(false);
    const { rerender } = render(swap('one'));
    played = [];
    act(() => rerender(swap('many')));

    expect(transforms().some((t) => /translateY/.test(t))).toBe(false);
    expect(transforms().every((t) => /^(|translateX\(0px\))$/.test(t))).toBe(
      true
    );
    const fades = played.filter((p) => p.frames.some((f) => 'opacity' in f));
    const out = fades.find((p) => p.frames.at(-1)?.opacity === 0)!;
    const into = fades.find((p) => p.frames.at(-1)?.opacity === 1)!;
    expect(out.options.duration).toBe(
      motionTokens.duration[CONTENT_SWAP.out.duration]
    );
    expect(into.options.duration).toBe(
      motionTokens.duration[CONTENT_SWAP.in.duration]
    );
    expect(into.options.delay).toBe(out.options.duration);
  });

  it('travels only when an axis asks for it', () => {
    setReducedMotion(false);
    const { rerender } = render(swap('one', 'y'));
    played = [];
    act(() => rerender(swap('many', 'y')));
    expect(transforms().some((t) => /translateY\(8px\)/.test(t))).toBe(true);
  });

  it('snaps under reduced motion', () => {
    setReducedMotion(true);
    const { rerender } = render(swap('one'));
    played = [];
    act(() => rerender(swap('many')));
    expect(played.every((p) => (p.options?.duration ?? 0) === 0)).toBe(true);
    expect(transforms().some((t) => /translate/.test(t))).toBe(false);
  });
});
