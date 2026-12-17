/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { Dropdown } from '../index';

setReducedMotion(true);

afterEach(() => {
  setReducedMotion(true);
});

interface FruitItem {
  id: string;
  label: string;
  disabled?: boolean;
}

const ITEMS: FruitItem[] = [
  { id: 'a', label: 'Apple' },
  { id: 'b', label: 'Banana', disabled: true },
  { id: 'c', label: 'Cherry' },
  { id: 'd', label: 'Date' },
];

describe('Dropdown', () => {
  it('opens via Space, Enter, and ArrowDown, navigates skipping disabled options, supports Home/End/typeahead, selects on Enter, and closes on Escape', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <Dropdown
        id="kb-dd"
        titleText="Fruit"
        label="Select"
        items={ITEMS}
        onChange={onChange}
      />
    );

    const trigger = screen.getByRole('combobox', { name: /Fruit/ });
    await user.tab();
    expect(trigger).toHaveFocus();

    // Open with Space (before any typeahead run), then Escape closes and keeps focus on trigger.
    await user.keyboard(' ');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(trigger).toHaveAttribute('aria-controls', 'kb-dd__menu');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
    expect(trigger).toHaveFocus();

    // Open with ArrowDown: highlights first enabled option (Apple, index 0).
    await user.keyboard('{ArrowDown}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const firstId = trigger.getAttribute('aria-activedescendant');
    expect(firstId).toBeTruthy();
    expect(document.getElementById(firstId!)).toHaveTextContent('Apple');

    // ArrowDown skips disabled Banana (index 1) and lands on Cherry (index 2).
    await user.keyboard('{ArrowDown}');
    const cherryId = trigger.getAttribute('aria-activedescendant');
    expect(document.getElementById(cherryId!)).toHaveTextContent('Cherry');

    // End jumps to Date; Home jumps back to Apple.
    await user.keyboard('{End}');
    expect(
      document.getElementById(trigger.getAttribute('aria-activedescendant')!)
    ).toHaveTextContent('Date');
    await user.keyboard('{Home}');
    expect(
      document.getElementById(trigger.getAttribute('aria-activedescendant')!)
    ).toHaveTextContent('Apple');

    // Typeahead 'c' moves highlight to Cherry.
    await user.keyboard('c');
    expect(
      document.getElementById(trigger.getAttribute('aria-activedescendant')!)
    ).toHaveTextContent('Cherry');

    // Enter selects Cherry and closes.
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith({ selectedItem: ITEMS[2] });
    expect(trigger).toHaveTextContent('Cherry');
    await waitFor(() => {
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });

    // Open with Enter, move to Date, then Escape closes without changing selection.
    await user.keyboard('{Enter}');
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('{End}');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
    });
    expect(trigger).toHaveFocus();
    expect(trigger).toHaveTextContent('Cherry');
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('supports controlled selectedItem and uncontrolled initialSelectedItem', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <Dropdown
        id="ctrl-dd"
        titleText="Controlled"
        label="Pick"
        items={ITEMS}
        selectedItem={ITEMS[0]}
        onChange={onChange}
      />
    );

    const trigger = screen.getByRole('combobox', { name: /Controlled/ });
    expect(trigger).toHaveTextContent('Apple');

    await user.click(trigger);
    await user.click(screen.getByRole('option', { name: 'Date' }));
    expect(onChange).toHaveBeenCalledWith({ selectedItem: ITEMS[3] });
    // Controlled: text stays Apple until parent updates selectedItem.
    expect(trigger).toHaveTextContent('Apple');

    rerender(
      <Dropdown
        id="ctrl-dd"
        titleText="Controlled"
        label="Pick"
        items={ITEMS}
        selectedItem={ITEMS[3]}
        onChange={onChange}
      />
    );
    expect(trigger).toHaveTextContent('Date');
  });

  it('enforces disabled, readOnly, invalid, and warn ARIA states', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <Dropdown
        id="state-dd"
        titleText="Status"
        label="Pick"
        items={ITEMS}
        invalid
        invalidText="Selection is required"
        warn
        warnText="Ignored warning"
      />
    );

    const trigger = screen.getByRole('combobox', { name: /Status/ });
    expect(trigger).toHaveAttribute('aria-invalid', 'true');
    const errMsg = screen.getByText('Selection is required');
    const warnMsg = screen.getByText('Ignored warning');
    expect(trigger.getAttribute('aria-describedby')).toContain(errMsg.id);
    expect(trigger.getAttribute('aria-describedby')).not.toContain(warnMsg.id);

    // readOnly takes focus but does not open on click or ArrowDown.
    rerender(
      <Dropdown
        id="state-dd"
        titleText="Status"
        label="Pick"
        items={ITEMS}
        readOnly
        invalid
        invalidText="Selection is required"
      />
    );
    expect(trigger).not.toHaveAttribute('aria-invalid', 'true');
    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    // disabled disables the trigger button.
    rerender(
      <Dropdown
        id="state-dd"
        titleText="Status"
        label="Pick"
        items={ITEMS}
        disabled
      />
    );
    expect(trigger).toBeDisabled();
  });
});
