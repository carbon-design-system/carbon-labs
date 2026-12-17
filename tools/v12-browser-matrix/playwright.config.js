/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// One config for every project. Run it through `bin/matrix.js` (`yarn
// v12:matrix`), which checks that a Storybook answers at BASE_URL (it never
// starts one), picks the projects, sets MATRIX_OUT and compares the findings
// with known.json.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import { launchOptionsFor } from './src/browsers.js';
import { PROJECTS } from './src/projects.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = process.env.MATRIX_OUT ?? path.join(here, 'results');
process.env.MATRIX_OUT = out;

const baseURL = (
  process.env.MATRIX_BASE_URL ??
  process.env.BASE_URL ??
  'http://localhost:6018'
).replace(/\/$/, '');

export default defineConfig({
  testDir: './src',
  outputDir: path.join(out, 'test-results'),
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.MATRIX_WORKERS ? Number(process.env.MATRIX_WORKERS) : 3,
  timeout: 180000,
  reporter: [
    ['list'],
    ['json', { outputFile: path.join(out, 'playwright-results.json') }],
  ],
  use: { baseURL, headless: true },
  projects: Object.entries(PROJECTS).map(([name, spec]) => {
    const launch = launchOptionsFor(spec.engine) ?? {};
    return {
      name,
      testMatch: spec.spec,
      use: {
        browserName: spec.engine,
        ...(spec.channel ? { channel: spec.channel } : {}),
        launchOptions: spec.channel === 'chrome' ? {} : launch,
      },
    };
  }),
});
