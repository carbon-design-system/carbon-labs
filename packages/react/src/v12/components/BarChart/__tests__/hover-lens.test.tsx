/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The bar chart asks for the dot lens on its projected bars, and holds it
// off while the keyboard cursor is on a slot or a tap has pinned one: the
// lift and the pip carry the hover then.

import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { PlotOptions } from '@carbon-labs/react-charts/plot';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BarChartStory as BarChart } from '../components/BarChart';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { SERIES } from '../components/option';
import { installPlotDom, type PlotDom } from './plot-dom';

const seen = vi.hoisted(() => ({ options: [] as unknown[] }));

vi.mock('@carbon-labs/react-charts/plot', async (original) => {
  const real =
    await original<typeof import('@carbon-labs/react-charts/plot')>();
  return {
    ...real,
    usePlot: (options: PlotOptions<unknown>) => {
      seen.options.push(options);
      return real.usePlot(options);
    },
  };
});

const latest = () =>
  seen.options[seen.options.length - 1] as PlotOptions<never>;

const { single } = CHART_FIXTURES.bar;

function mount() {
  const { card, data, format } = single.sizes.sm;
  render(
    <div className="cds--v12-light">
      <BarChart
        title={card.eyebrow}
        metric={card.metric}
        headline={card.headline}
        series={data.series}
        now={data.now}
        domain={data.domain}
        ticks={data.ticks}
        format={{ ...format, x: () => 'slot' }}
      />
    </div>
  );
}

let dom: PlotDom;
beforeEach(() => {
  seen.options = [];
  dom = installPlotDom();
  Element.prototype.getAnimations ??= () => [];
  (globalThis as { DOMMatrixReadOnly?: unknown }).DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  };
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

describe('the bar chart’s dot lens', () => {
  // Catches the bar chart not asking for the lens: its projected bars would
  // never move under the pointer.
  it('asks for the lens on its projected bars', () => {
    mount();
    expect(latest().fill?.lens).toBe(true);
    expect(latest().lensOff).toBe(false);
  });

  // Catches the keyboard cursor sharing the stage with the pointer's lens.
  it('holds the lens off while the keyboard cursor is on a slot', () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    expect(latest().lensOff).toBe(true);
    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    return vi.waitFor(() => expect(latest().lensOff).toBe(false));
  });

  // Catches a tap's pin leaving a mark pushed under the pinned tooltip.
  it('holds the lens off while a tap has pinned a slot', () => {
    mount();
    const plot = screen.getByRole('img');
    const e = new Event('pointerdown', { bubbles: true });
    Object.defineProperty(e, 'pointerType', { value: 'touch' });
    act(() => {
      plot.dispatchEvent(e);
      (
        getInstanceByDom(plot)! as unknown as {
          trigger: (type: string, event: unknown) => void;
        }
      ).trigger('click', { seriesId: SERIES.hover, dataIndex: 1 });
    });
    expect(latest().lensOff).toBe(true);
  });
});
