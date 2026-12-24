/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The radial chart in its card: it draws on one chart, names itself, lists
// its rings as text, moves on a data change without replaying, follows the
// motion level and the card's states, and leaves nothing behind.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  chartStatusEdge,
  measuredRamp,
  neutralSteps,
  paletteSeriesByMark,
  resolveChartSkin,
} from '@carbon-labs/react-charts';
import { RadialChart, type RadialChartProps } from '../index';
import { childNamed, itemElement } from '../components/shared/chart-items';
import { installPlotDom, type PlotDom } from '../../Charts/__tests__/plot-dom';

const FORMAT = {
  value: { style: 'unit', unit: 'percent', maximumFractionDigits: 0 },
  locale: 'en-US',
} as const;

const RINGS = [
  { label: 'Compute', value: 72, projected: 84, max: 100 },
  { label: 'Memory', value: 61, projected: 65, max: 100 },
  { label: 'Storage', value: 44, max: 100 },
];
const NEXT = [
  { label: 'Compute', value: 76, projected: 88, max: 100 },
  { label: 'Memory', value: 63, projected: 67, max: 100 },
  { label: 'Storage', value: 45, max: 100 },
];
const LIMIT = { value: 90, label: 'Limit' };

let dom: PlotDom;

beforeEach(() => {
  dom = installPlotDom({ width: 405, height: 186 });
  // The card's own parts: animations that finish, and no fonts to load.
  Element.prototype.getAnimations = () => [];
  // The skeleton reads a backdrop's color, with no pseudo-element in jsdom.
  const computed = window.getComputedStyle.bind(window);
  window.getComputedStyle = (el: Element) => computed(el);
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
  });
});
afterEach(() => {
  cleanup();
  dom.restore();
  // A status mark's beat in the key can outlast its test.
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  document.body.innerHTML = '';
});

/**
 * The chart in a zone, in a motion scope.
 *
 * @param props What to change.
 * @param level The scope's motion level.
 * @param dir The page's direction.
 * @returns The render and a way to render again.
 */
function mount(
  props: Partial<RadialChartProps> = {},
  level?: MotionLevel,
  dir?: 'rtl',
  zone: 'light' | 'dark' = 'light'
) {
  const tree = (extra: Partial<RadialChartProps>) => (
    <div className={`cds--v12-${zone}`} dir={dir}>
      <div data-motion-level={level}>
        <RadialChart
          title="Cluster capacity"
          metric={{ value: 72, unit: '% compute load' }}
          format={FORMAT}
          rings={RINGS}
          threshold={LIMIT}
          size="lg"
          {...props}
          {...extra}
        />
      </div>
    </div>
  );
  const view = render(tree({}));
  return {
    ...view,
    again: (extra: Partial<RadialChartProps>) => view.rerender(tree(extra)),
  };
}

// By class: a status mark in the key is an image too.
const plotOf = () => document.querySelector<HTMLElement>('.cds-chart-plot')!;

/** A few animation frames, for motion started before an unmount to finish. */
const nextFrames = async (count = 4) => {
  for (let i = 0; i < count; i++) {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  }
};

