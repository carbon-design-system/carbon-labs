/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import {
  StructuredListBody,
  StructuredListCell,
  StructuredListInput,
  StructuredListRow,
  StructuredListWrapper,
  type StructuredListInputProps,
} from '../index';

setReducedMotion(true);

const PLANS = [
  { id: 'starter', name: 'Starter', storage: '5 GB' },
  { id: 'team', name: 'Team', storage: '50 GB' },
];

function Plans({
  input = () => ({}),
  rowIds = true,
}: {
  input?: (name: string) => StructuredListInputProps;
  rowIds?: boolean;
}) {
  return (
    <StructuredListWrapper selection>
      <StructuredListBody>
        {PLANS.map((p) => (
          <StructuredListRow
            key={p.id}
            id={rowIds ? p.id : undefined}
            selection>
            <StructuredListCell>
              <StructuredListInput {...input(p.name)} />
              {p.name}
            </StructuredListCell>
            <StructuredListCell>{p.storage}</StructuredListCell>
          </StructuredListRow>
        ))}
      </StructuredListBody>
    </StructuredListWrapper>
  );
}

describe('StructuredList: the row radio', () => {
  it('is named by its row by default', () => {
    render(<Plans />);
    const radio = screen.getByRole('radio', { name: 'Starter 5 GB' });
    expect(radio).toHaveAttribute('aria-labelledby', 'starter');
    expect(screen.getByRole('radio', { name: 'Team 50 GB' })).toBeTruthy();
  });

  it('is named by a row that was given no id', () => {
    render(<Plans rowIds={false} />);
    const radio = screen.getByRole('radio', { name: 'Starter 5 GB' });
    const row = radio.closest('[role="row"]') as HTMLElement;
    expect(row.id).not.toBe('');
    expect(radio).toHaveAttribute('aria-labelledby', row.id);
  });

  it("takes the caller's `aria-label` over the row", () => {
    render(<Plans input={(name) => ({ 'aria-label': `Choose ${name}` })} />);
    const radio = screen.getByRole('radio', { name: 'Choose Starter' });
    expect(radio).not.toHaveAttribute('aria-labelledby');
  });

  it("takes the caller's `aria-labelledby` over the row", () => {
    render(
      <>
        <span id="outside">The small plan</span>
        <Plans input={() => ({ 'aria-labelledby': 'outside' })} />
      </>
    );
    expect(
      screen.getAllByRole('radio', { name: 'The small plan' })[0]
    ).toHaveAttribute('aria-labelledby', 'outside');
  });

  it('is still named by `title`', () => {
    render(<Plans input={(name) => ({ title: name })} />);
    const radio = screen.getByRole('radio', { name: 'Starter' });
    expect(radio).toHaveAttribute('title', 'Starter');
    expect(radio).not.toHaveAttribute('aria-labelledby');
  });

  it('still selects with the keyboard', async () => {
    const user = userEvent.setup();
    render(<Plans />);
    const starter = screen.getByRole('radio', { name: 'Starter 5 GB' });
    const team = screen.getByRole('radio', { name: 'Team 50 GB' });
    await user.tab();
    expect(starter).toHaveFocus();
    await user.keyboard(' ');
    expect(starter).toBeChecked();
    await user.keyboard('{ArrowDown}');
    expect(team).toHaveFocus();
    expect(team).toBeChecked();
    expect(starter).not.toBeChecked();
  });
});

describe('StructuredList: a choice row', () => {
  it('is pressable, keeping its fill', () => {
    render(<Plans />);
    const row = screen
      .getByRole('radio', { name: 'Starter 5 GB' })
      .closest('[role="row"]') as HTMLElement;
    expect(row).toHaveAttribute('data-rollover-surface', 'fill');
  });

  it('holds its radio in a box of its own, for the baseline', () => {
    const { container } = render(<Plans />);
    const mark = container.querySelector('.cds-structured-list__mark');
    expect(mark?.firstElementChild).toHaveClass('cds-radio__circle');
  });
});
