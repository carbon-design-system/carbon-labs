/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

import React from 'react';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { levelClock, motionTokens } from '@carbon-labs/v12-motion';
import {
  CHART_DESIGN,
  SeriesLegend,
  chartMotionLevel,
  swatchSvg,
  useSeriesLegend,
  type SeriesLegendOptions,
  type SeriesLegendState,
} from '../index';
import { legendFocusClock, LEGEND_DIM_PROPERTY } from '../components/legend';
import { SWATCH_WEIGHT_PROPERTY } from '../components/swatch';

const SERIES = [
  { id: 'a', label: 'Region A' },
  { id: 'b', label: 'Region B' },
  { id: 'c', label: 'Region C' },
];
const DIM = CHART_DESIGN.legend.dim;
const WEIGHT = CHART_DESIGN.legend.weight;

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** The legend's state, as the last render had it. */
let legend: SeriesLegendState;

/**
 * A legend over three series, at a motion level.
 *
 * @param props The hook's options, the page's direction and its motion level.
 * @returns The legend.
 */
function Harness({
  level = 'none',
  dir,
  values,
  ...options
}: Partial<SeriesLegendOptions> & {
  level?: 'full' | 'reduced' | 'none';
  dir?: 'rtl';
  values?: boolean;
}) {
  legend = useSeriesLegend({ series: SERIES, ...options });
  return (
    <div data-motion-level={level} dir={dir}>
      <SeriesLegend
        legend={legend}
        items={SERIES.map((s, i) => ({
          ...s,
          value: values ? `${i + 1}K` : undefined,
          swatch: swatchSvg('solid', '#123456'),
          color: '#123456',
        }))}
      />
    </div>
  );
}

const chips = () => screen.getAllByRole('button');
const chip = (name: string) => screen.getByRole('button', { name });
const pressed = () => chips().map((c) => c.getAttribute('aria-pressed'));
const tabStops = () => chips().map((c) => c.tabIndex);
const dimOf = (el: HTMLElement) =>
  Number(el.style.getPropertyValue(LEGEND_DIM_PROPERTY));
const weightOf = (el: HTMLElement) =>
  parseFloat(el.style.getPropertyValue(SWATCH_WEIGHT_PROPERTY));

/**
 * Presses a key on the focused chip.
 *
 * @param key The key.
 */
function press(key: string) {
  fireEvent.keyDown(document.activeElement as Element, { key });
}

