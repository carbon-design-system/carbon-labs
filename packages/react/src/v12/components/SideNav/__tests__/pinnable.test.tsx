/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NavOverlay } from '@carbon-labs/react-app-shell';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import {
  SideNav,
  SideNavButton,
  SideNavGroup,
  SideNavLink,
} from '../components/SideNav';

/** A rail needs an icon on every top-level row. */
const Icon = () => <svg aria-hidden="true" />;

setReducedMotion(true);

function pinnable(filter?: { onEscape: () => void }) {
  const { container, rerender } = render(nav(filter));
  const nav0 = container.querySelector<HTMLElement>('nav')!;
  const pin = () => screen.getByRole('button', { name: /navigation/ });
  const float = () => {
    fireEvent.pointerEnter(nav0, { pointerType: 'mouse' });
    act(() => {
      vi.runOnlyPendingTimers();
    });
  };
  return {
    nav: nav0,
    pin,
    float,
    setFilter: (f?: { onEscape: () => void }) => rerender(nav(f)),
  };
}

function nav(filter?: { onEscape: () => void }) {
  return (
    <SideNav
      aria-label="Main"
      pinnable
      defaultCollapsed
      filter={filter && { labelText: 'Search pages', ...filter }}
      mark={<a href="#home">Home</a>}
      actions={<button type="button">Search</button>}
      bottom={
        <>
          <SideNavButton renderIcon={Icon}>Help</SideNavButton>
          <SideNavButton
            renderIcon={Icon}
            aria-haspopup="menu"
            aria-expanded={false}>
            Profile
          </SideNavButton>
        </>
      }>
      <SideNavLink href="#a" current renderIcon={Icon}>
        Overview
      </SideNavLink>
      <SideNavLink href="#b" renderIcon={Icon}>
        Projects
      </SideNavLink>
    </SideNav>
  );
}

