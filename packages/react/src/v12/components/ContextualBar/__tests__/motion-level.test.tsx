/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { ContextualBar } from '../index';

beforeEach(() => {
  setReducedMotion(false);
  vi.restoreAllMocks();
});

/** What moves or resizes (not a fade) as the bar opens under `level`. */
function moves(level?: 'reduced' | 'none') {
  const spy = vi.spyOn(Element.prototype, 'animate');
  const bar = (open: boolean) => (
    <div data-motion-level={level}>
      <ContextualBar open={open} count={2} />
    </div>
  );
  const view = render(bar(false));
  view.rerender(bar(true));
  const moved = spy.mock.calls.filter(([frames]) =>
    /"(left|top|transform|translate|scale|clipPath|width|height|marginBlockEnd)"/.test(
      JSON.stringify(frames)
    )
  );
  spy.mockRestore();
  view.unmount();
  return moved.length;
}

describe('ContextualBar under a wrapper with no provider', () => {
  it('moves with no attribute', () => {
    expect(moves()).toBeGreaterThan(0);
  });

  it.each(['reduced', 'none'] as const)('holds still at %s', (level) => {
    expect(moves(level)).toBe(0);
  });
});
