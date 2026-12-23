/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// A single pick after another moves the picked day's marker by the kit's jump (the old one
// shrinks away, the new one comes in), not by a glide between the days. The jump marks the
// month's selection root (`data-jump`) from its out to its in.

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { DatePicker, DatePickerInput } from '../index';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 0, 1, 12));
});
afterEach(() => {
  vi.useRealTimers();
  setReducedMotion(true);
});

const day = (date: string) =>
  screen.findByRole('gridcell', { name: new RegExp(date) });
const jumping = () => document.querySelector('.sel[data-jump]') !== null;

async function pickTwo(mode: 'single' | 'range' = 'single') {
  const user = userEvent.setup();
  render(
    <DatePicker datePickerType={mode} closeOnSelect={false}>
      <DatePickerInput id="from" labelText="From" />
      {mode === 'range' ? <DatePickerInput id="to" labelText="To" /> : null}
    </DatePicker>
  );
  await user.click(screen.getByLabelText('From'));
  await user.click(await day('January 5, 2026'));
  await user.click(await day('January 20, 2026'));
}

describe('DatePickerV2 marker', () => {
  it('jumps to a new day after a pick: the old marker leaves, then the new one comes in', async () => {
    setReducedMotion(false);
    await pickTwo();
    expect(jumping()).toBe(true);
  });

  it('does not jump on reduced motion: the marker fades in place', async () => {
    setReducedMotion(true);
    await pickTwo();
    expect(jumping()).toBe(false);
  });

  it('does not jump a range: nothing travels between its ends', async () => {
    setReducedMotion(false);
    await pickTwo('range');
    expect(jumping()).toBe(false);
  });
});
