/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The projected areas as the plot draws them: each series a dotted line in
// its own color over a solid of its hue at a low alpha, down to the baseline;
// the line holds its contrast against the page and the card in both themes,
// the fills of many series laid over each other stay apart, and what is not
// projected (the measured wash and line) is drawn as it was. Read from the
// option's own render functions, with the motion level at none.

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartSeries } from '@carbon-labs/react-charts';
import {
  LINE_WIDTH,
  PALETTE_NEUTRALS,
  paletteColor,
  contrastRatio,
  oklchToHex,
  paletteOther,
  paletteRatios,
  paletteSurfaces,
  paletteSeriesByMark,
} from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { AreaChartProps } from '../index';
import { AreaChartStory as AreaChart } from '../components/AreaChart';
import { closeToBase, washStops, type Px } from '../components/geometry';
import { areaModel } from '../components/model';
import { SERIES } from '../components/option';
import { PROJECTED_ALPHA, WASH_ALPHA } from '../components/text';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from './plot-dom';

const { area } = CHART_FIXTURES.area;

/** The hex of a neutral step, by its place among the small marks'. */
const neutral = (theme: 'light' | 'dark', step: 'first' | 'last') => {
  const { small } = PALETTE_NEUTRALS[theme];
  return paletteColor(small[step === 'first' ? 0 : small.length - 1]);
};

/** The fixture's series and more like them, `count` in all. */
function more(base: readonly ChartSeries[], count: number): ChartSeries[] {
  return Array.from({ length: count }, (_, k) => {
    return (
      base[k] ?? {
        id: `extra-${k}`,
        label: `Extra ${k + 1}`,
        points: base[0].points.map((p) => ({
          x: p.x,
          y: Math.round(p.y * (0.1 + 0.02 * k) * 10) / 10,
          basis: p.basis,
        })),
      }
    );
  });
}

function propsOf(count: number): AreaChartProps {
  const { card, data, format } = area.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: more(data.series, count),
    now: data.now,
    regions: data.regions,
    format: { ...format, x: () => 'slot' },
    // The hues are asked for: one or two series are neutral without it.
    seriesColors: 'category',
  };
}

let dom: PlotDom;

