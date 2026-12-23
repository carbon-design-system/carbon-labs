/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

/** @jsxRuntime automatic */

// `actions` come after what the bar says, held with it while it folds away;
// `inset="flush"` is a class on the dock.

import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { ContextualBar, type ContextualBarProps } from '../index';

setReducedMotion(true);

// No canvas in jsdom: what measures text with one gets none.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

// jsdom has no DOMMatrix: every transform here is at rest.
(globalThis as Record<string, unknown>).DOMMatrixReadOnly ??= class {
  m41 = 0;
  m42 = 0;
};

afterEach(cleanup);

const bar = (props: Partial<ContextualBarProps> = {}) => (
  <ContextualBar label="Selection" open {...props}>
    <span>2 selected</span>
  </ContextualBar>
);

const dock = () =>
  screen.getByRole('region', { name: 'Selection' }).parentElement!;
const row = () => dock().querySelector('.cds-contextual-bar__row')!;
const slot = () => dock().querySelector('.cds-contextual-bar__actions');

describe('the bar’s actions', () => {
  it('adds nothing without them', () => {
    render(bar());
    expect(slot()).toBeNull();
    expect(row().children).toHaveLength(1);
    expect(dock().className).toBe(
      'cds-contextual-bar cds-contextual-bar--inline'
    );
  });

  it('are a box of their own at the row’s end', () => {
    render(bar({ actions: <button type="button">Delete</button> }));
    expect(row().lastElementChild).toBe(slot());
    expect(row().firstElementChild?.textContent).toBe('2 selected');
    expect(slot()?.textContent).toBe('Delete');
  });

  it('mark the row, for the spacer that puts them at its end', () => {
    const { rerender } = render(bar({ actions: 'Delete' }));
    expect(row().hasAttribute('data-actions')).toBe(true);
    rerender(bar());
    expect(row().hasAttribute('data-actions')).toBe(false);
  });

  it('follow their prop while the bar is open', () => {
    const { rerender } = render(bar({ actions: 'Delete' }));
    rerender(bar({ actions: 'Move' }));
    expect(slot()?.textContent).toBe('Move');
    rerender(bar());
    expect(slot()).toBeNull();
  });
});

describe('the bar’s inset', () => {
  it('is the default with no class, and a class when flush', () => {
    const { rerender } = render(bar({ inset: 'default' }));
    expect(dock().classList.contains('cds-contextual-bar--flush')).toBe(false);
    rerender(bar({ inset: 'flush', className: 'mine' }));
    expect(dock().className).toBe(
      'cds-contextual-bar cds-contextual-bar--inline cds-contextual-bar--flush mine'
    );
  });
});
