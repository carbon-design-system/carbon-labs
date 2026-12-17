/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entry exports the chart and its types only, and the sources hold no
// literal color, time or curve: those come from the family's roles and the
// motion tokens through the seam.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * Every source file under a folder.
 *
 * @param dir The folder.
 * @returns The paths.
 */
function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = dir + name;
    return statSync(path).isDirectory()
      ? walk(`${path}/`)
      : /\.(tsx?|scss)$/.test(name)
        ? [path]
        : [];
  });
}

// Importing the entry cold loads the chart runtime; on a busy runner that can
// take longer than the 5s default, so this gets room; a real hang still fails.
describe('the area chart entry', { timeout: 30_000 }, () => {
  it('exports the chart', async () => {
    const root = await import('../index');
    expect(Object.keys(root)).toEqual(['AreaChart']);
  });
});

describe('the area chart sources', () => {
  const dir = fileURLToPath(new URL('../components/', import.meta.url));
  const sources = walk(dir).map((path) => ({
    name: path.slice(dir.length),
    // Comments say things in words; only the code is read.
    code: readFileSync(path, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, ''),
  }));

  it.each(sources)('$name holds no literal color', ({ code }) => {
    expect(code.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi)).toBeNull();
  });

  it.each(sources)('$name holds no literal time or curve', ({ code }) => {
    expect(code.match(/\b\d+(?:\.\d+)?m?s\b|cubic-bezier\(/g)).toBeNull();
  });

  it.each(sources)('$name reads no media query for motion', ({ code }) => {
    expect(code.match(/matchMedia|prefers-reduced-motion/g)).toBeNull();
  });
});
