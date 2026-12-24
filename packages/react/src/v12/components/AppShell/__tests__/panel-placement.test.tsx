/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// Where the shell puts its side panel: a start panel after the nav's column,
// never over it (the column's end measured for the panel's CSS); the share
// sizes of the workspace's row, capped while it pushes; and the shell's
// gutter and corners only for a panel that is inset, so a flush one stays
// attached to the edge. jsdom has no layout: the column's box is given.

import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { SideNav, SideNavLink } from '@carbon-labs/react-side-nav';
import { SidePanel, type SidePanelProps } from '@carbon-labs/react-side-panel';
import { AppShell, Header } from '../index';

setReducedMotion(true);

const header = <Header aria-label="Product" name="Carbon" />;
const nav = (
  <SideNav aria-label="Main">
    <SideNavLink href="#home">Home</SideNavLink>
  </SideNav>
);
const shell = () => document.querySelector('.cds-app-shell') as HTMLElement;
const dialog = () => screen.getByRole('dialog', { name: 'Filters' });

function Shell({
  panel,
  withNav = true,
  frame = 'inset',
}: {
  panel: Partial<SidePanelProps>;
  withNav?: boolean;
  frame?: 'inset' | 'flush';
}) {
  return (
    <AppShell
      scope="container"
      sizeClass="large"
      frame={frame}
      header={header}
      nav={withNav ? nav : undefined}
      windowScroller={false}
      panel={<SidePanel open title="Filters" {...panel} />}>
      <p>Page content</p>
    </AppShell>
  );
}

const rect = Element.prototype.getBoundingClientRect;
afterEach(() => {
  Element.prototype.getBoundingClientRect = rect;
});

describe('the shell’s side panel', () => {
  describe('at the start, beside the nav', () => {
    it('stands after the nav’s column, not over it', () => {
      // The column 258px wide at the body's start.
      Element.prototype.getBoundingClientRect = function (this: Element) {
        const col = this.matches(
          '.cds-app-shell__nav-col, .cds-app-shell__nav'
        );
        const body = this.matches('.cds-app-shell__body');
        const right = col ? 258 : body ? 1440 : 0;
        return {
          x: 0,
          y: 0,
          left: 0,
          top: 0,
          right,
          bottom: 0,
          width: right,
          height: 0,
        } as DOMRect;
      };
      render(<Shell panel={{ placement: 'start' }} />);
      expect(dialog()).toHaveClass('cds-app-shell__panel--after-nav');
      expect(shell().style.getPropertyValue('--cds-app-shell-nav-end')).toBe(
        '258px'
      );
    });

    it('in an inset shell, keeps the workspace’s gutter whatever its frame', () => {
      render(<Shell panel={{ placement: 'start', frame: 'flush' }} />);
      expect(dialog()).toHaveClass('cds-app-shell__panel--after-nav');
      expect(dialog()).toHaveClass('cds-app-shell__panel--workspace');
    });

    it('at the end, or with no nav, stands at its own edge', () => {
      const { unmount } = render(<Shell panel={{ placement: 'end' }} />);
      expect(dialog()).not.toHaveClass('cds-app-shell__panel--after-nav');
      unmount();
      render(<Shell panel={{ placement: 'start' }} withNav={false} />);
      expect(dialog()).not.toHaveClass('cds-app-shell__panel--after-nav');
    });
  });

  describe('its frame', () => {
    it('inset (the inset shell’s default) takes the shell’s gutter and corners', () => {
      render(<Shell panel={{}} />);
      expect(dialog()).toHaveClass('cds-side-panel--inset');
      expect(dialog()).toHaveClass('cds-app-shell__panel--inset');
    });

    it('flush stays attached to the edge: no inset gutter or corners', () => {
      render(<Shell panel={{ frame: 'flush' }} />);
      expect(dialog()).toHaveClass('cds-side-panel--flush');
      expect(dialog()).not.toHaveClass('cds-app-shell__panel--inset');
    });

    it('on a flush shell, flush', () => {
      render(<Shell panel={{}} frame="flush" />);
      expect(dialog()).toHaveClass('cds-side-panel--flush');
      expect(dialog()).not.toHaveClass('cds-app-shell__panel--inset');
      expect(dialog()).not.toHaveClass('cds-app-shell__panel--workspace');
    });
  });

  it('its push clips the workspace, the window whose edge follows the panel', () => {
    render(<Shell panel={{}} />);
    expect(shell().querySelector('.cds-app-shell__workspace')).toHaveAttribute(
      'data-side-panel-window'
    );
  });

  it('pushing, it is marked for the cap that keeps the page usable', () => {
    render(<Shell panel={{ size: '2xl' }} />);
    expect(dialog()).toHaveClass('cds-app-shell__panel--push');
  });
});
