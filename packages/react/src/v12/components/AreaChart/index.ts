/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The area chart: measured and projected areas over time on the chart
// family's card. Its plot draws through the base's plot entry, so this entry
// loads the chart runtime.

export { AreaChart, type AreaChartProps } from './components/AreaChart';
export type {
  AreaChartData,
  AreaFill,
  AreaLabels,
  AreaLegend,
  AreaRange,
  AreaRegion,
} from './components/types';
