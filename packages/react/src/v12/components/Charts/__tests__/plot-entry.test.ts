/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The plot entry is where the plot runtime loads: the chart library and the
// chart and fill motion, each reached through the motion seam's own
// entries and never by a deep import. One family's registration can be
// taken without the others' parts.

import { fileURLToPath } from 'node:url';
import { build, type Metafile } from 'esbuild';
import { describe, expect, it } from 'vitest';

const here = (file: string) => fileURLToPath(new URL(file, import.meta.url));

/**
 * Bundles a module the way a bundler walks it.
 *
 * @param contents The module's source.
 * @param external What to leave out of the walk.
 * @returns The modules it reached, and what it left out.
 */
async function walk(
  contents: string,
  external: string[] = []
): Promise<{ inputs: string[]; imports: string[]; meta: Metafile }> {
  const result = await build({
    stdin: { contents, resolveDir: here('.'), loader: 'ts' },
    bundle: true,
    write: false,
    metafile: true,
    minify: true,
    treeShaking: true,
    format: 'esm',
    platform: 'browser',
    logLevel: 'silent',
    // Packages stay at their installed paths, as the tests resolve them.
    preserveSymlinks: true,
    external: ['react', 'react-dom', 'react/*', 'react-dom/*', ...external],
    loader: { '.scss': 'empty', '.css': 'empty' },
  });
  const meta = result.metafile;
  const [output] = Object.values(meta.outputs);
  return {
    inputs: Object.keys(output.inputs).filter(
      (p) => output.inputs[p].bytesInOutput > 0
    ),
    imports: output.imports.map((i) => i.path),
    meta,
  };
}

describe('the plot entry', () => {
  it('loads the chart library and the chart and fill motion', async () => {
    const { inputs } = await walk(`export * from '../plot';`);
    for (const part of [
      /node_modules\/echarts\//,
      /node_modules\/zrender\//,
      /@carbon-labs\/motion-charts\//,
      /@carbon-labs\/motion-gpu\//,
    ]) {
      expect(inputs.some((p) => part.test(p))).toBe(true);
    }
  });

  it('reaches the motion packages only through the seam', async () => {
    const { imports } = await walk(`export * from '../plot';`, [
      '@carbon-labs/*',
      'echarts',
      'echarts/*',
      'zrender',
      'zrender/*',
    ]);
    const motion = imports.filter((p) => /motion/.test(p)).sort();
    expect(motion).toContain('@carbon-labs/v12-motion/charts');
    expect(motion).toContain('@carbon-labs/v12-motion/gpu');
    expect(
      motion.filter((p) => !p.startsWith('@carbon-labs/v12-motion'))
    ).toEqual([]);
    // The chart library by its public entries.
    expect(imports.filter((p) => /^(echarts|zrender)/.test(p)).sort()).toEqual([
      'echarts/charts',
      'echarts/components',
      'echarts/core',
      'echarts/renderers',
    ]);
  });

  it('lets a family take its registration without the others’ parts', async () => {
    const take = (name: string) =>
      walk(`import { ${name} } from '../components/plot/runtime'; ${name}();`);
    const grid = /echarts\/lib\/component\/grid\//;
    const bar = await take('registerBarPlot');
    const radial = await take('registerRadialPlot');
    expect(bar.inputs.some((p) => grid.test(p))).toBe(true);
    expect(radial.inputs.some((p) => grid.test(p))).toBe(false);
    expect(radial.inputs.length).toBeLessThan(bar.inputs.length);
  });
});
