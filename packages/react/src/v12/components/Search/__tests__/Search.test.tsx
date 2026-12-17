/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import '../../../vitest.dom';
import React from 'react';
import { fireEvent, render } from '@testing-library/react';
import { Search } from '../components/Search';

/** Hovers the field as a pointer would; returns it. */
function hover(frame: 'ghost' | 'inset', props = {}) {
  const { container } = render(
    <Search labelText="Search" frame={frame} {...props} />
  );
  const field = container.querySelector<HTMLElement>('.cds-search__field')!;
  fireEvent.pointerOver(field, { clientX: 10, clientY: 10, pointerId: 1 });
  fireEvent.pointerMove(field, { clientX: 12, clientY: 10, pointerId: 1 });
  return field;
}

/** What the rollover writes on a control it hovers: where the glow is. */
const glowed = (el: HTMLElement) =>
  el.style.getPropertyValue('--cds-motion-rollover-x') !== '';

describe('Search frame="ghost"', () => {
  it('hovers by the rollover, as the side nav’s ghost filter does', () => {
    const field = hover('ghost');
    expect(field.closest('.cds-search')).toHaveClass('cds-text-input--ghost');
    expect(glowed(field)).toBe(true);
  });

  it('leaves an inset field to the outline’s ladder', () => {
    expect(glowed(hover('inset'))).toBe(false);
  });

  it('has no hover when disabled', () => {
    expect(glowed(hover('ghost', { disabled: true }))).toBe(false);
  });
});
