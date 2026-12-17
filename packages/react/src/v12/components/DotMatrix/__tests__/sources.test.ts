/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The package's entry, and what its sources may hold: colors and times come
// from the chart base, its tokens and its palette, never from a literal.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

describe('the dot matrix entry', () => {
  it('exports the component alone', async () => {
    const root = await import('../index');
    expect(Object.keys(root)).toEqual(['DotMatrix']);
    // The whole chart runtime loads with it, so the first import is slow.
  }, 60_000);
});

/**
 * The code files under a folder, comments left out: comments say things in
 * words, and only the code is read.
 *
 * @param dir The folder, as a path.
 * @returns Each file's name and code.
 */
function sourcesIn(dir: string) {
  return readdirSync(dir)
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => ({
      name,
      code: readFileSync(dir + name, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, ''),
    }));
}

const own = fileURLToPath(new URL('../components/', import.meta.url));
const shared = fileURLToPath(new URL('../components/shared/', import.meta.url));
const sources = [...sourcesIn(own), ...sourcesIn(shared)];

describe('the dot matrix sources', () => {
  it('finds its files', () => {
    expect(sources.length).toBeGreaterThanOrEqual(8);
  });

  it.each(sources)('$name holds no literal color', ({ code }) => {
    expect(
      code.match(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(\s*\d/gi)
    ).toBeNull();
  });

  it.each(sources)('$name holds no literal time or curve', ({ code }) => {
    expect(code.match(/\b\d+(?:\.\d+)?m?s\b|cubic-bezier\(/g)).toBeNull();
  });

  it.each(sources)('$name reads no media query for motion', ({ code }) => {
    expect(code.match(/matchMedia|prefers-reduced-motion/g)).toBeNull();
  });

  it('keeps the stylesheet free of times and curves', () => {
    const css = readFileSync(own + 'dot-matrix.scss', 'utf8');
    expect(
      css.match(/\b\d+(?:\.\d+)?m?s\b|cubic-bezier\(|transition|animation/g)
    ).toBeNull();
  });

  it.each(sourcesIn(shared))(
    '$name names nothing matrix-specific',
    ({ code }) => {
      expect(code.match(/matrix|Matrix|weekday|column|\brow\b/g)).toBeNull();
    }
  );
});
