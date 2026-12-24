/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// On the v12 themes link-blue text hovers in Carbon's `link-primary-hover`;
// gray text toggles, and links on v11's themes, take motion-core's matched
// (dimmed) color.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const compile = (include: string) =>
  compileString(`@use 'rollover' as *; .x { ${include} }`, {
    loadPaths: [path.resolve(here, '../styles')],
  })
    .css.replace(/\s+/g, ' ')
    .replace(/\( /g, '(')
    .replace(/ \)/g, ')');

/** The last value a property is given: the one that applies. */
const last = (css: string, property: string) =>
  [...css.matchAll(new RegExp(`${property}: ([^;]+);`, 'g'))].at(-1)?.[1];

const matched = 'var(--cds-motion-rollover-hover-color, var(--rollover-hover))';

/** What a v12 link's color is mixed from: invalid without `--_link-v12`. */
const v12Only = (color: string) =>
  `color-mix(in srgb, transparent var(--_link-v12), ${color})`;
const press =
  'var(--rollover-press, var(--cds-motion-rollover-color, var(--rollover-hover)))';

/** Each value a property is given, with the selector of its rule. */
const rules = (css: string, property: string) =>
  [
    ...css.replace(/\/\*.*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g),
  ].flatMap(([, selector, body]) =>
    [...body.matchAll(new RegExp(`(?<![\\w-])${property}: ([^;]+);`, 'g'))].map(
      (m) => [
        selector.trim(),
        m[1].replace(/var\( /g, 'var(').replace(/\( /g, '('),
      ]
    )
  );

describe('the text rollover’s hover color', () => {
  const link = compile('@include rollover-link;');

  it('a link takes link-primary-hover on the v12 themes', () => {
    expect(link).toMatch(/--rollover-hover: var\(--cds-link-primary-hover,/);
    expect(rules(link, '--_lh')).toEqual([
      ['.x', v12Only('var(--rollover-hover)')],
    ]);
    expect(last(link, '--_rhc')).toBe(`var(--_lh, ${matched})`);
  });

  it('a link’s press goes on from the hover color, or is the author’s', () => {
    expect(rules(link, '--_lp')).toEqual([
      ['.x', v12Only(press)],
      [
        ".x:where(:not([style*='--cds-motion-rollover-press-color']))".replace(
          /'/g,
          '"'
        ),
        v12Only(`var(--cds-motion-rollover-press-color, ${press})`),
      ],
    ]);
    expect(last(link, '--_rc')).toMatch(/^var\(--_lp, /);
  });

  it('the v12 themes are told by the theme scope, not the grounds sheet', () => {
    const scopes = rules(link, '--_link-v12');
    expect(scopes.map(([, value]) => value)).toEqual(['initial', '0%']);
    for (const theme of ['white', 'g10', 'g90', 'g100']) {
      expect(scopes[0][0]).toContain(`.cds--${theme}`);
      expect(scopes[0][0]).toContain(`[data-carbon-theme=${theme}]`);
    }
    for (const theme of ['v12-light', 'v12-dark']) {
      expect(scopes[1][0]).toContain(`.cds--${theme}`);
      expect(scopes[1][0]).toContain(`[data-carbon-theme=${theme}]`);
    }
    expect(link).not.toContain('--cds-ground-on');
  });

  it('a gray toggle keeps the matched color', () => {
    const toggle = compile('@include rollover-text($colors: matched);');
    expect(last(toggle, '--_rhc')).toBe(matched);
    expect(toggle.replace(/\/\*.*?\*\//g, '')).not.toContain('--_l');
  });
});
