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
} from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { motionTokens } from '@carbon-labs/v12-motion';
import {
  CHART_DESIGN,
  MarkCursor,
  useSeriesLegend,
  type MarkCursorPosition,
  type MarkCursorProps,
  type SeriesLegendState,
} from '../index';

const SERIES = [
  { id: 'a', label: 'Region A' },
  { id: 'b', label: 'Region B' },
  { id: 'c', label: 'Region C' },
];
const HOURS = ['8 AM', '9 AM', '10 AM', '11 AM', 'Noon'];

const describeMark = ({ index, seriesId }: MarkCursorPosition) =>
  `${HOURS[index]}, Region ${seriesId.toUpperCase()}, ${index + 1}K`;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  delete (Element.prototype as { animate?: unknown }).animate;
});

/** The legend's state, as the last render had it. */
let legend: SeriesLegendState;

/**
 * A cursor over five columns and three series, in a page direction and at a
 * motion level.
 *
 * @param props The cursor's props, the page's direction, its motion level, and whether a legend joins.
 * @returns The cursor.
 */
function Harness({
  dir = 'ltr',
  level = 'full',
  withLegend = false,
  hidden,
  ...props
}: Partial<MarkCursorProps> & {
  dir?: 'ltr' | 'rtl';
  level?: 'full' | 'reduced' | 'none';
  withLegend?: boolean;
  hidden?: string[];
}) {
  legend = useSeriesLegend({ series: SERIES, hidden });
  return (
    <div dir={dir} data-motion-level={level}>
      <button type="button">Before</button>
      <MarkCursor
        label="Requests, by hour"
        columns={HOURS.length}
        series={SERIES}
        describe={describeMark}
        legend={withLegend ? legend : undefined}
        {...props}
      />
    </div>
  );
}

const options = () => screen.getAllByRole('option');
const focused = () => document.activeElement as HTMLElement;
const named = () => focused().getAttribute('aria-label');

/**
 * Presses a key on the focused element.
 *
 * @param key The key.
 * @returns Whether the key was left to the page.
 */
function press(key: string): boolean {
  return fireEvent.keyDown(focused(), { key });
}

/** Moves the focus onto the cursor, as Tab does: to its tab stop. */
function enter() {
  act(() =>
    options()
      .find((o) => o.tabIndex === 0)
      ?.focus()
  );
}

