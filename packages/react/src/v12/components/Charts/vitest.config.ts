/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Lane packages are workspace links; they, and the motion packages
  // behind the seam, run inline. The card's test renders in jsdom (its
  // file says so); the rest run in node.
  resolve: { preserveSymlinks: true },
  test: {
    environment: 'node',
    // The root-entry test imports the whole entry (motion packages run
    // inline), which can take well past vitest's 5s default on a busy CI
    // runner.
    testTimeout: 30_000,
    include: ['__tests__/**/*.test.{ts,tsx}'],
    server: {
      deps: {
        inline: [
          /@carbon-labs\/motion-/,
          /@carbon-labs\/v12-/,
          /@carbon-labs\/react-/,
        ],
      },
    },
  },
});
