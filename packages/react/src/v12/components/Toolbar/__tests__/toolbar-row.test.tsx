/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

// ToolbarRow: its two boxes, and the size it hands the controls in it.

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useKitDefaults } from '@carbon-labs/react-kit-defaults';
import { ToolbarRow } from '../index';

/** What a control in the row would read from the kit. */
function Probe() {
  const { controlSize } = useKitDefaults();
  return <span>{controlSize ?? 'none'}</span>;
}

const root = (container: HTMLElement) => container.firstElementChild!;
const parts = (container: HTMLElement) =>
  [...root(container).children].map((el) => [el.className, el.textContent]);

describe('ToolbarRow', () => {
  it('is its start, then its end', () => {
    const { container } = render(<ToolbarRow start="Search" end="Create" />);
    expect(parts(container)).toEqual([
      ['cds-toolbar-row__start', 'Search'],
      ['cds-toolbar-row__end', 'Create'],
    ]);
  });

  it('has no box for a side with nothing in it', () => {
    const { container } = render(<ToolbarRow end="Create" start={false} />);
    expect(parts(container)).toEqual([['cds-toolbar-row__end', 'Create']]);
  });

  it('hands both sides sm, or xs', () => {
    const { container, rerender } = render(
      <ToolbarRow start={<Probe />} end={<Probe />} />
    );
    expect(container.textContent).toBe('smsm');
    rerender(<ToolbarRow size="xs" start={<Probe />} end={<Probe />} />);
    expect(container.textContent).toBe('xsxs');
  });

  it('is a plain box that takes its attributes', () => {
    const { container } = render(
      <ToolbarRow className="mine" data-testid="row" />
    );
    expect(root(container).className).toBe('cds-toolbar-row mine');
    expect(root(container).getAttribute('data-testid')).toBe('row');
    expect(root(container).hasAttribute('role')).toBe(false);
  });
});
