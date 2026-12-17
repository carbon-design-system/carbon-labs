/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The `./list` entry is the list model alone: importing it sets nothing.
// The package's root sets the selection font, and says so in `sideEffects`.

import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';

const fontSet = vi.hoisted(() => ({ count: 0 }));

vi.mock('@carbon-labs/v12-motion', async (original) => ({
  ...(await original<object>()),
  setSelectionFont: () => {
    fontSet.count += 1;
  },
}));

const pkg = JSON.parse(
  readFileSync(new URL('../package.json', import.meta.url), 'utf8')
);

// Each import compiles the entry cold. On a busy CI runner that can take
// longer than the 5s default, so these get room; a real hang still fails.
describe('the list entry', { timeout: 30_000 }, () => {
  it('gives the list model and sets no font', async () => {
    const list = await import('../list');
    expect(typeof list.useSelectionList).toBe('function');
    expect(typeof list.selectionItemProps).toBe('function');
    expect(fontSet.count).toBe(0);
  });

  it('is the same model the root gives, and the root sets the font', async () => {
    const list = await import('../list');
    const root = await import('../index');
    expect(root.useSelectionList).toBe(list.useSelectionList);
    expect(fontSet.count).toBe(1);
  });

  it('is exported, and only the root is declared to have side effects', () => {
    expect(pkg.exports['./list']).toEqual({
      types: './es/list.d.ts',
      import: './es/list.js',
      require: './lib/list.js',
    });
    expect(pkg.labs.entries).toContain('list.ts');
    expect(pkg.sideEffects).toEqual([
      './es/index.js',
      './lib/index.js',
      '*.scss',
      '*.css',
    ]);
  });
});
