/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The chart library's runtime, one registration per chart family. The
// library's core registers nothing: each family names the parts it draws
// with, so a page loads only those. Every family draws its marks as custom
// series on the canvas renderer; the bars and the cones sit on a grid.
//
// A registration runs when a plot mounts, never when this module loads: the
// package's only side effects are its stylesheets. The library is a peer, so
// the parts land in the registry the motion seam's chart entry reads.

// @carbon-explore chart-library — Charts draw on ECharts, each mark a custom series, with only the parts a chart family uses registered when its plot mounts. TBD
import { CustomChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import {
  getInstanceByDom,
  init,
  use as registerParts,
  type EChartsType,
} from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';

/** The chart families that share the plot. */
export type PlotFamily = 'bar' | 'area' | 'matrix' | 'radial' | 'cone';

/** A function that registers one family's parts. */
export type PlotRegistration = () => void;

/** The chart instance a plot draws on. */
export type PlotChart = EChartsType;

const registered = new Set<PlotFamily>();

/**
 * Registers a family's parts, once.
 *
 * @param family The family.
 * @param parts Its parts, read only on the first call.
 */
function register(
  family: PlotFamily,
  parts: () => Parameters<typeof registerParts>[0]
): void {
  if (registered.has(family)) {
    return;
  }
  registered.add(family);
  registerParts(parts());
}

/** Bars: marks on a value grid. */
export const registerBarPlot: PlotRegistration = () =>
  register('bar', () => [CustomChart, GridComponent, CanvasRenderer]);

/** Areas: marks placed in the chart's own px. */
export const registerAreaPlot: PlotRegistration = () =>
  register('area', () => [CustomChart, CanvasRenderer]);

/** The dot matrix: marks placed in the chart's own px. */
export const registerMatrixPlot: PlotRegistration = () =>
  register('matrix', () => [CustomChart, CanvasRenderer]);

/** Radials: marks placed in the chart's own px. */
export const registerRadialPlot: PlotRegistration = () =>
  register('radial', () => [CustomChart, CanvasRenderer]);

/** Cones: one time grid per small multiple. */
export const registerConePlot: PlotRegistration = () =>
  register('cone', () => [CustomChart, GridComponent, CanvasRenderer]);

/** A mounted chart: the instance, and how to take it down. */
export interface MountedPlot {
  chart: PlotChart;
  /** Stops watching the element's size and disposes of the chart. */
  dispose(): void;
}

/**
 * Mounts a chart on an element, sized to it. A resize is a layout
 * correction, not a data change: the chart takes the new size at once. An
 * instance already on the element (a remount in development) is disposed
 * of first, so two canvases never share one element.
 *
 * @param el The plot's element.
 * @param register The family's registration.
 * @returns The chart, and its disposal.
 */
export function mountPlot(
  el: HTMLElement,
  register: PlotRegistration
): MountedPlot {
  register();
  getInstanceByDom(el)?.dispose();
  const chart = init(el);
  const observer =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          // The observer also fires once when it starts; a resize to the
          // same size would end every running entrance.
          if (
            chart.isDisposed() ||
            (el.clientWidth === chart.getWidth() &&
              el.clientHeight === chart.getHeight())
          ) {
            return;
          }
          chart.resize({ animation: { duration: 0 } });
        });
  observer?.observe(el);
  return {
    chart,
    dispose() {
      observer?.disconnect();
      if (!chart.isDisposed()) {
        chart.dispose();
      }
    },
  };
}
