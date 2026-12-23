/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The root entry loads no plot runtime: not the chart library, not its
// renderer, not the chart or GPU motion packages. Two checks: the root's
// whole import graph, as a bundler walks it, and a run-time import with
// those packages stubbed to record a load.

import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it, vi } from 'vitest';

const PLOT_RUNTIME =
  /^(?:echarts|zrender|@carbon-labs\/motion-charts|@carbon-labs\/motion-gpu)(?:\/|$)/;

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

// Each test compiles or imports the entry cold. On a busy CI runner that can
// take longer than the 5s default, so these get room; a real hang still fails.
describe('the root entry', { timeout: 30_000 }, () => {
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
      // Packages stay at their installed paths, as the tests resolve them.
      preserveSymlinks: true,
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
    // The walk went through the motion seam into the motion packages.
    expect(inputs.some((p) => p.includes('motion-core'))).toBe(true);
    expect(
      inputs.filter((p) =>
        /(?:^|\/)(?:echarts|zrender|motion-charts|motion-gpu)\//.test(p)
      )
    ).toEqual([]);
  });

  it('takes the legend and the cursor without the selection kit root', async () => {
    // The two rove through the kit's `./list`, never its root, which sets the
    // selection font on import. Taken alone from this root, as a bundler
    // shakes it, they carry the list model and not the kit's root.
    const result = await build({
      stdin: {
        contents:
          "import { SeriesLegend, MarkCursor, useSeriesLegend } from './index';\n" +
          'console.log(SeriesLegend, MarkCursor, useSeriesLegend);',
        resolveDir: fileURLToPath(new URL('..', import.meta.url)),
        loader: 'ts',
      },
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      platform: 'browser',
      logLevel: 'silent',
      external: ['react', 'react-dom', 'react/*', 'react-dom/*'],
      plugins: [
        {
          name: 'styles',
          setup(b) {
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
    const [output] = Object.values(result.metafile.outputs);
    const kit = Object.keys(output.inputs).filter((p) =>
      p.includes('SelectionKit/')
    );
    expect(kit.some((p) => p.endsWith('SelectionKit/es/list.js'))).toBe(true);
    expect(kit.filter((p) => p.endsWith('SelectionKit/es/index.js'))).toEqual(
      []
    );
  });

  it('loads none of the four packages at run time', async () => {
    const root = await import('../index');
    expect(root.CHART_DESIGN.layout.sm.width).toBe(380);
    expect(typeof root.resolveChartMotion).toBe('function');
    // The legend and the keyboard cursor are in the root, and draw no plot.
    expect(typeof root.useSeriesLegend).toBe('function');
    expect(root.SeriesLegend).toBeTruthy();
    expect(root.MarkCursor).toBeTruthy();
    expect([...loaded]).toEqual([]);
  });

  it('keeps the plot’s files out of its graph', async () => {
    const result = await build({
      entryPoints: [fileURLToPath(new URL('../index.ts', import.meta.url))],
      bundle: true,
      write: false,
      metafile: true,
      format: 'esm',
      platform: 'browser',
      logLevel: 'silent',
      packages: 'external',
      loader: { '.scss': 'empty' },
    });
    const inputs = Object.keys(result.metafile.inputs);
    expect(inputs.some((p) => p.endsWith('components/design.ts'))).toBe(true);
    expect(
      inputs.filter((p) => /(?:^|\/)(?:plot\.ts|components\/plot\/)/.test(p))
    ).toEqual([]);
  });
});
