/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Data that builds the same each render is the same data.

import { describe, expect, it } from 'vitest';
import { sameData } from '../components/shared/stable';

describe('sameData', () => {
  it('compares arrays and plain objects by content', () => {
    expect(sameData({ a: [1, [2]], b: 'x' }, { a: [1, [2]], b: 'x' })).toBe(
      true
    );
    expect(sameData({ a: [1, 2] }, { a: [1, 3] })).toBe(false);
    expect(sameData([1, 2], [1, 2, 3])).toBe(false);
    expect(sameData({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(sameData(undefined, undefined)).toBe(true);
  });
});
