/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// The header in the nav column on a rail: the logo alone shows, the home link
// is still reached by key, and the product's name is still its name.

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { SideNav, SideNavLink } from '@carbon-labs/react-side-nav';
import {
  AppShell,
  Header,
  type AppShellNavRenderProps,
  type AppShellProps,
} from '../index';

setReducedMotion(true);

const header = (
  <Header
    aria-label="Product"
    name="Carbon"
    product="Studio"
    logo={<svg aria-hidden="true" />}
  />
);
const Dot = () => <svg aria-hidden="true" />;
const nav = (shell: AppShellNavRenderProps) => (
  <SideNav
    aria-label="Main"
    collapsible={shell.collapsible}
    collapsed={shell.collapsed}
    onCollapsedChange={shell.onCollapsedChange}>
    <SideNavLink href="#home" renderIcon={Dot}>
      Home
    </SideNavLink>
  </SideNav>
);

function Shell(props: Partial<AppShellProps>) {
  return (
    <AppShell
      header={header}
      nav={nav}
      headerPlacement="nav"
      windowScroller={false}
      {...props}>
      <p>Page content</p>
    </AppShell>
  );
}

const column = () =>
  document.querySelector('.cds-app-shell__nav-col') as HTMLElement;
const home = () => screen.getByRole('link', { name: /Carbon\s*Studio/ });
const toggle = () =>
  document.querySelector('.cds-app-shell__fold') as HTMLElement;

describe('Header in the nav column, on a rail', () => {
  for (const foldToggle of ['header', 'foot'] as const) {
    it(`keeps the home link and its name in reach, folded and unfolded (toggle in the ${foldToggle})`, () => {
      render(<Shell sizeClass="medium" foldToggle={foldToggle} />);
      expect(column()).toHaveAttribute('data-nav-railed');
      expect(home().closest('[inert]')).toBeNull();

      fireEvent.click(toggle());
      expect(column()).not.toHaveAttribute('data-nav-railed');
      expect(home().closest('[inert]')).toBeNull();

      fireEvent.click(toggle());
      expect(column()).toHaveAttribute('data-nav-railed');
    });
  }

  // A shell loaded on a rail has its header under the toggle, not on its way there.
  it('lets the header travel only after the first paint', async () => {
    render(<Shell sizeClass="medium" />);
    const shell = document.querySelector('.cds-app-shell');
    expect(shell).not.toHaveAttribute('data-nav-settled');
    await waitFor(() => expect(shell).toHaveAttribute('data-nav-settled'));
  });

  // A line's first item never wraps: with no logo, the name, so a rail is
  // never left with an empty link.
  it('puts the name first with no logo', () => {
    render(
      <Shell
        sizeClass="medium"
        header={<Header aria-label="Product" name="Carbon" />}
      />
    );
    const link = screen.getByRole('link', { name: 'Carbon' });
    expect(link.querySelector('.cds-app-header__logo')).toBeNull();
    expect(link.firstElementChild).toHaveClass('cds-app-header__words');
  });

  // A rail's class, but nothing folds to a rail: the column is the nav at its width.
  it('is not railed where the nav hides instead of folding to a rail', () => {
    render(<Shell sizeClass="medium" foldTo="hide" />);
    expect(column()).not.toHaveAttribute('data-nav-railed');
    expect(home().closest('[inert]')).toBeNull();
  });
});
