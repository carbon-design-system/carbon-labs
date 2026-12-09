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
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { MotionProvider, motionTokens } from '@carbon-labs/v12-motion';
import { StatusCard } from '../index';
import { PIP_SHAPE, pipPath } from '../components/Pip';
import { STATUS_CARD_FEEDS, forecastPlot } from '../__fixtures__';

/** Every `Element.animate` call since the last reset: its element, frames and timing. */
const played: {
  el: Element;
  frames: Keyframe[];
  options: KeyframeAnimationOptions;
}[] = [];

// jsdom has no layout, no Web Animations and no fonts: stand-ins that finish,
// and a track 200px wide and 50px tall to measure travel against.
beforeAll(() => {
  const done = {
    finished: Promise.resolve(),
    ready: Promise.resolve(),
    cancel() {},
    finish() {},
    play() {},
    pause() {},
    reverse() {},
    commitStyles() {},
    addEventListener() {},
    removeEventListener() {},
  };
  Element.prototype.getAnimations = () => [];
  Element.prototype.animate = function (
    this: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions
  ) {
    played.push({ el: this, frames, options });
    return done as unknown as Animation;
  } as typeof Element.prototype.animate;
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 200,
  });
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 50,
  });
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
  });
  // The number's roll reads a transform as a matrix.
  globalThis.DOMMatrixReadOnly ??= class {
    m41 = 0;
    m42 = 0;
  } as unknown as typeof DOMMatrixReadOnly;
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
});

beforeEach(() => {
  played.length = 0;
});
afterEach(() => cleanup());

const GOOD = forecastPlot(9);
const WARNING = forecastPlot(15);
const CRITICAL = forecastPlot(21);

/**
 * The calls that animated a class's element.
 *
 * @param className The element's class.
 * @returns The calls.
 */
const playedOn = (className: string) =>
  played.filter((p) => p.el.classList.contains(className));

/**
 * The plot's pips, in reading order.
 *
 * @returns The buttons.
 */
const pips = () => [
  ...document.querySelectorAll<HTMLButtonElement>('.cds-status-card__plot-pip'),
];

/**
 * Lets the surface's deferred close run.
 *
 * @returns Once it has.
 */
const settle = () =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, 5)));

describe('the forecast plot: roles and names', () => {
  it('is a group with a text alternative', () => {
    render(<StatusCard {...WARNING} />);
    expect(
      screen.getByRole('group', {
        name: 'Error rate from 9:00 AM to 11:20 AM, 78.4 per 1,000 requests; Limit 85; Projected warning, Reaches the limit at 12:00 PM; Crosses limit 85, in 37 min',
      })
    ).toBeTruthy();
  });

  it('takes a text alternative of its own', () => {
    render(
      <StatusCard
        {...WARNING}
        forecast={{ ...WARNING.forecast!, label: 'Errors against the limit' }}
      />
    );
    expect(
      screen.getByRole('group', { name: 'Errors against the limit' })
    ).toBeTruthy();
  });

  it('names each pip by its status, value and time', () => {
    render(<StatusCard {...WARNING} />);
    expect(pips().map((p) => p.getAttribute('aria-label'))).toEqual([
      'Projected good: 59.8 per 1,000 requests at 9:50 AM',
      'Projected good: 68.7 per 1,000 requests at 10:30 AM',
      'Projected warning: 75.9 per 1,000 requests at 11:10 AM',
      'Projected warning: 78.4 per 1,000 requests at 11:20 AM',
    ]);
    for (const pip of pips()) {
      expect(pip.getAttribute('aria-haspopup')).toBe('dialog');
      expect(pip.getAttribute('aria-expanded')).toBe('false');
    }
  });

  it('draws a shape per status, on the plot and at the crossing', () => {
    const { container } = render(<StatusCard {...WARNING} />);
    expect(
      pips().map((p) => p.querySelector('svg')?.getAttribute('data-shape'))
    ).toEqual(['circle', 'circle', 'diamond', 'diamond']);
    expect(
      container
        .querySelector('.cds-status-card__plot-crossing svg')
        ?.getAttribute('data-shape')
    ).toBe('diamond');
    cleanup();
    render(<StatusCard {...CRITICAL} />);
    expect(
      pips().at(-1)?.querySelector('svg')?.getAttribute('data-shape')
    ).toBe('square');
    expect(PIP_SHAPE).toEqual({
      success: 'circle',
      warning: 'diamond',
      danger: 'square',
    });
    expect(pipPath('square', 10)).toBe('M7 7H17V17H7Z');
    expect(pipPath('diamond', 10)).toBe('M12 7L17 12L12 17L7 12Z');
  });

  it('shows the crossing only where the projection meets the limit', () => {
    const crossing = () =>
      document.querySelector('.cds-status-card__plot-crossing');
    render(<StatusCard {...WARNING} />);
    expect(crossing()?.textContent).toBe('Crosses limit 85in 37 min');
    expect(crossing()?.getAttribute('aria-hidden')).toBe('true');
    cleanup();
    render(<StatusCard {...GOOD} />);
    expect(crossing()).toBeNull();
  });

  it('draws the plot in place of the forecast row, left to right', () => {
    const { container } = render(
      <div dir="rtl">
        <StatusCard {...WARNING} />
      </div>
    );
    expect(container.querySelector('.cds-status-card__forecast')).toBeNull();
    expect(
      container
        .querySelector('.cds-status-card__plot')
        ?.closest('[dir]')
        ?.getAttribute('dir')
    ).toBe('ltr');
    cleanup();
    render(<StatusCard {...STATUS_CARD_FEEDS['Storage used'][5]} />);
    expect(document.querySelector('.cds-status-card__plot')).toBeNull();
    expect(document.querySelector('.cds-status-card__forecast')).toBeTruthy();
  });

  it('gives the plot its height on each size', () => {
    const height = (size: 'sm' | 'lg') =>
      (
        render(<StatusCard {...WARNING} size={size} />).container.querySelector(
          '.cds-status-card'
        ) as HTMLElement
      ).style.getPropertyValue('--cds-chart-plot-height');
    expect(height('sm')).toBe('160px');
    expect(height('lg')).toBe('236px');
  });
});

