/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The Other series as the plot draws it, in both themes: its bars take the
// palette's neutral and the first nine their palette hues, whatever the
// layout, and the projected tooltip's key is the neutral too. In a stack of
// neutrals it takes a gray no plotted series has. Read from the option's own
// render functions, so a color forced back to a palette slot fails here.

import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from '@testing-library/react';
import { getInstanceByDom } from 'echarts/core';
import type { ChartSeries } from '@carbon-labs/react-charts';
import {
  measuredRamp,
  neutralSteps,
  paletteOther,
  paletteSeriesByMark,
  resolveChartSkin,
  chartKeyColor,
  CHART_DESIGN,
} from '@carbon-labs/react-charts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BarChartProps } from '../index';
import { BarChartStory as BarChart } from '../components/BarChart';
import { barModel } from '../components/model';
import { measuredColor, SERIES } from '../components/option';
import { BAR_LABELS, tooltipFor } from '../components/text';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { tipKey } from '../../Charts/__tests__/tip-keys';
import { installPlotDom, type PlotDom } from './plot-dom';

const { stacked, grouped } = CHART_FIXTURES.bar;

/** The fixture's series and more like them, `count` in all. */
function more(base: readonly ChartSeries[], count: number): ChartSeries[] {
  return Array.from({ length: count }, (_, k) => {
    const lead = base[0];
    return (
      base[k] ?? {
        id: `extra-${k}`,
        label: `Extra ${k + 1}`,
        points: lead.points.map((p) => ({
          x: p.x,
          y: Math.round(p.y * (0.3 + 0.01 * k) * 10) / 10,
          basis: p.basis,
        })),
      }
    );
  });
}

