/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The header in the nav column, as compiled. The column's moving edge never
// cuts the name: a part of the home link with no room for the whole of it goes
// to a second line, which is clipped. On a rail the header stands under a fold
// toggle in its row, and the search (no room for it) is out of reach.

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

const css = compile(path.resolve(here, '../components/app-shell.scss'), {
  importers: [sourceImporter],
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  silenceDeprecations: ['import'],
  style: 'compressed',
}).css;

/** The declarations of every rule written for exactly this selector. */
const rule = (selector: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, at]) => at.split(',').includes(selector))
    .map(([, , body]) => body)
    .join(';');

const railed = '.cds-app-shell__nav-col[data-nav-railed]';

describe('the header in the nav column', () => {
  it('wraps what has no room in the home link out of view, never cutting it', () => {
    const home = rule('.cds-app-header--in-nav .cds-app-header__home');
    expect(home).toContain('flex-wrap:wrap');
    expect(home).toContain('overflow:clip');
    expect(home).toContain('max-inline-size:calc(100% - 0.75rem)');
    // Each line the header's height, so a second line is wholly outside it.
    for (const part of ['name', 'product']) {
      expect(
        rule(
          `.cds-app-header--in-nav .cds-app-header__home .cds-app-header__${part}`
        )
      ).toContain('line-height:var(--cds-app-header-height)');
    }
    // The end padding is an item of the row, so the words have its room.
    expect(home).toContain('padding-inline-end:0');
    expect(
      rule('.cds-app-header--in-nav .cds-app-header__home::after')
    ).toContain('order:1');
    // A long one ends in an ellipsis where the column is still wide.
    expect(
      rule(
        '.cds-app-header--in-nav .cds-app-header__home .cds-app-header__name'
      )
    ).toContain('text-overflow:ellipsis');
    expect(
      rule(
        '.cds-app-header--in-nav .cds-app-header__home .cds-app-header__logo'
      )
    ).toContain('block-size:var(--cds-app-header-height)');
  });

  it('stands under a fold toggle in its row on a rail', () => {
    const at = `${railed}>.cds-app-shell__nav-head[data-fold-toggle]>.cds-app-header--in-nav`;
    expect(rule(at)).toContain(
      'margin-block-start:var(--cds-app-header-height)'
    );
    expect(rule(at)).toContain('margin-inline-start:-3rem');
    // It travels there only once the shell has been painted, and not under reduced motion.
    expect(rule(at)).not.toContain('transition');
    const settled = rule(`.cds-app-shell[data-nav-settled] ${at}`);
    expect(settled).toContain('transition:margin');
    expect(settled).toContain('var(--cds-motion-reduce-allow-spatial, 1)');
  });

  it('keeps the frame’s mat to 8px of the nav column, right to left too', () => {
    const at = (dir: string) =>
      rule(
        `.cds-app-shell--page[data-main-frame=inset]>.cds-app-shell__body>.cds-app-shell__main-col[data-beside-nav]${dir}::before`
      );
    // Top, right, bottom, left: the narrow reach is on the nav's side.
    expect(at('')).toContain(
      'inset(calc(-1 * 1rem) calc(-1 * 1rem) calc(-1 * 1rem) calc(-1 * 0.5rem))'
    );
    expect(at(':dir(rtl)')).toContain(
      'inset(calc(-1 * 1rem) calc(-1 * 0.5rem) calc(-1 * 1rem) calc(-1 * 1rem))'
    );
  });

  it('stops the words short of the mat while the column folds', () => {
    expect(
      rule(`${railed} .cds-app-header--in-nav .cds-app-header__home`)
    ).toContain(
      'padding-inline-end:max(0px,0.5rem - var(--cds-nav-line-start))'
    );
  });

  it('puts the search out of reach on a rail, and out of the logo’s way', () => {
    const search = rule(
      `${railed} .cds-app-header--in-nav>.cds-app-header__search`
    );
    expect(search).toContain('visibility:hidden');
    expect(search).toContain('position:absolute');
  });
});
