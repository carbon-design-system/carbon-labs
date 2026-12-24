/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { useLevelGetter, useReducedGetter } from '../index';

beforeEach(() => setReducedMotion(false));

/** A rollover's root under a wrapper at `level`. */
function rootUnder(level: string) {
  const wrapper = document.body.appendChild(document.createElement('div'));
  wrapper.setAttribute('data-motion-level', level);
  return wrapper.appendChild(document.createElement('div'));
}

describe('the getters a rollover reads, at its root', () => {
  it.each(['reduced', 'none'] as const)('follow a wrapper at %s', (level) => {
    const el = rootUnder(level);
    const { result } = renderHook(() => ({
      level: useLevelGetter(),
      reduced: useReducedGetter(),
    }));
    expect(result.current.level(el)).toBe(level);
    expect(result.current.reduced(el)).toBe(true);
    // With no element they read the page's, as before.
    expect(result.current.level()).toBe('full');
    expect(result.current.reduced()).toBe(false);
  });

  it('keep an override', () => {
    const el = rootUnder('none');
    const { result } = renderHook(() => useLevelGetter('full'));
    expect(result.current(el)).toBe('full');
  });
});
