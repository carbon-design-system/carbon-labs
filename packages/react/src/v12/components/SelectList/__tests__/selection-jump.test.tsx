/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// Between two groups the selector jumps (the old one shrinks away, the new one comes in); within
// one group it glides; under reduced motion it is placed at once and never jumps. A jump marks the
// list's selection root with `data-jump` from its out to its in.

import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { SelectItem, SelectItemGroup, SelectList } from '../index';

const ROW = 20;
const rects = new Map<Element, DOMRect>();
const proto = Element.prototype;
const realRect = proto.getBoundingClientRect;

beforeEach(() => {
  // jsdom has no layout: stack the options, 20px tall, in document order.
  proto.getBoundingClientRect = function rect(this: Element) {
    if (this.getAttribute('role') === 'option') {
      const all = [
        ...(this.closest('[role="listbox"]')?.querySelectorAll(
          '[role="option"]'
        ) ?? []),
      ];
      const top = all.indexOf(this) * ROW;
      const r = {
        x: 0,
        y: top,
        top,
        bottom: top + ROW,
        left: 0,
        right: 100,
        width: 100,
        height: ROW,
      };
      const out = { ...r, toJSON: () => r } as DOMRect;
      rects.set(this, out);
      return out;
    }
    return realRect.call(this);
  };
});

afterEach(() => {
  proto.getBoundingClientRect = realRect;
  rects.clear();
  setReducedMotion(true);
});

const grouped = () => (
  <SelectList label="Food" defaultValue="apple">
    <SelectItemGroup label="Fruit">
      <SelectItem value="apple">Apple</SelectItem>
      <SelectItem value="apricot">Apricot</SelectItem>
    </SelectItemGroup>
    <SelectItemGroup label="Veg">
      <SelectItem value="leek">Leek</SelectItem>
      <SelectItem value="kale">Kale</SelectItem>
    </SelectItemGroup>
  </SelectList>
);

const jumping = () => document.querySelector('.sel[data-jump]') !== null;
const opt = (name: string) => screen.getByRole('option', { name });

async function pick(name: string) {
  await userEvent.setup().click(opt(name));
}

describe('SelectList selector jump', () => {
  it('jumps when the selection moves to a row of another group', async () => {
    setReducedMotion(false);
    render(grouped());
    await pick('Leek');
    expect(opt('Leek')).toHaveAttribute('aria-selected', 'true');
    expect(jumping()).toBe(true);
  });

  it('glides, with no jump, when the selection moves within one group', async () => {
    setReducedMotion(false);
    render(grouped());
    await pick('Apricot');
    expect(opt('Apricot')).toHaveAttribute('aria-selected', 'true');
    expect(jumping()).toBe(false);
  });

  it('jumps to another group by the keyboard, too', async () => {
    setReducedMotion(false);
    render(grouped());
    const user = userEvent.setup();
    act(() => opt('Apple').focus());
    await user.keyboard('{ArrowDown}');
    expect(jumping()).toBe(false);
    await user.keyboard('{ArrowDown}');
    expect(opt('Leek')).toHaveAttribute('aria-selected', 'true');
    expect(jumping()).toBe(true);
  });

  it('places the selector at once on reduced motion: no jump across groups', async () => {
    setReducedMotion(true);
    render(grouped());
    await pick('Leek');
    expect(opt('Leek')).toHaveAttribute('aria-selected', 'true');
    expect(jumping()).toBe(false);
  });
});
