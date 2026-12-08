/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The status card loads no plot runtime: not the chart library, not its
// renderer, not the chart or GPU motion packages, not the chart base's plot
// entry. Two checks: the entry's whole import graph, as a bundler walks it,
// and a run-time import with those packages stubbed to record a load. A third
// reads the sources: colors and times come from tokens, never literals.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it, vi } from 'vitest';

const PLOT_RUNTIME =
  /^(?:echarts|zrender|@carbon-labs\/motion-charts|@carbon-labs\/motion-gpu|@carbon-labs\/react-charts\/plot)(?:\/|$)/;

const loaded = vi.hoisted(() => new Set<string>());

vi.mock('echarts', () => {
  loaded.add('echarts');
  return {};
});
vi.mock('echarts/core', () => {
  loaded.add('echarts/core');
  return {};
});
vi.mock('zrender', () => {
  loaded.add('zrender');
  return {};
});
vi.mock('@carbon-labs/motion-charts', () => {
  loaded.add('@carbon-labs/motion-charts');
  return {};
});
vi.mock('@carbon-labs/motion-gpu', () => {
  loaded.add('@carbon-labs/motion-gpu');
  return {};
});
vi.mock('@carbon-labs/react-charts/plot', () => {
  loaded.add('@carbon-labs/react-charts/plot');
  return {};
});

// Each test compiles or imports the entry cold. On a busy CI runner that can
// take longer than the 5s default, so these get room; a real hang still fails.
describe('the status card entry', { timeout: 30_000 }, () => {
  it('imports nothing of the plot runtime, through any package', async () => {
    const reached: string[] = [];
    const result = await build({
      entryPoints: [fileURLToPath(new URL('../index.ts', import.meta.url))],
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      platform: 'browser',
      logLevel: 'silent',
      external: ['react', 'react-dom', 'react/*', 'react-dom/*'],
      plugins: [
        {
          name: 'plot-runtime',
          setup(b) {
            b.onResolve({ filter: PLOT_RUNTIME }, (args) => {
              reached.push(`${args.path} from ${args.importer}`);
              return { path: args.path, external: true };
            });
            b.onResolve({ filter: /\.s?css$/ }, (args) => ({
              path: args.path,
              namespace: 'style',
            }));
            b.onLoad({ filter: /.*/, namespace: 'style' }, () => ({
              contents: '',
              loader: 'js',
            }));
          },
        },
      ],
    });
    expect(reached).toEqual([]);
    const inputs = Object.keys(result.metafile.inputs);
    // The walk went through the chart base and the motion seam.
    expect(inputs.some((p) => /Charts\/(?:es|index)/.test(p))).toBe(true);
    expect(inputs.some((p) => p.includes('motion-core'))).toBe(true);
    expect(
      inputs.filter((p) =>
        /(?:^|\/)(?:echarts|zrender|motion-charts|motion-gpu)\//.test(p)
      )
    ).toEqual([]);
    expect(inputs.filter((p) => /Charts\/(?:es\/)?plot\./.test(p))).toEqual([]);
  });

  it('loads none of them at run time', async () => {
    const root = await import('../index');
    expect(Object.keys(root)).toEqual(['StatusCard', 'StatusCardGroup']);
    expect([...loaded]).toEqual([]);
  });
});

describe('the status card sources', () => {
  const dir = fileURLToPath(new URL('../components/', import.meta.url));
  const sources = readdirSync(dir).map((name) => ({
    name,
    // Comments say things in words; only the code is read.
    code: readFileSync(dir + name, 'utf8')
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
