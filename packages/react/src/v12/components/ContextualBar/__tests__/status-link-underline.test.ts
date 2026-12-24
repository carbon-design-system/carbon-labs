/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A link in an inverse status bar hovers and presses in the bar's own text
// color, so on the v12 themes an underline has to say it.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/contextual-bar.scss'), {
  loadPaths: [path.join(root, 'node_modules')],
  importers: [
    {
      findFileUrl: (url) =>
        url.startsWith('@carbon-labs/v12-styles/scss/')
          ? pathToFileURL(
              path.join(
                root,
                'packages/v12-styles/src/styles',
                url.slice('@carbon-labs/v12-styles/scss/'.length)
              )
            )
          : null,
    },
  ],
}).css;

const rules = [
  ...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map(([, selector, body]) => ({
  selector: selector.replace(/\s+/g, ' ').trim(),
  body,
}));

const bar =
  '.cds-contextual-bar__bar[data-inverse][data-kind]:is(.cds--v12-light, .cds--v12-dark)';
/** The one rule whose selector starts at the status bar and has `part`. */
const rule = (part: string, declaration: string) =>
  rules.filter(
    (r) =>
      r.selector.startsWith(bar) &&
      r.selector.includes(part) &&
      r.body.includes(declaration)
  );

describe('a link in an inverse status bar, on the v12 themes', () => {
  it('underlines the text button on hover, keyboard focus and press', () => {
    const [shown, ...rest] = rule('.cds-text-btn:is(', 'opacity: 1;');
    expect(rest).toEqual([]);
    for (const state of [':hover', ':focus-visible', ':active']) {
      expect(shown.selector).toContain(state);
    }
    expect(shown.selector).toContain(':not(:disabled, [aria-disabled=true])');
    expect(shown.selector).toMatch(/\)::after$/);
    expect(rule('.cds-text-btn::after', 'opacity: 0;')).toHaveLength(1);
  });

  it('thickens an inline link’s underline', () => {
    const [thick] = rule(
      '.cds-link--inline:is(',
      'text-decoration-thickness: 2px;'
    );
    for (const state of [':hover', ':focus-visible', ':active']) {
      expect(thick.selector).toContain(state);
    }
  });

  it('adds nothing on v11’s themes or a bar with no status', () => {
    const touched = rules.filter((r) =>
      /cds-text-btn|cds-link--inline/.test(r.selector)
    );
    expect(touched.length).toBeGreaterThan(0);
    for (const r of touched) {
      expect(r.selector.startsWith(bar), r.selector).toBe(true);
    }
  });
});