describe('the forecast plot: keys', () => {
  it.each(['ltr', 'rtl'] as const)(
    'has one tab stop and roves left to right when the page is %s',
    (dir) => {
      render(
        <div dir={dir}>
          <StatusCard {...WARNING} />
        </div>
      );
      expect(pips().map((p) => p.tabIndex)).toEqual([-1, -1, -1, 0]);
      act(() => pips()[3].focus());
      fireEvent.keyDown(pips()[3], { key: 'ArrowLeft' });
      expect(document.activeElement).toBe(pips()[2]);
      expect(pips().map((p) => p.tabIndex)).toEqual([-1, -1, 0, -1]);
      fireEvent.keyDown(pips()[2], { key: 'ArrowRight' });
      expect(document.activeElement).toBe(pips()[3]);
      fireEvent.keyDown(pips()[3], { key: 'ArrowRight' });
      expect(document.activeElement).toBe(pips()[3]);
      fireEvent.keyDown(pips()[3], { key: 'Home' });
      expect(document.activeElement).toBe(pips()[0]);
      fireEvent.keyDown(pips()[0], { key: 'End' });
      expect(document.activeElement).toBe(pips()[3]);
    }
  );
});

describe('the forecast plot: the surface', () => {
  it('opens a reading on a press, one at a time', async () => {
    render(<StatusCard {...WARNING} />);
    fireEvent.click(pips()[3]);
    await settle();
    expect(pips().map((p) => p.getAttribute('aria-expanded'))).toEqual([
      'false',
      'false',
      'false',
      'true',
    ]);
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-label')).toBe(
      'Projected warning: 78.4 per 1,000 requests at 11:20 AM'
    );
    expect(dialog.textContent).toContain('Reaches the limit at 12:00 PM');

    // A press on another pip moves the surface there.
    fireEvent.pointerDown(pips()[1]);
    fireEvent.click(pips()[1]);
    await settle();
    expect(pips().map((p) => p.getAttribute('aria-expanded'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ]);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(screen.getByRole('dialog').textContent).toContain('10:30 AM');
  });

  it("marks a reading's standing in its surface with the lane's status icon", async () => {
    render(<StatusCard {...WARNING} />);
    fireEvent.click(pips()[3]);
    await settle();
    const title = screen
      .getByRole('dialog')
      .querySelector('.cds-status-card__reading-title')!;
    // Beside text, the status icon; the pips are the plot's alone.
    expect(title.querySelector('.cds-status-indicator')).toBeTruthy();
    expect(title.querySelector('.fb-mark')?.getAttribute('data-mark')).toBe(
      'warning-alt'
    );
    expect(title.querySelector('.cds-status-card__pip')).toBeNull();
  });

  it('closes on the pip again, on Escape and on a press elsewhere', async () => {
    render(<StatusCard {...WARNING} />);
    const expanded = () => pips()[3].getAttribute('aria-expanded');
    fireEvent.click(pips()[3]);
    await settle();
    fireEvent.pointerDown(pips()[3]);
    fireEvent.click(pips()[3]);
    await settle();
    expect(expanded()).toBe('false');

    fireEvent.click(pips()[3]);
    await settle();
    expect(expanded()).toBe('true');
    fireEvent.keyDown(pips()[3], { key: 'Escape' });
    await settle();
    expect(expanded()).toBe('false');

    fireEvent.click(pips()[3]);
    await settle();
    fireEvent.pointerDown(document.body);
    fireEvent.click(document.body);
    await settle();
    expect(expanded()).toBe('false');
  });

  it('carries an open surface along with the arrow keys', async () => {
    render(<StatusCard {...WARNING} />);
    fireEvent.click(pips()[3]);
    await settle();
    fireEvent.keyDown(pips()[3], { key: 'ArrowLeft' });
    await settle();
    expect(pips().map((p) => p.getAttribute('aria-expanded'))).toEqual([
      'false',
      'false',
      'true',
      'false',
    ]);
  });
});

