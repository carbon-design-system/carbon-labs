/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { Link } from '../index';

setReducedMotion(true);

afterEach(() => {
  setReducedMotion(true);
});

const DummyIcon = ({
  size,
  'aria-hidden': ariaHidden,
}: {
  size?: number;
  'aria-hidden'?: boolean | 'true' | 'false';
}) => (
  <svg
    data-testid="link-icon"
    width={size}
    height={size}
    aria-hidden={ariaHidden}
  />
);

describe('Link', () => {
  it('renders an anchor with role, accessible name, href, ref, className, rest props, and rel only when target is _blank', () => {
    const ref = createRef<HTMLAnchorElement>();
    const { rerender } = render(
      <Link
        ref={ref}
        href="https://example.com"
        className="custom-link"
        data-testid="plain-link"
        size="lg"
        visited>
        Documentation
      </Link>
    );

    const link = screen.getByRole('link', { name: 'Documentation' });
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', 'https://example.com');
    expect(link).not.toHaveAttribute('rel');
    expect(link).toHaveAttribute('data-testid', 'plain-link');
    expect(link).toHaveClass(
      'cds-link',
      'cds-link--lg',
      'cds-link--visited',
      'custom-link'
    );
    expect(ref.current).toBe(link);

    rerender(
      <Link ref={ref} href="https://example.com" target="_blank">
        Documentation
      </Link>
    );
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener');
  });

  it('renders an aria-hidden renderIcon on standalone links and omits it on inline links', () => {
    const { rerender } = render(
      <Link href="#details" renderIcon={DummyIcon}>
        View details
      </Link>
    );

    const standalone = screen.getByRole('link', { name: 'View details' });
    expect(standalone).toHaveClass('cds-link--icon');
    expect(standalone).toHaveAttribute('data-motion-icon-frame');
    const icon = screen.getByTestId('link-icon');
    expect(icon).toBeInTheDocument();
    expect(icon).toHaveAttribute('aria-hidden', 'true');

    rerender(
      <Link href="#details" inline renderIcon={DummyIcon}>
        View details
      </Link>
    );

    const inline = screen.getByRole('link', { name: 'View details' });
    expect(inline).toHaveClass('cds-link--inline');
    expect(inline).not.toHaveClass('cds-link--icon');
    expect(inline).not.toHaveAttribute('data-motion-icon-frame');
    expect(screen.queryByTestId('link-icon')).not.toBeInTheDocument();
  });

  it('invokes onClick on click and receives keyboard focus when enabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn((e: React.MouseEvent<HTMLAnchorElement>) =>
      e.preventDefault()
    );
    render(
      <Link href="#section" onClick={onClick}>
        Jump to section
      </Link>
    );

    const link = screen.getByRole('link', { name: 'Jump to section' });
    await user.tab();
    expect(link).toHaveFocus();
    await user.click(link);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('drops href, sets role="link" and aria-disabled, prevents default and stops propagation when disabled', () => {
    const onClick = vi.fn();
    const parentClick = vi.fn();
    render(
      <div onClick={parentClick}>
        <Link href="https://example.com" disabled onClick={onClick}>
          Unavailable link
        </Link>
      </div>
    );

    const link = screen.getByRole('link', { name: 'Unavailable link' });
    expect(link).not.toHaveAttribute('href');
    expect(link).toHaveAttribute('aria-disabled', 'true');
    expect(link).toHaveClass('cds-link--disabled');

    const event = new MouseEvent('click', { bubbles: true, cancelable: true });
    fireEvent(link, event);
    expect(event.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
    expect(parentClick).not.toHaveBeenCalled();
  });

  it('renders a custom root element via `as`', () => {
    const { container } = render(
      <Link as="span" href="#ignored">
        Custom element
      </Link>
    );

    const el = container.querySelector('.cds-link')!;
    expect(el.tagName).toBe('SPAN');
    expect(el.textContent).toBe('Custom element');
  });
});
