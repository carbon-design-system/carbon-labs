/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A contextual bar docks 8px clear of its line (`--cds-contextual-bar-top`).
// On the page's scroll the shell says where that line is: under the header
// bar and, inset, the workspace's top gutter, so the bar docks inside the
// workspace and never under the frame's mat; in a container, its Scroller's
// top. The workspace's own top soft edge goes while a bar is docked there,
// so it never lies over the bar.

import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '../../../../../../..');
const sheet = path.resolve(here, '../components/app-shell.scss');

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

const css = compile(sheet, {
  importers: [sourceImporter],
  loadPaths: [path.join(repo, 'node_modules')],
  quietDeps: true,
  silenceDeprecations: ['import'],
  style: 'compressed',
}).css;

/** Each rule's selector and body, comments out. */
const rules = () =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, sel, body]) => ({
    sel: sel.trim(),
    body,
  }));

/** The value of `prop` in the rule whose selector is exactly `selector`. */
const valueAt = (selector: string, prop: string) => {
  const rule = rules().find((r) => r.sel === selector);
  expect(rule, `${selector} is in the CSS`).toBeTruthy();
  const m = rule?.body.match(new RegExp(`(?:^|;)${prop}:([^;]+)`));
  return m?.[1].trim();
};

const col = '>.cds-app-shell__body>.cds-app-shell__main-col';

describe("a contextual bar's line in the shell", () => {
  it('is under the header bar on the page', () => {
    expect(
      valueAt(`.cds-app-shell--page${col}`, '--cds-contextual-bar-top')
    ).toBe('var(--cds-app-header-height)');
  });

  it('is the top of an inset workspace, under the header bar and its gutter', () => {
    expect(
      valueAt(
        `.cds-app-shell--page[data-main-frame=inset]${col}`,
        '--cds-contextual-bar-top'
      )
    ).toBe('calc(var(--cds-app-header-height) + 1rem)');
    expect(
      valueAt(
        `.cds-app-shell--page[data-main-frame=inset][data-header-placement=nav]${col}`,
        '--cds-contextual-bar-top'
      )
    ).toBe('1rem');
  });

  it('is the top of its Scroller in a container', () => {
    expect(
      valueAt(`.cds-app-shell--container${col}`, '--cds-contextual-bar-top')
    ).toBe('0px');
  });

  it("takes the workspace's top soft edge away while a bar is docked there", () => {
    const hidden = rules().find(
      (r) =>
        r.sel.includes('.cds-app-shell__workspace:is(') &&
        r.sel.endsWith('::before') &&
        /visibility:hidden/.test(r.body)
    );
    expect(hidden, 'a rule hides the top soft edge').toBeTruthy();
    expect(hidden?.sel).toContain(
      ':has(>.cds-app-shell__main>.cds-contextual-bar--inline:first-child)'
    );
    expect(hidden?.sel).toContain(':has(.cds-contextual-bar[data-stuck=page])');
  });
});
