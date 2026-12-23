/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The matrix's row, column and now labels are the card's caption: the lane's
// label-01, in sentence case. Read from the compiled stylesheet.

import { describe, expect, it } from 'vitest';
import { compiled, rule } from '../../Charts/__tests__/scss';

describe('the matrix’s captions', () => {
  const caption = rule(
    compiled('DotMatrix/components/dot-matrix.scss'),
    '.cds-dot-matrix__caption'
  );

  it('are sans, 400, sentence case', () => {
    expect(caption['font-family']).toContain('IBM Plex Sans');
    expect(caption['font-weight']).toBe('400');
    expect(caption['text-transform']).toBeUndefined();
  });

  it('take the caption’s size and line', () => {
    expect(caption['font-size']).toBe('var(--cds-chart-caption)');
    expect(caption['line-height']).toBe('var(--cds-chart-caption-line)');
  });
});
