/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../../vitest.dom';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { vi } from 'vitest';
import { motionTokens } from '@carbon-labs/v12-motion';
import {
  NumberInput,
  NUMBER_INPUT_REPEAT,
  repeatInterval,
  repeatTick,
} from '../components/NumberInput';

const ms = (token: keyof typeof motionTokens.duration) =>
  motionTokens.duration[token];
const DELAY = ms(NUMBER_INPUT_REPEAT.delay);
const FIRST = ms(NUMBER_INPUT_REPEAT.from);

function field(props: Partial<React.ComponentProps<typeof NumberInput>> = {}) {
  render(
    <NumberInput
      id="n"
      label="Count"
      defaultValue={0}
      repeatOnHold
      {...props}
    />
  );
  return {
    input: screen.getByLabelText('Count') as HTMLInputElement,
    up: screen.getByRole('button', { name: 'Increment number' }),
    down: screen.getByRole('button', { name: 'Decrement number' }),
  };
}

const wait = (t: number) => act(() => vi.advanceTimersByTime(t));
const down = { button: 0, pointerId: 1 };

describe('NumberInput repeatOnHold', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('steps on the press, waits, then repeats until the pointer is released', () => {
    const { input, up } = field();
    fireEvent.pointerDown(up, down);
    expect(input.value).toBe('1');
    wait(DELAY - 1);
    expect(input.value).toBe('1');
    wait(1);
    expect(input.value).toBe('2');
    wait(FIRST);
    expect(input.value).toBe('3');
    fireEvent.pointerUp(document, down);
    fireEvent.click(up, { detail: 1 });
    wait(DELAY * 4);
    // The click after a hold reports, it doesn't step again.
    expect(input.value).toBe('3');
  });

  it('speeds up smoothly to two steps a frame', () => {
    const { rampSteps, topSteps } = NUMBER_INPUT_REPEAT;
    const gaps = Array.from({ length: rampSteps + 2 }, (_, n) =>
      repeatInterval(n)
    );
    expect(gaps[0]).toBe(ms(NUMBER_INPUT_REPEAT.from));
    expect(gaps[rampSteps]).toBe(ms(NUMBER_INPUT_REPEAT.to) / topSteps);
    for (let n = 1; n <= rampSteps; n++)
      expect(gaps[n]).toBeLessThan(gaps[n - 1]);
    // At full speed a tick is a frame and moves two steps.
    expect(repeatTick(rampSteps)).toBe(ms(NUMBER_INPUT_REPEAT.to));

    const { input, up } = field({ max: 1000 });
    fireEvent.pointerDown(up, down);
    const frame = ms(NUMBER_INPUT_REPEAT.to);
    wait(DELAY);
    for (let i = 0; i < 3000 / frame; i++) wait(frame);
    const before = Number(input.value);
    for (let i = 0; i < 10; i++) wait(frame);
    expect(Number(input.value) - before).toBe(20);
  });

  it('lands exactly on max at two steps a frame', () => {
    const { input, up } = field({ max: 101, defaultValue: 0 });
    fireEvent.pointerDown(up, down);
    wait(DELAY);
    for (let i = 0; i < 400; i++) wait(ms(NUMBER_INPUT_REPEAT.to));
    expect(input.value).toBe('101');
  });

  it('stops when the pointer leaves the button, and at max', () => {
    const { input, up } = field({ max: 3 });
    fireEvent.pointerDown(up, down);
    fireEvent.pointerLeave(up);
    wait(DELAY * 2);
    expect(input.value).toBe('1');
    fireEvent.pointerDown(up, down);
    wait(DELAY + FIRST * 10);
    expect(input.value).toBe('3');
  });

  it('repeats a held arrow key on its own clock and stops on key up or blur', () => {
    const { input } = field();
    input.focus();
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    expect(input.value).toBe('-1');
    // The keyboard's own repeats don't step.
    fireEvent.keyDown(input, { key: 'ArrowDown', repeat: true });
    expect(input.value).toBe('-1');
    wait(DELAY);
    expect(input.value).toBe('-2');
    fireEvent.keyUp(input, { key: 'ArrowDown' });
    wait(DELAY * 2);
    expect(input.value).toBe('-2');
    fireEvent.keyDown(input, { key: 'ArrowUp' });
    fireEvent.blur(input);
    wait(DELAY * 2);
    expect(input.value).toBe('-1');
  });

  it('steps once per click without it (v11)', () => {
    const { input, up } = field({ repeatOnHold: false });
    fireEvent.pointerDown(up, down);
    wait(DELAY * 2);
    expect(input.value).toBe('0');
    fireEvent.click(up);
    expect(input.value).toBe('1');
  });
});
