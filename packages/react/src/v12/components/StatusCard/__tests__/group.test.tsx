/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { StatusCard, StatusCardGroup } from '../index';

setReducedMotion(true);

describe('StatusCardGroup', () => {
  it('is a group named by its legend, with the cards inside', () => {
    render(
      <StatusCardGroup legend="Service health">
        <StatusCard title="Requests" metric={{ value: 12 }} />
        <StatusCard title="Queue depth" metric={{ value: 3 }} />
      </StatusCardGroup>
    );
    const group = screen.getByRole('group', { name: 'Service health' });
    expect(group.tagName).toBe('DIV');
    // Each card is still its own group, named by its title.
    expect(within(group).getByRole('group', { name: 'Requests' })).toBeTruthy();
    expect(
      within(group).getByRole('group', { name: 'Queue depth' })
    ).toBeTruthy();
  });

  it('takes an aria-label without a legend, and its own class', () => {
    const { container } = render(
      <StatusCardGroup aria-label="Storage" className="mine">
        <StatusCard title="Used" metric={{ value: 70 }} />
      </StatusCardGroup>
    );
    const group = screen.getByRole('group', { name: 'Storage' });
    expect(group.classList.contains('cds-status-card-group')).toBe(true);
    expect(group.classList.contains('mine')).toBe(true);
    expect(
      container.querySelector('.cds-status-card-group__legend')
    ).toBeNull();
  });
});
