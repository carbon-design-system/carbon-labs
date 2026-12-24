/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The plot's shared pieces, for the chart family's packages: the chart
// runtime per family, the plot itself (its entrance, its data changes, its
// colors), the projected marks' fill, and the plot's hover (its tooltip,
// rule, pips and wash). Only this entry loads the chart
// library and the chart and fill motion; the root entry never does.

export { Plot, type PlotHandle, type PlotProps } from './components/plot/Plot';
export { useChartClock, type ChartClockPort } from './components/clock';
export {
  usePlot,
  type PlotApi,
  type PlotContext,
  type PlotFillSpec,
  type PlotMark,
  type PlotOption,
  type PlotOptions,
} from './components/plot/usePlot';
export {
  registerAreaPlot,
  registerBarPlot,
  registerConePlot,
  registerMatrixPlot,
  registerRadialPlot,
  type PlotChart,
  type PlotFamily,
  type PlotRegistration,
} from './components/plot/runtime';
export {
  enterFrom,
  revealTiming,
  type Reveal,
  type RevealClock,
  type RevealPhaseTiming,
  type RevealTiming,
} from './components/plot/reveal';
export {
  useChartHover,
  type ChartHover,
  type ChartHoverBandBox,
  type ChartHoverOptions,
  type ChartHoverPip,
  type ChartHoverRow,
  type ChartHoverRule,
  type ChartHoverSource,
  type ChartHoverTarget,
} from './components/plot/hover';
export {
  ChartHoverBand,
  ChartHoverLayer,
  ChartHoverRules,
  fitPip,
  type ChartGlideClock,
  type ChartHoverBandProps,
  type ChartHoverLayerProps,
  type ChartHoverRulesProps,
  type ChartPipMotion,
} from './components/plot/ChartHoverLayer';
export {
  seriesShapes,
  withRevealFront,
  type ShapeExtras,
} from './components/plot/shapes';
export {
  fillOutline,
  fillPitch,
  fitOutline,
  roundRectPerimeter,
  solidFillColor,
  type FillFalloff,
  type FillOutline,
} from './components/plot/look';
export type { FillTier } from './components/plot/fill';
export type { PlotSkin } from './components/plot/skin';
