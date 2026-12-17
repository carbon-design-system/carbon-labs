/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { Select, SelectItem, SelectItemGroup } from '../index';

setReducedMotion(true);

afterEach(() => {
  setReducedMotion(true);
});

describe('Select', () => {
  it('renders a native select with accessible label, groups, ref, and synced title', () => {
    const ref = createRef<HTMLSelectElement>();
    render(
      <Select ref={ref} id="country" labelText="Country" defaultValue="jp">
        <SelectItemGroup label="Americas">
          <SelectItem value="us" text="United States" />
          <SelectItem value="ca" text="Canada" />
        </SelectItemGroup>
        <SelectItem value="jp" text="Japan" />
      </Select>
    );

    const select = screen.getByRole('combobox', { name: 'Country' });
    expect(select.tagName).toBe('SELECT');
    expect(ref.current).toBe(select);
    expect(select).toHaveValue('jp');
    expect(select).toHaveAttribute('title', 'Japan');
  });

  it('handles controlled and uncontrolled selection changes and updates title', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(
      <Select
        id="plan"
        labelText="Plan"
        defaultValue="free"
        onChange={onChange}>
        <SelectItem value="free" text="Free" />
        <SelectItem value="pro" text="Pro" />
      </Select>
    );

    const select = screen.getByRole('combobox', { name: 'Plan' });
    await user.selectOptions(select, 'pro');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(select).toHaveValue('pro');
    expect(select).toHaveAttribute('title', 'Pro');

    // Controlled value updates from parent props.
    rerender(
      <Select id="plan" labelText="Plan" value="free" onChange={onChange}>
        <SelectItem value="free" text="Free" />
        <SelectItem value="pro" text="Pro" />
      </Select>
    );
    expect(select).toHaveValue('free');
  });

  it('prevents opening when readOnly while allowing focus, and blocks interaction when disabled', () => {
    const { rerender } = render(
      <Select id="ro-sel" labelText="Tier" readOnly defaultValue="a">
        <SelectItem value="a" text="Alpha" />
        <SelectItem value="b" text="Beta" />
      </Select>
    );

    const select = screen.getByRole('combobox', { name: 'Tier' });
    const mouseDown = new MouseEvent('mousedown', {
      bubbles: true,
      cancelable: true,
    });
    fireEvent(select, mouseDown);
    expect(mouseDown.defaultPrevented).toBe(true);
    expect(select).toHaveFocus();

    for (const key of ['ArrowDown', 'ArrowUp', ' ', 'Enter']) {
      const kd = new KeyboardEvent('keydown', {
        key,
        bubbles: true,
        cancelable: true,
      });
      fireEvent(select, kd);
      expect(kd.defaultPrevented).toBe(true);
    }

    rerender(
      <Select id="ro-sel" labelText="Tier" disabled defaultValue="a">
        <SelectItem value="a" text="Alpha" />
        <SelectItem value="b" text="Beta" />
      </Select>
    );
    expect(select).toBeDisabled();
  });

  it('wires invalidText and warnText via aria-invalid and aria-describedby with v11 precedence', () => {
    const { rerender } = render(
      <Select
        id="err-sel"
        labelText="Environment"
        invalid
        invalidText="Pick an environment"
        warn
        warnText="Staging is slow"
        helperText="Choose target">
        <SelectItem value="prod" text="Production" />
      </Select>
    );

    const select = screen.getByRole('combobox', { name: 'Environment' });
    expect(select).toHaveAttribute('aria-invalid', 'true');
    const errMsg = screen.getByText('Pick an environment');
    const warnMsg = screen.getByText('Staging is slow');
    expect(select.getAttribute('aria-describedby')).toContain(errMsg.id);
    expect(select.getAttribute('aria-describedby')).not.toContain(warnMsg.id);

    // Without invalid, warn takes precedence over helperText in aria-describedby.
    rerender(
      <Select
        id="err-sel"
        labelText="Environment"
        warn
        warnText="Staging is slow"
        helperText="Choose target">
        <SelectItem value="prod" text="Production" />
      </Select>
    );
    expect(select).not.toHaveAttribute('aria-invalid', 'true');
    expect(select.getAttribute('aria-describedby')).toContain(warnMsg.id);

    // readOnly suppresses both invalid and warn.
    rerender(
      <Select
        id="err-sel"
        labelText="Environment"
        readOnly
        invalid
        invalidText="Pick an environment">
        <SelectItem value="prod" text="Production" />
      </Select>
    );
    expect(select).not.toHaveAttribute('aria-invalid', 'true');
  });

  describe('a press on the field that already has focus', () => {
    const field = (container: HTMLElement) =>
      container.querySelector<HTMLElement>('.cds-select__field')!;

    it('holds its selected edge, so the press does not step the edge down to one with no ring', () => {
      const { container } = render(
        <Select id="held" labelText="Plan" defaultValue="free">
          <SelectItem value="free" text="Free" />
          <SelectItem value="pro" text="Pro" />
        </Select>
      );
      const select = screen.getByRole('combobox', { name: 'Plan' });
      select.focus();
      fireEvent.pointerDown(field(container));
      expect(field(container)).toHaveAttribute('data-held');
      fireEvent.pointerUp(window);
      expect(field(container)).not.toHaveAttribute('data-held');
    });

    it('holds it with the picker open, when focus sits on an option in it (the re-press that lost the outline)', () => {
      const { container } = render(
        <Select id="held-open" labelText="Plan" defaultValue="free">
          <SelectItem value="free" text="Free" />
          <SelectItem value="pro" text="Pro" />
        </Select>
      );
      const option = container.querySelector<HTMLElement>('option')!;
      option.tabIndex = -1;
      option.focus();
      expect(document.activeElement).toBe(option);
      fireEvent.pointerDown(field(container));
      expect(field(container)).toHaveAttribute('data-held');
      fireEvent.pointerUp(window);
    });

    it('is no hold on a field that has no focus: that press is a first press', () => {
      const { container } = render(
        <Select id="first" labelText="Plan" defaultValue="free">
          <SelectItem value="free" text="Free" />
        </Select>
      );
      fireEvent.pointerDown(field(container));
      expect(field(container)).not.toHaveAttribute('data-held');
    });
  });
});