describe('SeriesLegend, chips', () => {
  it('is a named toolbar of toggle buttons with one tab stop', () => {
    render(<Harness />);
    const group = screen.getByRole('toolbar', { name: 'Series' });
    expect(within(group).getAllByRole('button')).toHaveLength(3);
    expect(chip('Region A').getAttribute('type')).toBe('button');
    expect(pressed()).toEqual(['true', 'true', 'true']);
    expect(tabStops()).toEqual([0, -1, -1]);
    expect(group.querySelector('[role="tab"], [role="radio"]')).toBeNull();
  });

  it('takes a name, and reads a value after the label', () => {
    render(<Harness values />);
    expect(chip('Region B 2K')).toBeTruthy();
    cleanup();
    legend = undefined as unknown as SeriesLegendState;
    /**
     * A legend with a name of its own.
     *
     * @returns The legend.
     */
    function Named() {
      const state = useSeriesLegend({ series: SERIES });
      return <SeriesLegend legend={state} items={[]} label="Regions" />;
    }
    render(<Named />);
    expect(screen.getByRole('toolbar', { name: 'Regions' })).toBeTruthy();
  });

  it('names a chip by `name` when it has one, the label still showing', () => {
    /**
     * A legend whose last chip is a group.
     *
     * @param props The page's direction.
     * @returns The legend.
     */
    function Grouped({ dir }: { dir?: 'rtl' }) {
      const series = [...SERIES, { id: 'other', label: 'Other (4)' }];
      const state = useSeriesLegend({ series });
      return (
        <div data-motion-level="none" dir={dir}>
          <SeriesLegend
            legend={state}
            items={series.map((s) => ({
              ...s,
              name: s.id === 'other' ? 'Other, 4 series' : undefined,
              swatch: swatchSvg('solid', '#123456'),
              color: '#123456',
            }))}
          />
        </div>
      );
    }
    for (const dir of [undefined, 'rtl'] as const) {
      render(<Grouped dir={dir} />);
      const other = chip('Other, 4 series');
      expect(other.textContent).toBe('Other (4)');
      expect(chip('Region A').getAttribute('aria-label')).toBeNull();
      // No control to expand the group: one toggle button per series.
      expect(chips()).toHaveLength(4);
      // Hiding it toggles the whole group, like any chip; the order holds.
      act(() => {
        fireEvent.click(other);
      });
      expect(pressed()).toEqual(['true', 'true', 'true', 'false']);
      expect(chips().map((c) => c.textContent)).toEqual([
        'Region A',
        'Region B',
        'Region C',
        'Other (4)',
      ]);
      cleanup();
    }
  });

  it('hides and shows a series on click, on the same render', () => {
    const onHiddenChange = vi.fn();
    render(<Harness level="full" onHiddenChange={onHiddenChange} />);
    fireEvent.click(chip('Region B'));
    expect(pressed()).toEqual(['true', 'false', 'true']);
    expect(legend.shown('b')).toBe(0);
    expect(legend.shown('a')).toBe(1);
    expect([...legend.hidden]).toEqual(['b']);
    expect(onHiddenChange).toHaveBeenLastCalledWith(['b']);
    // Off: the key is an outline in the series color.
    expect(chip('Region B').querySelector('rect[fill="none"]')).toBeTruthy();
    expect(chip('Region A').querySelector('rect[fill="none"]')).toBeNull();
    fireEvent.click(chip('Region B'));
    expect(pressed()).toEqual(['true', 'true', 'true']);
    expect(legend.shown('b')).toBe(1);
    expect(onHiddenChange).toHaveBeenLastCalledWith([]);
  });

  it('keeps the last visible series: its chip is disabled, and stays', () => {
    render(<Harness defaultHidden={['a', 'b']} />);
    const last = chip('Region C');
    expect(last.getAttribute('aria-disabled')).toBe('true');
    expect(chip('Region A').getAttribute('aria-disabled')).toBeNull();
    fireEvent.click(last);
    expect(pressed()).toEqual(['false', 'false', 'true']);
    act(() => legend.toggle('c'));
    expect(legend.shown('c')).toBe(1);
    // Pointing at it still focuses its series.
    fireEvent.pointerEnter(last);
    expect(legend.focus).toBe('c');
  });

  it('never hides every series, whatever it is given', () => {
    render(<Harness hidden={['a', 'b', 'c']} />);
    expect(pressed()).toEqual(['true', 'false', 'false']);
    expect([...legend.hidden]).toEqual(['b', 'c']);
  });

  it('holds the hidden series itself, from `defaultHidden`', () => {
    render(<Harness defaultHidden={['c']} />);
    expect(pressed()).toEqual(['true', 'true', 'false']);
    fireEvent.click(chip('Region A'));
    expect(pressed()).toEqual(['false', 'true', 'false']);
  });

  it('leaves the hidden series to the caller, with `hidden`', () => {
    const onHiddenChange = vi.fn();
    const { rerender } = render(
      <Harness hidden={['a']} onHiddenChange={onHiddenChange} />
    );
    fireEvent.click(chip('Region B'));
    expect(onHiddenChange).toHaveBeenCalledWith(['a', 'b']);
    expect(pressed()).toEqual(['false', 'true', 'true']);
    rerender(<Harness hidden={['a', 'b']} onHiddenChange={onHiddenChange} />);
    expect(pressed()).toEqual(['false', 'false', 'true']);
  });

  it('roves with the arrows, Home and End, and stops at the ends', () => {
    render(<Harness />);
    act(() => chip('Region A').focus());
    press('ArrowRight');
    expect(document.activeElement).toBe(chip('Region B'));
    expect(tabStops()).toEqual([-1, 0, -1]);
    press('End');
    expect(document.activeElement).toBe(chip('Region C'));
    press('ArrowRight');
    expect(document.activeElement).toBe(chip('Region C'));
    press('Home');
    expect(document.activeElement).toBe(chip('Region A'));
    press('ArrowLeft');
    expect(document.activeElement).toBe(chip('Region A'));
    // Moving the focus hides nothing.
    expect(pressed()).toEqual(['true', 'true', 'true']);
  });

  it('mirrors the arrows right to left', () => {
    render(<Harness dir="rtl" />);
    act(() => chip('Region A').focus());
    press('ArrowLeft');
    expect(document.activeElement).toBe(chip('Region B'));
    press('ArrowRight');
    expect(document.activeElement).toBe(chip('Region A'));
    press('End');
    expect(document.activeElement).toBe(chip('Region C'));
  });

  it('leaves an arrow with a modifier to the page', () => {
    render(<Harness />);
    act(() => chip('Region A').focus());
    expect(
      fireEvent.keyDown(chip('Region A'), { key: 'ArrowRight', altKey: true })
    ).toBe(true);
    expect(document.activeElement).toBe(chip('Region A'));
  });

  it('keeps the last visible chip in the arrows’ path', () => {
    render(<Harness defaultHidden={['a', 'b']} />);
    act(() => chip('Region B').focus());
    press('ArrowRight');
    expect(document.activeElement).toBe(chip('Region C'));
  });
});