describe('the forecast plot: updates', () => {
  it('plays its entrance once: the line draws, each pip pops as it passes, the projection fades in', () => {
    const { rerender } = render(<StatusCard {...WARNING} />);
    const [draw] = playedOn('cds-status-card__plot-line');
    expect(String(draw.frames[0].clipPath)).toContain(' 100% ');
    expect(draw.options.easing).toBe('linear');
    const pops = playedOn('cds-status-card__plot-pip-mark').filter(
      (p) => 'transform' in p.frames[0]
    );
    expect(pops).toHaveLength(4);
    const delays = pops.map((p) => Number(p.options.delay));
    expect([...delays].sort((a, b) => a - b)).toEqual(delays);
    expect(delays[3]).toBeCloseTo(Number(draw.options.duration));
    const [fade] = playedOn('cds-status-card__plot-projection');
    expect(Number(fade.options.delay)).toBeGreaterThan(delays[3]);
    played.length = 0;
    rerender(<StatusCard {...WARNING} stamp="Last reading 11:21 AM" />);
    expect(
      played.filter((p) => p.el.closest('.cds-status-card__plot'))
    ).toEqual([]);
  });

  it('a new reading: the latest pip rides the line, and the pip it leaves stays', () => {
    const { container, rerender } = render(<StatusCard {...WARNING} />);
    const before = pips();
    played.length = 0;
    rerender(<StatusCard {...forecastPlot(16, [15])} />);
    const after = pips();
    expect(after).toHaveLength(5);
    // The earlier pips are the same elements; so is the latest, at its new place.
    expect(after.slice(0, 3)).toEqual(before.slice(0, 3));
    expect(after[4]).toBe(before[3]);
    expect(after[3].getAttribute('aria-label')).toBe(
      'Projected warning: 78.4 per 1,000 requests at 11:20 AM'
    );
    expect(after[4].getAttribute('aria-label')).toBe(
      'Projected warning: 79.8 per 1,000 requests at 11:30 AM'
    );
    const [extend] = playedOn('cds-status-card__plot-line');
    // From where the line ended, never from the start.
    expect(String(extend.frames[0].clipPath)).not.toContain(' 100% ');
    expect(Number(extend.options.duration)).toBeLessThanOrEqual(
      motionTokens.duration['moderate-02']
    );
    // One move on one clock: the pip goes from the old reading's place to the new one's.
    const ride = played.find((p) => p.el === after[4])!;
    expect(ride.options).toEqual(extend.options);
    expect(ride.frames[0].insetInlineStart).toBe(
      after[3].style.insetInlineStart
    );
    expect(ride.frames.at(-1)?.insetInlineStart).toBe(
      after[4].style.insetInlineStart
    );
    expect(ride.frames.at(-1)?.offset).toBe(1);
    // The pip left behind is simply there; the line draws over the old projection.
    expect(played.filter((p) => after[3].contains(p.el))).toEqual([]);
    const old = container.querySelectorAll(
      'svg.cds-status-card__plot-projection'
    );
    expect(old).toHaveLength(1);
    expect(played.some((p) => p.el === old[0])).toBe(true);
  });

  it('several readings at once: the pips the line passes pop in order, and a new standing waits for the landing', async () => {
    const { container, rerender } = render(<StatusCard {...GOOD} />);
    const plot = container.querySelector('.cds-status-card__plot')!;
    played.length = 0;
    rerender(<StatusCard {...forecastPlot(15, [9])} />);
    const pops = playedOn('cds-status-card__plot-pip-mark').filter(
      (p) => 'transform' in p.frames[0]
    );
    // 9:50 was kept already and 10:20 is where the latest was: 10:30 and 11:10 pop.
    expect(pops).toHaveLength(2);
    const [first, second] = pops.map((p) => Number(p.options.delay));
    expect(first).toBeGreaterThan(0);
    expect(second).toBeGreaterThan(first);
    const lands = Number(
      playedOn('cds-status-card__plot-line')[0].options.duration
    );
    expect(second).toBeLessThan(lands);
    // The standing, its shape and its color change as the line lands.
    expect(plot.getAttribute('data-status')).toBe('success');
    expect(
      pips().at(-1)?.querySelector('svg')?.getAttribute('data-shape')
    ).toBe('circle');
    await act(() => new Promise<void>((r) => setTimeout(r, lands + 30)));
    expect(plot.getAttribute('data-status')).toBe('warning');
    expect(
      pips().at(-1)?.querySelector('svg')?.getAttribute('data-shape')
    ).toBe('diamond');
    expect(
      container.querySelectorAll('svg.cds-status-card__plot-projection')
    ).toHaveLength(0);
  });

  it('a reading taken away: the line draws back a step faster and the pips it passes shrink and go', async () => {
    const { rerender } = render(<StatusCard {...forecastPlot(18, [])} />);
    played.length = 0;
    rerender(<StatusCard {...forecastPlot(15, [])} />);
    const forward = Number(
      playedOn('cds-status-card__plot-line')[0].options.duration
    );
    played.length = 0;
    rerender(<StatusCard {...forecastPlot(18, [])} />);
    await act(() => new Promise<void>((r) => setTimeout(r, 400)));
    expect(pips().map((p) => p.disabled)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
    played.length = 0;
    rerender(<StatusCard {...forecastPlot(12, [])} />);
    const back = playedOn('cds-status-card__plot-line')[0];
    expect(Number(back.options.duration)).toBeLessThan(forward * 2);
    const leaving = pips().filter((p) => p.disabled);
    // 11:10 and 11:40 are past the new end.
    expect(leaving).toHaveLength(2);
    for (const pip of leaving) {
      expect(pip.getAttribute('aria-hidden')).toBe('true');
      const unload = played.find((p) => pip.contains(p.el))!;
      expect(unload.frames.at(-1)).toEqual({
        transform: 'scale(0.5)',
        opacity: 0,
      });
      expect(Number(unload.options.duration)).toBe(
        motionTokens.duration['fast-01']
      );
    }
    await act(() => new Promise<void>((r) => setTimeout(r, 450)));
    expect(pips().filter((p) => p.disabled)).toHaveLength(0);
    expect(pips()).toHaveLength(3);
  });

  it('a new standing at the same reading pops its pip in its new shape', () => {
    const { rerender } = render(<StatusCard {...WARNING} />);
    played.length = 0;
    rerender(
      <StatusCard
        {...WARNING}
        forecast={{
          ...WARNING.forecast!,
          status: { kind: 'danger', label: 'Projected critical' },
        }}
      />
    );
    const latest = pips()[3];
    expect(latest.querySelector('svg')?.getAttribute('data-shape')).toBe(
      'square'
    );
    expect(played.some((p) => latest.contains(p.el))).toBe(true);
    expect(playedOn('cds-status-card__plot-line')).toEqual([]);
  });

  it('reduced: fades in place; none: at once', () => {
    for (const level of ['reduced', 'none'] as const) {
      const { rerender } = render(
        <MotionProvider level={level}>
          <StatusCard {...WARNING} />
        </MotionProvider>
      );
      const entrance = played.filter((p) =>
        p.el.closest('.cds-status-card__plot')
      );
      played.length = 0;
      rerender(
        <MotionProvider level={level}>
          <StatusCard {...forecastPlot(16, [15])} />
        </MotionProvider>
      );
      const update = played.filter((p) =>
        p.el.closest('.cds-status-card__plot')
      );
      if (level === 'none') {
        expect([...entrance, ...update]).toEqual([]);
      } else {
        expect(entrance).toHaveLength(1);
        for (const p of [...entrance, ...update]) {
          expect(Object.keys(p.frames[0])).toEqual(['opacity']);
        }
        expect(update.length).toBeGreaterThan(0);
      }
      played.length = 0;
      cleanup();
    }
  });
});