describe('the radial chart', () => {
  it('draws on one chart, as an image named by what the rings show', () => {
    mount();
    const el = plotOf();
    expect(getInstanceByDom(el)).toBeDefined();
    expect(el.getAttribute('aria-label')).toBe(
      'Compute 72%, projected 84%; Memory 61%, projected 65%; Storage 44%; Limit 90%'
    );
    expect(el.getAttribute('dir')).toBe('ltr');
  });

  it('takes the name it is given', () => {
    mount({ label: 'Load by resource' });
    expect(plotOf().getAttribute('aria-label')).toBe('Load by resource');
  });

  it.each([
    ['light', true],
    ['dark', false],
  ])(
    'keys a ring near the limit by a mark beside its name, edged in the %s theme: %s',
    (theme, edged) => {
      render(
        <div className={`cds--v12-${theme}`}>
          <RadialChart
            title="Cluster capacity"
            format={FORMAT}
            rings={[{ label: 'Compute', value: 77 }, ...RINGS.slice(1)]}
            threshold={LIMIT}
          />
        </div>
      );
      const [row, under] = within(
        screen.getByRole('list', { name: 'Rings' })
      ).getAllByRole('listitem');
      const name = row.querySelector('.cds-chart-legend__label')!;
      expect(name.querySelector('.fb-mark--warning')).not.toBeNull();
      expect(
        row.querySelector('.cds-chart-legend__content--edged') != null
      ).toBe(edged);
      expect(under.querySelector('.fb-mark')).toBeNull();
    }
  );

  it('lists each ring and its value as text', () => {
    mount();
    const list = screen.getByRole('list', { name: 'Rings' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows.map((r) => r.textContent)).toEqual([
      'Compute72%',
      'Memory61%',
      'Storage44%',
    ]);
  });

  it('is a half ring for one ring, with no legend, and full for more', () => {
    const one = mount({ rings: [RINGS[0]] });
    expect(
      document.querySelector('.cds-radial-chart')!.getAttribute('data-span')
    ).toBe('half');
    expect(screen.queryByRole('list', { name: 'Rings' })).toBeNull();
    one.unmount();
    mount();
    expect(
      document.querySelector('.cds-radial-chart')!.getAttribute('data-span')
    ).toBe('full');
  });

  it('takes the span it is told', () => {
    mount({ rings: [RINGS[0]], span: 'full' });
    expect(
      document.querySelector('.cds-radial-chart')!.getAttribute('data-span')
    ).toBe('full');
    expect(screen.getByRole('list', { name: 'Rings' })).toBeDefined();
  });

  it('gives the keyboard one way in, a list box of the rings', () => {
    mount();
    const box = screen.getByRole('listbox');
    expect(box.getAttribute('aria-label')).toBe(
      plotOf().getAttribute('aria-label')
    );
    expect(within(box).getAllByRole('option')).toHaveLength(1);
  });

  it('draws the rings, their limit and the projections as series', () => {
    mount();
    const chart = getInstanceByDom(plotOf())!;
    const ids = (
      chart.getOption() as { series: { id: string; data: unknown[] }[] }
    ).series.map((s) => [s.id, s.data.length]);
    expect(ids).toEqual([
      ['track', 3],
      ['labels', 3],
      ['rings', 3],
      ['projected', 3],
      ['limit', 3],
    ]);
  });

  it('draws a half ring’s end labels, and a limit only with one', () => {
    const { again } = mount({ rings: [RINGS[0]], threshold: undefined });
    const chart = getInstanceByDom(plotOf())!;
    expect(itemElement(chart, 'labels', 0)).not.toBeNull();
    expect(itemElement(chart, 'limit', 0)).toBeNull();
    // Full rings take the labels away again, though the option keeps the series.
    again({ rings: RINGS, threshold: LIMIT });
    expect(itemElement(chart, 'labels', 0)).toBeNull();
    expect(itemElement(chart, 'limit', 0)).not.toBeNull();
  });
});

describe('the limit and the rings’ colors', () => {
  const OVER = [
    { label: 'Compute', value: 95, projected: 99, max: 100 },
    { label: 'Memory', value: 75, max: 100 },
    { label: 'Storage', value: 44, max: 100 },
  ];
  const fillColor = (i: number) =>
    childNamed(itemElement(getInstanceByDom(plotOf())!, 'rings', i), 'fill')
      .style.fill as string;
  const skin = resolveChartSkin('light');

  it('draws each ring in its state’s color, and the legend’s and the tooltip’s keys with it', () => {
    mount({ rings: OVER, seriesColors: 'category' });
    const palette = paletteSeriesByMark('light', 3).large;
    expect([0, 1, 2].map(fillColor)).toEqual([
      skin.danger,
      skin.warning,
      palette[2],
    ]);
    const legend = screen.getByRole('list', { name: 'Rings' }).innerHTML;
    expect(legend).toContain(skin.danger);
    expect(legend).toContain(skin.warning);
    act(() => {
      getInstanceByDom(plotOf())!.trigger('mouseover', {
        seriesId: 'rings',
        dataIndex: 0,
      } as never);
    });
    const tipSkin = resolveChartSkin('dark');
    expect(
      document.querySelector('.cds-chart-hover__key svg')!.innerHTML
    ).toContain(tipSkin.danger);
  });

  it('marks a ring near or past the limit beside its name in the key', () => {
    mount({
      rings: OVER,
      labels: { danger: 'Crítico' },
    });
    const rows = within(
      screen.getByRole('list', { name: 'Rings' })
    ).getAllByRole('listitem');
    expect(
      rows.map((r) =>
        r.querySelector('[role="img"]')?.getAttribute('aria-label')
      )
    ).toEqual(['Crítico', 'Warning', undefined]);
  });

  it('keeps the hues, with no mark in the key, in a v11 theme', () => {
    const style = document.createElement('style');
    style.textContent = '* { --cds-chart-classic: none; }';
    document.head.appendChild(style);
    try {
      mount({ rings: OVER, threshold: undefined });
      expect([0, 1, 2].map(fillColor)).toEqual(
        paletteSeriesByMark('light', 3).large
      );
      cleanup();
      mount({ rings: OVER });
      expect(
        screen
          .getByRole('list', { name: 'Rings' })
          .querySelector('[role="img"]')
      ).toBeNull();
    } finally {
      style.remove();
    }
  });

  it('draws rings in the neutral ramp by default, with no limit', () => {
    mount({ rings: OVER, threshold: undefined });
    expect([0, 1, 2].map(fillColor)).toEqual(neutralSteps('light'));
  });

  it('keeps the palette with no limit, when hues are asked for', () => {
    mount({ rings: OVER, threshold: undefined, seriesColors: 'category' });
    const palette = paletteSeriesByMark('light', 3).large;
    expect([0, 1, 2].map(fillColor)).toEqual(palette);
  });

  it('draws one tick across the stack, whatever the motion level or direction', () => {
    for (const [level, dir] of [
      ['reduced', undefined],
      ['none', undefined],
      [undefined, 'rtl'],
    ] as const) {
      const { unmount } = mount({ rings: OVER }, level, dir);
      const chart = getInstanceByDom(plotOf())!;
      expect(childNamed(itemElement(chart, 'limit', 0), 'tick')).not.toBeNull();
      expect(childNamed(itemElement(chart, 'limit', 1), 'tick')).toBeNull();
      expect(childNamed(itemElement(chart, 'limit', 2), 'tick')).toBeNull();
      expect(fillColor(0)).toBe(skin.danger);
      unmount();
    }
  });

  it('says the limit in the plot’s name, in words, whatever the colors', () => {
    mount({ rings: OVER });
    expect(plotOf().getAttribute('aria-label')).toBe(
      'Compute 95%, projected 99%; Memory 75%; Storage 44%; Limit 90%'
    );
  });

  it('turns a ring’s color with a data change, on the same chart', () => {
    const { again } = mount({ rings: OVER });
    const chart = getInstanceByDom(plotOf())!;
    again({ rings: OVER.map((r) => ({ ...r, value: 10 })) });
    expect(getInstanceByDom(plotOf())).toBe(chart);
    expect(fillColor(0)).toBe(measuredRamp('light')[0]);
  });
});

describe('the hover', () => {
  const trigger = (type: string, event: unknown) =>
    act(() => {
      (
        getInstanceByDom(plotOf())! as unknown as {
          trigger: (type: string, event: unknown) => void;
        }
      ).trigger(type, event);
    });
  const tip = () =>
    document.querySelector<HTMLElement>('.cds-chart-hover__tip')!;
  const opacity = (i: number) =>
    (
      itemElement(getInstanceByDom(plotOf())!, 'rings', i) as {
        childOfName?: (n: string) => { style?: { opacity?: number } };
      } | null
    )?.childOfName?.('fill')?.style?.opacity ?? 1;
  /** A finger coming down. */
  const touch = (target: Element) =>
    act(() => {
      const e = new Event('pointerdown', { bubbles: true });
      Object.defineProperty(e, 'pointerType', { value: 'touch' });
      target.dispatchEvent(e);
    });

  it('shows a ring’s tooltip with no pip, and takes its series’ emphasis', async () => {
    mount();
    trigger('mouseover', { seriesId: 'rings', dataIndex: 0 });
    expect(tip().hidden).toBe(false);
    expect(tip().querySelector('.cds-chart-hover__heading')?.textContent).toBe(
      'Compute'
    );
    expect(document.querySelectorAll('.cds-chart-hover__pip')).toHaveLength(0);
    // Pointing at a ring is pointing at its series: the other rings dim, as
    // under its legend chip; the ring itself stays whole.
    await vi.waitFor(() => expect(opacity(1)).toBeLessThan(1));
    expect(opacity(0)).toBe(1);
    trigger('mouseout', { seriesId: 'rings', dataIndex: 0 });
    trigger('globalout', {});
    await vi.waitFor(() => expect(opacity(1)).toBe(1));
  });

  it('shows the limit’s tooltip at its tick, with no pip', () => {
    mount();
    trigger('mouseover', { seriesId: 'limit', dataIndex: 0 });
    expect(tip().textContent).toContain('Headroom now');
    expect(document.querySelectorAll('.cds-chart-hover__pip')).toHaveLength(0);
  });

  it('says a held ring’s new value after a data change', () => {
    const { again } = mount();
    trigger('mouseover', { seriesId: 'rings', dataIndex: 0 });
    expect(tip().textContent).toContain('72%');
    again({ rings: [{ ...RINGS[0], value: 50 }, ...RINGS.slice(1)] });
    expect(tip().textContent).toContain('50%');
  });

  it.each([
    ['a tap outside the plot', () => touch(document.body)],
    ['Escape', () => fireEvent.keyDown(document.body, { key: 'Escape' })],
  ])(
    'gives the rings their emphasis back when %s lets a tapped ring go',
    async (_name, letGo) => {
      mount();
      touch(plotOf());
      // A finger sends no leave event after its tap.
      trigger('mouseover', { seriesId: 'rings', dataIndex: 0 });
      await vi.waitFor(() => expect(opacity(1)).toBeLessThan(1));
      letGo();
      await vi.waitFor(() => expect(tip().hidden).toBe(true));
      await vi.waitFor(() => expect(opacity(1)).toBe(1));
    }
  );

  /**
   * The document's keydown listeners, to press a key as a browser does: React
   * renders between one listener and the next, which may take that next one
   * off. `fireEvent` runs them all against one render.
   */
  const keyListeners = () => {
    const on = new Set<EventListener>();
    const add = document.addEventListener.bind(document);
    const remove = document.removeEventListener.bind(document);
    vi.spyOn(document, 'addEventListener').mockImplementation((t, f, o) => {
      if (t === 'keydown') {
        on.add(f as EventListener);
      }
      add(t, f, o);
    });
    vi.spyOn(document, 'removeEventListener').mockImplementation((t, f, o) => {
      if (t === 'keydown') {
        on.delete(f as EventListener);
      }
      remove(t, f, o);
    });
    return async (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      for (const listener of [...on]) {
        if (on.has(listener)) {
          await act(async () => listener(event));
        }
      }
    };
  };

  it('keeps the tooltip and the dimming together through Escape', async () => {
    const press = keyListeners();
    mount();
    const ring = { seriesId: 'rings', dataIndex: 0 };
    trigger('mouseover', ring);
    await vi.waitFor(() => expect(opacity(1)).toBeLessThan(1));
    await press('Escape');
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
    await vi.waitFor(() => expect(opacity(1)).toBe(1));
    // A click on the ring it stays hidden for dims nothing again.
    trigger('click', ring);
    await act(() => new Promise((done) => setTimeout(done, 400)));
    expect(tip().hidden).toBe(true);
    expect(opacity(1)).toBe(1);
    // Once the pointer has left, both come back.
    trigger('mouseout', ring);
    trigger('mouseover', ring);
    expect(tip().hidden).toBe(false);
    await vi.waitFor(() => expect(opacity(1)).toBeLessThan(1));
    vi.restoreAllMocks();
  });

  it.each([
    [
      'the mouse on it',
      () => trigger('mouseover', { seriesId: 'rings', dataIndex: 0 }),
      () => document.body,
    ],
    [
      'the keyboard cursor on it',
      () => act(() => screen.getAllByRole('option')[0].focus()),
      () => screen.getAllByRole('option')[0],
    ],
  ])(
    'gives the rings their emphasis back on Escape with %s',
    async (_name, take, at) => {
      mount();
      take();
      await vi.waitFor(() => expect(opacity(1)).toBeLessThan(1));
      fireEvent.keyDown(at(), { key: 'Escape' });
      await vi.waitFor(() => expect(tip().hidden).toBe(true));
      await vi.waitFor(() => expect(opacity(1)).toBe(1));
    }
  );

  it('lets a pinned ring go when it leaves the data', async () => {
    const { again } = mount();
    act(() => {
      const e = new Event('pointerdown', { bubbles: true });
      Object.defineProperty(e, 'pointerType', { value: 'touch' });
      plotOf().dispatchEvent(e);
    });
    trigger('mouseover', { seriesId: 'rings', dataIndex: 2 });
    trigger('globalout', {});
    expect(tip().hidden).toBe(false);
    again({ rings: RINGS.slice(0, 1) });
    // The box keeps its place and fades out (the last exit).
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('lets the hover go when the card changes size', async () => {
    const { again } = mount({ expanded: false, onExpandedChange: () => {} });
    trigger('mouseover', { seriesId: 'rings', dataIndex: 0 });
    expect(tip().hidden).toBe(false);
    again({ expanded: true });
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
    // The expand button's icon swaps on its own frames: unmount, and let
    // them run out while the plot's stand-ins are still in place.
    cleanup();
    await nextFrames();
  });

  it('draws the tooltip’s key in the tooltip’s own theme', () => {
    mount({ seriesColors: 'category' });
    trigger('mouseover', { seriesId: 'rings', dataIndex: 1 });
    const key = tip().querySelector('.cds-chart-hover__key svg')!.innerHTML;
    const onTip = paletteSeriesByMark('dark', RINGS.length).large[1];
    const onCard = paletteSeriesByMark('light', RINGS.length).large[1];
    expect(onTip).not.toBe(onCard);
    expect(key).toContain(onTip);
  });

  it('repaints a held tooltip’s key when the rings take other colors', () => {
    const view = mount();
    trigger('mouseover', { seriesId: 'rings', dataIndex: 1 });
    view.again({ seriesColors: 'category' });
    const key = tip().querySelector('.cds-chart-hover__key svg')!.innerHTML;
    expect(key).toContain(paletteSeriesByMark('dark', RINGS.length).large[1]);
  });

  it.each(['light', 'dark'] as const)(
    'edges a near ring’s key where the tooltip is light, on a %s card',
    (zone) => {
      // The second ring is near the limit, the third well under it.
      mount(
        {
          rings: [
            { label: 'Compute', value: 95, max: 100 },
            { label: 'Memory', value: 75, max: 100 },
            { label: 'Storage', value: 44, max: 100 },
          ],
        },
        undefined,
        undefined,
        zone
      );
      const edge = chartStatusEdge('warning', 'light', { classic: false })!;
      const keyOf = (dataIndex: number) => {
        trigger('mouseover', { seriesId: 'rings', dataIndex });
        return tip().querySelector('.cds-chart-hover__key svg')!.innerHTML;
      };
      const near = keyOf(1);
      if (zone === 'dark') {
        expect(near).toContain(`stroke="${edge.stroke}"`);
      } else {
        expect(near).not.toContain(edge.stroke);
      }
      expect(keyOf(2)).not.toContain(edge.stroke);
    }
  );

  it('follows the keyboard cursor over the pointer', () => {
    mount();
    trigger('mouseover', { seriesId: 'rings', dataIndex: 0 });
    act(() => screen.getAllByRole('option')[0].focus());
    act(() => {
      screen
        .getAllByRole('option')[0]
        .dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })
        );
    });
    expect(tip().querySelector('.cds-chart-hover__heading')?.textContent).toBe(
      'Memory'
    );
    trigger('mouseover', { seriesId: 'rings', dataIndex: 2 });
    expect(tip().querySelector('.cds-chart-hover__heading')?.textContent).toBe(
      'Memory'
    );
  });
});

