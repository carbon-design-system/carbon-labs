/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The body's stylesheet as compiled: the gutter and the gap, what changes
// them and in what order.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));

const css = compile(path.join(here, '../components/page-body.scss'), {
  loadPaths: [path.resolve(here, '../../../../../../../node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the rules with exactly this selector. */
function rule(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [, head, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (head.trim().replace(/\s+/g, ' ') !== selector) {
      continue;
    }
    for (const decl of body.split(';')) {
      const colon = decl.indexOf(':');
      if (colon > 0) {
        out[decl.slice(0, colon).trim()] = decl.slice(colon + 1).trim();
      }
    }
  }
  return out;
}

describe('the page body’s stylesheet', () => {
  it('is a column inset 32px, its blocks 24px apart, 64px under the last', () => {
    const base = rule('.cds-page-body');
    expect(base['--_page-gutter']).toBe('var(--cds-page-gutter, 2rem)');
    expect(base['--_page-gap']).toBe('var(--cds-page-gap, 1.5rem)');
    expect(base['flex-direction']).toBe('column');
    expect(base.padding).toBe('var(--_page-gap) var(--_page-gutter) 4rem');
    expect(base.gap).toBe('var(--_page-gap)');
    expect(base['min-inline-size']).toBe('0');
  });

  it('is 16px in a compact shell, and the gap is the density’s', () => {
    const compact = rule(
      '[data-size-class=compact] .cds-page-body, .cds-page-body[data-size-class=compact]'
    );
    expect(compact['--_page-gutter']).toBe('var(--cds-page-gutter, 1rem)');
    expect(compact['--_page-gap']).toBe('var(--cds-page-gap, 1rem)');
    expect(rule('.cds-page-body[data-density=compact]')['--_page-gap']).toBe(
      'var(--cds-page-gap, 1rem)'
    );
    expect(rule('.cds-page-body[data-density=spacious]')['--_page-gap']).toBe(
      'var(--cds-page-gap, 2rem)'
    );
  });

  it('lets the props win: twice the class, after the size class', () => {
    expect(
      rule('.cds-page-body.cds-page-body[data-gap=default]')['--_page-gap']
    ).toBe('1.5rem');
    expect(
      rule('.cds-page-body.cds-page-body[data-inset=flush]')['--_page-gutter']
    ).toBe('0px');
    expect(css.indexOf('data-gap=')).toBeGreaterThan(
      css.indexOf('data-size-class=')
    );
  });
});
