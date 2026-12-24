/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// An inverse notification paints the inverse background, so on the v12 themes
// what's on it takes the inverse link colors; v11's keep the page's.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../../../../..');

const css = compile(path.join(here, '../components/notification.scss'), {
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
})
  .css.replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/\s+/g, ' ')
  .replace(/\( /g, '(')
  .replace(/ \)/g, ')');

const body = (selector: string) => {
  const escaped = selector.replace(/[.*>]/g, '\\$&');
  return [...css.matchAll(new RegExp(`${escaped} \\{([^{}]*)\\}`, 'g'))]
    .map((m) => m[1])
    .join(' ');
};

describe('links on an inverse notification', () => {
  const inverse = body('.fb-n.fb--inverse > *');
  const own = body('.fb-n.fb--inverse');

  it.each([
    ['link-primary', 'link-inverse', '_inverse', '_link'],
    [
      'link-primary-hover',
      'link-inverse-hover',
      '_inverse-hover',
      '_link-hover',
    ],
    [
      'link-visited',
      'link-inverse-visited',
      '_inverse-visited',
      '_link-visited',
    ],
  ])('%s is %s on v12, else the page’s', (token, to, mix, page) => {
    expect(inverse).toMatch(
      new RegExp(
        `--${mix}: color-mix\\(in srgb, transparent var\\(--_link-v12\\), var\\(--cds-${to},`
      )
    );
    expect(inverse).toContain(`--cds-${token}: var(--${mix}, var(--${page}));`);
    expect(own).toContain(`--${page}: var(--cds-${token},`);
  });

  it('writes the theme scopes itself', () => {
    expect(css).toMatch(/\.cds--v12-dark\) \{ --_link-v12: 0%;/);
    expect(css).toMatch(/\.cds--g100\) \{ --_link-v12: initial;/);
  });
});