describe('the words', () => {
  const WORDS = {
    now: 'Ahora',
    projected: 'Previsto',
    basisProjected: 'previsto',
    limit: 'Límite',
    headroom: 'Margen ahora',
    reached: 'Alcanzado',
    rings: 'Anillos',
    expand: 'Ampliar',
    collapse: 'Reducir',
  };

  /** The tooltip's text for a ring or the limit, with the pointer on it. */
  const tooltipOf = (seriesId: string, dataIndex: number): string => {
    const chart = getInstanceByDom(plotOf())! as unknown as {
      trigger: (type: string, event: unknown) => void;
    };
    act(() => chart.trigger('mouseover', { seriesId, dataIndex }));
    return document.querySelector('.cds-chart-hover__tip')?.textContent ?? '';
  };

  it('writes the English by default', () => {
    mount({ rings: [RINGS[0]] });
    expect(tooltipOf('rings', 0)).toContain('Now');
    expect(tooltipOf('rings', 0)).toContain('Projected');
    expect(tooltipOf('rings', 0)).toContain('Limit');
    expect(tooltipOf('limit', 0)).toContain('Headroom now');
    expect(screen.queryByRole('list', { name: 'Rings' })).toBeNull();
  });

  it('writes the tooltip’s rows in the words it is given', () => {
    mount({ labels: WORDS });
    const ring = tooltipOf('rings', 0);
    expect(ring).toContain('Ahora');
    expect(ring).toContain('Previsto');
    expect(ring).not.toContain('Now');
    expect(ring).not.toContain('Projected');
    expect(tooltipOf('rings', 1)).toContain('Previsto');
    const limit = tooltipOf('limit', 0);
    expect(limit).toContain('Límite');
    expect(limit).toContain('Margen ahora');
  });

  it('says a ring has reached the limit in the given word', () => {
    mount({ labels: WORDS, threshold: { value: 80, label: 'Máximo' } });
    expect(tooltipOf('rings', 0)).toContain('Alcanzado');
  });

  it('names the legend, and writes the plot’s name, in the given words', () => {
    mount({ labels: WORDS });
    expect(screen.getByRole('list', { name: 'Anillos' })).toBeDefined();
    expect(plotOf().getAttribute('aria-label')).toContain(
      'Compute 72%, previsto 84%'
    );
  });

  it('takes some words and leaves the rest English', () => {
    mount({ labels: { rings: 'Anillos' } });
    expect(screen.getByRole('list', { name: 'Anillos' })).toBeDefined();
    expect(plotOf().getAttribute('aria-label')).toContain('projected 84%');
  });
});

