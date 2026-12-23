/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The shared styles forward the seam's motion names and emit carbon-motion's
// custom properties exactly as its generated tokens CSS does.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');

// Maps each published Sass URL to its source, so the test runs without a
// build.
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': path.join(packages, 'v12-styles/src/styles'),
  '@carbon-labs/v12-motion/scss': path.join(packages, 'v12-motion/src/styles'),
};
const sourceImporter = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url.startsWith(prefix)) {
        const rest = url.slice(prefix.length).replace(/^\//, '') || 'index';
        return pathToFileURL(path.join(dir, rest));
      }
    }
    return null;
  },
};

/**
 * Compiles a Sass string with both packages on its load path.
 *
 * @param {string} source - The Sass source.
 * @returns {string} The compiled CSS.
 */
const compile = (source: string) =>
  compileString(source, {
    importers: [sourceImporter],
    loadPaths: [nodeModules],
  }).css;

/**
 * The custom properties a sheet sets on its top-level `:root` rules, as name
 * to value. Rules nested in an at-rule (the reduced-motion media query) and
 * rules for another selector (the `[data-motion-level]` and
 * `[data-motion-mode]` blocks) are left out: they are not the defaults. Where
 * two `:root` rules set one property, the later one stands, as in the cascade.
 *
 * @param {string} css - The CSS.
 * @returns {Record<string, string>} The custom properties.
 */
const rootProperties = (css: string) => {
  const props: Record<string, string> = {};
  const sheet = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let depth = 0;
  let selector = '';
  let body = '';
  let head = '';
  for (const ch of sheet) {
    if (ch === '{') {
      if (depth === 0) {
        selector = head.trim();
        body = '';
      }
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0 && selector === ':root') {
        for (const m of body.matchAll(/(--cds-motion-[\w-]+):\s*([^;]+);/g)) {
          props[m[1]] = m[2].trim();
        }
      }
      if (depth === 0) {
        head = '';
      }
    } else if (depth === 0) {
      head += ch;
    } else {
      body += ch;
    }
  }
  return props;
};

/**
 * carbon-motion's generated tokens CSS.
 *
 * @returns {string} The file's contents.
 */
const generatedCss = () => {
  const require = createRequire(path.join(packages, 'v12-motion/package.json'));
  const file = require.resolve('@carbon-labs/motion-core/tokens.generated.css');
  return fs.readFileSync(file, 'utf8');
};

describe('@carbon-labs/v12-styles/scss', () => {
  it('forwards the seam motion names', () => {
    const css = compile(`
      @use '@carbon-labs/v12-styles/scss' as *;
      .x {
        transition: opacity $duration-fast-02 motion(standard, productive);
      }
    `);
    // The live custom property, its value the fallback: a runtime token
    // sheet (a time scale) reaches the style too.
    expect(css).toContain(
      'transition: opacity var(--cds-motion-duration-fast-02, 120ms) var(--cds-motion-easing-standard-productive, cubic-bezier(0.3, 0, 0.45, 1));'
    );
  });

  it('emits the custom properties of the generated tokens CSS', () => {
    const css = compile(`
      @use '@carbon-labs/v12-styles/scss' as *;
      :root {
        @include motion-properties;
      }
    `);
    // Plain numbers at Sass's precision (10 places): 1/3 is 0.3333333333.
    const atSassPrecision = (props) =>
      Object.fromEntries(
        Object.entries(props).map(([k, v]) => [
          k,
          /^-?\d*\.\d+$/.test(v) ? String(Number(Number(v).toFixed(10))) : v,
        ])
      );
    const emitted = atSassPrecision(rootProperties(css));
    const expected = atSassPrecision(rootProperties(generatedCss()));
    expect(Object.keys(expected).length).toBeGreaterThan(0);
    expect(emitted).toEqual(expected);
    // The mixin emits the defaults (the `:root` rules) only. The sheet's
    // `[data-motion-level]` and `[data-motion-mode]` blocks are not its to emit:
    // they come with carbon-motion's own stylesheet, which an app loads.
    expect(emitted['--cds-motion-duration-fast-02']).toBe('120ms');
  });
});
