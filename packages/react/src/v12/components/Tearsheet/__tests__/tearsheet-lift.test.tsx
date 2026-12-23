/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { render } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { distanceTokens } from '@carbon-labs/v12-motion';
import { Tearsheet, TearsheetNarrow } from '../index';

// The page change's arrive distance, moved away from the stack's lift.
vi.mock('@carbon-labs/v12-motion', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@carbon-labs/v12-motion')>();
  return { ...actual, DEPTH: { ...actual.DEPTH, arrive: 2 } };
});

describe('Tearsheet: a stacked sheet lifts by the distance step', () => {
  // jsdom has no Web Animations list.
  const proto = Element.prototype as { getAnimations?: () => Animation[] };
  const own = proto.getAnimations;
  // Reduced motion places the stack at once.
  beforeAll(() => {
    setReducedMotion(true);
    proto.getAnimations = () => [];
  });
  afterAll(() => {
    proto.getAnimations = own;
  });

  it('lifts 16px per level, whatever the page change’s arrive distance', () => {
    expect(distanceTokens.md).toBe(16);
    const Stack = ({ count }: { count: number }) => (
      <>
        <Tearsheet title="Team" open warm={false} />
        <TearsheetNarrow title="Add" open={count > 1} warm={false} />
        <TearsheetNarrow title="Confirm" open={count > 2} warm={false} />
      </>
    );
    const lifts = () =>
      [...document.querySelectorAll<HTMLElement>('[data-receded]')].map(
        (el) => el.style.translate
      );
    const { rerender } = render(<Stack count={1} />);
    expect(lifts()).toEqual([]);
    rerender(<Stack count={2} />);
    expect(lifts()).toEqual(['0px -16px']);
    rerender(<Stack count={3} />);
    expect(lifts()).toEqual(['0px -32px', '0px -16px']);
    rerender(<Stack count={1} />);
    expect(lifts()).toEqual([]);
  });
});
