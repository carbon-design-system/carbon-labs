/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment node

// `outline` in an inverse zone, as compiled: the line is cleared by a custom
// property the zone sets, so it reaches a card at any depth (a loading or
// themed card has elements between it and its zone).

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/card.scss'), {
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** A property's value in the first rule with exactly this selector list. */
function declared(selector: string, property: string): string {
  for (const [, head, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (head.trim().replace(/\s+/g, ' ').replace(/"/g, '') !== selector) {
      continue;
    }
    for (const declaration of body.split(';')) {
      const colon = declaration.indexOf(':');
      if (declaration.slice(0, colon).trim() === property) {
        return declaration
          .slice(colon + 1)
          .trim()
          .replace(/\s+/g, ' ')
          .replace(/\( /g, '(');
      }
    }
  }
  return '';
}

describe('the card’s outline in an inverse zone', () => {
  it('is cleared by the zone, and drawn again by a light or dark zone inside', () => {
    const property = '--_card-outline';
    expect(declared('[data-theme-zone=inverse]', property)).toBe('transparent');
    expect(
      declared('[data-theme-zone=light], [data-theme-zone=dark]', property)
    ).toBe('initial');
    // No rule that only reaches the zone's own child.
    expect(css).not.toMatch(/data-theme-zone[^{]*>[^{]*--outline/);
  });

  it('is what the outline is drawn in', () => {
    expect(
      declared('.cds-kit-card--outline.cds-kit-card--static', 'box-shadow')
    ).toContain('var(--_card-outline, var(--cds-surface-rule');
    expect(
      declared(
        '.cds-kit-card--outline.cds-kit-card--clickable',
        '--rollover-stroke'
      )
    ).toContain('var(--_card-outline, var(--cds-surface-rule');
  });
});
