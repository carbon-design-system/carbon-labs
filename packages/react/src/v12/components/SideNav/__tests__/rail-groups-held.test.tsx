/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { SideNav, SideNavGroup, SideNavLink } from '../components/SideNav';

/** A rail needs an icon on every top-level row. */
const Icon = () => <svg aria-hidden="true" />;

setReducedMotion(true);

const group = (
  <SideNavGroup title="Reports" renderIcon={Icon}>
    <SideNavLink href="#/usage">Usage</SideNavLink>
  </SideNavGroup>
);
const header = () => screen.getByRole('button', { name: /Reports/ });
const frames = () => new Promise((r) => setTimeout(r, 120));

describe('SideNav rail that can’t unfold: a group opens its flyout', () => {
  it('is a flyout header with `collapsed` and nobody to answer', async () => {
    render(
      <SideNav aria-label="Main" collapsed>
        {group}
      </SideNav>
    );
    expect(header().getAttribute('aria-haspopup')).toBe('menu');
    fireEvent.click(header(), { detail: 1 });
    expect(await screen.findByRole('menu')).not.toBeNull();
    expect(screen.getByRole('menuitem', { name: 'Usage' })).not.toBeNull();
  });

  it('opens it from ArrowRight too', async () => {
    render(
      <SideNav aria-label="Main" collapsed>
        {group}
      </SideNav>
    );
    fireEvent.keyDown(header(), { key: 'ArrowRight' });
    expect(await screen.findByRole('menu')).not.toBeNull();
  });

  it('falls back to the flyout when the parent leaves it folded', async () => {
    const onCollapsedChange = vi.fn();
    render(
      <SideNav
        aria-label="Main"
        collapsed
        onCollapsedChange={onCollapsedChange}>
        {group}
      </SideNav>
    );
    fireEvent.click(header(), { detail: 1 });
    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(await screen.findByRole('menu')).not.toBeNull();
    expect(header().getAttribute('aria-haspopup')).toBe('menu');
  });

  describe('and the parent unfolds it after all, late', () => {
    const nav = (collapsed: boolean) => (
      <>
        <SideNav
          aria-label="Main"
          collapsed={collapsed}
          onCollapsedChange={() => {}}>
          {group}
        </SideNav>
        <button type="button">Elsewhere</button>
      </>
    );
    const open = async (detail: number) => {
      const view = render(nav(true));
      fireEvent.click(header(), { detail });
      const menu = await screen.findByRole('menu');
      await waitFor(() =>
        expect(menu.contains(document.activeElement)).toBe(true)
      );
      return () => view.rerender(nav(false));
    };

    it.each([
      ['a key', 0],
      ['the pointer', 1],
    ])(
      'hands the flyout’s focus to the group’s header, opened by %s',
      async (_, detail) => {
        const unfold = await open(detail);
        unfold();
        await frames();
        expect(document.activeElement).toBe(header());
        expect(screen.queryByRole('menu')).toBeNull();
      }
    );

    it('leaves focus where the person has since put it', async () => {
      const unfold = await open(0);
      const elsewhere = screen.getByRole('button', { name: 'Elsewhere' });
      act(() => elsewhere.focus());
      unfold();
      await frames();
      expect(document.activeElement).toBe(elsewhere);
    });
  });

  it('opens no flyout when the parent unfolds it', async () => {
    function Answers() {
      const [collapsed, setCollapsed] = useState(true);
      return (
        <SideNav
          aria-label="Main"
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}>
          {group}
        </SideNav>
      );
    }
    render(<Answers />);
    fireEvent.click(header(), { detail: 1 });
    await frames();
    expect(screen.queryByRole('menu')).toBeNull();
    expect(header().hasAttribute('aria-haspopup')).toBe(false);
    expect(header().getAttribute('aria-expanded')).toBe('true');
  });

  it('still floats a pinnable rail, whatever `collapsed` says', () => {
    const { container } = render(
      <SideNav aria-label="Main" pinnable collapsed>
        {group}
      </SideNav>
    );
    expect(header().hasAttribute('aria-haspopup')).toBe(false);
    fireEvent.click(header(), { detail: 1 });
    expect(container.querySelector('nav')!.hasAttribute('data-floating')).toBe(
      true
    );
  });
});
