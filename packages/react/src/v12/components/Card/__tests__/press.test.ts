/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment node

// A clickable card does not grow on hover, and a press pushes it 1px in.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HELD, painted, sheet } from '../../Tile/__tests__/press-cascade';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = sheet(path.join(here, '../components/card.scss'));

const card = (property: string, ...on: string[]) =>
  painted(css, property, {
    classes: ['cds-kit-card', 'cds-kit-card--clickable'],
    on,
  });

describe('the clickable card’s press', () => {
  it('does not grow on hover', () => {
    expect(card('--_re', ':hover')).toBe('var(--rollover-expand, 0px)');
  });

  it('pushes in 1px under a pointer and from a key', () => {
    expect(card('--_re', ':hover', ':active')).toBe(HELD);
    expect(card('--_re', ':active')).toBe(
      'calc(-1 * var(--rollover-press-inset, 1px))'
    );
    // Nothing on the card sets the inset to another length.
    expect(css).not.toMatch(/--rollover-press-inset\s*:/);
  });
});
