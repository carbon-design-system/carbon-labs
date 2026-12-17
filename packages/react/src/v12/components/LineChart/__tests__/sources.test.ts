/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The entry exports the chart and its props type only, and the chart is a
// thin one: it holds no literal color, time or curve, and draws nothing
// itself.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Importing the entry cold loads the chart runtime; on a busy runner that can
// take longer than the 5s default, so this gets room; a real hang still fails.
describe('the line chart entry', { timeout: 30_000 }, () => {
  it('exports the chart', async () => {
    const root = await import('../index');
    expect(Object.keys(root)).toEqual(['LineChart']);
  });
});

describe('the line chart sources', () => {
  const dir = fileURLToPath(new URL('../components/', import.meta.url));
  const sources = readdirSync(dir).map((name) => ({
    name,
    // Comments say things in words; only the code is read.
    code: readFileSync(dir + name, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, ''),
  }));

  it('is one component file', () => {
    expect(sources.map((s) => s.name)).toEqual(['LineChart.tsx']);
  });

  it.each(sources)(
    '$name holds no literal color, time or curve',
    ({ code }) => {
      expect(
        code.match(
          /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(|\b\d+(?:\.\d+)?m?s\b|cubic-bezier\(/gi
        )
      ).toBeNull();
    }
  );

  it.each(sources)('$name draws nothing of its own', ({ code }) => {
    expect(code.match(/echarts|zrender|setOption/g)).toBeNull();
  });
});
