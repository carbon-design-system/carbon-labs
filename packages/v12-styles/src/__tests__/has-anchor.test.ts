/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// No v12 stylesheet uses `:has()` on an element with nothing to anchor it: a
// class, type, id or attribute on the element that carries it. An unanchored
// one, such as `:has(~ .a) > .b` or `:root:has(.a)`, makes any element a
// candidate, and a small write to the DOM can then restyle the whole page.
//
// An anchor is what this checks, not a cost: `div:has(…)` passes, and is no
// cheaper where the `div` holds most of the page. Keep the anchor narrow, and
// keep elements high in the page from being tried (`:not(:last-child)` before
// a sibling `:has()`).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString, Logger } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');
const components = path.join(packages, 'react/src/v12/components');

/** Splits at a character outside brackets and strings. */
function split(text: string, at: (char: string) => boolean): string[] {
  const out = [''];
  let depth = 0;
  let quote = '';
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\\') {
      out[out.length - 1] += c + (text[++i] ?? '');
      continue;
    }
    if (quote) {
      quote = c === quote ? '' : quote;
    } else if (c === '"' || c === "'") {
      quote = c;
    } else if (c === '(' || c === '[') {
      depth++;
    } else if (c === ')' || c === ']') {
      depth--;
    } else if (!depth && at(c)) {
      out.push('');
      continue;
    }
    out[out.length - 1] += c;
  }
  return out;
}

const selectors = (list: string) =>
  split(list, (c) => c === ',').map((s) => s.trim());
const compounds = (selector: string) =>
  split(selector, (c) => /[\s>+~]/.test(c)).filter(Boolean);

/** A compound's simple selectors, a pseudo-class's argument with it. */
function simples(compound: string): string[] {
  const out: string[] = [];
  let depth = 0;
  for (let i = 0; i < compound.length; i++) {
    const c = compound[i];
    const starts =
      !depth && /[.#:[]/.test(c) && !(c === ':' && compound[i - 1] === ':');
    if (starts || !out.length) {
      out.push('');
    }
    depth += /[([]/.test(c) ? 1 : /[)\]]/.test(c) ? -1 : 0;
    out[out.length - 1] += c;
  }
  return out;
}

/** The argument of `:name(…)` when the simple selector is one of `names`. */
const argument = (simple: string, names: RegExp) => {
  const m = simple.match(/^:([\w-]+)\(([\s\S]*)\)$/);
  return m && names.test(m[1]) ? m[2] : null;
};

/** Whether the compound names a class, type, id or attribute to match on. */
function anchored(compound: string): boolean {
  return simples(compound).some((s) => {
    if (/^[.#[]/.test(s) || /^[a-z]/i.test(s)) {
      return true;
    }
    const any = argument(s, /^(is|where|-webkit-any|-moz-any)$/);
    return (
      any !== null &&
      selectors(any).every((a) => anchored(compounds(a).at(-1) ?? ''))
    );
  });
}

/**
 * Whether some `:has()` in the selector is on an element with no anchor.
 * `outer`: the selector is an argument, and its last compound is an element
 * already anchored.
 */
function unanchored(selector: string, outer = false): boolean {
  const parts = compounds(selector);
  return parts.some((compound, i) => {
    const here = anchored(compound) || (outer && i === parts.length - 1);
    return simples(compound).some((s) => {
      if (argument(s, /^has$/) !== null) {
        return !here;
      }
      const inner = argument(s, /^(is|where|not|-webkit-any|-moz-any)$/);
      return (
        inner !== null && selectors(inner).some((a) => unanchored(a, here))
      );
    });
  });
}

/** The selector lists of the style rules, at-rules walked into. */
function heads(css: string): string[] {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split('{')
    .slice(0, -1)
    .map((before) => before.slice(before.search(/[^;{}]*$/)).trim())
    .filter((head) => head && !head.startsWith('@'));
}

describe('the anchor check', () => {
  it.each([
    ':has(~ .b) > .a',
    ':has(> .b)',
    '*:has(.b)',
    ':root:has(.b) .a',
    '.a > :has(.b) .c',
    ':not(:last-child):has(~ .b) > .a',
    ':where(.a, :not(.b)):has(.c)',
    '.a:not(:has(~ .b) > .c)',
    ':is(:has(.b) > .a)',
  ])('flags %s', (selector) => {
    expect(unanchored(selector)).toBe(true);
  });

  it.each([
    '.a:has(~ .b) > .c',
    'div:has(.b)',
    '#a:has(.b)',
    '[data-a]:has(.b)',
    ':where(div, [class]):not(:last-child):has(~ .b) > .a',
    '.a:where(:not(:has(~ .b)))',
    '.a:not(:where(div):has(~ .b))',
    'html:has(.b)',
    '.a::before',
  ])('passes %s', (selector) => {
    expect(unanchored(selector)).toBe(false);
  });
});

/** A Sass URL of a v12 package to its source, so this runs without a build. */
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': path.join(packages, 'v12-styles/src/styles'),
  '@carbon-labs/v12-motion/scss': path.join(packages, 'v12-motion/src/styles'),
};
for (const dir of fs.readdirSync(components)) {
  const pkg = path.join(components, dir, 'package.json');
  if (fs.existsSync(pkg)) {
    const { name } = JSON.parse(fs.readFileSync(pkg, 'utf8'));
    sources[`${name}/scss`] = path.join(components, dir, 'components');
  }
}
const importer = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url === prefix || url.startsWith(`${prefix}/`)) {
        const rest = url.slice(prefix.length + 1) || 'index';
        return pathToFileURL(path.join(dir, rest));
      }
    }
    return null;
  },
};

/** Every v12 stylesheet, by its path under `packages`. */
const sheets = [
  'react/src/v12/components',
  'web-components/src/v12/components',
  'v12-styles/src/styles',
  'v12-motion/src/styles',
].flatMap((root) =>
  (fs.readdirSync(path.join(packages, root), { recursive: true }) as string[])
    .map((f) => `${root}/${f.split(path.sep).join('/')}`)
    .filter(
      (f) =>
        f.endsWith('.scss') &&
        !/\/(node_modules|es|lib|dist|scss|temp-imports)\//.test(f)
    )
);

/**
 * The rules that have an unanchored `:has()` already, by stylesheet. Take a
 * line out once its rule is anchored; add none.
 */
const KNOWN: Record<string, string[]> = {};

describe('the v12 stylesheets', () => {
  it('put :has() only on an element with an anchor', () => {
    const found: Record<string, string[]> = {};
    for (const sheet of sheets) {
      const file = path.join(packages, sheet);
      const { css } = compileString(fs.readFileSync(file, 'utf8'), {
        importers: [importer],
        loadPaths: [nodeModules],
        logger: Logger.silent,
        quietDeps: true,
        url: pathToFileURL(file),
      });
      const bad = heads(css)
        .flatMap(selectors)
        .filter((s) => s.includes(':has(') && unanchored(s))
        .map((s) => s.replace(/\s+/g, ' '));
      if (bad.length) {
        found[sheet] = [...new Set(bad)].sort();
      }
    }
    expect(sheets.length).toBeGreaterThan(100);
    expect(found).toEqual(KNOWN);
  }, 180_000);
});