describe('SideNav pinnable', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is a rail with its mark, its bottom group and no toggle at its foot', () => {
    const { nav } = pinnable();
    expect(nav.hasAttribute('data-pinnable')).toBe(true);
    expect(nav.hasAttribute('data-floating')).toBe(false);
    expect(nav.querySelector('.sidenav__mark a')).not.toBeNull();
    expect(
      nav.querySelectorAll('.sidenav__bottom .sidenav__button')
    ).toHaveLength(2);
    expect(nav.querySelector('.sidenav__foot > .sidenav__toggle')).toBeNull();
    // The actions and the pin are out of reach in the rail.
    expect(nav.querySelector('.sidenav__actions')!.hasAttribute('inert')).toBe(
      true
    );
  });

  it('floats open after the pointer rests on it, and Escape folds it', () => {
    const { nav, float } = pinnable();
    float();
    expect(nav.hasAttribute('data-floating')).toBe(true);
    expect(nav.querySelector('.sidenav__actions')!.hasAttribute('inert')).toBe(
      false
    );
    const row = screen.getByRole('link', { name: 'Projects' });
    fireEvent.keyDown(row, { key: 'Escape' });
    expect(nav.hasAttribute('data-floating')).toBe(false);
  });

  it('pins open and folds back from the pointer', () => {
    const { nav, pin, float } = pinnable();
    float();
    expect(pin().getAttribute('aria-label')).toBe('Pin navigation');
    fireEvent.click(pin(), { detail: 1 });
    expect(nav.hasAttribute('data-floating')).toBe(false);
    expect(pin().getAttribute('aria-expanded')).toBe('true');
    expect(pin().getAttribute('aria-label')).toBe('Collapse navigation');
    fireEvent.click(pin(), { detail: 1 });
    expect(pin().getAttribute('aria-expanded')).toBe('false');
    expect(nav.hasAttribute('data-floating')).toBe(false);
  });

  it('unpinned from a key, floats on with focus kept on the pin', () => {
    const { nav, pin, float } = pinnable();
    float();
    fireEvent.click(pin(), { detail: 0 });
    expect(pin().getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(pin(), { detail: 0 });
    expect(pin().getAttribute('aria-expanded')).toBe('false');
    expect(nav.hasAttribute('data-floating')).toBe(true);
  });

  it('unpinned from the pointer, focus on the pin goes to the current row', () => {
    const { pin, float } = pinnable();
    float();
    fireEvent.click(pin(), { detail: 1 });
    pin().focus();
    fireEvent.click(pin(), { detail: 1 });
    expect(document.activeElement).toBe(
      screen.getByRole('link', { name: 'Overview' })
    );
  });

  it("Escape in the filter is the filter's: the panel stays open", () => {
    const onEscape = vi.fn();
    const { nav, float } = pinnable({ onEscape });
    float();
    const field = screen.getByRole('searchbox', { name: 'Search pages' });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(onEscape).toHaveBeenCalledTimes(1);
    expect(nav.hasAttribute('data-floating')).toBe(true);
  });

  it('the filter coming and going keeps every row (focus on one stays)', () => {
    const { setFilter } = pinnable();
    const row = screen.getByRole('link', { name: 'Projects' });
    setFilter({ onEscape: () => {} });
    expect(screen.getByRole('link', { name: 'Projects' })).toBe(row);
    setFilter(undefined);
    expect(screen.getByRole('link', { name: 'Projects' })).toBe(row);
  });

  it('a bottom row with a popup shows a chevron and never takes the selector', () => {
    const { nav } = pinnable();
    const profile = screen.getByRole('button', { name: 'Profile' });
    expect(profile.querySelector('.sidenav__chevron')).not.toBeNull();
    expect(profile.hasAttribute('data-selected')).toBe(false);
    expect(nav.querySelector('[aria-current="page"]')).not.toBeNull();
  });

  // A touch has no pointer to leave with, and a tapped row holds no focus.
  it('folds the floating panel on a press outside it', () => {
    const { nav } = pinnable();
    const outside = document.body.appendChild(document.createElement('p'));
    fireEvent.pointerEnter(nav, { pointerType: 'mouse' });
    act(() => {
      vi.runOnlyPendingTimers();
    });
    expect(nav.hasAttribute('data-floating')).toBe(true);
    fireEvent.pointerDown(nav.querySelector('.sidenav__head')!);
    expect(nav.hasAttribute('data-floating')).toBe(true);
    fireEvent.pointerDown(outside);
    expect(nav.hasAttribute('data-floating')).toBe(false);
    outside.remove();
  });

  // A touch leaves as it lifts, so the leave says nothing about where it went.
  it('stays open for taps in it, and folds behind a followed link', () => {
    const { nav } = pinnable();
    const tap = (el: Element) => {
      fireEvent.pointerEnter(nav, { pointerType: 'touch' });
      fireEvent.pointerDown(el, { pointerType: 'touch' });
      fireEvent.pointerLeave(nav, { pointerType: 'touch' });
      fireEvent.click(el, { detail: 1 });
      act(() => {
        vi.runOnlyPendingTimers();
      });
    };
    fireEvent.pointerEnter(nav, { pointerType: 'mouse' });
    act(() => {
      vi.runOnlyPendingTimers();
    });
    const help = screen.getByRole('button', { name: 'Help' });
    tap(help);
    expect(nav.hasAttribute('data-floating')).toBe(true);
    // Blank space in it takes the focus from what was tapped, to nowhere.
    fireEvent.focus(help);
    fireEvent.blur(help);
    act(() => {
      vi.runOnlyPendingTimers();
    });
    expect(nav.hasAttribute('data-floating')).toBe(true);
    tap(screen.getByRole('link', { name: 'Projects' }));
    expect(nav.hasAttribute('data-floating')).toBe(false);
  });
});

// Folding takes focus off a control the rail hides, to where the page is.
describe('SideNav pinnable, folding with focus on the pin', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const foldFromPin = (rows: ReactNode, bottom?: ReactNode) => {
    const { container } = render(
      <SideNav aria-label="Main" pinnable bottom={bottom}>
        {rows}
      </SideNav>
    );
    const pin = container.querySelector<HTMLButtonElement>('.sidenav__pin')!;
    pin.focus();
    fireEvent.click(pin, { detail: 1 });
    expect(pin.getAttribute('aria-expanded')).toBe('false');
  };
  const first = (
    <SideNavLink href="#a" renderIcon={Icon}>
      Overview
    </SideNavLink>
  );

  it("goes to the current page's row, not the first", () => {
    foldFromPin(
      <>
        {first}
        <SideNavLink href="#b" current renderIcon={Icon}>
          Projects
        </SideNavLink>
      </>
    );
    expect(document.activeElement).toBe(
      screen.getByRole('link', { name: 'Projects' })
    );
  });

  it("goes to the header of a group at the foot that holds the current page's row", () => {
    foldFromPin(
      first,
      <SideNavGroup title="Account" renderIcon={Icon} defaultOpen>
        <SideNavLink href="#d" current>
          Billing
        </SideNavLink>
      </SideNavGroup>
    );
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Account' })
    );
  });

  it.each([
    ['open', true],
    ['shut', false],
  ])(
    "goes to the header of the %s group the current page's row is in",
    (_, defaultOpen) => {
      foldFromPin(
        <>
          {first}
          <SideNavGroup
            title="Reports"
            renderIcon={Icon}
            defaultOpen={defaultOpen}>
            <SideNavLink href="#c" current>
              Monthly
            </SideNavLink>
          </SideNavGroup>
        </>
      );
      expect(document.activeElement).toBe(
        screen.getByRole('button', { name: 'Reports' })
      );
    }
  );
});