describe('many rings', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({
    label: `Ring ${i + 1}`,
    value: 10 + i,
    max: 100,
  }));

  it('draws and lists at most six, with every radius positive', () => {
    mount({ rings: many, threshold: undefined });
    const chart = getInstanceByDom(plotOf())!;
    const series = (
      chart.getOption() as { series: { id: string; data: unknown[] }[] }
    ).series.find((s) => s.id === 'rings')!;
    expect(series.data).toHaveLength(6);
    const rows = within(
      screen.getByRole('list', { name: 'Rings' })
    ).getAllByRole('listitem');
    expect(rows).toHaveLength(6);
    for (let i = 0; i < 6; i++) {
      const shape = (
        itemElement(chart, 'rings', i) as unknown as {
          childAt: (n: number) => { shape: { r0: number; r: number } };
        }
      ).childAt(1).shape;
      expect(shape.r0).toBeGreaterThanOrEqual(0);
      expect(shape.r).toBeGreaterThan(shape.r0);
    }
  });
});

describe('numbers that are not finite', () => {
  it('reads a ring’s NaN as 0, and draws no NaN', () => {
    mount({
      rings: [{ label: 'Compute', value: NaN, max: 100 }],
      threshold: { label: 'Limit', value: NaN },
    });
    expect(plotOf().getAttribute('aria-label')).toBe('Compute 0%');
  });
});

