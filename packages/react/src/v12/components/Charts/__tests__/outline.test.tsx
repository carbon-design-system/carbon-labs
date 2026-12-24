/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A chart card takes Card's `outline`: off by default.

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ChartCard } from '../index';

afterEach(() => cleanup());

const card = () => screen.getByRole('group', { name: 'Requests' });

describe('the card’s outline', () => {
  it('is off by default, and Card’s with `outline`, not an attribute of the element', () => {
    render(<ChartCard title="Requests" />);
    expect(card().classList.contains('cds-kit-card--outline')).toBe(false);
    cleanup();
    render(<ChartCard title="Requests" outline />);
    expect(card().classList.contains('cds-kit-card--outline')).toBe(true);
    expect(card().hasAttribute('outline')).toBe(false);
  });
});
