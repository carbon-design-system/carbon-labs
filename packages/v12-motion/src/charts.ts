/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// carbon-motion's chart motion as one module, at
// `@carbon-labs/v12-motion/charts`: the chart binding, the reveal, the fill
// layer, the frame driver, the easing bridge and the chart's motion level.
// It loads ECharts (a peer), so the seam's root never re-exports it: only a
// chart's plot imports this entry.
export * from '@carbon-labs/motion-charts';
