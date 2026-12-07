/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The cone chart: small multiples, each a measured line and the range it is
// projected to, as a chart card's plot. It draws on the chart family's plot,
// so this entry loads the chart library (ECharts, a peer).

export {
  ConeChart,
  type ConeChartHandle,
  type ConeChartProps,
} from './components/ConeChart';
export type { ConeMultiple, ConeRange, ConeWords } from './components/model';
