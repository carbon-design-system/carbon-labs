/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// carbon-motion's fill surfaces as one module, at
// `@carbon-labs/v12-motion/gpu`: the textured fill on WebGL, its CPU
// fallback on a 2D canvas, the shapes both take and the capability check.
// The seam's root never re-exports it: only a chart's plot imports this
// entry.
export * from '@carbon-labs/motion-gpu';
