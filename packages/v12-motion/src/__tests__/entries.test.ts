/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment node

// The seam's entries: the root never loads the chart library or the chart
// and fill packages, as a bundler walks it; `./charts` and `./gpu` give
// those packages whole.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));

/** What only the chart entries may load. */
const CHART_RUNTIME =
  /^(?:echarts|zrender|@carbon-labs\/motion-charts|@carbon-labs\/motion-gpu)(?:\/|$)/;

describe('the seam’s entries', () => {
  it('keep the chart and fill packages out of the root', async () => {
    const reached: string[] = [];
    const result = await build({
      entryPoints: [path.resolve(here, '../index.ts')],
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
          name: 'chart-runtime',
          setup(b) {
            b.onResolve({ filter: CHART_RUNTIME }, (args) => {
              reached.push(`${args.path} from ${args.importer}`);
              return { path: args.path, external: true };
            });
          },
        },
      ],
    });
    expect(reached).toEqual([]);
    const inputs = Object.keys(result.metafile.inputs);
    // The walk went into the motion packages the root does use.
    expect(inputs.some((p) => p.includes('motion-core'))).toBe(true);
    expect(inputs.some((p) => p.includes('motion-react'))).toBe(true);
    expect(
      inputs.filter((p) =>
        /(?:^|\/)(?:echarts|zrender|motion-charts|motion-gpu)\//.test(p)
      )
    ).toEqual([]);
  });

  it('give chart motion whole at its own subpath', async () => {
    const sub = await import('../charts');
    const charts = await import('@carbon-labs/motion-charts');
    expect(Object.keys(sub).sort()).toEqual(Object.keys(charts).sort());
    for (const name of [
      'createFillLayer',
      'createFrameDriver',
      'revealSchedule',
      'chartMotionTokens',
      'useChartMotionLevel',
      'getPlotRect',
    ] as const) {
      expect(typeof sub[name]).toBe('function');
    }
    expect(sub.CHART_ZLEVEL.fill).toBeGreaterThan(sub.CHART_ZLEVEL.base);
    expect(Object.keys(sub)).not.toContain('motionTokens');
  });

  it('give the fill surfaces whole at their own subpath', async () => {
    const sub = await import('../gpu');
    const gpu = await import('@carbon-labs/motion-gpu');
    expect(Object.keys(sub).sort()).toEqual(Object.keys(gpu).sort());
    for (const name of [
      'createBandFill',
      'createCpuBandFill',
      'detectGpu',
      'latticePitch',
    ] as const) {
      expect(typeof sub[name]).toBe('function');
    }
    expect(Object.keys(sub)).not.toContain('motionTokens');
  });
});