function propsOf(
  set: typeof stacked,
  layout: 'grouped' | 'stacked'
): BarChartProps {
  const { card, data, format } = set.sizes.sm;
  return {
    title: card.eyebrow,
    metric: card.metric,
    headline: card.headline,
    series: more(data.series, 12),
    categories: data.categories,
    now: data.now,
    layout,
    format: { ...format, x: () => 'slot' },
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

/** A canvas-less api: a value's pixel, and the plot's size. */
const api = {
  coord: ([x, y]: number[]) => [x * 10, 300 - y * 4],
  getWidth: () => 400,
  getHeight: () => 300,
};

/**
 * The fill of a bar's measured rect, as the option's render function draws it.
 *
 * @param key The mark's key prefix, `other:` or a series id.
 * @returns The fill.
 */
function measuredFill(key: string): string {
  const chart = getInstanceByDom(screen.getByRole('img'))!;
  const series = (chart.getOption() as Loose).series.find(
    (s: Loose) => s.id === SERIES.bars
  );
  const index = series.data.findIndex((d: Loose) => d.id.startsWith(key));
  expect(index, key).toBeGreaterThanOrEqual(0);
  const item = series.renderItem({ dataIndex: index }, api);
  return item.children[0].style.fill;
}

describe.each([
  ['stacked', stacked],
  ['grouped', grouped],
] as const)('the %s bars’ colors with 12 series', (layout, set) => {
  it.each(['light', 'dark'] as const)(
    'draws the first nine in their hues and Other in the neutral, in the %s theme',
    (theme) => {
      render(
        <div className={`cds--v12-${theme}`}>
          <BarChart {...propsOf(set, layout)} />
        </div>
      );
      const hues = paletteSeriesByMark(theme, 10).large;
      const ids = more(set.sizes.sm.data.series, 12).map((s) => s.id);
      ids.slice(0, 9).forEach((id, i) => {
        expect(measuredFill(`${id}:`), `series ${i}`).toBe(hues[i]);
      });
      expect(measuredFill('other:')).toBe(paletteOther(theme));
      expect(paletteOther(theme)).not.toBe(hues[9]);
    }
  );

  it.each(['light', 'dark'] as const)(
    'keys Other in the tooltip theme’s neutral, projected, in the %s theme',
    (theme) => {
      render(
        <div className={`cds--v12-${theme}`}>
          <BarChart {...propsOf(set, layout)} />
        </div>
      );
      const options = screen.getAllByRole('option');
      act(() => options[options.length - 1].focus());
      fireEvent.keyDown(document.activeElement!, { key: 'End' });
      const rows = [
        ...document.querySelectorAll('.cds-chart-hover__row'),
      ] as HTMLElement[];
      const row = rows.find((r) => r.textContent?.includes('Other (3)'));
      expect(row, 'the Other row').toBeDefined();
      const key = row!.querySelector('.cds-chart-hover__key svg')!.outerHTML;
      const tip = theme === 'light' ? 'dark' : 'light';
      const neutral = chartKeyColor(
        theme,
        resolveChartSkin(theme),
        paletteOther(theme)
      );
      expect(tipKey(neutral, tip)).toBe(paletteOther(tip));
      expect(key).toContain(neutral);
      // A row of a palette series is not the neutral.
      const first = rows.find((r) => r.textContent?.includes('Extra 4'))!;
      expect(
        first.querySelector('.cds-chart-hover__key svg')!.outerHTML
      ).not.toContain(neutral);
    }
  );
});

/** Two series to read and two too small to, which fold into Other (2). */
const FOLDED: ChartSeries[] = [
  ['done', 52, 61],
  ['queued', 28, 24],
  ['retried', 4, 3],
  ['canceled', 3, 4],
].map(([id, a, b]) => ({
  id: String(id),
  label: String(id),
  points: [
    { x: 0, y: Number(a) },
    { x: 1, y: Number(b) },
  ],
}));

describe.each(['vertical', 'horizontal'] as const)(
  'a %s stack in neutrals with Other',
  (orientation) => {
    it.each(['light', 'dark'] as const)(
      'gives each segment and its key a gray of its own, in the %s theme',
      (theme) => {
        render(
          <div className={`cds--v12-${theme}`}>
            <BarChart
              title="Jobs"
              series={FOLDED}
              categories={['Mon', 'Tue']}
              layout="stacked"
              orientation={orientation}
            />
          </div>
        );
        const fills = ['done', 'queued', 'other'].map((id) =>
          measuredFill(`${id}:`)
        );
        expect(new Set(fills).size).toBe(3);
        expect(fills).toEqual(neutralSteps(theme));
        const keys = [
          ...document.querySelectorAll('.cds-chart-legend__key rect'),
        ].map((r) => r.getAttribute('fill'));
        expect(keys).toEqual(fills);
      }
    );
  }
);

// The tooltip's surface is in the opposite theme, so its gray keys are too.
it.each([
  ['light', 'dark', 'stacked'],
  ['dark', 'light', 'stacked'],
  ['light', 'dark', 'grouped'],
  ['dark', 'light', 'grouped'],
] as const)(
  'keys a %s card’s gray bars in the %s steps in the tooltip, %s',
  (theme, tip, layout) => {
    render(
      <div className={`cds--v12-${theme}`}>
        <BarChart
          title="Jobs"
          series={layout === 'stacked' ? FOLDED : FOLDED.slice(0, 3)}
          categories={['Mon', 'Tue']}
          layout={layout}
          reference={{ value: 40, label: 'Limit' }}
        />
      </div>
    );
    act(() => screen.getAllByRole('option')[0].focus());
    const keys = [
      ...document.querySelectorAll('.cds-chart-hover__key rect'),
    ].map((r) => tipKey(r.getAttribute('fill'), tip));
    expect(keys).toEqual(neutralSteps(tip));
    expect(
      tipKey(
        document
          .querySelector('.cds-chart-hover__key line')!
          .getAttribute('stroke'),
        tip
      )
    ).toBe(resolveChartSkin(tip).inkSoft);
  }
);

// Pills beside ranges are one gray. Only v12 gives them hues, where the hues
// alone tell the series apart.
it.each([
  ['four grouped series', 4, 'grouped', 'vertical'],
  ['four stacked series', 4, 'stacked', 'vertical'],
  ['horizontal stacks', 2, 'stacked', 'horizontal'],
] as const)(
  'draws %s beside ranges in one gray on v11, and in hues on v12',
  (_, count, layout, orientation) => {
    for (const theme of ['light', 'dark'] as const) {
      const series = Array.from({ length: count }, (_, i) => ({
        id: `s${i}`,
        label: `S${i}`,
        points: [{ x: 0, y: 10, low: 8, high: 12, basis: 'projected' }],
      })) as ChartSeries[];
      const model = barModel({
        series,
        now: -1,
        layout,
        orientation,
        projection: 'range',
      });
      const inks = (classic: boolean) =>
        model.series.map((_, i) =>
          measuredColor(
            model,
            undefined,
            resolveChartSkin(theme, undefined, classic),
            theme,
            i
          )
        );
      const gray = measuredRamp(theme).at(-1);
      expect(inks(true)).toEqual(Array(count).fill(gray));
      expect(new Set(inks(false)).size).toBe(count);
    }
  }
);

// A range's key is a solid of its ink's tone: gray, the ink is the tooltip's,
// so the tone is the ink at the tone's strength over its surface.
it.each(['light', 'dark'] as const)(
  'tones a %s card’s gray range key over the tooltip’s surface',
  (theme) => {
    const skin = resolveChartSkin(theme);
    const series = [
      {
        id: 'a',
        label: 'A',
        points: [{ x: 0, y: 10, low: 8, high: 12, basis: 'projected' }],
      },
    ] as ChartSeries[];
    const model = barModel({ series, now: -1, projection: 'range' });
    const key = (keyed?: (color: string) => string) =>
      tooltipFor(model, 0, {}, BAR_LABELS, {
        skin,
        theme,
        measured: () => neutralSteps(theme)[0],
        keyed,
      })!.rows.find((r) => r.label === BAR_LABELS.range)!.swatch!;
    const keyed = (color: string) => chartKeyColor(theme, skin, color);
    const ink = keyed(skin.inkSoft);
    expect(ink).not.toBe(skin.inkSoft);
    expect(key(keyed)).toContain(
      `fill="${ink}" fill-opacity="${CHART_DESIGN.solidTone.strength}"`
    );
    expect(key(keyed)).toContain(`stroke="${ink}"`);
    // Unkeyed, the card's own mixed tone.
    expect(key()).toMatch(/<rect [^>]*fill="#[0-9a-f]{6}"/);
  }
);

// Grouped bars take the same neutrals as a stack, so the gray charts are one set.
it.each(['light', 'dark'] as const)(
  'gives grouped neutral bars and their keys the steps a stack takes, in the %s theme',
  (theme) => {
    render(
      <div className={`cds--v12-${theme}`}>
        <BarChart
          title="Jobs"
          series={FOLDED.slice(0, 3)}
          categories={['Mon', 'Tue']}
          layout="grouped"
        />
      </div>
    );
    const fills = ['done', 'queued', 'retried'].map((id) =>
      measuredFill(`${id}:`)
    );
    expect(fills).toEqual(neutralSteps(theme));
    const keys = [
      ...document.querySelectorAll('.cds-chart-legend__key rect'),
    ].map((r) => r.getAttribute('fill'));
    expect(keys).toEqual(fills);
  }
);

it.each(['light', 'dark'] as const)(
  'leaves v11 grouped bars on the measured ramp, in the %s theme',
  (theme) => {
    const model = barModel({ series: FOLDED.slice(0, 3), layout: 'grouped' });
    const skin = resolveChartSkin(theme, undefined, true);
    expect(
      model.series.map((_, i) =>
        measuredColor(model, undefined, skin, theme, i)
      )
    ).toEqual(measuredRamp(theme));
  }
);

// A v11 theme keeps the grays a vertical stack had there.
it.each(['light', 'dark'] as const)(
  'leaves a v11 vertical stack on the measured ramp and Other, in the %s theme',
  (theme) => {
    const model = barModel({ series: FOLDED, layout: 'stacked' });
    const skin = resolveChartSkin(theme, undefined, true);
    expect(
      model.series.map((_, i) =>
        measuredColor(model, undefined, skin, theme, i)
      )
    ).toEqual([...measuredRamp(theme).slice(0, 2), paletteOther(theme)]);
  }
);
