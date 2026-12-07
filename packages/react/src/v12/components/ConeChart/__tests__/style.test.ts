/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A multiple's name is the card's caption: the lane's label-01, in sentence
// case, at the caption's own size (no step under it). Read from the compiled
// stylesheet.

import { describe, expect, it } from 'vitest';
import { compiled, rule } from '../../Charts/__tests__/scss';

describe('a multiple’s name', () => {
  const label = rule(
    compiled('ConeChart/components/cone-chart.scss'),
    '.cds-cone-chart__label'
  );

  it('is sans, 400, sentence case', () => {
    expect(label['font-family']).toContain('IBM Plex Sans');
    expect(label['font-weight']).toBe('400');
    expect(label['text-transform']).toBeUndefined();
  });

  it('takes the caption’s size and line, not one step under', () => {
    expect(label['font-size']).toBe('var(--cds-chart-caption)');
    expect(label['line-height']).toBe('var(--cds-chart-caption-line)');
  });
});
