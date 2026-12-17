/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart's look where it meets the lane's: the row band rings in the
// lane's focus ring (the text color, never Carbon blue), the band is the
// hover's own wash with no copy of its rule here, and the captions are
// label-01 in sentence case. Read from the compiled stylesheet and the
// markup.

import { describe, expect, it } from 'vitest';
import { compiled, rule } from '../../Charts/__tests__/scss';

const css = compiled('BarChart/components/bar-chart.scss');
const hover = compiled('Charts/components/plot/hover.scss');
const TEXT_PRIMARY = 'var\\(--cds-text-primary(, #[0-9a-f]+)?\\)';

describe('the row band', () => {
  const sel =
    '.cds-bar-chart__plot[data-orientation=horizontal] .cds-bar-chart__band:has(~ .cds-chart-cursor:focus-within)';

  it('rings in the lane’s focus ring, inside the band', () => {
    const ring = rule(css, sel);
    expect(ring.outline).toMatch(new RegExp(`^2px solid ${TEXT_PRIMARY}$`));
    expect(ring['outline-offset']).toBe('-2px');
    expect(
      rule(css, sel, '@media (forced-colors: active)')['outline-color']
    ).toBe('Highlight');
    expect(JSON.stringify(css)).not.toContain('--cds-focus');
  });

  it('keeps no copy of the shared band’s wash', () => {
    const band = rule(css, '.cds-bar-chart__band');
    expect(Object.keys(band)).toEqual(['inset-block-start']);
    expect(
      css.filter(
        (b) =>
          b.selector.startsWith('.cds-bar-chart__band') &&
          'background-color' in b.decl
      )
    ).toEqual([]);
    // The wash is the shared rule's.
    expect(rule(hover, '.cds-chart-hover__band').position).toBe('absolute');
  });
});

describe('the captions', () => {
  it('are label-01: sans, 400, sentence case', () => {
    const label = rule(css, '.cds-bar-chart__label');
    expect(label['font-family']).toContain('IBM Plex Sans');
    expect(label['font-weight']).toBe('400');
    expect(label['text-transform']).toBeUndefined();
  });
});
