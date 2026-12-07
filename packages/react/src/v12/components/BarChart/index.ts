/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart: measured and projected bars on the chart family's card.
// Its plot draws through the base's plot entry, so this entry loads the
// chart runtime.

export { BarChart, type BarChartProps } from './components/BarChart';
export type {
  BarChartData,
  BarLabels,
  BarLayout,
  BarOrientation,
  BarProjection,
  BarTarget,
} from './components/types';
