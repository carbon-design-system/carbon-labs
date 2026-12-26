/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The body's stylesheet as compiled: the gutter and the gap, what changes
// them and in what order, and the header paired with a body.

import { readFileSync } from 'node:fs';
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
  it('is a column inset 16px, its blocks 24px apart, 64px under the last', () => {
    const base = rule('.cds-page-body');
    expect(base['--_page-gutter']).toBe('var(--cds-page-gutter, 1rem)');
    expect(base['--_page-gap']).toBe('var(--cds-page-gap, 1.5rem)');
    expect(base['flex-direction']).toBe('column');
    expect(base.padding).toBe('var(--_page-gap) var(--_page-gutter) 4rem');
    expect(base.gap).toBe('var(--_page-gap)');
    expect(base['min-inline-size']).toBe('0');
  });

  it('keeps the gutter in a compact shell, and the gap is the density’s', () => {
    const compact = rule(
      '[data-size-class=compact] .cds-page-body, .cds-page-body[data-size-class=compact]'
    );
    expect(compact['--_page-gutter']).toBeUndefined();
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

/** The rules that hand a header the body's gutter: selector and value. */
const paired = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(
  ([, head, body]) => {
    const value = body.match(/--_page-header-gutter:\s*([^;]+);/)?.[1];
    return value ? [{ head: head.replace(/\s+/g, ' ').trim(), value }] : [];
  }
);

describe('a page header before a body', () => {
  const FLUSH = ':not([data-inset=flush])';
  const before = `:has(~ .cds-page-body${FLUSH}, ~ * > .cds-page-body${FLUSH})`;

  it('takes the body’s gutter: 16px at every size', () => {
    expect(paired.map((r) => r.value)).toEqual([
      'var(--cds-page-gutter, 1rem)',
    ]);
  });

  // pairing.test.ts has the cases, in a browser.
  it('is the header, or up to two boxes round it, before the body', () => {
    const box = `:where(div, header, section, article, aside, nav, main, form, [class]):where(:not(:last-child))${before}`;
    const header = `.cds-page-header:where(:not(${before}))`;
    expect(paired[0].head).toBe(
      [
        `.cds-page-header${before}`,
        `${box} > ${header}`,
        `${box} > :where(:not(${box})) > ${header}:where(:last-child)`,
      ].join(', ')
    );
  });

  it('never pairs with a flush body', () => {
    for (const { head } of paired) {
      const bodies = head.match(/~ (\* > )?\.cds-page-body[^,)]*(\))?/g)!;
      expect(bodies.every((b) => b.includes(':not([data-inset=flush]'))).toBe(
        true
      );
    }
  });

  it('is only the header’s fallback: the page’s own inset wins', () => {
    const header = readFileSync(
      path.join(here, '../../PageHeader/components/page-header.scss'),
      'utf8'
    );
    expect(header.replace(/\s+/g, ' ')).toContain(
      'padding-inline: var( --cds-page-header-inset, var(--_page-header-gutter, #{$_x}) );'
    );
  });
});

describe('a page header before a body, with no breadcrumb', () => {
  const header = compile(
    path.join(here, '../../PageHeader/components/page-header.scss'),
    {
      loadPaths: [path.resolve(here, '../../../../../../../node_modules')],
      quietDeps: true,
      style: 'expanded',
    }
  )
    .css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ');

  const flat = (text: string) =>
    text.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');

  // 8px in the breadcrumb row's place and the title's own 8px: 16px over the
  // title. 8 + 8 + 36 + 4 + 20: a 76px ghost header. One that draws its line or
  // band keeps 8px more under the subtitle (page-header.scss): 84px.
  it('puts the title 16px down, with no pad of its own under the subtitle', () => {
    for (const declared of [
      '--_page-header-crumbs: 0.5rem;',
      '--_page-header-title-pad: 0.5rem 0.25rem;',
      '--_page-header-details-pad: 0px;',
    ]) {
      expect(flat(css)).toContain(declared);
    }
  });

  it('keeps 8px under children and tags', () => {
    expect(flat(css)).toContain('--_page-header-rows-pad: 0.5rem;');
    expect(flat(header)).toContain(
      '.cds-page-header__details:has(> .cds-page-header__available, > .cds-page-header__tags) { padding-block-end: var(--_page-header-rows-pad, 1rem); }'
    );
  });

  // Else a gutter under 16px leaves the tabs' row wider than the page.
  it('bleeds the tabs by the gutter the header took', () => {
    expect(flat(header)).toContain(
      'margin-inline: calc(-1 * var(--_page-header-gutter, 1rem));'
    );
    expect(flat(header)).toContain(
      'padding-inline: var(--cds-page-header-inset, var(--_page-header-gutter, 1rem));'
    );
  });

  it('keeps the space over tabs', () => {
    expect(flat(css)).toContain('--_page-header-nav-pad: 0.5rem;');
    expect(flat(header)).toContain(
      'padding-block-end: var(--_page-header-nav-pad, 1rem);'
    );
  });

  // 8px under the last row and the actions' own 4px over the toolbar: 12px, as
  // the 12px under it.
  it('keeps a compact toolbar’s 12px over and under it', () => {
    expect(flat(header)).toMatch(
      /\.cds-page-header--with-toolbar[^{}]*\[data-size-class=compact\]:not\(:has\(\.cds-page-header__bar\)\) \.cds-page-header__details \{ padding-block-end: var\(--_page-header-rows-pad, 1rem\); \}/
    );
    expect(flat(header)).toContain(
      '.cds-page-header--expanded[data-size-class=compact] .cds-page-header__actions { justify-content: flex-start; padding-block-end: 0.75rem; }'
    );
    // Nothing paired changes the toolbar's own space.
    expect(flat(css)).not.toContain('--_page-header-tools-pad');
  });

  it('is where the list recipe’s title is too: 16px in, by the same spacing', () => {
    const recipes = readFileSync(
      path.join(here, '../../Recipes/components/recipes.scss'),
      'utf8'
    );
    // spacing-05 is 16px.
    expect(recipes).toContain('--cds-recipe-inset: #{$spacing-05};');
    // No spacing of its own over or under the title.
    expect(recipes).not.toContain('--_page-header-');
  });

  it('is as before on its own: each value falls back to the header’s', () => {
    for (const declared of [
      'min-block-size: var(--_page-header-crumbs, 3rem);',
      'padding-block: var(--_page-header-title-pad, 0.5rem 0.75rem);',
      'padding-block-end: var(--_page-header-details-pad, 1rem);',
    ]) {
      expect(header).toContain(declared);
    }
  });

  it('keeps the row where the action bar is in it', () => {
    expect(header.replace(/\( /g, '(').replace(/ \)/g, ')')).toContain(
      '.cds-page-header--expanded.cds-page-header--no-crumbs:not(:has(.cds-page-header__bar)) .cds-page-header__crumbs'
    );
  });
});
