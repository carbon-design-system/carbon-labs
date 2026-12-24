/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The header's stylesheet as compiled: the space under the subtitle of a header
// with no breadcrumb and no action bar. A header that draws a line or band (any
// but `ghost`) keeps at least 8px there, whatever the space is set to.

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
    head: head.replace(/\s+/g, ''),
    body: body.replace(/\s+/g, ''),
  })
);

const BASE =
  '.cds-page-header--expanded.cds-page-header--no-crumbs:not(:has(.cds-page-header__bar))';
const DRAWN = `${BASE}:where(:not(.cds-page-header--ghost)).cds-page-header__details`;
const ANY = `${BASE}.cds-page-header__details`;
const AT_LEAST_8 =
  'padding-block-end:max(var(--_page-header-details-pad,1rem),0.5rem);';

describe('the space under the subtitle', () => {
  it('is at least 8px in a header that draws a line or band', () => {
    expect(rules.find((r) => r.head === DRAWN)?.body).toBe(AT_LEAST_8);
  });

  it('is what it is set to in a ghost header, but in forced colors', () => {
    const [plain, forced] = rules.filter((r) => r.head === ANY);
    expect(plain.body).toBe(
      'padding-block-end:var(--_page-header-details-pad,1rem);'
    );
    // Forced colors draw a line under every header.
    expect(forced?.body).toBe(AT_LEAST_8);
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{\s*[^{}]*__details \{/
    );
  });

  it('leaves the space under children, tags and tabs to their own rules', () => {
    const at = (test: (head: string) => boolean) =>
      rules.findIndex((r) => test(r.head));
    const drawn = at((head) => head === DRAWN);
    expect(at((head) => head.includes('__tags)'))).toBeGreaterThan(drawn);
    expect(
      at((head) => head.includes('~.cds-page-header__nav'))
    ).toBeGreaterThan(drawn);
  });
});
