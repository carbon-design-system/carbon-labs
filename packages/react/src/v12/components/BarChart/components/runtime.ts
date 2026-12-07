/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The bar chart's runtime: the base's bar parts. Its hover is the plot's
// hover layer, so it needs nothing more from the chart library. Registered
// when a plot mounts, never when this module loads.

import {
  registerBarPlot,
  type PlotRegistration,
} from '@carbon-labs/react-charts/plot';

/** Registers the parts a bar chart draws with. */
export const registerBarChartPlot: PlotRegistration = () => registerBarPlot();
