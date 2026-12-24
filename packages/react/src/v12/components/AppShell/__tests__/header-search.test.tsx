/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// The header's search stays in the bar as the other actions move into the nav
// overlay. jsdom has no layout: each action is 48px wide, the name 100px.

import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Header } from '../index';

let barWidth = 0;

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const width = this.classList.contains('cds-app-header__home') ? 100 : 48;
      return { left: 0, right: width, width } as DOMRect;
    }
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(
    () => barWidth
  );
});
afterEach(() => vi.restoreAllMocks());

describe('Header search', () => {
  it.each([
    ['room for two buttons', 196, ['Search', 'Profile'], ['Help']],
    ['room for one', 148, ['Search'], ['Help', 'Profile']],
  ])('stays in the bar with %s', (_, width, inBar, moved) => {
    barWidth = width;
    const overlay = document.body.appendChild(document.createElement('div'));
    render(
      <Header
        aria-label="Product"
        name="Carbon"
        actionsOverflow
        actionsOverflowTarget={overlay}
        search={<button type="button">Search</button>}
        actions={
          <>
            <button type="button">Help</button>
            <button type="button">Profile</button>
          </>
        }
      />
    );
    const bar = screen.getByRole('banner');
    const names = (root: Element) =>
      [...root.querySelectorAll('button')].map((b) => b.textContent);
    expect(names(bar)).toEqual(inBar);
    expect(names(overlay)).toEqual(moved);
    overlay.remove();
  });
});
