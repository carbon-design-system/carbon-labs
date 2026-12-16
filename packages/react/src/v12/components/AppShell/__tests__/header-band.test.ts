/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The band over an inset workspace, as compiled. From the window's top to the
// workspace's is the bar and the gutter under it, so the bar's contents stand
// half the gutter lower: centered in the whole band, not the 48px bar alone.
// The bar keeps its height, and only a ghost bar over an inset workspace
// moves: a flush workspace sits on the bar, the nav column's header has no
// bar, and a header with a surface of its own keeps its hairline.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');

// Maps the published Sass URLs to their sources, so no build is needed.
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': 'packages/v12-styles/src/styles',
  '@carbon-labs/v12-motion/scss': 'packages/v12-motion/src/styles',
};
const sourceImporter = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url.startsWith(prefix)) {
        const rest = url.slice(prefix.length).replace(/^\//, '') || 'index';
        return pathToFileURL(path.join(repo, dir, rest));
      }
    }
    return null;
  },
};

const shellCss = compile(path.resolve(here, '../components/app-shell.scss'), {
  importers: [sourceImporter],
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  silenceDeprecations: ['import'],
  style: 'compressed',
}).css;

/** The rules whose selector is exactly `selector`. */
const rulesAt = (selector: string) =>
  [...shellCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, sel, body]) => ({ sel: sel!.trim(), body: body! }))
    .filter((r) => r.sel === selector);

const valueAt = (selector: string, prop: string) => {
  for (const rule of rulesAt(selector)) {
    const m = rule.body.match(new RegExp(`(?:^|;)${prop}:([^;]+)`));
    if (m) {
      return m[1]?.trim();
    }
  }
  return undefined;
};

const MAIN_COL =
  '.cds-app-shell[data-main-frame=inset]>.cds-app-shell__body>.cds-app-shell__main-col';
const BAND =
  '.cds-app-shell[data-main-frame=inset][data-header-placement=bar]>.cds-app-shell__header .cds-app-header--ghost:not(.cds-app-header--in-nav)>*';

describe('the band over an inset workspace', () => {
  it('moves a ghost bar’s contents down half the workspace’s gutter', () => {
    const gutter = valueAt(MAIN_COL, 'padding');
    expect(gutter, 'the workspace’s gutter').toBeDefined();
    expect(valueAt(BAND, 'inset-block-start')).toBe(`calc(${gutter}/2)`);
  });

  it('moves them with a relative offset, not a transform', () => {
    expect(valueAt(BAND, 'position')).toBe('relative');
    expect(rulesAt(BAND)[0]!.body).not.toMatch(/transform|translate/);
  });

  it('leaves the bar’s own height to its one value', () => {
    expect(valueAt('.cds-app-header', 'block-size')).toBe(
      'var(--cds-app-header-height)'
    );
    expect(rulesAt(BAND)[0]!.body).not.toMatch(/block-size|height|margin/);
  });

  it('is written for no other place: not flush, not in the nav column, not a bar of its own', () => {
    const selectors = [
      ...shellCss.matchAll(/([^{}]+)\{[^{}]*inset-block-start:calc\(/g),
    ]
      .map((m) => m[1]!.trim())
      .filter((s) => s.includes('.cds-app-header'));
    expect(selectors).toEqual([BAND]);
  });
});