beforeEach(() => {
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

type Loose = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

const api = {
  coord: ([x, y]: number[]) => [x, y],
  getWidth: () => 400,
  getHeight: () => 300,
};

/** `rgba(r,g,b,a)` as its parts. */
function parts(color: string): { hex: string; a: number } {
  const m = /rgba?\(([^)]+)\)/.exec(color);
  expect(m, color).not.toBeNull();
  const [r, g, b, a = '1'] = m![1].split(',').map((v) => v.trim());
  const h = (v: string) => Number(v).toString(16).padStart(2, '0');
  return { hex: `#${h(r)}${h(g)}${h(b)}`, a: Number(a) };
}

/** One series' drawn items at rest. */
function drawn(name: string, id: string): Loose {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const all = (chart.getOption() as Loose).series as Loose[];
  const series = all.find((s) => s.id === name)!;
  const index = series.data.findIndex((d: Loose) => d.id === id);
  expect(index, `${name} ${id}`).toBeGreaterThanOrEqual(0);
  return series.renderItem({ dataIndex: index }, api);
}

/** The chart's series ids in order, Other last. */
const idsOf = (count: number) => {
  const model = areaModel(propsOf(count) as never);
  return model.lines.map((l) => l.id);
};

describe.each(['light', 'dark'] as const)(
  'the projected areas in the %s theme',
  (theme) => {
    const mount = (count: number) =>
      render(
        <div className={`cds--v12-${theme}`}>
          <div data-motion-level="none">
            <AreaChart {...propsOf(count)} />
          </div>
        </div>
      );
    const { card, page } = paletteSurfaces(theme);
    const cardHex = oklchToHex(card);

    it.each([1, 2, 4, 12])(
      'draw %i series each as a dotted line over a solid of its hue',
      (count) => {
        mount(count);
        const n = Math.min(count, 10);
        const small = paletteSeriesByMark(theme, n).small;
        const large = paletteSeriesByMark(theme, n).large;
        const ids = idsOf(count);
        ids.forEach((id, i) => {
          const group = drawn(SERIES.projected, id);
          const other = count > 9 && i === ids.length - 1;
          const line = group.children.find((c: Loose) => c.name === 'top');
          const fill = group.children.find((c: Loose) => c.name === 'body');
          // The dotted line: round dots the measured line's width, in the
          // series' own line color (the neutral for Other).
          expect(line.type).toBe('polyline');
          expect(line.style.lineDash).toEqual([0, 4]);
          expect(line.style.lineCap).toBe('round');
          expect(line.style.lineWidth).toBe(LINE_WIDTH);
          expect(line.style.stroke).toBe(
            other ? paletteOther(theme) : small[i]
          );
          // The solid: its hue at the projected alpha, flat, no stroke.
          expect(fill.type).toBe('polygon');
          expect(fill.style.stroke).toBeNull();
          const paint = parts(fill.style.fill);
          expect(paint.hex).toBe(other ? paletteOther(theme) : large[i]);
          expect(paint.a).toBeCloseTo(PROJECTED_ALPHA, 3);
          // From the line down to the baseline: the polygon closes on it.
          const top = line.shape.points as Px[];
          expect(fill.shape.points).toEqual(closeToBase(top, 300 - 24));
        });
      }
    );

    it('draws one or two series in the neutrals unless hues are asked for', () => {
      render(
        <div className={`cds--v12-${theme}`}>
          <div data-motion-level="none">
            <AreaChart {...propsOf(2)} seriesColors={undefined} />
          </div>
        </div>
      );
      const lines = idsOf(2).map(
        (id) =>
          drawn(SERIES.projected, id).children.find(
            (c: Loose) => c.name === 'top'
          ).style.stroke
      );
      expect(lines).toEqual([neutral(theme, 'first'), neutral(theme, 'last')]);
      for (const ink of lines) {
        expect(contrastRatio(ink, card)).toBeGreaterThanOrEqual(3);
      }
    });

    it('keeps the dotted line at 3:1 or more against the page and the card, for all ten drawn', () => {
      for (const ink of paletteSeriesByMark(theme, 10).small) {
        expect(contrastRatio(ink, card)).toBeGreaterThanOrEqual(3);
        expect(contrastRatio(ink, page)).toBeGreaterThanOrEqual(3);
        expect(paletteRatios(ink, theme).min).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(paletteOther(theme), card)).toBeGreaterThanOrEqual(
        3
      );
    });

    it('keeps the areas of many series apart: each fill shows against the card, and all ten over each other stay translucent', () => {
      const a = PROJECTED_ALPHA;
      // Ten fills laid over one another cover about half of what is under them.
      expect(1 - (1 - a) ** 10).toBeLessThan(0.55);
      // Each step of the stack is a visible step: every one more fill moves
      // the composite by at least a just-noticeable 1.01 in contrast against
      // the one before.
      const over = (fg: string, bg: string): string => {
        const c = (h: string, i: number) => parseInt(h.slice(i, i + 2), 16);
        const m = (i: number) =>
          Math.round(c(fg, i) * a + c(bg, i) * (1 - a))
            .toString(16)
            .padStart(2, '0');
        return `#${m(1)}${m(3)}${m(5)}`;
      };
      const large = paletteSeriesByMark(theme, 10).large;
      let ground = cardHex;
      for (const hue of large) {
        const next = over(hue, ground);
        expect(contrastRatio(next, ground)).toBeGreaterThan(1.01);
        ground = next;
      }
      // One fill alone reads against the card.
      expect(contrastRatio(over(large[0], cardHex), cardHex)).toBeGreaterThan(
        1.05
      );
    });

    it('leaves the measured wash and line as they were: a gradient wash, a solid 2px line', () => {
      mount(2);
      const [id] = idsOf(2);
      const lines = paletteSeriesByMark(theme, 2);
      const model = areaModel(propsOf(2) as never);
      const wash = drawn(SERIES.washes, id);
      expect(wash.children).toHaveLength(1);
      expect(wash.children[0].name).toBe('body');
      expect(wash.children[0].transition).toEqual(['shape']);
      const stops = washStops(WASH_ALPHA, { top: 1.75, bottom: 0.25 });
      const fill = wash.children[0].style.fill;
      expect(fill.type).toBe('linear');
      expect(fill.colorStops).toHaveLength(stops.length);
      expect(parts(fill.colorStops[0].color).hex).toBe(lines.large[0]);
      expect(parts(fill.colorStops[0].color).a).toBeCloseTo(stops[0].alpha, 3);
      const line = drawn(SERIES.lines, id).children[0];
      expect(line.style.stroke).toBe(lines.small[0]);
      expect(line.style.lineWidth).toBe(LINE_WIDTH);
      expect(line.style.lineDash).toBeUndefined();
      expect(line.shape.points.length).toBe(model.lines[0].measured.length);
    });
  }
);

describe('a chart with nothing projected', () => {
  it('draws no projected area', () => {
    const props = propsOf(2);
    props.series = props.series.map((s) => ({
      ...s,
      points: s.points.map((p) => ({ ...p, basis: 'measured' as const })),
    }));
    props.now = undefined;
    render(
      <div className="cds--v12-light">
        <div data-motion-level="none">
          <AreaChart {...props} />
        </div>
      </div>
    );
    const [id] = idsOf(2);
    const chart = getInstanceByDom(screen.getByRole('img'))!;
    const all = (chart.getOption() as Loose).series as Loose[];
    const series = all.find((s) => s.id === SERIES.projected)!;
    const index = series.data.findIndex((d: Loose) => d.id === id);
    expect(series.renderItem({ dataIndex: index }, api)).toBeNull();
  });
});
