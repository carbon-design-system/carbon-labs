/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The floating panel in forced colors, as compiled: its fill is forced to the
// page's and its shadow dropped, so it draws its edge as a border.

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

describe('the floating side nav in forced colors', () => {
  it('has a border at its inline end', () => {
    const css = compile(path.resolve(here, '../components/side-nav.scss'), {
      importers: [sourceImporter],
      loadPaths: [path.join(repo, 'node_modules')],
      quietDeps: true,
      silenceDeprecations: ['import'],
      style: 'compressed',
    }).css;
    const forced = css.slice(css.indexOf('@media(forced-colors: active)'));
    expect(css).toContain('@media(forced-colors: active)');
    expect(forced).toMatch(
      /\.sidenav\[data-pinnable\]\[data-floating\]>\.sel\.sidenav__track\{border-inline-end:1px solid CanvasText\}/
    );
  });
});