describe('the card’s states', () => {
  it('shows no plot while loading, and a message when empty or failed', () => {
    const loading = mount({ state: 'loading' });
    expect(screen.queryByRole('img')).toBeNull();
    loading.unmount();
    const empty = mount({ state: 'empty' });
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByText('No data to show')).toBeDefined();
    empty.unmount();
    mount({ state: 'error' });
    expect(screen.getByText('The data couldn’t be loaded')).toBeDefined();
  });

  it('is empty with no rings', () => {
    mount({ rings: [] });
    expect(screen.getByText('No data to show')).toBeDefined();
  });
});

describe('a data change', () => {
  it('moves the marks on the same chart, and does not replay', () => {
    const { again } = mount();
    const chart = getInstanceByDom(plotOf())!;
    const clear = vi.spyOn(chart, 'clear');
    again({ rings: NEXT });
    expect(getInstanceByDom(plotOf())).toBe(chart);
    expect(clear).not.toHaveBeenCalled();
    expect(plotOf().getAttribute('aria-label')).toContain('Compute 76%');
  });

  it('is not a change when a parent builds the same rings again', () => {
    const { again } = mount();
    const chart = getInstanceByDom(plotOf())!;
    const setOption = vi.spyOn(chart, 'setOption');
    again({ rings: RINGS.map((r) => ({ ...r })) });
    expect(setOption).not.toHaveBeenCalled();
  });
});