describe('MarkCursor', () => {
  it('is a named listbox with one option per position and one tab stop', () => {
    const { container } = render(<Harness />);
    const list = screen.getByRole('listbox', { name: 'Requests, by hour' });
    expect(list.getAttribute('aria-orientation')).toBe('horizontal');
    expect(options()).toHaveLength(5);
    expect(options().map((o) => o.tabIndex)).toEqual([0, -1, -1, -1, -1]);
    expect(options()[2].getAttribute('aria-label')).toBe('10 AM, Region A, 3K');
    // No application role, and the layer keeps the plot left to right.
    expect(container.querySelector('[role="application"]')).toBeNull();
    expect(list.closest('[dir]')?.getAttribute('dir')).toBe('ltr');
    expect(list.querySelectorAll(':scope > :not([role="option"])').length).toBe(
      0
    );
  });

  it('starts at the first position, and says where it is as it moves', () => {
    const onMove = vi.fn();
    render(<Harness onMove={onMove} />);
    expect(onMove).not.toHaveBeenCalled();
    enter();
    expect(named()).toBe('8 AM, Region A, 1K');
    expect(onMove).toHaveBeenLastCalledWith({ index: 0, seriesId: 'a' });
    press('ArrowRight');
    expect(named()).toBe('9 AM, Region A, 2K');
    expect(focused().getAttribute('aria-selected')).toBe('true');
    expect(onMove).toHaveBeenLastCalledWith({ index: 1, seriesId: 'a' });
    press('End');
    expect(named()).toBe('Noon, Region A, 5K');
    press('ArrowRight');
    expect(named()).toBe('Noon, Region A, 5K');
    press('Home');
    expect(named()).toBe('8 AM, Region A, 1K');
    press('ArrowLeft');
    expect(named()).toBe('8 AM, Region A, 1K');
  });

  it.each(['ltr', 'rtl'] as const)(
    'moves Left and Right with the plot in a %s page',
    (dir) => {
      render(<Harness dir={dir} />);
      enter();
      press('ArrowRight');
      press('ArrowRight');
      expect(named()).toBe('10 AM, Region A, 3K');
      press('ArrowLeft');
      expect(named()).toBe('9 AM, Region A, 2K');
    }
  );

  it('moves Up and Down between series, and announces the new one', async () => {
    const onMove = vi.fn();
    const { container } = render(<Harness onMove={onMove} />);
    enter();
    press('ArrowRight');
    expect(press('ArrowDown')).toBe(false);
    expect(onMove).toHaveBeenLastCalledWith({ index: 1, seriesId: 'b' });
    // The focus has not moved: its option has a new name, said politely.
    expect(named()).toBe('9 AM, Region B, 2K');
    await act(() => new Promise((done) => requestAnimationFrame(done)));
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe(
      '9 AM, Region B, 2K'
    );
    // Along x the option names itself: the announcement is taken back.
    press('ArrowRight');
    expect(container.querySelector('[aria-live="polite"]')?.textContent).toBe(
      ''
    );
    press('ArrowLeft');
    press('ArrowDown');
    press('ArrowDown');
    expect(named()).toBe('9 AM, Region C, 2K');
    press('ArrowUp');
    press('ArrowUp');
    press('ArrowUp');
    expect(named()).toBe('9 AM, Region A, 2K');
    // The series stays as the cursor moves along x.
    press('ArrowDown');
    press('ArrowRight');
    expect(named()).toBe('10 AM, Region B, 3K');
  });

  it('puts the cursor away on Escape and keeps the focus', () => {
    const onMove = vi.fn();
    const { container } = render(<Harness onMove={onMove} />);
    const ring = container.querySelector('.cds-chart-cursor__ring');
    enter();
    press('ArrowRight');
    const at = focused();
    expect(ring?.hasAttribute('data-shown')).toBe(true);
    // The cursor's own Escape is taken; with the cursor away it goes on.
    expect(press('Escape')).toBe(false);
    expect(onMove).toHaveBeenLastCalledWith(null);
    expect(focused()).toBe(at);
    expect(ring?.hasAttribute('data-shown')).toBe(false);
    expect(press('Escape')).toBe(true);
    press('ArrowRight');
    expect(onMove).toHaveBeenLastCalledWith({ index: 2, seriesId: 'a' });
    expect(ring?.hasAttribute('data-shown')).toBe(true);
  });

  it('leaves with the focus, and comes back where it was', () => {
    const onMove = vi.fn();
    render(<Harness onMove={onMove} />);
    enter();
    press('ArrowRight');
    press('ArrowRight');
    act(() => screen.getByRole('button', { name: 'Before' }).focus());
    expect(onMove).toHaveBeenLastCalledWith(null);
    expect(options().map((o) => o.tabIndex)).toEqual([-1, -1, 0, -1, -1]);
    enter();
    expect(onMove).toHaveBeenLastCalledWith({ index: 2, seriesId: 'a' });
  });

  it('leaves the keys with a modifier to the page', () => {
    render(<Harness />);
    enter();
    expect(
      fireEvent.keyDown(focused(), { key: 'ArrowDown', altKey: true })
    ).toBe(true);
    expect(named()).toBe('8 AM, Region A, 1K');
  });

  it('skips hidden series and points the legend at the cursor’s', () => {
    const { rerender } = render(<Harness withLegend hidden={['b']} />);
    enter();
    expect(legend.focus).toBe('a');
    press('ArrowDown');
    expect(named()).toBe('8 AM, Region C, 1K');
    expect(legend.focus).toBe('c');
    // Its series is hidden under it: the cursor takes the first one shown.
    rerender(<Harness withLegend hidden={['c']} />);
    expect(named()).toBe('8 AM, Region A, 1K');
    press('Escape');
    expect(legend.focus).toBeNull();
  });

  it('is not there with no series or no positions', () => {
    render(<Harness series={[]} />);
    expect(screen.queryByRole('listbox')).toBeNull();
    cleanup();
    render(<Harness columns={0} />);
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('the focus indicator', () => {
  /**
   * Lays the columns out as a browser would: 100px each, by the ring's
   * inline position, and records each move.
   *
   * @returns The recorded moves.
   */
  function layout() {
    const moves: { duration: number; easing: string; from: string }[] = [];
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
      function (this: Element) {
        const start = parseFloat(
          (this as HTMLElement).style.insetInlineStart || '0'
        );
        const left = (start / 100) * 500;
        return { left, width: 100, top: 0, height: 100 } as DOMRect;
      }
    );
    Element.prototype.animate = function (keyframes, timing) {
      const { duration, easing } = timing as KeyframeAnimationOptions;
      moves.push({
        duration: Number(duration),
        easing: String(easing),
        from: String((keyframes as Keyframe[])[0].transform),
      });
      return { cancel() {} } as Animation;
    };
    return moves;
  }

  it('appears at once, then moves by the distance, under the slide’s cap', () => {
    const moves = layout();
    const { container } = render(<Harness />);
    const ring = container.querySelector<HTMLElement>(
      '.cds-chart-cursor__ring'
    );
    enter();
    expect(ring?.style.insetInlineStart).toBe('0%');
    expect(ring?.style.inlineSize).toBe('20%');
    expect(moves).toEqual([]);
    // One column: 100px.
    press('ArrowRight');
    expect(ring?.style.insetInlineStart).toBe('20%');
    expect(moves).toHaveLength(1);
    expect(moves[0].from).toBe('translateX(-100px)');
    expect(moves[0].duration).toBe(motionTokens.duration['moderate-01']);
    expect(moves[0].easing).toMatch(/^cubic-bezier\(/);
    // To the end: 300px, held to the hover slide's clock.
    press('End');
    expect(moves[1].from).toBe('translateX(-300px)');
    expect(moves[1].duration).toBe(
      motionTokens.duration[CHART_DESIGN.hover.slide]
    );
    // A new series at the same x: nothing moves.
    press('ArrowDown');
    expect(moves).toHaveLength(2);
    // Put away and back: at once again.
    press('Escape');
    press('Home');
    expect(ring?.style.insetInlineStart).toBe('0%');
    expect(moves).toHaveLength(2);
  });

  it.each(['reduced', 'none'] as const)('lands at once at %s', (level) => {
    const moves = layout();
    const { container } = render(<Harness level={level} />);
    enter();
    press('ArrowRight');
    press('End');
    expect(
      container.querySelector<HTMLElement>('.cds-chart-cursor__ring')?.style
        .insetInlineStart
    ).toBe('80%');
    expect(moves).toEqual([]);
  });

  it('takes the caller’s columns', () => {
    const { container } = render(
      <Harness columnAt={(i) => ({ start: i * 0.1, end: i * 0.1 + 0.05 })} />
    );
    expect(options()[3].style.insetInlineStart).toBe('30%');
    enter();
    press('ArrowRight');
    const ring = container.querySelector<HTMLElement>(
      '.cds-chart-cursor__ring'
    );
    expect(ring?.style.insetInlineStart).toBe('10%');
    expect(ring?.style.inlineSize).toBe('5%');
  });
});
