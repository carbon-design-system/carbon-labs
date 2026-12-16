/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The dot matrix on a real chart: one named image left to right, the cells it
// draws, a keyboard cursor, a tooltip on the pointer and the cursor, a data
// change that never replays, the motion levels, right to left and its states.

import React, { createRef } from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import type { MotionLevel } from '@carbon-labs/v12-motion';
import { resolveChartMotion } from '@carbon-labs/react-charts';
import { getInstanceByDom } from 'echarts/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CHART_FIXTURES } from '../../Charts/__fixtures__';
import { installPlotDom, type PlotDom } from '../../Charts/__tests__/plot-dom';
import { DotMatrix, type DotMatrixHandle } from '../index';

const { sizes, next } = CHART_FIXTURES.dotMatrix.dotMatrix;
const first = sizes.sm.data;
const later = next.sm.data;

let dom: PlotDom;

/** The props a fixture gives. */
const props = (data: typeof first) => ({
  rows: data.rows,
  columns: data.columns,
  cells: data.cells,
  now: data.now,
  format: sizes.sm.format,
  label: 'Sign-ins by weekday and week',
});

/**
 * Renders a matrix in a theme zone and a motion scope.
 *
 * @param data The data.
 * @param extra The scope's level and direction, and more props.
 * @param extra.level The motion level of the scope.
 * @param extra.dir The text direction of the zone.
 * @param extra.state The state to draw.
 * @returns The render and the handle.
 */
function mount(
  data = first,
  extra: {
    level?: MotionLevel;
    dir?: 'ltr' | 'rtl';
    state?: 'ready' | 'loading' | 'empty' | 'error';
  } = {}
) {
  const handle = createRef<DotMatrixHandle>();
  const tree = (d: typeof first) => (
    <div className="cds--v12-light" dir={extra.dir}>
      <div data-motion-level={extra.level} data-testid="scope">
        <DotMatrix ref={handle} {...props(d)} state={extra.state} />
      </div>
    </div>
  );
  const view = render(tree(data));
  return {
    handle,
    view,
    rerender: (d: typeof first) => view.rerender(tree(d)),
  };
}

/** The plot's tooltip, and its heading. */
const tip = () => document.querySelector<HTMLElement>('.cds-chart-hover__tip')!;
const heading = () =>
  tip().querySelector('.cds-chart-hover__heading')?.textContent;

/** A finger coming down at a place. */
const tap = (el: Element, x: number, y: number) =>
  act(() => {
    const e = new MouseEvent('pointerdown', {
      clientX: x,
      clientY: y,
      bubbles: true,
    });
    Object.defineProperty(e, 'pointerType', { value: 'touch' });
    el.dispatchEvent(e);
  });

/** The chart on the plot's image. */
const chartOf = () => getInstanceByDom(screen.getByRole('img'))!;

/** A pointer at a place in the plot. */
const point = (el: Element, type: string, x: number, y: number) =>
  act(() => {
    el.dispatchEvent(
      new MouseEvent(type, { clientX: x, clientY: y, bubbles: true })
    );
  });

beforeEach(() => {
  dom = installPlotDom({ width: 328, height: 182 });
});
afterEach(() => {
  cleanup();
  dom.restore();
  document.body.innerHTML = '';
});

