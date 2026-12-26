/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The header's stylesheet as compiled: where the toolbar's region goes in each
// form and size class. A header without a toolbar reads none of these rules.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));

const css = compile(path.join(here, '../components/page-header.scss'), {
  loadPaths: [path.resolve(here, '../../../../../../../node_modules')],
  quietDeps: true,
  style: 'expanded',
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
  ([, head, body]) => ({
    head: head
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/\( /g, '(')
      .replace(/ \)/g, ')'),
    body: body.trim().replace(/\s+/g, ' '),
  })
);

/** The compact rules apply while the toolbar is shown. */
const SHOWN = ':not([data-ph-tools=away])';

/** The body of the toolbar's grid rule for a form and whether it is compact. */
function grid(form: 'expanded' | 'collapsed', compact: boolean): string {
  const size = compact
    ? '[data-size-class=compact]'
    : ':not([data-size-class=compact])';
  const shown = compact && form === 'collapsed' ? SHOWN : '';
  const selector = `.cds-page-header--with-toolbar.cds-page-header--${form}${size}${shown} .cds-page-header__grid`;
  return rules.find((r) => r.head === selector)?.body ?? '';
}

describe('the header with a toolbar', () => {
  it('gives the title its own width and the actions the rest, from md up', () => {
    const body = grid('expanded', false);
    expect(body).toContain("'title actions actions'".replace(/'/g, '"'));
    expect(body).toContain('fit-content(');
    expect(body).toContain('minmax(0, 1fr)');
  });

  it('keeps the title room to be read, collapsed from md up', () => {
    expect(grid('collapsed', false)).toContain('minmax(8rem, 1fr)');
  });

  it('puts the actions under the subtitle at compact', () => {
    expect(grid('expanded', true)).toContain(
      '"title title" "details details" "actions actions"'
    );
  });

  it('gives them a row under the title’s, collapsed at compact', () => {
    const body = grid('collapsed', true);
    expect(body).toContain('"title bar" "actions actions"');
    expect(body).toContain('minmax(0, 1fr) auto');
  });

  it('takes a hidden toolbar out of the layout', () => {
    expect(
      rules.find((r) => r.head === '.cds-page-header__toolbar[hidden]')?.body
    ).toBe('display: none;');
  });

  it('lets the toolbar have a line of its own at compact', () => {
    expect(
      rules.find(
        (r) =>
          r.head ===
          `.cds-page-header--with-toolbar[data-size-class=compact]${SHOWN} .cds-page-header__actions`
      )?.body
    ).toBe('flex-wrap: wrap;');
  });

  it('never makes the toolbar narrower than its widest control, expanded', () => {
    const region =
      '.cds-page-header--with-toolbar.cds-page-header--expanded:not([data-size-class=compact])';
    const body = (part: string) =>
      rules.find((r) => r.head === `${region} .cds-page-header__${part}`)?.body;
    expect(body('toolbar')).toContain('min-inline-size: min-content;');
    // So the page actions and the toolbar part lines when they must.
    expect(body('actions')).toBe('flex-wrap: wrap;');
  });

  it('changes no header without one', () => {
    for (const { head, body } of rules) {
      if (/"actions actions"|fit-content|minmax\(8rem/.test(body)) {
        expect(head).toMatch(
          /--with-toolbar|--expanded\[data-size-class=compact\]/
        );
      }
    }
  });
});

// With an inset under 8px the bar's own 8px reach took it past the header's
// edge, and the page scrolled sideways.
describe('the action bar at the edge', () => {
  const inset =
    'var(--cds-page-header-inset, var(--_page-header-gutter, 1rem))';
  const declared = (selector: string, property: string) =>
    rules
      .filter((r) => r.head === selector)
      .flatMap((r) => r.body.split(';'))
      .map((d) => d.trim())
      .filter((d) => d.startsWith(`${property}:`))
      .map((d) => d.slice(property.length + 1).trim());

  // The sizer's copy too: the fit reads the bar's room from it.
  it('reaches 8px past the inset, and no further than the header’s edge', () => {
    expect(declared('.cds-page-header__grid', 'padding-inline')).toEqual([
      inset,
    ]);
    for (const bar of ['bar', 'sizer-bar']) {
      expect(declared(`.cds-page-header__${bar}`, 'margin-inline-end')).toEqual(
        [`max(-0.5rem, -1 * ${inset})`]
      );
    }
  });
});
