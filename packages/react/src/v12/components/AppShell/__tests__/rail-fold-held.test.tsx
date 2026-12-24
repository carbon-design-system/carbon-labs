/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// A shell whose fold the caller holds (`navCollapsed`): where the nav can't
// unfold, a rail group's header opens the group's flyout.

import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import {
  SideNav,
  SideNavGroup,
  SideNavLink,
} from '@carbon-labs/react-side-nav';
import {
  AppShell,
  type AppShellNavRenderProps,
  type AppShellProps,
} from '../index';

// The built SideNav takes the shell's contexts from the installed package, not
// from the source under test: one module for both. (By path: from this folder
// the package's own name is a different module.)
vi.mock(
  '../../../../../../../node_modules/@carbon-labs/react-app-shell/es/index.js',
  () => import('../index')
);

setReducedMotion(true);

const Dot = () => <svg aria-hidden="true" />;
const nav = (shell: AppShellNavRenderProps) => (
  <SideNav
    aria-label="Main"
    collapsible={shell.collapsible}
    collapsed={shell.collapsed}
    onCollapsedChange={shell.onCollapsedChange}>
    <SideNavGroup title="Reports" renderIcon={Dot}>
      <SideNavLink href="#usage">Usage</SideNavLink>
    </SideNavGroup>
  </SideNav>
);

const shell = ({
  children = <p>Page content</p>,
  ...props
}: Partial<AppShellProps>) =>
  render(
    <AppShell
      nav={nav}
      sizeClass="large"
      navCollapsed
      windowScroller={false}
      {...props}>
      {children}
    </AppShell>
  );

const header = () => screen.getByRole('button', { name: /Reports/ });

describe('a rail the caller holds folded', () => {
  it('has flyout headers with no `onNavCollapsedChange`', async () => {
    shell({});
    expect(header()).toHaveAttribute('aria-haspopup', 'menu');
    fireEvent.click(header(), { detail: 1 });
    expect(await screen.findByRole('menu')).toBeInTheDocument();
  });

  it('opens the flyout when the caller keeps it folded', async () => {
    const onNavCollapsedChange = vi.fn();
    shell({ onNavCollapsedChange });
    expect(header()).not.toHaveAttribute('aria-haspopup');
    fireEvent.click(header(), { detail: 1 });
    expect(onNavCollapsedChange).toHaveBeenCalledWith(false);
    expect(await screen.findByRole('menu')).toBeInTheDocument();
  });

  it('leaves a nav outside the shell’s column its own fold', () => {
    shell({
      children: (
        <SideNav aria-label="Sections" collapsed onCollapsedChange={() => {}}>
          <SideNavGroup title="Settings" renderIcon={Dot}>
            <SideNavLink href="#team">Team</SideNavLink>
          </SideNavGroup>
        </SideNav>
      ),
    });
    expect(
      screen.getByRole('button', { name: /Settings/ })
    ).not.toHaveAttribute('aria-haspopup');
  });
});
