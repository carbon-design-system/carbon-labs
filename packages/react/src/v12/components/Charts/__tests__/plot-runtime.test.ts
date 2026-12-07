/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The chart runtime: nothing registers when the plot entry loads, each
// family registers its own parts once, and a mounted chart leaves nothing
// behind.

import { CustomChart } from 'echarts/charts';
import { GridComponent } from 'echarts/components';
import { getInstanceByDom } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installPlotDom, type PlotDom } from './plot-dom';

const used = vi.hoisted(() => [] as unknown[][]);

vi.mock('echarts/core', async (original) => {
  const core = await original<typeof import('echarts/core')>();
  return {
    ...core,
    use: (parts: unknown) => {
      used.push([parts].flat());
      core.use(parts as Parameters<typeof core.use>[0]);
    },
  };
});

let dom: PlotDom;
beforeEach(() => {
  used.length = 0;
  vi.resetModules();
  dom = installPlotDom();
});
afterEach(() => {
  dom.restore();
  document.body.innerHTML = '';
});

describe('the plot entry', () => {
  it('registers nothing when it loads', async () => {
    const plot = await import('../plot');
    expect(typeof plot.registerBarPlot).toBe('function');
    expect(used).toEqual([]);
    // The first import loads the chart library and the plot's hover, from
    // source: on a busy machine it can outrun the default.
  }, 30_000);
});

describe('a family’s registration', () => {
  it('registers only its own parts', async () => {
    const plot = await import('../plot');
    plot.registerBarPlot();
    expect(used).toEqual([[CustomChart, GridComponent, CanvasRenderer]]);
    used.length = 0;
    plot.registerConePlot();
    expect(used).toEqual([[CustomChart, GridComponent, CanvasRenderer]]);
    for (const register of [
      plot.registerAreaPlot,
      plot.registerMatrixPlot,
      plot.registerRadialPlot,
    ]) {
      used.length = 0;
      register();
      expect(used).toEqual([[CustomChart, CanvasRenderer]]);
    }
  });

  it('runs once however often it is called', async () => {
    const plot = await import('../plot');
    plot.registerBarPlot();
    plot.registerBarPlot();
    plot.registerBarPlot();
    expect(used).toHaveLength(1);
  });
});

describe('mountPlot', () => {
  it('registers, mounts on the element and watches its size', async () => {
    const { mountPlot } = await import('../components/plot/runtime');
    const plot = await import('../plot');
    const el = document.body.appendChild(document.createElement('div'));
    const mounted = mountPlot(el, plot.registerBarPlot);
    expect(used).toHaveLength(1);
    expect(getInstanceByDom(el)).toBe(mounted.chart);
    expect(mounted.chart.getWidth()).toBe(400);
    expect(dom.live().resize).toBe(1);
    mounted.dispose();
  });

  it('leaves no observer, instance or canvas behind', async () => {
    const { mountPlot } = await import('../components/plot/runtime');
    const plot = await import('../plot');
    const el = document.body.appendChild(document.createElement('div'));
    const mounted = mountPlot(el, plot.registerBarPlot);
    mounted.chart.setOption({
      xAxis: { type: 'value' },
      yAxis: { type: 'value' },
      series: [],
    });
    mounted.chart.getZr().flush();
    expect(el.querySelectorAll('canvas').length).toBeGreaterThan(0);
    mounted.dispose();
    expect(mounted.chart.isDisposed()).toBe(true);
    expect(getInstanceByDom(el)).toBeUndefined();
    expect(dom.live().resize).toBe(0);
    expect(el.querySelectorAll('canvas')).toHaveLength(0);
    // A second disposal is harmless.
    mounted.dispose();
  });

  it('replaces an instance already on the element', async () => {
    const { mountPlot } = await import('../components/plot/runtime');
    const plot = await import('../plot');
    const el = document.body.appendChild(document.createElement('div'));
    const first = mountPlot(el, plot.registerBarPlot);
    const second = mountPlot(el, plot.registerBarPlot);
    expect(first.chart.isDisposed()).toBe(true);
    expect(getInstanceByDom(el)).toBe(second.chart);
    second.dispose();
  });
});
