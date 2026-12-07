/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The radial chart's sources: colors come from the base's roles and palette,
// times and curves from the motion seam, never literals. Only the code is
// read; comments say things in words.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../components/', import.meta.url));
const sources = [root, `${root}shared/`].flatMap((dir) =>
  readdirSync(dir)
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => ({
      name: dir.endsWith('shared/') ? `shared/${name}` : name,
      code: readFileSync(dir + name, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, ''),
    }))
);

describe('the radial chart sources', () => {
  it('has sources to read', () => {
    expect(sources.length).toBeGreaterThan(6);
  });

  it.each(sources)('$name holds no literal color', ({ code }) => {
    expect(code.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi)).toBeNull();
  });

  it.each(sources)('$name holds no literal time or curve', ({ code }) => {
    expect(code.match(/\b\d+(?:\.\d+)?m?s\b|cubic-bezier\(/g)).toBeNull();
  });

  it.each(sources)('$name reads no media query for motion', ({ code }) => {
    expect(code.match(/matchMedia|prefers-reduced-motion/g)).toBeNull();
  });

  it('gives every file the Apache header', () => {
    for (const dir of [root, `${root}shared/`]) {
      for (const name of readdirSync(dir).filter((n) =>
        /\.(tsx?|scss)$/.test(n)
      )) {
        expect(readFileSync(dir + name, 'utf8')).toMatch(
          /Apache-2\.0 license found in the/
        );
      }
    }
  });

  it('lists in the manifest what it takes from the motion seam', () => {
    const taken = new Set<string>();
    for (const { code } of sources) {
      for (const match of code.matchAll(
        /import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*'@carbon-labs\/v12-motion(?:\/[\w-]+)?'/g
      )) {
        for (const part of match[1].split(',')) {
          const name = part
            .trim()
            .replace(/^type\s+/, '')
            .split(/\s+as\s+/)[0];
          if (name) {
            taken.add(name);
          }
        }
      }
    }
    const manifest = JSON.parse(
      readFileSync(
        fileURLToPath(
          new URL('../../../../../../../v12.manifest.json', import.meta.url)
        ),
        'utf8'
      )
    ) as { items: { id: string; motion: string[] }[] };
    const row = manifest.items.find((c) => c.id === 'radial-chart');
    expect(taken.size).toBeGreaterThan(0);
    expect(row?.motion).toEqual([...taken].sort());
  });
});
