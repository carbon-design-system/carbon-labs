/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { defineConfig } from 'vitest/config';

export default defineConfig({
  // The v12 packages are workspace links; they, and the motion packages
  // behind the seam, run inline.
  resolve: { preserveSymlinks: true },
  test: {
    environment: 'node',
    include: ['__tests__/**/*.test.{ts,tsx}'],
    server: {
      deps: {
        inline: [
          /@carbon-labs\/motion-/,
          /@carbon-labs\/v12-motion/,
          /@carbon-labs\/react-/,
          /@carbon-labs\/motion-icons-core/,
          /@carbon-labs\/wc-motion-icons/,
        ],
      },
    },
  },
});