describe('the plot', () => {
  it('is a named image on one chart, left to right', () => {
    mount();
    const el = screen.getByRole('img', { name: props(first).label });
    expect(el.getAttribute('dir')).toBe('ltr');
    expect(el.classList.contains('cds-dot-matrix__plot')).toBe(true);
    expect(getInstanceByDom(el)).toBeDefined();
  });

  it('draws a series of measured dots, one of projected, and the rule', () => {
    mount();
    const series = (
      chartOf().getOption() as { series: { id: string; data: unknown[] }[] }
    ).series;
    expect(series.map((s) => s.id)).toEqual(['measured', 'projected', 'now']);
    const rows = first.rows.length;
    expect(series[0].data).toHaveLength(rows * (first.now + 1));
    expect(series[1].data).toHaveLength(
      rows * (first.columns.length - first.now - 1)
    );
    expect(series[2].data).toHaveLength(1);
  });

  it('draws no rule when every column is measured', () => {
    render(<DotMatrix {...props(first)} now={undefined} />);
    const series = (chartOf().getOption() as { series: { data: unknown[] }[] })
      .series;
    expect(series[1].data).toHaveLength(0);
    expect(series[2].data).toHaveLength(0);
    expect(document.querySelector('.cds-dot-matrix__now')).toBeNull();
  });

  it('labels the rows, the columns and the rule in the DOM, hidden from assistive technology', () => {
    mount();
    const labels = document.querySelector('.cds-dot-matrix__labels')!;
    expect(labels.getAttribute('aria-hidden')).toBe('true');
    expect(labels.getAttribute('dir')).toBe('ltr');
    const text = [...labels.querySelectorAll('p')].map((p) => p.textContent);
    expect(text).toEqual(expect.arrayContaining([...first.rows, 'Now']));
    expect(text).toContain(first.columns[0]);
  });

  it('puts a row’s label level with its dots', () => {
    mount();
    const row = document.querySelectorAll<HTMLElement>(
      '.cds-dot-matrix__row'
    )[1];
    const [first_, second] = [0, 1].map((i) =>
      Number.parseFloat(
        document.querySelectorAll<HTMLElement>('.cds-dot-matrix__row')[i].style
          .top
      )
    );
    expect(row.textContent).toBe(first.rows[1]);
    expect(second - first_).toBe(20);
  });
});

describe('the keyboard cursor', () => {
  it('is a list box with one option for each column, named for its cell', () => {
    mount();
    const list = screen.getByRole('listbox', {
      name: `${props(first).label}, by cell`,
    });
    const options = within(list).getAllByRole('option');
    expect(options).toHaveLength(first.columns.length);
    expect(options[0].getAttribute('aria-label')).toBe(
      `${first.rows[0]}, ${first.columns[0]}: ${first.cells[0][0]}, measured`
    );
    expect(options.at(-1)!.getAttribute('aria-label')).toMatch(/, projected$/);
  });

  it('shows the tooltip of the cell it moves to', async () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[2].focus());
    expect(tip().hidden).toBe(false);
    expect(heading()).toBe(`${first.rows[0]}, ${first.columns[2]}`);
    fireEvent.keyDown(options[2], { key: 'ArrowDown' });
    expect(heading()).toBe(`${first.rows[1]}, ${first.columns[2]}`);
    fireEvent.keyDown(options[2], { key: 'Escape' });
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('wins over the pointer while it is on the plot', () => {
    mount();
    const el = screen.getByRole('img');
    act(() => screen.getAllByRole('option')[0].focus());
    point(el, 'pointermove', 42 + (first.now + 1) * 44 + 5, 28 + 20 + 3);
    expect(heading()).toBe(`${first.rows[0]}, ${first.columns[0]}`);
  });

  it('keeps left to right in a right-to-left page', () => {
    mount(first, { dir: 'rtl' });
    expect(screen.getByRole('img').getAttribute('dir')).toBe('ltr');
    expect(
      document.querySelector('.cds-chart-cursor')!.getAttribute('dir')
    ).toBe('ltr');
    expect(
      document.querySelector('.cds-dot-matrix__labels')!.getAttribute('dir')
    ).toBe('ltr');
  });
});

