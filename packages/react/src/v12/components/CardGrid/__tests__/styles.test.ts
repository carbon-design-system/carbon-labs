/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The grid's stylesheet as compiled: the columns it has before it is
// measured and after, equal rows, the gap steps and the spans.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/card-grid.scss'), {
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The declarations of the rules with exactly this selector. */
function rule(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const [, head, body] of css.matchAll(pattern)) {
    if (head.trim().replace(/\s+/g, ' ') !== selector) {
      continue;
    }
    for (const decl of body.split(';')) {
      const colon = decl.indexOf(':');
      if (colon > 0) {
        out[decl.slice(0, colon).trim()] = decl
          .slice(colon + 1)
          .trim()
          .replace(/\s+/g, ' ');
      }
    }
  }
  return out;
}

/** The declarations of the rules whose selector list has this selector. */
function rules(selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  const pattern = /([^{}]+)\{([^{}]*)\}/g;
  for (const [, head] of css.matchAll(pattern)) {
    const list = head.trim().replace(/\s+/g, ' ');
    // Split at the commas outside `:is(...)`.
    if (list.split(/,(?![^(]*\))/).some((one) => one.trim() === selector)) {
      Object.assign(out, rule(list));
    }
  }
  return out;
}

describe('the card grid’s stylesheet', () => {
  it('is a grid whose rows are the height of their tallest card, the cards stretching to it', () => {
    const grid = rule('.cds-card-grid');
    expect(grid.display).toBe('grid');
    expect(grid['align-items']).toBe('stretch');
    expect(rule('.cds-card-grid > *')['min-inline-size']).toBe('0');
  });

  it('has the CSS’s auto-fit columns until it is measured', () => {
    const columns = rule('.cds-card-grid')['grid-template-columns'];
    expect(columns).toContain('repeat(auto-fit');
    expect(columns).toContain('var(--cds-card-grid-min, 20rem)');
    expect(columns).toContain('min(100%');
  });

  it('has the columns it chose once it is measured', () => {
    expect(rule('.cds-card-grid[data-columns]')['grid-template-columns']).toBe(
      'repeat(var(--cds-card-grid-columns), minmax(0, 1fr))'
    );
  });

  it('has a 16px gap, and the spacing steps', () => {
    expect(rule('.cds-card-grid')['--cds-card-grid-gap']).toBe('1rem');
    expect(rule('.cds-card-grid')['gap']).toBe('var(--cds-card-grid-gap)');
    expect(rule('.cds-card-grid--gap-03')['--cds-card-grid-gap']).toBe(
      '0.5rem'
    );
    expect(rule('.cds-card-grid--gap-09')['--cds-card-grid-gap']).toBe('3rem');
    // 05 is the default and has no class.
    expect(css).not.toContain('gap-05');
  });

  it('spans columns once measured, and a card that asks for more than the grid has takes the row', () => {
    expect(
      rule('.cds-card-grid[data-columns] > [data-span="2"]')['grid-column']
    ).toBe('span 2');
    expect(
      rule('.cds-card-grid[data-columns] > [data-span="6"]')['grid-column']
    ).toBe('span 6');
    expect(
      rule('.cds-card-grid[data-columns="1"] > [data-span="2"]')['grid-column']
    ).toBe('1/-1');
    expect(
      rule('.cds-card-grid[data-columns="2"] > [data-span="3"]')['grid-column']
    ).toBe('1/-1');
    expect(
      rule('.cds-card-grid[data-columns="5"] > [data-span="6"]')['grid-column']
    ).toBe('1/-1');
    // Two columns hold a span of 2: no rule takes the row from it.
    expect(rule('.cds-card-grid[data-columns="2"] > [data-span="2"]')).toEqual(
      {}
    );
    // Spans are not read until the columns are set.
    expect(rule('.cds-card-grid > [data-span="2"]')).toEqual({});
  });

  it('gives the last card the row when one is left alone at two columns', () => {
    const span = { 'grid-column': '1/-1' };
    const wrapper = ':is(.cds-chart-card-zone, .fb-skeleton-of)';
    for (const selector of [
      '.cds-card-grid[data-span-last] > [data-card-grid-last]',
      `.cds-card-grid[data-span-last] > ${wrapper}[data-card-grid-last] > *`,
      `.cds-card-grid[data-span-last] > ${wrapper}[data-card-grid-last] > ${wrapper} > *`,
    ]) {
      expect(rules(selector)).toEqual(span);
    }
    // The last child is the one marked, not the last element: a hidden one may
    // follow it.
    expect(css).not.toContain(':last-child');
  });

  it('gives a `hidden` card no place, whatever its own `display`', () => {
    const wrapper = ':is(.cds-chart-card-zone, .fb-skeleton-of)';
    for (const path of ['', `${wrapper} > `, `${wrapper} > ${wrapper} > `]) {
      expect(rules(`.cds-card-grid > ${path}[hidden]`).display).toBe('none');
    }
  });

  it('reaches a card through a theme zone and a skeleton, which have no box', () => {
    const wrapper = ':is(.cds-chart-card-zone, .fb-skeleton-of)';
    for (const path of [`${wrapper} > `, `${wrapper} > ${wrapper} > `]) {
      expect(
        rule(`.cds-card-grid[data-columns] > ${path}[data-span="2"]`)[
          'grid-column'
        ]
      ).toBe('span 2');
      expect(
        rule(`.cds-card-grid[data-columns="1"] > ${path}[data-span="2"]`)[
          'grid-column'
        ]
      ).toBe('1/-1');
      expect(rules(`.cds-card-grid > ${path}*`)['min-inline-size']).toBe('0');
    }
  });
});
