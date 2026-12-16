/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The kit's shared styles compile against the seam, write no duration or
// easing of their own, and read only motion tokens the token layer has.

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const styles = path.resolve(here, '../styles');
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');

const PARTIALS = [
  'anchor-inset',
  'brand',
  'corners',
  'field-fill',
  'focus',
  'ghost',
  'ground',
  'grounds',
  'ink',
  'rollover',
  'secondary',
  'shimmer',
  'skeleton',
  'state',
  'surface',
  'tertiary',
  'text-pairs',
  'tile-art',
];

// Maps each published Sass URL to its source, so the test runs without a
// build.
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': styles,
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
 * Compiles a Sass string with the packages and Carbon on its load path.
 *
 * @param {string} source - The Sass source.
 * @returns {string} The compiled CSS.
 */
const compile = (source: string) =>
  compileString(source, {
    importers: [sourceImporter],
    loadPaths: [nodeModules],
    quietDeps: true,
  }).css;

/**
 * A partial's source without its comments.
 *
 * @param {string} name - The partial's name.
 * @returns {string} The code.
 */
const code = (name: string) =>
  fs
    .readFileSync(path.join(styles, `_${name}.scss`), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');

/**
 * carbon-motion's token layer, the CSS every v12 page loads.
 *
 * @returns {string} The file's contents.
 */
const tokensCss = () => {
  const require = createRequire(path.join(packages, 'v12-motion/package.json'));
  return fs.readFileSync(
    require.resolve('@carbon-labs/motion-core/tokens.css'),
    'utf8'
  );
};

describe('@carbon-labs/v12-styles/scss partials', () => {
  it.each(PARTIALS)('%s compiles against the seam', (name) => {
    expect(() =>
      compile(`@use '@carbon-labs/v12-styles/scss/${name}' as *;`)
    ).not.toThrow();
  });

  it('writes no duration or easing of its own', () => {
    for (const name of PARTIALS) {
      // A zero (`0s`) is not a timing.
      expect(code(name)).not.toMatch(
        /(?<![\w.$-])(?!0*\.?0+m?s\b)\d*\.?\d+m?s\b/
      );
      expect(code(name)).not.toMatch(/cubic-bezier\(/);
    }
  });

  it('reads only durations and easings the token layer defines', () => {
    const defined = new Set(
      [...tokensCss().matchAll(/(--cds-motion-[\w-]+)\s*:/g)].map((m) => m[1])
    );
    const read = new Set(
      PARTIALS.flatMap((name) =>
        [
          ...code(name).matchAll(
            /var\((--cds-motion-(?:duration|easing)-[\w-]+)/g
          ),
        ].map((m) => m[1])
      )
    );
    expect(read.size).toBeGreaterThan(0);
    expect([...read].filter((p) => !defined.has(p))).toEqual([]);
  });

  it('gives the shimmer a highlight band in every theme, lighter than its rest', () => {
    const css = compile(`@use '@carbon-labs/v12-styles/scss/shimmer';`);
    const block = (zone: string) =>
      css.slice(
        css.indexOf(`.cds--${zone} {`),
        css.indexOf('}', css.indexOf(`.cds--${zone} {`))
      );
    const light = block('v12-light');
    expect(light).toMatch(/--cds-shimmer-band-ink: var\(--cds-text-secondary/);
    expect(light).toMatch(/--cds-shimmer-band-mix: 75%/);
    expect(light).toMatch(/--cds-shimmer-rest-ink: var\(--cds-text-secondary/);
    const dark = block('v12-dark');
    expect(dark).toMatch(/--cds-shimmer-band-ink: var\(--cds-text-primary/);
    expect(dark).toMatch(/--cds-shimmer-band-mix: 0%/);
    expect(dark).toMatch(/--cds-shimmer-rest-ink: var\(--cds-text-helper-01/);
  });

  it('keeps the kit values: the surfaces, by theme', () => {
    const css = compile(`@use '@carbon-labs/v12-styles/scss/surface';`);
    expect(css).toContain('--cds-surface: #f4f4f4;');
    expect(css).toContain('--cds-surface-rule: #dddddd;');
  });

  it('gives each theme its page base, the v12 themes in their own neutral', () => {
    const css = compile(`@use '@carbon-labs/v12-styles/scss/surface';`);
    // The page base a rule's selector list draws, by selector.
    const rules = css.replace(/\/\*[\s\S]*?\*\//g, '');
    const base = (selector: string) => {
      for (const [, selectors, body] of rules.matchAll(
        /([^{}]+)\{([^}]*)\}/g
      )) {
        const list = selectors.split(',').map((x) => x.trim());
        const value = /--cds-background: (#[0-9a-f]{6});/.exec(body)?.[1];
        if (value && list.includes(selector)) {
          return value;
        }
      }
      return undefined;
    };
    expect(base('html[data-carbon-theme=white]')).toBe('#fafafa');
    expect(base('html[data-carbon-theme=g100]')).toBe('#0b0b0b');
    for (const theme of ['v12-light', 'v12-dark']) {
      // On the page's attribute, and on the zone class.
      expect(base(`html:root[data-carbon-theme=${theme}]`)).toBe(
        theme === 'v12-light' ? '#f9fafd' : '#0a0b0d'
      );
      expect(base(`.cds--${theme}[class]`)).toBe(
        theme === 'v12-light' ? '#f9fafd' : '#0a0b0d'
      );
    }
  });

  it('ghost brings the rollover with it', () => {
    expect(code('ghost')).toMatch(/@use 'rollover' as \*;/);
  });
});

describe('the shared mixins', () => {
  /** The CSS a rule with the mixin compiles to, without the surfaces' own rules. */
  const rule = (module: string, body: string) =>
    compile(
      `@use '@carbon-labs/v12-styles/scss/${module}' as m;\n.x { ${body} }`
    )
      .split(/\n(?=\S)/)
      .filter((block) => /^\.x|^@media/.test(block))
      .join('\n');

  it('focus-visible draws the neutral ring outside, on the keyboard focus', () => {
    const css = rule('focus', '@include m.focus-visible;');
    expect(css).toMatch(/\.x:focus \{\s*outline: none;/);
    expect(css).toMatch(
      /\.x:focus-visible \{\s*outline: 2px solid var\(--cds-text-primary, #161616\);\s*outline-offset: 2px;/
    );
    expect(css).toMatch(
      /@media \(forced-colors: active\) \{\s*\.x:focus-visible \{\s*outline-color: Highlight;/
    );
  });

  it('focus-ring inside a filled control takes the label color, 4px in', () => {
    const css = rule('focus', '@include m.focus-ring(true);');
    expect(css).toContain('outline: 2px solid currentColor;');
    expect(css).toContain('outline-offset: -4px;');
  });

  it('focus-within rings a wrapper whose control has the keyboard focus', () => {
    expect(rule('focus', '@include m.focus-within;')).toContain(
      '.x:has(:focus-visible) {'
    );
  });

  it('the state mixins select by what the state is', () => {
    const css = rule(
      'state',
      `@include m.hover { color: red; }
       @include m.active { color: red; }
       @include m.disabled { color: red; }
       @include m.invalid { color: red; }
       @include m.invalid(true) { color: red; }
       @include m.warn { color: red; }
       @include m.warn(true) { color: red; }`
    );
    expect(css).toContain(
      '.x:hover:not(:is(:disabled, [aria-disabled=true])) {'
    );
    expect(css).toContain(
      '.x:active:not(:is(:disabled, [aria-disabled=true])) {'
    );
    expect(css).toContain('.x:is(:disabled, [aria-disabled=true]) {');
    expect(css).toContain('.x[aria-invalid=true] {');
    expect(css).toContain('.x:has([aria-invalid=true]) {');
    expect(css).toContain('.x[data-warn] {');
    expect(css).toContain('.x:has([data-warn]) {');
  });

  it('hairline draws round the box as an inset shadow, an edge as a border', () => {
    expect(rule('surface', '@include m.hairline;')).toMatch(
      /box-shadow: inset 0 0 0 1px var\(--cds-surface-rule\);[\s\S]*@media \(forced-colors: active\) \{\s*\.x \{\s*outline: 1px solid CanvasText;\s*outline-offset: -1px;/
    );
    expect(
      rule('surface', '@include m.hairline(divider, block-end);')
    ).toContain('border-block-end: 1px solid var(--cds-surface-divider);');
  });

  it('rollover hovers a surface while its own action has the keyboard focus', () => {
    const css = compile(
      `@use '@carbon-labs/v12-styles/scss/rollover' as *;\n.x { @include rollover; }`
    );
    expect(css).toMatch(
      /\.x:has\(> \[data-rollover-own\]:focus-visible\)::before[^{]*\{\s*--cds-motion-rollover-hover: 1;/
    );
  });

  it('rollover with a control is off while its control is, at no extra weight', () => {
    const off =
      ':where(:has(> .i:is(:disabled, [aria-disabled=true], [aria-readonly=true])))';
    const css = compile(
      `@use '@carbon-labs/v12-styles/scss/rollover' as *;\n.x { @include rollover($control: '> .i'); }`
    );
    // At rest, as a disabled surface, with no ARIA on the surface itself.
    expect(css).toContain(
      `.x:is(:disabled, [aria-disabled=true], ${off})::before {\n  --cds-motion-rollover-hover: 0;`
    );
    // The control's hover and every press skip it.
    expect(css).toContain(
      `.x:has(> .i:hover:not(:where([data-rollover-still]))):not(:where([data-rollover-still])):not(:disabled):not([aria-disabled=true], ${off})::before`
    );
    expect(css).toContain(
      `.x:active:not(:disabled):not([aria-disabled=true], ${off}):not([data-rollover-slid])::before`
    );
    // Without a control, the rules are as they were.
    const bare = compile(
      `@use '@carbon-labs/v12-styles/scss/rollover' as *;\n.x { @include rollover; }`
    );
    expect(bare).toContain('.x:is(:disabled, [aria-disabled=true])::before {');
    expect(bare).not.toContain(':where(:has(');
  });

  it('a surface held by its content presses: its ring rule keeps the press color and inset', () => {
    const css = compile(
      `@use '@carbon-labs/v12-styles/scss/rollover' as *;\n.x { @include rollover; }`
    ).replace(/\/\*[\s\S]*?\*\//g, '');
    const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(
      ([, selector, body]) => ({ selector: selector.trim(), body })
    );
    // The by-content rule: the ring on a surface that holds controls or is marked `ring`.
    const ring = rules.filter(
      ({ selector, body }) =>
        selector.includes('[data-rollover-surface=ring]') &&
        body.includes('--_rhc: transparent')
    );
    expect(ring.length).toBeGreaterThan(0);
    for (const { body } of ring) {
      // It drops the hover fill and the growth, and nothing about the press: the
      // press color (`--_rc`) and the press inset are the rollover's own.
      expect(body).toContain('--rollover-expand: 0px');
      expect(body).not.toMatch(/--_rc:/);
      expect(body).not.toMatch(/--rollover-press-inset:/);
    }
    // And the press itself is there for a surface with no hover growth.
    expect(css).toMatch(
      /\.x:active:not\(:hover\):not\(:disabled\)[^{]*::before \{\s*--_re: calc\(-1 \* var\(--rollover-press-inset, 1px\)\);/
    );
  });

  it('a neutral control takes the page state colors, which a surface unsets', () => {
    const css = compile(
      `@use '@carbon-labs/v12-styles/scss/surface' as s;\n@use '@carbon-labs/v12-styles/scss/rollover' as *;\n.x { @include rollover; @include rollover-state-neutral; }\n.p { @include s.fields-on-surface; }`
    );
    // Every declaration a selector's blocks hold (Sass splits a rule round its nested ones).
    const block = (selector: string) =>
      [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^}]*)\}/g)]
        .filter(([, sel]) => sel.trim() === selector)
        .map(([, , body]) => body)
        .join('');
    // The page: the color system's tokens, on every theme scope and zone, at
    // zero specificity so a surface or a layer always wins.
    expect(css).toMatch(
      /:where\(:root,\s*\[data-carbon-theme\],\s*\.cds--white,\s*\.cds--g100,\s*\.cds--v12-light,\s*\.cds--v12-dark\) \{\s*--rollover-page-hover: var\(--cds-state-hover\);\s*--rollover-page-press: var\(--cds-state-active\);\s*--rollover-page-selected: var\(--cds-state-selected\);/
    );
    // A Carbon layer zone is its own ground: it unsets them.
    for (const layer of ['one', 'two', 'three']) {
      expect(block(`.cds--layer-${layer}`)).toContain(
        '--rollover-page-hover: initial;'
      );
    }
    // The control: motion-core's three inputs, from the page's.
    expect(block('.x')).toContain(
      '--rollover-state-hover: var(--rollover-page-hover);'
    );
    expect(block('.x')).toContain(
      '--rollover-state-press: var(--rollover-page-press);'
    );
    expect(block('.x')).toContain(
      '--rollover-state-selected: var(--rollover-page-selected);'
    );
    // A kit surface unsets them, so its controls derive off its fill.
    expect(block('.p')).toContain('--rollover-page-hover: initial;');
    expect(block('.p')).toContain('--rollover-page-press: initial;');
    expect(block('.p')).toContain('--rollover-page-selected: initial;');
    // The surface module forwards the mixin, as `state` defines it.
    expect(
      compile(
        `@use '@carbon-labs/v12-styles/scss/state';\n.q { @include state.states-on-surface; }`
      )
    ).toContain('--rollover-page-selected: initial;');
    // Contained: a control inside it doesn't inherit them.
    expect(css).toMatch(
      /:where\(\.x\) > \* \{[^}]*--rollover-state-hover: initial;[^}]*--rollover-state-selected: initial;/
    );
  });

  it('a rollover with no state mixin sets no state colors', () => {
    const css = compile(
      `@use '@carbon-labs/v12-styles/scss/rollover' as *;\n.x { @include rollover; }`
    );
    expect(css).not.toMatch(/--rollover-state-\w+: var/);
  });

  it('hairline refuses a line or an edge it does not have', () => {
    expect(() => rule('surface', '@include m.hairline(border);')).toThrow(
      /rule, divider or raised-rule/
    );
    expect(() => rule('surface', '@include m.hairline(rule, left);')).toThrow(
      /one logical edge/
    );
  });
});

describe('the token layer', () => {
  /** Every v12 stylesheet and script under a folder. */
  const sourcesIn = (dir: string): string[] =>
    fs
      .readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter(
        (e) =>
          e.isFile() &&
          /\.(scss|tsx?)$/.test(e.name) &&
          !/\.(test|stories)\.tsx?$/.test(e.name)
      )
      .map((e) => path.join(e.parentPath, e.name));

  it('sets every --cds-motion-* a v12 component reads without a fallback', () => {
    const layer = tokensCss();
    const set = new Set(
      [
        ...layer.matchAll(
          /(--cds-motion-[\w-]+)\s*:|@property\s+(--cds-motion-[\w-]+)/g
        ),
      ].map((m) => m[1] ?? m[2])
    );
    const read = new Map<string, string>();
    const files = [
      path.join(packages, 'react/src/v12/components'),
      path.join(packages, 'v12-styles/src'),
    ].flatMap(sourcesIn);
    for (const file of files) {
      const text = fs.readFileSync(file, 'utf8');
      // A component that sets one itself (in its styles or from script) sets it.
      for (const m of text.matchAll(/(--cds-motion-[\w-]+)['"]?\s*[:,]/g)) {
        set.add(m[1]);
      }
      for (const m of text.matchAll(/var\(\s*(--cds-motion-[\w-]+)\s*\)/g)) {
        if (!read.has(m[1])) {
          read.set(m[1], path.relative(packages, file));
        }
      }
    }
    const unset = [...read].filter(([prop]) => !set.has(prop));
    expect(unset).toEqual([]);
  });
});
