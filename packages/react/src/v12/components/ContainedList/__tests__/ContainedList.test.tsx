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
import { Search } from '@carbon-labs/react-search';
import { setReducedMotion } from '../../../vitest.dom';
import {
  ContainedList,
  ContainedListItem,
  ContainedListSkeleton,
} from '../index';

setReducedMotion(true);

afterEach(() => {
  setReducedMotion(true);
});

const DummyIcon = ({ size }: { size?: number }) => (
  <svg data-testid="item-icon" width={size} height={size} />
);

describe('ContainedList', () => {
  it('renders default lg size, exposes ContainedList.ContainedListItem, forwards rest props, and omits aria-labelledby without a label', () => {
    expect(
      (ContainedList as unknown as { ContainedListItem: unknown })
        .ContainedListItem
    ).toBe(ContainedListItem);

    const { container } = render(
      <ContainedList data-testid="plain-list">
        <ContainedListItem data-testid="plain-item">
          Plain row
        </ContainedListItem>
      </ContainedList>
    );

    const root = screen.getByTestId('plain-list');
    expect(root).toHaveClass('cds-contained-list', 'cds-contained-list--lg');
    const list = screen.getByRole('list');
    expect(list).not.toHaveAttribute('aria-labelledby');
    expect(screen.getByTestId('plain-item')).toBeInTheDocument();
    expect(container.querySelector('.cds-contained-list__header')).toBeNull();
  });

  it('renders a role="list" labeled by its header with kind, size, inset, and corners classes', () => {
    const { container } = render(
      <ContainedList
        label="Team members"
        kind="disclosed"
        size="sm"
        isInset
        corners="rounded">
        <ContainedListItem>Ada Lovelace</ContainedListItem>
        <ContainedListItem>Grace Hopper</ContainedListItem>
      </ContainedList>
    );

    const list = screen.getByRole('list', { name: 'Team members' });
    expect(list.tagName).toBe('UL');
    expect(screen.getAllByRole('listitem')).toHaveLength(2);

    const root = container.firstElementChild!;
    expect(root).toHaveClass(
      'cds-contained-list',
      'cds-contained-list--disclosed',
      'cds-contained-list--sm',
      'cds-contained-list--inset-rulers',
      'cds-contained-list--rounded'
    );
  });

  it('renders clickable items as type="button" with aria-hidden icon and item action, leaves static items non-button, and blocks disabled items', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const onDisabled = vi.fn();

    render(
      <ContainedList label="Actions">
        <ContainedListItem
          onClick={onSelect}
          renderIcon={DummyIcon}
          action={
            <button type="button" aria-label="Deploy options">
              Options
            </button>
          }>
          Deploy
        </ContainedListItem>
        <ContainedListItem onClick={onDisabled} disabled>
          Archive
        </ContainedListItem>
        <ContainedListItem>Static row</ContainedListItem>
      </ContainedList>
    );

    const deploy = screen.getByRole('button', { name: 'Deploy' });
    const archive = screen.getByRole('button', { name: 'Archive' });

    expect(deploy).toHaveAttribute('type', 'button');
    expect(deploy).toHaveAttribute('data-motion-icon-frame');
    const iconWrap = screen.getByTestId('item-icon').parentElement!;
    expect(iconWrap).toHaveAttribute('aria-hidden', 'true');
    expect(
      screen.getByRole('button', { name: 'Deploy options' })
    ).toBeInTheDocument();

    // Static row is rendered as text inside a div, never as a button.
    expect(screen.getByText('Static row').closest('button')).toBeNull();
    expect(archive).toBeDisabled();

    await user.tab();
    expect(deploy).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onSelect).toHaveBeenCalledTimes(2);

    await user.click(archive);
    expect(onDisabled).not.toHaveBeenCalled();
  });

  it('places Search in header action (suppressing child Search) or renders child Search above list', () => {
    const { container, rerender } = render(
      <ContainedList
        label="Services"
        action={<Search labelText="Filter services" placeholder="Filter" />}>
        <Search labelText="Duplicate child search" />
        <ContainedListItem key="a">Auth</ContainedListItem>
      </ContainedList>
    );

    expect(
      container.querySelector('.cds-contained-list--action-search')
    ).not.toBeNull();
    expect(container.querySelector('.cds-contained-list__search')).toBeNull();
    expect(
      screen.getByRole('searchbox', { name: 'Filter services' })
    ).toBeInTheDocument();

    rerender(
      <ContainedList label="Services">
        <Search labelText="Child filter" />
        <ContainedListItem key="a">Auth</ContainedListItem>
      </ContainedList>
    );

    expect(
      container.querySelector('.cds-contained-list--action-search')
    ).toBeNull();
    expect(
      container.querySelector('.cds-contained-list__search')
    ).not.toBeNull();
    expect(
      screen.getByRole('searchbox', { name: 'Child filter' })
    ).toBeInTheDocument();
  });

  it('keeps leaving items present during the filter exit frame before removing them', async () => {
    const { rerender } = render(
      <ContainedList label="Regions">
        <ContainedListItem key="us">US East</ContainedListItem>
        <ContainedListItem key="eu">EU Central</ContainedListItem>
        <ContainedListItem key="jp">JP Tokyo</ContainedListItem>
      </ContainedList>
    );

    expect(screen.getAllByRole('listitem')).toHaveLength(3);

    rerender(
      <ContainedList label="Regions">
        <ContainedListItem key="eu">EU Central</ContainedListItem>
      </ContainedList>
    );

    // Immediately after rerender, useFilterPresence retains leaving items for their exit animation.
    expect(screen.getAllByRole('listitem')).toHaveLength(3);

    await waitFor(() => {
      expect(screen.getAllByRole('listitem')).toHaveLength(1);
    });
    expect(screen.getByText('EU Central')).toBeInTheDocument();
  });

  it('renders ContainedListSkeleton with default count 4 and custom count', () => {
    const first = render(<ContainedListSkeleton label="Loading items" />);
    expect(screen.getAllByRole('listitem')).toHaveLength(4);
    first.unmount();

    render(<ContainedListSkeleton label="Loading items" count={2} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
  });
});
