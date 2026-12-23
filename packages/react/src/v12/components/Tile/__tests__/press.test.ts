/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment node

// The expandable tile's press. It runs no press in motion-core, so nothing
// marks a press dragged off it: the stylesheet alone puts it back at rest.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { HELD, painted, sheet } from './press-cascade';

const here = path.dirname(fileURLToPath(import.meta.url));
const css = sheet(path.join(here, '../components/tile.scss'));

const expandable = (...on: string[]) =>
  painted(css, '--_re', {
    classes: ['cds-kit-tile', 'cds-kit-tile--expandable'],
    on,
  });

describe('the expandable tile’s press', () => {
  it('does not grow on hover', () => {
    expect(expandable(':hover')).toBe('var(--rollover-expand, 0px)');
  });

  it('pushes in while a pointer holds it', () => {
    expect(expandable(':hover', ':active')).toBe(HELD);
  });

  it('is at rest once the press is dragged off it, or from a key', () => {
    expect(expandable(':active')).toBe('0px');
  });

  it('leaves a clickable tile’s press from a key pushed in', () => {
    expect(
      painted(css, '--_re', {
        classes: ['cds-kit-tile', 'cds-kit-tile--clickable'],
        on: [':active'],
      })
    ).toBe('calc(-1 * var(--rollover-press-inset, 1px))');
  });
});
