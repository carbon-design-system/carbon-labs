/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { CodeSnippet } from '../index';

setReducedMotion(true);

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  setReducedMotion(true);
});

describe('CodeSnippet', () => {
  it('names the snippet by default: the code textbox "code-snippet", the inline copy button "Copy to clipboard"', () => {
    const { unmount } = render(<CodeSnippet type="single">npm i</CodeSnippet>);
    expect(screen.getByRole('textbox', { name: 'code-snippet' })).toBeTruthy();
    unmount();

    const multi = render(<CodeSnippet type="multi">a{'\n'}b</CodeSnippet>);
    expect(screen.getByRole('textbox', { name: 'code-snippet' })).toBeTruthy();
    multi.unmount();

    render(<CodeSnippet type="inline">npm i</CodeSnippet>);
    expect(
      screen.getByRole('button', { name: 'Copy to clipboard' })
    ).toBeTruthy();
  });

  it('renders a single snippet textbox with copy button, writes clipboard, and announces copied feedback', () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });
    const onClick = vi.fn();

    render(
      <CodeSnippet
        type="single"
        aria-label="Install command"
        copyButtonDescription="Copy command"
        copyText="npm install @carbon/react"
        feedback="Copied!"
        feedbackTimeout={1200}
        onClick={onClick}>
        npm install @carbon/react
      </CodeSnippet>
    );

    const textbox = screen.getByRole('textbox', { name: 'Install command' });
    expect(textbox).toHaveAttribute('aria-readonly', 'true');
    expect(textbox).toHaveAttribute('tabindex', '0');

    const copyBtn = screen.getByRole('button', { name: 'Copy command' });
    const status = screen.getByRole('status');

    act(() => {
      fireEvent.click(copyBtn);
    });
    expect(writeText).toHaveBeenCalledWith('npm install @carbon/react');
    expect(onClick).toHaveBeenCalledTimes(1);

    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(status).toHaveTextContent('Copied!');

    act(() => {
      vi.advanceTimersByTime(1200);
    });
    expect(status).toHaveTextContent('');
  });

  it('expands and collapses a multi-line snippet with aria-expanded and toggles Show more / Show less', async () => {
    const user = userEvent.setup();
    const origRect = Element.prototype.getBoundingClientRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        if (this.tagName === 'CODE') {
          return {
            x: 0,
            y: 0,
            top: 0,
            left: 0,
            right: 400,
            bottom: 400,
            width: 400,
            height: 400,
            toJSON: () => ({}),
          } as DOMRect;
        }
        return origRect.call(this);
      }
    );

    const longCode = Array.from({ length: 25 }, (_, i) => `line ${i + 1}`).join(
      '\n'
    );
    render(
      <CodeSnippet
        type="multi"
        aria-label="Config file"
        maxCollapsedNumberOfRows={5}
        showMoreText="Show more"
        showLessText="Show less">
        {longCode}
      </CodeSnippet>
    );

    const textbox = screen.getByRole('textbox', { name: 'Config file' });
    expect(textbox).toHaveAttribute('aria-multiline', 'true');

    const toggle = screen.getByRole('button', { name: /Show more/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(toggle).toHaveTextContent('Show less');

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(toggle).toHaveTextContent('Show more');
  });

  it('supports inline snippet copy button, hideCopyButton, and disabled state', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const { rerender } = render(
      <CodeSnippet type="inline" aria-label="Copy token" onClick={onClick}>
        token-123
      </CodeSnippet>
    );

    const inlineBtn = screen.getByRole('button', { name: 'Copy token' });
    await user.click(inlineBtn);
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(
      <CodeSnippet type="inline" hideCopyButton>
        token-123
      </CodeSnippet>
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(screen.getByText('token-123')).toBeInTheDocument();

    rerender(
      <CodeSnippet type="single" disabled aria-label="Disabled code">
        const x = 1;
      </CodeSnippet>
    );
    expect(
      screen.getByRole('button', { name: 'Copy to clipboard' })
    ).toBeDisabled();
  });
});
