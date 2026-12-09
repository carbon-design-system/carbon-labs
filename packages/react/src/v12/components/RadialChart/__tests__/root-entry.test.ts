/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What the package's entry gives: the chart, its props and its data types,
// and nothing of the chart base's internals.

import { describe, expect, it } from 'vitest';

describe('the radial chart entry', () => {
  it('exports the chart only, at run time', async () => {
    const root = await import('../index');
    expect(Object.keys(root)).toEqual(['RadialChart']);
    // The first import loads the plot library: it can outrun the default.
  }, 30_000);
});