// In the rail the head's actions and pin are out of reach until it floats, and
// it floats as focus lands: without a mark ahead of them, on the first row.
describe('SideNav pinnable, tabbed into from before it', () => {
  const mount = (mark?: ReactNode, disabled = false) => {
    render(
      <>
        <button type="button">Before</button>
        <SideNav
          aria-label="Main"
          pinnable
          defaultCollapsed
          mark={mark}
          actions={<button type="button">Search</button>}>
          <SideNavLink href="#a" renderIcon={Icon} disabled={disabled}>
            Overview
          </SideNavLink>
          <SideNavLink href="#b" renderIcon={Icon}>
            Projects
          </SideNavLink>
          <SideNavLink href="#c" renderIcon={Icon}>
            Reports
          </SideNavLink>
        </SideNav>
      </>
    );
  };
  const tabIn = (mark?: ReactNode, disabled?: boolean) => {
    mount(mark, disabled);
    act(() => screen.getByRole('button', { name: 'Before' }).focus());
  };
  const focus = (role: 'link' | 'button', name: string) =>
    act(() => screen.getByRole(role, { name }).focus());
  /** The key goes down where focus is, then focus moves, in one task. */
  const tab = (role: 'link' | 'button', name: string, shiftKey = false) => {
    fireEvent.keyDown(document.activeElement!, { key: 'Tab', shiftKey });
    focus(role, name);
  };
  const focused = (role: 'link' | 'button', name: string) =>
    expect(document.activeElement).toBe(screen.getByRole(role, { name }));

  it("goes on to the head's first control from the first row", () => {
    tabIn();
    tab('link', 'Overview');
    focused('button', 'Search');
  });

  it('goes on to it past a disabled first row', () => {
    tabIn(undefined, true);
    tab('link', 'Projects');
    focused('button', 'Search');
  });

  // No key, and nothing named as where focus came from: a script, a window
  // coming back.
  it('leaves focus a script puts on the first row', () => {
    mount();
    focus('link', 'Overview');
    focused('link', 'Overview');
  });

  it('leaves focus on the first row as its window comes back', () => {
    tabIn();
    tab('link', 'Overview');
    const row = screen.getByRole('link', { name: 'Overview' });
    act(() => row.focus());
    fireEvent.keyDown(row, { key: 'Escape' });
    // The window goes and comes back: the row blurs and takes focus again.
    act(() => row.blur());
    act(() => row.focus());
    focused('link', 'Overview');
  });

  it('leaves Shift+Tab where it lands', () => {
    tabIn();
    tab('link', 'Overview', true);
    focused('link', 'Overview');
  });

  it('stays on a mark that takes focus', () => {
    tabIn(<a href="#home">Home</a>);
    tab('link', 'Home');
    expect(document.activeElement).toBe(
      screen.getByRole('link', { name: 'Home' })
    );
  });

  it('leaves focus put on a row further in', () => {
    tabIn();
    tab('link', 'Projects');
    focused('link', 'Projects');
  });
});

// A shell's compact overlay nav is given `pinnable` and `collapsible` false.
describe('SideNav in the overlay nav', () => {
  const overlay = (props: { mark?: ReactNode; actions?: ReactNode }) => {
    render(
      <NavOverlay open onRequestClose={() => {}}>
        <SideNav
          aria-label="Main"
          pinnable={false}
          collapsible={false}
          {...props}>
          <SideNavLink href="#a" renderIcon={Icon}>
            Overview
          </SideNavLink>
        </SideNav>
      </NavOverlay>
    );
    return document.querySelector('nav')!;
  };

  it('shows its mark and actions in its head, without the pin', () => {
    const nav = overlay({
      mark: <a href="#home">Home</a>,
      actions: <button type="button">Search</button>,
    });
    expect(nav.querySelector('.sidenav__head .sidenav__mark a')).not.toBeNull();
    const actions = nav.querySelector('.sidenav__actions')!;
    expect(actions.textContent).toBe('Search');
    expect(actions.hasAttribute('inert')).toBe(false);
    expect(nav.querySelector('.sidenav__pin')).toBeNull();
  });

  it.each([
    ['neither', {}],
    ['both false', { mark: false, actions: false }],
  ])('draws no head with %s', (_, props) => {
    expect(overlay(props).querySelector('.sidenav__head')).toBeNull();
  });
});
