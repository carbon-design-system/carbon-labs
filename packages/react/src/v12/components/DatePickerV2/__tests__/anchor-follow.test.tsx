/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signalMotion } from '@carbon-labs/v12-motion';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { DatePicker, DatePickerInput } from '../index';

setReducedMotion(true);

/* The calendar stays on its field when the field moves while it's open,
 * with no scroll and no resize. jsdom has no layout: the field's box is
 * `at`. */

let at = { left: 100, top: 120 };

beforeEach(() => {
  at = { left: 100, top: 120 };
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 1, 12));
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      return DOMRect.fromRect(
        this.classList.contains('cds-text-input__field')
          ? { x: at.left, y: at.top, width: 200, height: 40 }
          : { x: 0, y: 0, width: 0, height: 0 }
      );
    }
  );
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const placeOf = (el: HTMLElement) => ({
  left: parseFloat(el.style.left),
  top: parseFloat(el.style.top),
});

/** Waits a few frames of jsdom's animation clock. */
const frames = (n = 4) =>
  act(
    () =>
      new Promise<void>((done) => {
        const step = (left: number) =>
          left ? requestAnimationFrame(() => step(left - 1)) : done();
        step(n);
      })
  );

function Moving({ x }: { x: number }) {
  return (
    <div className="row" style={{ marginInlineStart: x }}>
      <DatePicker datePickerType="single">
        <DatePickerInput id="moving-date" labelText="Date" />
      </DatePicker>
    </div>
  );
}

/** Open, placed, and still. */
async function opened() {
  const view = render(<Moving x={0} />);
  await userEvent.setup().click(screen.getByLabelText('Date'));
  const surface = await screen.findByRole('dialog', { name: 'Calendar' });
  await waitFor(() => expect(surface.style.left).not.toBe(''));
  await frames(6);
  return { ...view, surface, before: placeOf(surface) };
}

describe('DatePickerV2 calendar follows its field', () => {
  it('moves with a field a re-render moves, before the next frame', async () => {
    const { surface, before, rerender } = await opened();
    at = { left: 300, top: 170 };
    rerender(<Moving x={200} />);
    await act(async () => {});
    expect(placeOf(surface)).toEqual({
      left: before.left + 200,
      top: before.top + 50,
    });
  });

  it('follows a layout transition (CSS), which changes nothing in the DOM', async () => {
    const { surface, before } = await opened();
    act(() => {
      document
        .querySelector('.row')!
        .dispatchEvent(new Event('transitionrun', { bubbles: true }));
    });
    for (const dx of [12, 40]) {
      at = { left: 100 + dx, top: 120 };
      await frames(1);
      expect(placeOf(surface).left).toBe(before.left + dx);
    }
  });

  it('follows a script animation started with nothing else changing, through the motion signal', async () => {
    const { surface, before } = await opened();
    let end = () => {};
    act(() =>
      signalMotion(
        document.querySelector('.row'),
        new Promise<void>((done) => (end = done))
      )
    );
    await frames(4);
    for (const dx of [8, 30, 64]) {
      at = { left: 100 + dx, top: 120 };
      await frames(1);
      expect(placeOf(surface).left).toBe(before.left + dx);
    }
    await act(async () => end());
    await frames(4);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    await act(() => new Promise((done) => setTimeout(done, 60)));
    expect(raf).not.toHaveBeenCalled();
  });

  it('runs no frame loop while open and still', async () => {
    await opened();
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    await act(() => new Promise((done) => setTimeout(done, 120)));
    expect(raf).not.toHaveBeenCalled();
  });
});