describe('the motion level', () => {
  it('lets the chart animate at the full level', () => {
    mount();
    expect(
      (getInstanceByDom(plotOf())!.getOption() as { animation: boolean })
        .animation
    ).toBe(true);
  });

  it('fades in place at the reduced level: no movement, the rings whole', () => {
    mount({}, 'reduced');
    const chart = getInstanceByDom(plotOf())!;
    expect((chart.getOption() as { animation: boolean }).animation).toBe(false);
    expect(dom.animations.filter((a) => a.el === chart.getDom())).toHaveLength(
      1
    );
  });

  it('lands at once at none', () => {
    mount({}, 'none');
    const chart = getInstanceByDom(plotOf())!;
    expect((chart.getOption() as { animation: boolean }).animation).toBe(false);
    expect(dom.animations.filter((a) => a.el === chart.getDom())).toHaveLength(
      0
    );
  });
});

describe('right to left', () => {
  it('keeps the plot left to right inside a right-to-left page', () => {
    mount({}, undefined, 'rtl');
    expect(plotOf().getAttribute('dir')).toBe('ltr');
    expect(plotOf().closest('[dir="rtl"]')).not.toBeNull();
  });

  it('mirrors the legend’s rows, and keeps it where the layout puts it', () => {
    mount({}, undefined, 'rtl');
    const legend = screen.getByRole('list', { name: 'Rings' });
    expect(legend.getAttribute('dir')).toBe('rtl');
    // Placed from the plot's left edge, which does not mirror.
    expect(legend.style.left).not.toBe('');
    expect(legend.style.insetInlineStart).toBe('');
  });

  it('leaves the legend left to right on a left-to-right page', () => {
    mount();
    expect(
      screen.getByRole('list', { name: 'Rings' }).getAttribute('dir')
    ).toBe('ltr');
  });
});

