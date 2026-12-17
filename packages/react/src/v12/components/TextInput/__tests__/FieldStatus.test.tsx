/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../../vitest.dom';
import React from 'react';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { motionTokens, SNAP } from '@carbon-labs/v12-motion';
import { setReducedMotion } from '../../../vitest.dom';
import { FieldMessage } from '../components/FieldMessage';
import { FieldStatusMark } from '../components/FieldStatusMark';
import type { FieldStatus } from '@carbon-labs/v12-motion';

const ids = { helperId: 'h', warnId: 'w', invalidId: 'i' };

function message(status: FieldStatus) {
  return (
    <FieldMessage
      status={status}
      helperText="Helper"
      warnText="Warning"
      invalidText="Error"
      {...ids}
    />
  );
}

describe('FieldMessage', () => {
  it('cuts to the new words on the same render, with no swap in between', () => {
    const { container, rerender } = render(message('none'));
    const root = container.firstElementChild!;
    rerender(message('error'));
    expect(root.querySelector('[data-on]')).toHaveTextContent('Error');
    expect(root.querySelectorAll('[data-on]')).toHaveLength(1);
    expect(root).not.toHaveAttribute('data-swap');
    rerender(message('warn'));
    expect(root.querySelector('[data-on]')).toHaveTextContent('Warning');
  });
});

describe('FieldStatusMark', () => {
  let calls: {
    el: Element;
    keyframes: Keyframe[];
    options: KeyframeAnimationOptions;
  }[];
  let animate: typeof Element.prototype.animate;

  beforeEach(() => {
    calls = [];
    animate = Element.prototype.animate;
    const spy = vi.fn(function (
      this: Element,
      keyframes: Keyframe[],
      options: KeyframeAnimationOptions
    ) {
      calls.push({ el: this, keyframes, options });
      return animate.call(this, keyframes, options);
    });
    Element.prototype.animate = spy as never;
  });
  afterEach(() => {
    Element.prototype.animate = animate;
    setReducedMotion(true);
  });

  const face = (c: HTMLElement, s: string) =>
    c.querySelector(`.cds-field-mark__icon--${s}`)!;

  it('scales a new mark in from half size, in place, opaque from its first frame', () => {
    setReducedMotion(false);
    const { container, rerender } = render(<FieldStatusMark status="none" />);
    rerender(<FieldStatusMark status="error" />);
    const into = calls.filter((c) => c.el === face(container, 'error'));
    expect(into).toHaveLength(1);
    const [first, last] = [into[0].keyframes[0], into[0].keyframes.at(-1)!];
    expect(first).toMatchObject({
      opacity: 1,
      transform: `scale(${SNAP.mark.from})`,
    });
    expect(last).toMatchObject({ opacity: 1, transform: 'scale(1)' });
    // No travel: nothing translates.
    calls.forEach((c) =>
      c.keyframes.forEach((k) =>
        expect(String(k.transform)).not.toMatch(/translate/)
      )
    );
    expect(into[0].options.duration).toBe(motionTokens.duration[SNAP.mark.in]);
  });

  it('swaps out then in: the old mark shrinks and fades first, the new one waits for it', () => {
    setReducedMotion(false);
    const { container, rerender } = render(<FieldStatusMark status="warn" />);
    rerender(<FieldStatusMark status="error" />);
    const out = calls.find((c) => c.el === face(container, 'warn'))!;
    const into = calls.find((c) => c.el === face(container, 'error'))!;
    expect(out.keyframes.at(-1)).toMatchObject({
      opacity: 0,
      transform: `scale(${SNAP.mark.from})`,
    });
    const outMs = motionTokens.duration['fast-01'];
    expect(out.options.duration).toBe(outMs);
    // Hidden while the old mark leaves, then opaque at half size.
    expect(into.keyframes[0]).toMatchObject({ opacity: 0 });
    const at = outMs / (into.options.duration as number);
    expect(into.keyframes[1]).toMatchObject({ opacity: 0, offset: at });
    expect(into.keyframes[2]).toMatchObject({ opacity: 1, offset: at });
  });

  it('changes at once under reduced motion', () => {
    setReducedMotion(true);
    const { container, rerender } = render(<FieldStatusMark status="none" />);
    rerender(<FieldStatusMark status="error" />);
    expect(calls).toHaveLength(0);
    expect(face(container, 'error')).toHaveAttribute('data-on');
  });
});
