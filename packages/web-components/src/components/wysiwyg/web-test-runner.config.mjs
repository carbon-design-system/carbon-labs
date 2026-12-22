/**
 * @license
 *
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Runs tests against source files through Vite, so no build is needed first.
// Styles are compiled the same way as in Storybook (.storybook/main.js).
import {
  vitePlugin,
  removeViteLogging,
} from '@remcovaes/web-test-runner-vite-plugin';
import postcss from 'rollup-plugin-postcss';
import postcssLit from 'rollup-plugin-postcss-lit';

export default {
  concurrency: 1,
  files: ['__tests__/**/*.test.js'],
  filterBrowserLogs: removeViteLogging,
  plugins: [
    vitePlugin({
      plugins: [
        postcss(),
        postcssLit({
          include: ['**/*.scss', '**/*.scss?*'],
          exclude: ['**/*.js', '**/*.scss.js'],
        }),
      ],
      // No dependency pre-bundling. Discovering deps mid-run makes Vite
      // re-bundle and invalidate modules the browser is already loading, which
      // fails cold runs such as CI. Every dependency here ships ES modules.
      // Pre-bundling also breaks @open-wc/testing's dynamic import of the test
      // runner's websocket module.
      optimizeDeps: { noDiscovery: true, include: [] },
    }),
  ],
};