describe('unmounting', () => {
  it('leaves no observer, chart or canvas behind', () => {
    const before = dom.live();
    const { unmount } = mount();
    const chart = getInstanceByDom(plotOf())!;
    unmount();
    expect(chart.isDisposed()).toBe(true);
    expect(dom.live()).toEqual(before);
  });
});

describe('the card’s width', () => {
  it('is the size’s by default, and the column’s with `width="fill"`, through its host', () => {
    mount();
    const el = () => document.querySelector<HTMLElement>('.cds-chart-card')!;
    const host = () =>
      document.querySelector<HTMLElement>('.cds-radial-chart-host')!;
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('640px');
    expect(el().hasAttribute('data-width')).toBe(false);
    expect(host().hasAttribute('data-width')).toBe(false);
    cleanup();
    mount({ width: 'fill' });
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('100%');
    expect(el().getAttribute('data-width')).toBe('fill');
    expect(host().getAttribute('data-width')).toBe('fill');
  });
});

describe('in a card grid', () => {
  const host = () =>
    document.querySelector<HTMLElement>('.cds-radial-chart-host')!;

  it('puts `data-span` and `hidden` on the host, the grid’s child', () => {
    // The host is what `CardGrid` lays out: the card is inside it.
    mount({ 'data-span': 2 } as Partial<RadialChartProps>);
    expect(host().getAttribute('data-span')).toBe('2');
    expect(host().hidden).toBe(false);
    cleanup();
    mount({ hidden: true });
    expect(host().hidden).toBe(true);
    expect(host().hasAttribute('data-span')).toBe(false);
  });

  it('stretches the card to the host’s height, themed or loading too', () => {
    const css = compile(
      path.resolve(
        path.dirname(fileURLToPath(import.meta.url)),
        '../components/radial-chart.scss'
      ),
      {
        loadPaths: [
          path.resolve(
            path.dirname(fileURLToPath(import.meta.url)),
            '../../../../../../../node_modules'
          ),
        ],
        quietDeps: true,
      }
    ).css;
    const selector = '.cds-card-grid > .cds-radial-chart-host';
    // A descendant, since a theme zone and a skeleton stand between them.
    expect(css).toContain(`${selector} .cds-chart-card {`);
    expect(css).not.toContain(`${selector} > .cds-chart-card`);
    // A hidden host takes no place, whatever `display` the grid gives it.
    expect(css).toContain(`${selector}[hidden] {\n  display: none;`);

    mount({ theme: 'dark', state: 'loading', width: 'fill' });
    const card = host().querySelector('.cds-chart-card')!;
    expect(card.parentElement).not.toBe(host());
  });
});

describe('the radial chart’s plot and the card’s edges', () => {
  const card = () => document.querySelector<HTMLElement>('.cds-chart-card')!;

  it('keeps inside the padding at `width="fill"`, unless `plotBleed` says', () => {
    mount({ size: 'md' });
    expect(card().classList.contains('cds-chart-card--bleed')).toBe(true);
    cleanup();
    mount({ size: 'md', width: 'fill' });
    expect(card().classList.contains('cds-chart-card--bleed')).toBe(false);
    cleanup();
    mount({ size: 'md', width: 'fill', plotBleed: true });
    expect(card().classList.contains('cds-chart-card--bleed')).toBe(true);
  });
});
