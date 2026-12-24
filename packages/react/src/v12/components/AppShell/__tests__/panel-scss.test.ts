/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The side panel's place and size in the shell, as compiled. A start panel
// stands after the nav's column (`--cds-app-shell-nav-end`), and on an inset
// shell the page keeps the workspace's gutter from it. The share sizes (xl,
// 2xl) are of the workspace's row, and while it pushes the panel leaves the
// page at least 20rem. The push gap is a registered length, the frame's gap
// by default, so script reads it in px.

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

const cssOf = (sheet: string) =>
  compile(path.resolve(here, sheet), {
    importers: [sourceImporter],
    loadPaths: [path.join(repo, 'node_modules')],
    quietDeps: true,
    silenceDeprecations: ['import'],
    style: 'compressed',
  }).css;

const shellCss = cssOf('../components/app-shell.scss');
const panelCss = cssOf('../../SidePanel/components/side-panel.scss');

/** The value of `prop` in the rules whose selector is exactly `selector`. */
const valueAt = (css: string, selector: string, prop: string) => {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .map(([, sel, body]) => ({ sel: sel!.trim(), body: body! }))
    .filter((r) => r.sel === selector);
  expect(rules.length, `${selector} is in the CSS`).toBeGreaterThan(0);
  for (const rule of rules) {
    const m = rule.body.match(new RegExp(`(?:^|;)${prop}:([^;]+)`));
    if (m) {
      return m[1]?.trim();
    }
  }
  return undefined;
};

const NAV_END = 'var(--cds-app-shell-nav-end, 0px)';

describe('the side panel in the shell', () => {
  it('at the start beside the nav, stands after the column', () => {
    expect(
      valueAt(
        shellCss,
        '.cds-side-panel.cds-side-panel--start.cds-app-shell__panel--after-nav',
        'inset-inline-start'
      )
    ).toBe(`calc(${NAV_END} + var(--cds-side-panel-gap))`);
  });

  it('on an inset shell, at the column’s edge, the page a gutter (1rem) from it', () => {
    const sel =
      '.cds-side-panel.cds-side-panel--start.cds-app-shell__panel--after-nav.cds-app-shell__panel--workspace';
    expect(valueAt(shellCss, sel, 'inset-inline-start')).toBe(NAV_END);
    expect(valueAt(shellCss, sel, '--cds-side-panel-push-gap')).toBe('1rem');
  });

  it('sizes its shares against the workspace’s row, not the whole shell', () => {
    expect(
      valueAt(
        shellCss,
        '.cds-side-panel.cds-app-shell__panel',
        '--cds-side-panel-room'
      )
    ).toBe(`calc(100% - ${NAV_END})`);
    expect(valueAt(panelCss, '.cds-side-panel--xl', '--cds-side-panel-w')).toBe(
      'calc(var(--cds-side-panel-room) * 0.75)'
    );
    expect(
      valueAt(panelCss, '.cds-side-panel--2xl', '--cds-side-panel-w')
    ).toBe('calc(var(--cds-side-panel-room) * 0.9)');
    expect(valueAt(panelCss, '.cds-side-panel', '--cds-side-panel-room')).toBe(
      '100%'
    );
  });

  it('pushing, leaves the page at least 20rem, with its gap and gutter', () => {
    expect(
      valueAt(
        shellCss,
        '.cds-side-panel.cds-app-shell__panel--push',
        'max-inline-size'
      )
    ).toBe('calc(var(--cds-side-panel-room) - 20rem - 2*1rem)');
  });
});

describe('the push gap', () => {
  it('is a registered length, the frame’s gap by default', () => {
    expect(panelCss).toMatch(
      /@property --cds-side-panel-push-gap\{[^}]*syntax:"<length>"/
    );
    expect(
      valueAt(panelCss, '.cds-side-panel', '--cds-side-panel-push-gap')
    ).toBe('var(--cds-side-panel-gap)');
  });
});