describe('the focus dim', () => {
  it('dims the other series and chips at once at `none`', () => {
    const onFocusChange = vi.fn();
    const onFrame = vi.fn();
    render(<Harness onFocusChange={onFocusChange} onFrame={onFrame} />);
    expect(SERIES.map((s) => legend.dim(s.id))).toEqual([1, 1, 1]);
    onFrame.mockClear();
    fireEvent.pointerEnter(chip('Region B'));
    expect(legend.focus).toBe('b');
    expect(onFocusChange).toHaveBeenLastCalledWith('b');
    expect(SERIES.map((s) => legend.dim(s.id))).toEqual([DIM, 1, DIM]);
    expect(SERIES.map((s) => legend.mix(s.id))).toEqual([0, 1, 0]);
    expect(SERIES.map((s) => legend.weight(s.id))).toEqual([0, WEIGHT, 0]);
    expect(chips().map(dimOf)).toEqual([DIM, 1, DIM]);
    expect(chips().map(weightOf)).toEqual([0, WEIGHT, 0]);
    expect(legend.busy()).toBe(false);
    expect(onFrame).toHaveBeenCalled();
    fireEvent.pointerLeave(chip('Region B'));
    expect(legend.focus).toBeNull();
    expect(onFocusChange).toHaveBeenLastCalledWith(null);
    expect(chips().map(dimOf)).toEqual([1, 1, 1]);
    expect(chips().map(weightOf)).toEqual([0, 0, 0]);
  });

  it('dims lightly, and a series off sits at its own opacity', () => {
    // The others stay readable, under the focused series.
    expect(DIM).toBeGreaterThan(0.45);
    expect(DIM).toBeLessThan(1);
    expect(WEIGHT).toBe(1);
    render(<Harness defaultHidden={['c']} />);
    const group = screen.getByRole('toolbar');
    expect(group.style.getPropertyValue('--cds-chart-legend-off')).toBe(
      String(CHART_DESIGN.legend.off)
    );
    fireEvent.pointerEnter(chip('Region A'));
    // An off chip under another's focus: the off opacity times the dim.
    expect(dimOf(chip('Region C'))).toBe(DIM);
  });

  it('adds the weight to the key’s stroke, and to a filled key’s outline', () => {
    const line = swatchSvg('solid', '#123456');
    expect(line).toContain('stroke-width="2"');
    expect(line).toContain(
      `stroke-width:calc(2px + var(${SWATCH_WEIGHT_PROPERTY}, 0px))`
    );
    expect(swatchSvg('dashed', '#123456', { width: 1.5 })).toContain(
      `calc(1.5px + var(${SWATCH_WEIGHT_PROPERTY}, 0px))`
    );
    for (const kind of ['bar', 'pill', 'band', 'dots'] as const) {
      const svg = swatchSvg(kind, '#123456');
      expect(svg).toContain('stroke="#123456"');
      expect(svg).toContain(`stroke-width:var(${SWATCH_WEIGHT_PROPERTY}, 0px)`);
    }
    // Switched off, the outline key stays as drawn.
    expect(swatchSvg('outline', '#123456')).not.toContain(
      SWATCH_WEIGHT_PROPERTY
    );
  });

  it('follows the keyboard’s focus, and a touch leaves none', () => {
    render(<Harness />);
    act(() => chip('Region C').focus());
    expect(legend.focus).toBe('c');
    act(() => chip('Region C').blur());
    expect(legend.focus).toBeNull();
    // jsdom's pointer events carry no type: these are built by hand.
    const over = (pointerType: string) => {
      const event = new MouseEvent('pointerover', { bubbles: true });
      Object.defineProperty(event, 'pointerType', { value: pointerType });
      act(() => void chip('Region A').dispatchEvent(event));
    };
    over('touch');
    expect(legend.focus).toBeNull();
    over('pen');
    expect(legend.focus).toBe('a');
  });

  it('takes the plot’s pointing, under a chip’s', () => {
    render(<Harness />);
    act(() => legend.point('a'));
    expect(legend.focus).toBe('a');
    expect(chips().map(dimOf)).toEqual([1, DIM, DIM]);
    fireEvent.pointerEnter(chip('Region C'));
    expect(legend.focus).toBe('c');
    fireEvent.pointerLeave(chip('Region C'));
    expect(legend.focus).toBe('a');
    act(() => legend.point(null));
    expect(legend.focus).toBeNull();
  });

  it('lets go of the focus when the legend goes away', () => {
    /**
     * A legend that can be taken away.
     *
     * @param props Whether the legend is there.
     * @returns The legend, or nothing.
     */
    function Leaving({ there }: { there: boolean }) {
      legend = useSeriesLegend({ series: SERIES });
      return there ? (
        <SeriesLegend
          legend={legend}
          items={SERIES.map((s) => ({ ...s, swatch: '', color: '#123456' }))}
        />
      ) : null;
    }
    const { rerender } = render(<Leaving there />);
    fireEvent.pointerEnter(chip('Region A'));
    expect(legend.focus).toBe('a');
    rerender(<Leaving there={false} />);
    expect(legend.focus).toBeNull();
  });

  it('gives a hidden series no focus', () => {
    render(<Harness defaultHidden={['b']} />);
    fireEvent.pointerEnter(chip('Region B'));
    expect(legend.focus).toBeNull();
    expect(SERIES.map((s) => legend.dim(s.id))).toEqual([1, 1, 1]);
  });

  it('eases on the hover highlight’s clock, and turns from where it is', () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    const ms = motionTokens.duration[CHART_DESIGN.hover.l1q.highlight];
    render(<Harness level="full" />);
    fireEvent.pointerEnter(chip('Region A'));
    expect(legend.dim('b')).toBe(1);
    expect(legend.busy()).toBe(true);
    act(() => vi.advanceTimersByTime(ms / 2));
    const mid = legend.dim('b');
    expect(mid).toBeLessThan(1);
    expect(mid).toBeGreaterThan(DIM);
    expect(dimOf(chip('Region B'))).toBeCloseTo(mid, 3);
    // The weight is on the same clock: as far along as the dim.
    const along = (1 - mid) / (1 - DIM);
    expect(legend.weight('a') / WEIGHT).toBeCloseTo(along, 6);
    expect(weightOf(chip('Region A'))).toBeCloseTo(legend.weight('a'), 3);
    // The pointer leaves mid-way: the dim turns back from where it is.
    fireEvent.pointerLeave(chip('Region A'));
    expect(legend.dim('b')).toBeCloseTo(mid, 6);
    act(() => vi.advanceTimersByTime(ms / 4));
    expect(legend.dim('b')).toBeGreaterThan(mid);
    act(() => vi.advanceTimersByTime(ms));
    expect(legend.dim('b')).toBe(1);
    expect(legend.busy()).toBe(false);
    // And all the way: it lands on the dim, on the clock.
    fireEvent.pointerEnter(chip('Region A'));
    act(() => vi.advanceTimersByTime(ms - 20));
    expect(legend.busy()).toBe(true);
    act(() => vi.advanceTimersByTime(40));
    expect(legend.dim('b')).toBe(DIM);
    expect(legend.weight('a')).toBe(WEIGHT);
    expect(legend.busy()).toBe(false);
  });

  it('shows and hides at once at full motion: no frame in between', () => {
    vi.useFakeTimers({
      toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
    });
    render(<Harness level="full" />);
    fireEvent.click(chip('Region B'));
    expect(legend.shown('b')).toBe(0);
    expect(legend.busy()).toBe(false);
  });

  it('takes each level’s clock', () => {
    const full = legendFocusClock('full');
    expect(full.ms).toBe(motionTokens.duration['moderate-01']);
    // Entrance: ahead of linear from the start.
    expect(full.ease(0.25)).toBeGreaterThan(0.25);
    const reduced = legendFocusClock('reduced');
    expect(reduced.ms).toBe(
      motionTokens.duration[CHART_DESIGN.motion.reduced.fade] *
        levelClock('reduced')
    );
    expect(reduced.ease(0.25)).toBe(0.25);
    expect(legendFocusClock('none').ms).toBe(0);
  });

  it('reads the level from the page, else from the reduced setting', () => {
    const host = document.createElement('div');
    host.innerHTML = '<div data-motion-level="reduced"><span></span></div>';
    const inner = host.querySelector('span');
    expect(chartMotionLevel(inner, false)).toBe('reduced');
    expect(chartMotionLevel(host, false)).toBe('full');
    expect(chartMotionLevel(host, true)).toBe('reduced');
    document.documentElement.setAttribute('data-motion-level', 'none');
    expect(chartMotionLevel(null, false)).toBe('none');
    document.documentElement.removeAttribute('data-motion-level');
    expect(chartMotionLevel(null, false)).toBe('full');
  });
});

describe('SeriesLegend, static', () => {
  it('is a named list of rows: no buttons, nothing hides', () => {
    render(<Harness mode="static" hidden={['a']} />);
    const list = screen.getByRole('list', { name: 'Series' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('toolbar')).toBeNull();
    expect(legend.hidden.size).toBe(0);
    expect(legend.shown('a')).toBe(1);
    act(() => legend.toggle('a'));
    expect(legend.shown('a')).toBe(1);
  });

  it('still dims the marks the plot points at', () => {
    render(<Harness mode="static" />);
    act(() => legend.point('b'));
    expect(SERIES.map((s) => legend.dim(s.id))).toEqual([DIM, 1, DIM]);
  });
});
