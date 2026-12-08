/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The dot matrix: one value for each row and column, drawn as dots, as a
// chart card's plot. It draws on the chart family's plot, so this entry
// loads the chart library (ECharts, a peer).

export {
  DotMatrix,
  type DotMatrixHandle,
  type DotMatrixProps,
} from './components/DotMatrix';
