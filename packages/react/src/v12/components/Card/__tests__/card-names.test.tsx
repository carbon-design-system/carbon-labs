/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { Card } from '../index';

setReducedMotion(true);

afterEach(() => vi.restoreAllMocks());

const action = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('.cds-kit-card__action')!;

describe('a clickable Card’s action is named', () => {
  it('by its title', () => {
    render(<Card title="Usage" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Usage' })).toBeTruthy();
  });

  it('by its label, with no title', () => {
    render(<Card label="Billing" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Billing' })).toBeTruthy();
  });

  it('by its aria-label, over the title', () => {
    render(<Card aria-label="Open usage" title="Usage" onClick={() => {}} />);
    expect(screen.getByRole('button', { name: 'Open usage' })).toBeTruthy();
  });

  it('by its aria-labelledby, on the action, not the card', () => {
    const { container } = render(
      <>
        <h2 id="outside">Usage report</h2>
        <Card aria-labelledby="outside" title="Usage" onClick={() => {}} />
      </>
    );
    expect(screen.getByRole('button', { name: 'Usage report' })).toBeTruthy();
    expect(
      container.querySelector('.cds-kit-card')!.hasAttribute('aria-labelledby')
    ).toBe(false);
  });

  it('by its description when it has nothing else, with a warning', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(
      <Card description="Monthly totals" onClick={() => {}} />
    );
    const button = action(container);
    expect(screen.getByRole('button', { name: 'Monthly totals' })).toBe(button);
    // Named by it, so not described by it again.
    expect(button.hasAttribute('aria-describedby')).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('a clickable card is named by its title')
    );
  });

  it('warns in development when it has no name at all', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Card onClick={() => {}} />);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('does not warn when it is named', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<Card title="Usage" onClick={() => {}} />);
    render(<Card aria-label="Usage" onClick={() => {}} />);
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('a Card that isn’t clickable', () => {
  it('given a name, is a group with it', () => {
    const { container } = render(
      <Card title="Usage" aria-label="Usage card" />
    );
    const card = container.querySelector('.cds-kit-card')!;
    expect(card).toHaveAttribute('role', 'group');
    expect(screen.getByRole('group', { name: 'Usage card' })).toBe(card);
  });

  it('without one, has no role and no aria-* on the surface', () => {
    const { container } = render(<Card title="Usage" description="Totals" />);
    const card = container.querySelector('.cds-kit-card')!;
    expect(card.hasAttribute('role')).toBe(false);
    expect(
      [...card.attributes].filter((a) => a.name.startsWith('aria-'))
    ).toEqual([]);
  });

  it('keeps a role it is given', () => {
    const { container } = render(
      <Card role="region" aria-label="Usage card" title="Usage" />
    );
    expect(container.querySelector('.cds-kit-card')).toHaveAttribute(
      'role',
      'region'
    );
  });
});
