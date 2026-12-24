/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { SideNav, SideNavGroup, SideNavLink } from '../components/SideNav';

/** A rail needs an icon on every top-level row. */
const Icon = () => <svg aria-hidden="true" />;

setReducedMotion(true);

describe('SideNav rail: a group opens the nav (railGroups="expand", the default)', () => {
  it('unfolds the nav with the group open, and opens no menu', () => {
    const onCollapsedChange = vi.fn();
    const { container } = render(
      <SideNav
        aria-label="Main"
        defaultCollapsed
        onCollapsedChange={onCollapsedChange}>
        <SideNavLink href="#/home" renderIcon={Icon}>
          Home
        </SideNavLink>
        <SideNavGroup title="Reports" renderIcon={Icon}>
          <SideNavLink href="#/usage">Usage</SideNavLink>
        </SideNavGroup>
      </SideNav>
    );
    const header = screen.getByRole('button', { name: /Reports/ });
    expect(header.hasAttribute('aria-haspopup')).toBe(false);
    fireEvent.click(header, { detail: 1 });
    expect(onCollapsedChange).toHaveBeenCalledWith(false);
    expect(document.querySelector('[role="menu"]')).toBeNull();
    expect(
      container.querySelector('.sidenav__group')!.hasAttribute('data-open')
    ).toBe(true);
    expect(header.getAttribute('aria-expanded')).toBe('true');
  });

  it('floats a pinnable rail open', () => {
    const { container } = render(
      <SideNav aria-label="Main" pinnable defaultCollapsed>
        <SideNavLink href="#/home" renderIcon={Icon}>
          Home
        </SideNavLink>
        <SideNavGroup title="Reports" renderIcon={Icon}>
          <SideNavLink href="#/usage">Usage</SideNavLink>
        </SideNavGroup>
      </SideNav>
    );
    fireEvent.click(screen.getByRole('button', { name: /Reports/ }), {
      detail: 1,
    });
    const nav = container.querySelector('nav')!;
    expect(nav.hasAttribute('data-floating')).toBe(true);
    expect(
      container.querySelector('.sidenav__group')!.hasAttribute('data-open')
    ).toBe(true);
  });
});