describe('the pointer', () => {
  it('shows the tooltip and ring of the nearest cell, and hides them on leaving', async () => {
    mount();
    const el = screen.getByRole('img');
    // The projected dot at row 1 of the first projected column: near its center.
    const column = first.now + 1;
    point(el, 'pointermove', 42 + column * 44 + 5, 28 + 20 + 3);
    expect(tip().hidden).toBe(false);
    expect(heading()).toBe(`${first.rows[1]}, ${first.columns[column]}`);
    const halo = document.querySelector<HTMLElement>('.cds-chart-hover__band')!;
    expect(halo.style.opacity).toBe('1');
    expect(halo.hasAttribute('data-round')).toBe(true);
    expect(halo.hasAttribute('data-ring')).toBe(true);
    // It sits under the plot's canvas, so the dot draws over it.
    expect(
      halo.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // The same cell again: nothing new to say.
    point(el, 'pointermove', 42 + column * 44 + 6, 28 + 20 + 2);
    expect(heading()).toBe(`${first.rows[1]}, ${first.columns[column]}`);
    point(el, 'pointerleave', 0, 0);
    expect(halo.style.opacity).toBe('0');
    await vi.waitFor(() => expect(tip().hidden).toBe(true));
  });

  it('shows nothing over the labels', () => {
    mount();
    point(screen.getByRole('img'), 'pointermove', 4, 28);
    expect(tip().hidden).toBe(true);
  });

  it('writes the tooltip as the cell’s row and column, basis and value', () => {
    mount();
    const options = screen.getAllByRole('option');
    act(() => options[0].focus());
    expect(heading()).toBe(`${first.rows[0]}, ${first.columns[0]}`);
    expect(tip().textContent).toContain('Measured');
    expect(tip().textContent).toContain(String(first.cells[0][0]));
    expect(tip().querySelector('.cds-chart-hover__note')?.textContent).toMatch(
      /^Shade step /
    );
    fireEvent.keyDown(options[0], { key: 'End' });
    expect(tip().textContent).toContain('Projected');
    expect(tip().querySelector('.cds-chart-hover__note')).toBeNull();
    expect(tip().querySelector('.cds-chart-hover__key svg')).not.toBeNull();
  });

  it('pins a tapped cell’s tooltip, and lets it go on a tap outside', () => {
    mount();
    const el = screen.getByRole('img');
    const column = first.now + 1;
    const x = 42 + column * 44 + 5;
    tap(el, x, 28 + 20 + 3);
    expect(tip().hidden).toBe(false);
    // The finger lifts and leaves: the tooltip stays.
    point(el, 'pointerleave', 0, 0);
    expect(tip().hidden).toBe(false);
    tap(document.body, 0, 0);
    expect(
      document.querySelector<HTMLElement>('.cds-chart-hover__band')!.style
        .opacity
    ).toBe('0');
    // A tap on the same cell shows it again.
    tap(el, x, 28 + 20 + 3);
    expect(heading()).toBe(`${first.rows[1]}, ${first.columns[column]}`);
    expect(tip().hidden).toBe(false);
  });
});

describe('the hover’s lifetime', () => {
  const at = (row: number, column: number): [number, number] => [
    42 + column * 44 + 5,
    28 + row * 20 + 3,
  ];
  const ring = () =>
    document.querySelector<HTMLElement>('.cds-chart-hover__band')!.style
      .opacity;

  it('shows a tapped cell again after a tap outside, with the finger never leaving', () => {
    mount();
    const el = screen.getByRole('img');
    tap(el, ...at(1, first.now + 1));
    expect(ring()).toBe('1');
    tap(document.body, 0, 0);
    expect(ring()).toBe('0');
    tap(el, ...at(1, first.now + 1));
    expect(ring()).toBe('1');
  });

  it('keeps a cell dismissed after Escape until the pointer leaves', () => {
    mount();
    const el = screen.getByRole('img');
    const [x, y] = at(2, 1);
    point(el, 'pointermove', x, y);
    expect(ring()).toBe('1');
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(ring()).toBe('0');
    point(el, 'pointermove', x + 1, y);
    expect(ring()).toBe('0');
    point(el, 'pointerleave', 0, 0);
    point(el, 'pointermove', x, y);
    expect(ring()).toBe('1');
  });

  it('keeps the keyboard’s tooltip on the pointer’s cell when the pointer leaves', () => {
    mount();
    const el = screen.getByRole('img');
    point(el, 'pointermove', ...at(0, 0));
    act(() => screen.getAllByRole('option')[0].focus());
    point(el, 'pointerleave', 0, 0);
    expect(ring()).toBe('1');
    expect(heading()).toBe(`${first.rows[0]}, ${first.columns[0]}`);
  });

  it('says a held cell’s new value after a data change', () => {
    const { rerender } = mount();
    point(screen.getByRole('img'), 'pointermove', ...at(0, 0));
    const before = tip().textContent;
    rerender({
      ...first,
      cells: first.cells.map((r) => r.map((v) => v + 1)),
    });
    expect(tip().hidden).toBe(false);
    expect(tip().textContent).not.toBe(before);
  });

  it('lets a pinned cell go when it leaves the data', () => {
    const { rerender } = mount();
    const last = first.columns.length - 1;
    tap(screen.getByRole('img'), ...at(1, last));
    point(screen.getByRole('img'), 'pointerleave', 0, 0);
    expect(ring()).toBe('1');
    rerender({
      ...first,
      columns: first.columns.slice(0, last),
      cells: first.cells.map((r) => r.slice(0, last)),
    });
    expect(ring()).toBe('0');
  });
});

describe('a data change', () => {
  it('keeps the chart and never replays the entrance', () => {
    const { rerender } = mount();
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    rerender(later);
    expect(chartOf()).toBe(chart);
    expect(clear).not.toHaveBeenCalled();
    expect(setOption).toHaveBeenCalledTimes(1);
    expect(setOption.mock.calls[0][1]).toBeUndefined();
    const series = (chart.getOption() as { series: { data: unknown[] }[] })
      .series;
    expect(series[0].data).toHaveLength(first.rows.length * (later.now + 1));
  });

  it('moves the rule’s label with the rule', () => {
    const { rerender } = mount();
    const left = () =>
      Number.parseFloat(
        document.querySelector<HTMLElement>('.cds-dot-matrix__now')!.style.left
      );
    const before = left();
    rerender(later);
    expect(left()).toBeGreaterThan(before);
    const moves = dom.animations.filter(
      (a) =>
        a.el.classList.contains('cds-dot-matrix__now') &&
        a.keyframes.some((k) => 'transform' in k)
    );
    expect(moves).toHaveLength(1);
  });

  it('is no change when the parent builds the same data again', () => {
    const { rerender } = mount();
    const setOption = vi.spyOn(chartOf(), 'setOption');
    rerender({
      ...first,
      rows: [...first.rows],
      columns: [...first.columns],
      cells: first.cells.map((row) => [...row]),
    });
    expect(setOption).not.toHaveBeenCalled();
  });

  it('replays the entrance only through its handle', () => {
    const { handle } = mount();
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    act(() => handle.current!.replay());
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

describe('the motion level', () => {
  it('animates at the full level: the rule’s label draws on the entrance clock, and nothing fades in place', () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame'],
    });
    try {
      mount();
      const chart = chartOf();
      expect((chart.getOption() as { animation: boolean }).animation).toBe(
        true
      );
      const now = document.querySelector<HTMLElement>('.cds-dot-matrix__now')!;
      const frame = (ms: number) =>
        act(() => {
          // The entrance runs on the chart's frames: give it one.
          (
            chart.getZr().animation as unknown as {
              trigger: (name: string, ms: number) => void;
            }
          ).trigger('frame', ms);
          vi.advanceTimersByTime(20);
        });
      // Hidden until the rule is drawn, then drawn by the clock.
      expect(now.style.opacity).toBe('0');
      frame(250);
      const mid = Number.parseFloat(now.style.opacity);
      expect(mid).toBeGreaterThan(0);
      expect(mid).toBeLessThan(1);
      frame(2000);
      expect(now.style.opacity).toBe('');
      // The reduced path's fades never ran.
      expect(dom.animations).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('fades the plot and the labels in place on the reduced clock at the reduced level', () => {
    mount(first, { level: 'reduced' });
    const chart = chartOf();
    expect((chart.getOption() as { animation: boolean }).animation).toBe(false);
    const fade = resolveChartMotion('reduced').fade.durationMs;
    const fades = dom.animations.filter((a) => a.options.duration === fade);
    expect(fades.map((a) => a.el)).toEqual(
      expect.arrayContaining([
        chart.getDom(),
        document.querySelector('.cds-dot-matrix__labels'),
      ])
    );
    // The rule's label is not held back.
    expect(
      document.querySelector<HTMLElement>('.cds-dot-matrix__now')!.style.opacity
    ).toBe('');
  });

  it('moves nothing on a data change at the reduced level: one cross-fade on the reduced clock', () => {
    const { rerender } = mount(first, { level: 'reduced' });
    const chart = chartOf();
    const clear = vi.spyOn(chart, 'clear');
    const setOption = vi.spyOn(chart, 'setOption');
    const before = dom.animations.length;
    const left = () =>
      Number.parseFloat(
        document.querySelector<HTMLElement>('.cds-dot-matrix__now')!.style.left
      );
    const was = left();
    rerender(later);
    const added = dom.animations.slice(before);
    // The chart takes the new data in place, without replaying.
    expect(chartOf()).toBe(chart);
    expect(clear).not.toHaveBeenCalled();
    expect(setOption).toHaveBeenCalledTimes(1);
    const series = (chart.getOption() as { series: { data: unknown[] }[] })
      .series;
    expect(series[0].data).toHaveLength(first.rows.length * (later.now + 1));
    // The rule's label lands where the rule is, with no travel.
    expect(left()).toBeGreaterThan(was);
    expect(
      added.filter((a) => a.keyframes.some((k) => 'transform' in k))
    ).toHaveLength(0);
    // The old picture fades out on the reduced clock, linear.
    const fade = resolveChartMotion('reduced').fade.durationMs;
    expect(added).toHaveLength(1);
    expect(added[0].options.duration).toBe(fade);
    expect(added[0].options.easing).toBe('linear');
    expect(added[0].keyframes).toEqual([{ opacity: 1 }, { opacity: 0 }]);
  });

  it('lands at once at none', () => {
    mount(first, { level: 'none' });
    expect((chartOf().getOption() as { animation: boolean }).animation).toBe(
      false
    );
    expect(dom.animations).toHaveLength(0);
  });

  it.each<MotionLevel>(['reduced', 'none'])(
    'shows and hides the tooltip in one frame at the %s level',
    (level) => {
      mount(first, { level });
      const options = screen.getAllByRole('option');
      dom.animations.length = 0;
      act(() => options[0].focus());
      expect(tip().hidden).toBe(false);
      fireEvent.keyDown(options[0], { key: 'Escape' });
      expect(tip().hidden).toBe(true);
      expect(dom.animations.filter((a) => tip().contains(a.el))).toHaveLength(
        0
      );
    }
  );
});

describe('the states', () => {
  it.each([
    ['loading', 'Loading'],
    ['empty', 'No data to show'],
    ['error', 'The data couldn’t be loaded'],
  ] as const)('draws no plot while %s, and says so', (state, words) => {
    mount(first, { state });
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(
      `${props(first).label}: ${words}`
    );
    expect(
      document.querySelector('.cds-dot-matrix')!.getAttribute('aria-busy')
    ).toBe(state === 'loading' ? 'true' : null);
  });

  it('is empty with no cells', () => {
    render(<DotMatrix {...props(first)} rows={[]} columns={[]} cells={[]} />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.getByRole('status').textContent).toMatch(/No data to show$/);
  });

  it('draws once the data arrives', () => {
    const view = render(<DotMatrix {...props(first)} state="loading" />);
    expect(screen.queryByRole('img')).toBeNull();
    view.rerender(<DotMatrix {...props(first)} />);
    expect(screen.getByRole('img')).toBeDefined();
  });
});

describe('unmounting', () => {
  it('leaves no observer, chart or canvas behind', () => {
    const before = dom.live();
    const { view } = mount();
    const chart = chartOf();
    const el = screen.getByRole('img');
    view.unmount();
    expect(dom.live()).toEqual(before);
    expect(chart.isDisposed()).toBe(true);
    expect(el.querySelectorAll('canvas')).toHaveLength(0);
  });
});
