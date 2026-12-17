/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { createRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { CopyButton } from '../index';

// Polyfill DOMMatrixReadOnly in jsdom so RollText's full-motion copy path can run.
if (typeof globalThis.DOMMatrixReadOnly === 'undefined') {
  class DOMMatrixReadOnlyShim {
    e = 0;
    f = 0;
    constructor(_init?: string) {}
  }
  (globalThis as unknown as Record<string, unknown>).DOMMatrixReadOnly =
    DOMMatrixReadOnlyShim;
}

setReducedMotion(true);

beforeEach(() => {
  setReducedMotion(true);
});

afterEach(() => {
  vi.useRealTimers();
  setReducedMotion(true);
});

describe('CopyButton', () => {
  it('renders a button with default accessible name, live region, className, forwarded ref, and size-matched icon', () => {
    const ref = createRef<HTMLButtonElement>();
    const { rerender } = render(
      <CopyButton ref={ref} className="extra-copy" size="md" />
    );

    const btn = screen.getByRole('button', { name: 'Copy to clipboard' });
    expect(ref.current).toBe(btn);
    expect(btn).toHaveClass('cds-copy-btn', 'extra-copy');
    expect(btn.querySelector('svg')).toHaveAttribute('width', '16');

    const status = screen.getByRole('status');
    expect(status).toHaveAttribute('aria-live', 'polite');
    expect(status).toHaveTextContent('');

    rerender(<CopyButton ref={ref} size="lg" />);
    expect(btn.querySelector('svg')).toHaveAttribute('width', '20');
  });

  it('announces copied feedback, restarts feedbackTimeout on a second copy, re-announces the same text, and clears timers on unmount', () => {
    vi.useFakeTimers();
    const onClick = vi.fn();
    const { unmount } = render(
      <CopyButton
        iconDescription="Copy token"
        feedback="Token copied"
        feedbackTimeout={1500}
        onClick={onClick}
      />
    );

    const btn = screen.getByRole('button', { name: 'Copy token' });
    const status = screen.getByRole('status');

    act(() => {
      fireEvent.click(btn);
    });
    expect(onClick).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(status).toHaveTextContent('Token copied');
    expect(btn).toHaveAccessibleName('Token copied');

    // Second copy at 1000ms clears announcement synchronously, re-announces on next tick,
    // and restarts the 1500ms timeout (so at +1000ms it is still copied).
    act(() => {
      vi.advanceTimersByTime(1000);
      fireEvent.click(btn);
    });
    expect(status).toHaveTextContent('');
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(status).toHaveTextContent('Token copied');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(btn).toHaveAccessibleName('Token copied');

    act(() => {
      vi.advanceTimersByTime(500);
    });
    expect(status).toHaveTextContent('');
    expect(btn).toHaveAccessibleName('Copy token');

    // Unmount with pending timers clears them cleanly.
    const clearSpy = vi.spyOn(window, 'clearTimeout');
    act(() => {
      fireEvent.click(btn);
    });
    unmount();
    expect(clearSpy).toHaveBeenCalled();
    clearSpy.mockRestore();
  });

  it('waits for a leaving tooltip before resetting copied text when pointer leaves just before timeout', () => {
    vi.useFakeTimers();
    let now = 1000;
    const perfSpy = vi
      .spyOn(globalThis.performance, 'now')
      .mockImplementation(() => now);
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    render(
      <CopyButton
        iconDescription="Copy key"
        feedback="Copied"
        feedbackTimeout={1000}
        onFocus={onFocus}
        onBlur={onBlur}
      />
    );

    const btn = screen.getByRole('button', { name: 'Copy key' });
    act(() => {
      fireEvent.focus(btn);
    });
    expect(onFocus).toHaveBeenCalledTimes(1);

    act(() => {
      fireEvent.click(btn);
    });
    act(() => {
      now += 950;
      vi.advanceTimersByTime(950);
      // Blur 50ms before timeout: leaving tooltip needs LEAVING_MS from now.
      fireEvent.blur(btn);
    });
    expect(onBlur).toHaveBeenCalledTimes(1);

    // At 1000ms, the tooltip is still leaving so the label has not flipped back yet.
    act(() => {
      now += 50;
      vi.advanceTimersByTime(50);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Copied');

    // After LEAVING_MS (slow-01 = 400ms) elapses, the label and status revert.
    act(() => {
      now += 400;
      vi.advanceTimersByTime(400);
    });
    expect(screen.getByRole('status').textContent).toBe('');
    expect(btn).toHaveAccessibleName('Copy key');
    perfSpy.mockRestore();
  });

  it('activates via keyboard (Enter and Space) and blocks clicks when disabled', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(<CopyButton onClick={onClick} />);

    const btn = screen.getByRole('button', { name: 'Copy to clipboard' });
    await user.tab();
    expect(btn).toHaveFocus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);

    onClick.mockClear();
    rerender(<CopyButton disabled onClick={onClick} />);
    expect(btn).toBeDisabled();
    await user.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders plain text under reduced motion and uses RollText during full-motion copy', () => {
    vi.useFakeTimers();
    setReducedMotion(true);
    const { rerender } = render(
      <CopyButton iconDescription="Copy snippet" feedback="Copied!" />
    );

    expect(document.body.querySelector('.cds-roll')).toBeNull();

    act(() => {
      setReducedMotion(false);
    });
    rerender(<CopyButton iconDescription="Copy snippet" feedback="Copied!" />);
    expect(document.body.querySelector('.cds-roll')).not.toBeNull();

    const btn = screen.getByRole('button', { name: 'Copy snippet' });
    act(() => {
      fireEvent.click(btn);
      vi.advanceTimersByTime(0);
    });
    expect(screen.getByRole('status')).toHaveTextContent('Copied!');
  });
});
