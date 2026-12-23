/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

import React from 'react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react';
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { MotionProvider, motionTokens } from '@carbon-labs/v12-motion';
import { StatusCard, type StatusCardProps } from '../index';
import { freshnessText } from '../components/FreshnessPill';
import { motionLevelAt, travelMs } from '../components/motion';
import { readingsText } from '../components/ReceiptStrip';
import { meterText } from '../components/ThresholdMeter';
import { CRITICAL, PAUSED, STATUS_CARD_FEEDS } from '../__fixtures__';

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

const FEED = STATUS_CARD_FEEDS['Error rate'];
const GOOD = FEED[1];
const WARNING = FEED[2];
const STALE = FEED[3];
const FAILED = FEED[4];

/**
 * The calls that animated a class's element.
 *
 * @param className The element's class.
 * @returns The calls.
 */
const playedOn = (className: string) =>
  played.filter((p) => p.el.classList.contains(className));

/**
 * The polite live region's text, once the announcer's frame has run.
 *
 * @param container The render's container.
 * @returns The text.
 */
async function announced(container: HTMLElement): Promise<string> {
  await act(
    () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
  );
  return container.querySelector('[aria-live="polite"]')?.textContent ?? '';
}

describe('StatusCard: roles and names', () => {
  it('is a group named by its title', () => {
    render(<StatusCard {...GOOD} />);
    expect(screen.getByRole('group', { name: 'Error rate' })).toBeTruthy();
  });

  it('reads the metric and delta as one line', () => {
    render(<StatusCard {...GOOD} />);
    expect(screen.getByText('70.6 per 1,000 requests, up 1.9%')).toBeTruthy();
  });

  it('exposes the meter with its value, range and limits', () => {
    render(<StatusCard {...GOOD} />);
    const meter = screen.getByRole('meter', { name: 'Error rate' });
    expect(meter.getAttribute('aria-valuenow')).toBe('70.6');
    expect(meter.getAttribute('aria-valuemin')).toBe('0');
    expect(meter.getAttribute('aria-valuemax')).toBe('100');
    expect(meter.getAttribute('aria-valuetext')).toBe(
      '70.6; Target 60; Limit 85'
    );
  });

  it('takes a name of its own for the meter', () => {
    render(
      <StatusCard
        {...GOOD}
        meter={{ ...GOOD.meter!, label: 'Errors against the limit' }}
      />
    );
    expect(
      screen.getByRole('meter', { name: 'Errors against the limit' })
    ).toBeTruthy();
  });

  it('draws a value past a floor, and readings under it, in the warning color', () => {
    const { container } = render(
      <StatusCard
        {...GOOD}
        meter={{
          value: 85,
          threshold: { value: 90, label: 'Floor' },
          thresholdSide: 'below',
        }}
        readings={{
          values: [100, 95, 85, 90],
          threshold: 90,
          thresholdSide: 'below',
        }}
      />
    );
    const past = [
      ...container.querySelectorAll('.cds-status-card__strip-bar'),
    ].map((b) => b.hasAttribute('data-past'));
    expect(past).toEqual([false, false, true, false]);
    const bar = container.querySelector(
      '.cds-status-card__meter-bar:not(.cds-status-card__meter-bar--ghost)'
    )!;
    expect(bar.hasAttribute('data-past')).toBe(true);
    // Under a floor, the warning band is the track before it.
    const band = container.querySelector<HTMLElement>(
      '.cds-status-card__meter-band'
    )!;
    expect(band.style.insetInlineStart).toBe('0');
    expect(band.style.insetInlineEnd).toBe('calc(100% - 90%)');
  });

  it('draws the threshold on the strip, so color is not the only cue', () => {
    const { container } = render(
      <StatusCard {...GOOD} readings={{ values: [40, 100], threshold: 75 }} />
    );
    const lines = [
      ...container.querySelectorAll<HTMLElement>(
        '.cds-status-card__strip-threshold'
      ),
    ];
    expect(lines).toHaveLength(1);
    expect(lines[0].style.insetBlockEnd).toBe('75%');
  });

  it("keeps a limit's band after it, and a value at it in the ink", () => {
    const { container } = render(
      <StatusCard
        {...GOOD}
        meter={{ value: 85, threshold: { value: 85, label: 'Limit' } }}
      />
    );
    const band = container.querySelector<HTMLElement>(
      '.cds-status-card__meter-band'
    )!;
    expect(band.style.insetInlineStart).toBe('85%');
    expect(
      container.querySelector('.cds-status-card__meter-bar[data-past]')
    ).toBeNull();
  });

  it('keeps a meter past its limit in the ink unless a side is set', () => {
    const { container } = render(
      <StatusCard
        {...GOOD}
        meter={{ value: 95, threshold: { value: 90, label: 'Limit' } }}
      />
    );
    expect(
      container.querySelector('.cds-status-card__meter-bar[data-past]')
    ).toBeNull();
  });

  it('colors a meter past its limit once a side is set', () => {
    const { container } = render(
      <StatusCard
        {...GOOD}
        meter={{
          value: 95,
          threshold: { value: 90, label: 'Limit' },
          thresholdSide: 'above',
        }}
      />
    );
    expect(
      container.querySelector('.cds-status-card__meter-bar[data-past]')
    ).not.toBeNull();
  });

  it("marks a danger card so a past bar takes the card's danger color", () => {
    const { container } = render(
      <StatusCard
        {...GOOD}
        status={{ kind: 'danger', label: 'Critical' }}
        meter={{
          value: 95,
          threshold: { value: 90, label: 'Limit' },
          thresholdSide: 'above',
        }}
      />
    );
    const card = container.querySelector('.cds-status-card')!;
    expect(card.classList.contains('cds-status-card--danger')).toBe(true);
    const scss = readFileSync(
      resolve(__dirname, '../components/status-card.scss'),
      'utf8'
    );
    expect(scss).toMatch(
      /\.cds-status-card--danger\s*\{[^}]*\[data-past\][\s\S]*?background: var\(--cds-status-card-danger\)/
    );
  });

  it('summarizes the strip as text', () => {
    render(<StatusCard {...STALE} />);
    expect(
      screen.getByRole('img', { name: '13 readings, the last 73; 2 overdue' })
    ).toBeTruthy();
  });

  it('names the pill by its words and what a press does', () => {
    const onAction = vi.fn();
    render(
      <StatusCard {...STALE} freshness={{ ...STALE.freshness, onAction }} />
    );
    const pill = screen.getByRole('button', {
      name: 'Stale, 25 min. Pause updates',
    });
    fireEvent.click(pill);
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('draws the pill as text when it has no action', () => {
    const { container } = render(<StatusCard {...GOOD} />);
    const pill = container.querySelector('.cds-status-card__pill')!;
    expect(pill.tagName).toBe('SPAN');
    expect(pill.textContent).toBe('Live');
    expect(screen.queryByRole('button', { name: /Live/ })).toBeNull();
  });

  it('puts the pill at the header end, after the overflow menu', () => {
    const { container } = render(
      <StatusCard
        {...GOOD}
        overflowActions={[{ id: 'export', itemText: 'Export' }]}
      />
    );
    const end = container.querySelector('.cds-kit-card__header-actions')!;
    const pill = end.querySelector('.cds-status-card__pill')!;
    const menu = end.querySelector('.cds-kit-card__actions')!;
    expect(pill).toBeTruthy();
    expect(
      menu.compareDocumentPosition(pill) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // Not in the foot any more.
    expect(
      container.querySelector('.cds-chart-card__foot .cds-status-card__pill')
    ).toBeNull();
  });

  it('keeps every control a button or a link', () => {
    render(
      <StatusCard
        {...GOOD}
        freshness={{ ...GOOD.freshness, onAction: () => {} }}
        actions={[{ label: 'Open details' }]}
        overflowActions={[{ id: 'hide', itemText: 'Hide card' }]}
      />
    );
    const names = screen.getAllByRole('button').map((b) => b.textContent);
    expect(names).toContain('Open details');
    expect(screen.getByRole('button', { name: 'Options' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Live. Pause updates' })
    ).toBeTruthy();
  });
});

describe('StatusCard: status as text and shape', () => {
  it.each([
    [GOOD, 'Good', 'success'],
    [WARNING, 'Warning', 'warning'],
    [CRITICAL, 'Critical', 'error'],
  ] as const)(
    'shows %#: its label and its own mark',
    (fixture, label, mark) => {
      const { container } = render(<StatusCard {...fixture} />);
      const line = container.querySelector<HTMLElement>(
        '.cds-chart-card__status'
      )!;
      expect(within(line).getByText(label)).toBeTruthy();
      expect(line.querySelector('.fb-mark')?.getAttribute('data-mark')).toBe(
        mark
      );
      expect(within(line).getByText(fixture.stamp)).toBeTruthy();
    }
  );

  it('shows a stamp with no status as the stamp alone', () => {
    const { container } = render(
      <StatusCard title="Error rate" stamp="Last reading 10:50 AM" />
    );
    const line = container.querySelector('.cds-chart-card__status')!;
    expect(line.textContent).toBe('Last reading 10:50 AM');
    expect(line.querySelector('.fb-mark')).toBeNull();
  });

  it.each([
    [GOOD, 'Live', 'success'],
    [STALE, 'Stale · 25 min', 'warning-alt'],
    [FAILED, 'Failed', 'error'],
    [PAUSED, 'Paused', 'paused'],
  ] as const)(
    'shows freshness %#: its word and its own mark',
    (f, text, mark) => {
      const { container } = render(<StatusCard {...f} />);
      const pill = container.querySelector('.cds-status-card__pill')!;
      expect(pill.textContent).toBe(text);
      expect(pill.getAttribute('data-freshness')).toBe(f.freshness.state);
      expect(pill.querySelector('.fb-mark')?.getAttribute('data-mark')).toBe(
        mark
      );
    }
  );

  it('shows the forecast as a mark, a label and when', () => {
    const { container } = render(
      <StatusCard {...STATUS_CARD_FEEDS['Storage used'][5]} />
    );
    const row = container.querySelector('.cds-status-card__forecast')!;
    expect(row.textContent).toContain('Projected warning');
    expect(row.textContent).toContain('Reaches the limit at 12:20 PM');
    expect(row.querySelector('.fb-mark')?.getAttribute('data-mark')).toBe(
      'warning-alt'
    );
  });
});

describe('StatusCard: freshness announcements', () => {
  it('says nothing as it mounts', async () => {
    const { container } = render(<StatusCard {...GOOD} />);
    expect(await announced(container)).toBe('');
  });

  it('announces a new state politely, once', async () => {
    const { container, rerender } = render(<StatusCard {...GOOD} />);
    rerender(<StatusCard {...STALE} />);
    expect(await announced(container)).toBe('Stale, 25 min');
    expect(
      container.querySelector('[aria-live="assertive"]')?.textContent
    ).toBe('');
  });

  it('does not announce the age as it ticks', async () => {
    const { container, rerender } = render(<StatusCard {...STALE} />);
    rerender(
      <StatusCard
        {...STALE}
        freshness={{ ...STALE.freshness, age: '26 min' }}
        stamp="Last reading 11:01 AM"
      />
    );
    expect(await announced(container)).toBe('');
  });
});

describe('StatusCard: states', () => {
  it('loading: busy, a skeleton, no pill and no parts', () => {
    const { container } = render(<StatusCard {...GOOD} state="loading" />);
    const card = screen.getByRole('group', { name: 'Error rate' });
    expect(card.getAttribute('aria-busy')).toBe('true');
    expect(container.querySelector('.cds-status-card__pill')).toBeNull();
    expect(screen.queryByRole('meter')).toBeNull();
    expect(screen.queryByRole('img')).toBeNull();
  });

  it.each([
    ['empty', 'No data to show'],
    ['error', 'The data couldn’t be loaded'],
  ] as const)(
    '%s: a message where the parts go, and the pill',
    (state, text) => {
      const { container } = render(<StatusCard {...FAILED} state={state} />);
      expect(screen.getByText(text)).toBeTruthy();
      expect(screen.queryByRole('meter')).toBeNull();
      expect(
        container.querySelector('.cds-status-card__pill')?.textContent
      ).toBe('Failed');
    }
  );

  it('gives the parts their height, and a message at least its own', () => {
    const height = (props: Partial<StatusCardProps>) =>
      (
        render(<StatusCard {...GOOD} {...props} />).container.querySelector(
          '.cds-status-card'
        ) as HTMLElement
      ).style.getPropertyValue('--cds-chart-plot-height');
    expect(height({})).toBe('154px');
    expect(height({ meter: undefined })).toBe('76px');
    expect(height({ readings: undefined })).toBe('62px');
    expect(height({ readings: undefined, meter: undefined })).toBe('0px');
    expect(
      height({ readings: undefined, meter: undefined, state: 'empty' })
    ).toBe('76px');
  });

  it('passes the size to the card', () => {
    const { container } = render(<StatusCard {...GOOD} size="lg" />);
    expect(
      container.querySelector('.cds-status-card.cds-chart-card--lg')
    ).toBeTruthy();
  });
});

describe('StatusCard: right to left', () => {
  it('keeps the strip and the meter left to right, and lets the rest mirror', () => {
    const { container } = render(
      <div dir="rtl">
        <StatusCard
          {...STATUS_CARD_FEEDS['Storage used'][5]}
          readings={GOOD.readings}
        />
      </div>
    );
    const ltr = container.querySelector('.cds-chart-card__plot[dir="ltr"]')!;
    expect(ltr.contains(screen.getByRole('meter'))).toBe(true);
    expect(ltr.contains(screen.getByRole('img'))).toBe(true);
    for (const part of ['__pill', '__forecast']) {
      const el = container.querySelector(`.cds-status-card${part}`)!;
      expect(el.closest('[dir]')?.getAttribute('dir')).toBe('rtl');
    }
    expect(
      container
        .querySelector('.cds-chart-card__status')
        ?.closest('[dir]')
        ?.getAttribute('dir')
    ).toBe('rtl');
  });
});

describe('StatusCard: updates', () => {
  it('does not animate the meter as it mounts', () => {
    render(<StatusCard {...GOOD} />);
    expect(playedOn('cds-status-card__meter-bar')).toEqual([]);
  });

  it('moves the meter from where it is, on the clock of its travel', () => {
    const { container, rerender } = render(<StatusCard {...GOOD} />);
    const bar = container.querySelector<HTMLElement>(
      '.cds-status-card__meter-bar:not(.cds-status-card__meter-bar--ghost)'
    )!;
    expect(bar.style.inlineSize).toBe('70.6%');
    played.length = 0;
    rerender(<StatusCard {...FEED[5]} />);
    expect(screen.getByRole('meter').getAttribute('aria-valuenow')).toBe(
      '81.4'
    );
    expect(bar.style.inlineSize).toBe('81.4%');
    const [move] = playedOn('cds-status-card__meter-bar');
    // 70.6% and 81.4% of a 200px track.
    expect(move.frames).toEqual([
      { inlineSize: '141.2px' },
      { inlineSize: '162.8px' },
    ]);
    expect(move.options.duration).toBe(travelMs(21.6));
    expect(String(move.options.easing)).toMatch(/^cubic-bezier\(/);
  });

  it('reduced: fades the old bar out and the new one in, in place', () => {
    const { rerender } = render(
      <MotionProvider level="reduced">
        <StatusCard {...GOOD} />
      </MotionProvider>
    );
    played.length = 0;
    rerender(
      <MotionProvider level="reduced">
        <StatusCard {...FEED[5]} />
      </MotionProvider>
    );
    const moves = playedOn('cds-status-card__meter-bar');
    expect(moves.map((m) => m.frames)).toEqual([
      [{ opacity: 1 }, { opacity: 0 }],
      [{ opacity: 0 }, { opacity: 1 }],
    ]);
    for (const m of moves) {
      expect(m.options.duration).toBeLessThan(
        motionTokens.duration['moderate-01']
      );
      expect(m.options.duration).toBeGreaterThan(0);
    }
  });

  it('none: lands at once', () => {
    const { rerender } = render(
      <MotionProvider level="none">
        <StatusCard {...GOOD} />
      </MotionProvider>
    );
    expect(playedOn('cds-status-card__strip-bar')).toEqual([]);
    expect(playedOn('cds-status-card__strip-slots')).toEqual([]);
    played.length = 0;
    rerender(
      <MotionProvider level="none">
        <StatusCard {...FEED[5]} />
      </MotionProvider>
    );
    expect(playedOn('cds-status-card__meter-bar')).toEqual([]);
    expect(playedOn('cds-status-card__strip-bar')).toEqual([]);
  });

  it('plays the strip’s entrance once: each bar rises after the one before', () => {
    const { rerender } = render(<StatusCard {...GOOD} />);
    const rises = playedOn('cds-status-card__strip-bar');
    expect(rises).toHaveLength(12);
    expect(rises[0].frames[0]).toEqual({ blockSize: '0px' });
    const delays = rises.map((r) => Number(r.options.delay));
    expect(delays[0]).toBe(0);
    expect([...delays].sort((a, b) => a - b)).toEqual(delays);
    expect(new Set(delays).size).toBe(12);
    played.length = 0;
    rerender(<StatusCard {...GOOD} stamp="Last reading 10:51 AM" />);
    expect(playedOn('cds-status-card__strip-bar')).toEqual([]);
  });

  it('raises only the new readings, and sinks the ones taken away a step faster', () => {
    const { container, rerender } = render(<StatusCard {...GOOD} />);
    played.length = 0;
    rerender(<StatusCard {...FEED[5]} />);
    const rises = playedOn('cds-status-card__strip-bar');
    expect(rises).toHaveLength(6);
    expect(rises[0].frames[0]).toEqual({ blockSize: '0px' });
    expect(rises.every((r) => !r.options.delay)).toBe(true);
    const bars = container.querySelectorAll('.cds-status-card__strip-bar');
    expect(bars).toHaveLength(18);
    expect(rises[0].el).toBe(bars[12]);

    played.length = 0;
    rerender(<StatusCard {...GOOD} />);
    const sinks = playedOn('cds-status-card__strip-bar');
    expect(sinks).toHaveLength(6);
    expect(sinks[0].frames[1]).toEqual({ blockSize: '0px' });
    expect(Number(sinks[0].options.duration)).toBeLessThan(
      Number(rises[0].options.duration)
    );
  });

  it('outlines the overdue slots at the held value', () => {
    const { container, rerender } = render(<StatusCard {...WARNING} />);
    const due = () =>
      [
        ...container.querySelectorAll<HTMLElement>(
          '.cds-status-card__strip-due'
        ),
      ].filter((d) => d.hasAttribute('data-on'));
    expect(due()).toHaveLength(0);
    rerender(<StatusCard {...STALE} />);
    expect(due()).toHaveLength(2);
    expect(due()[0].style.blockSize).toBe('73%');
    rerender(<StatusCard {...FAILED} />);
    expect(due()).toHaveLength(4);
  });

  it('keeps the slots it was given, and makes room past them', () => {
    const slots = (values: number[], given?: number) =>
      render(
        <StatusCard title="Queue depth" readings={{ values, slots: given }} />
      ).container.querySelectorAll('.cds-status-card__strip-slot').length;
    expect(slots([1, 2, 3], 8)).toBe(8);
    expect(slots([1, 2, 3])).toBe(3);
    expect(slots([1, 2, 3, 4], 2)).toBe(4);
  });
});

describe('StatusCard: its words and clocks', () => {
  it('writes the meter, the strip and the freshness as text', () => {
    const format = { locale: 'en-US' };
    expect(meterText({ value: 1250, max: 2000 }, format)).toBe('1,250');
    expect(
      meterText({ value: 40, threshold: { value: 90, label: 'Limit' } }, format)
    ).toBe('40; Limit 90');
    expect(readingsText({ values: [] })).toBe('No readings');
    expect(readingsText({ values: [], overdue: 2 })).toBe(
      'No readings; 2 overdue'
    );
    expect(readingsText({ values: [4] }, format)).toBe('1 reading, the last 4');
    expect(readingsText({ values: [4, 9, 12], threshold: 8 }, format)).toBe(
      '3 readings, the last 12; 2 past the threshold'
    );
    expect(
      readingsText(
        { values: [4, 9, 12], threshold: 8, thresholdSide: 'below' },
        format
      )
    ).toBe('3 readings, the last 12; 1 past the threshold');
    expect(freshnessText({ state: 'paused' })).toBe('Paused');
    expect(freshnessText({ state: 'live', label: 'Streaming' })).toBe(
      'Streaming'
    );
  });

  it('reads the motion level where the part is', () => {
    const el = document.createElement('div');
    const none = document.createElement('div');
    none.setAttribute('data-motion-level', 'none');
    none.append(el);
    expect(motionLevelAt(el, false)).toBe('full');
    expect(motionLevelAt(el, true)).toBe('none');
    none.setAttribute('data-motion-level', 'reduced');
    expect(motionLevelAt(el, true)).toBe('reduced');
    expect(motionLevelAt(null, true)).toBe('reduced');
  });

  it('takes longer the farther a part travels, and less to leave', () => {
    expect(travelMs(8)).toBeLessThanOrEqual(travelMs(80));
    expect(travelMs(80)).toBeLessThan(travelMs(600));
    expect(travelMs(80, true)).toBeLessThan(travelMs(80));
    expect(travelMs(-80)).toBe(travelMs(80));
  });
});

describe('StatusCard: its width', () => {
  it('is the size’s by default, and the column’s with `width="fill"`', () => {
    render(<StatusCard {...GOOD} />);
    const el = () => screen.getByRole('group', { name: 'Error rate' });
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('380px');
    expect(el().hasAttribute('data-width')).toBe(false);
    cleanup();
    render(<StatusCard {...GOOD} width="fill" />);
    expect(el().style.getPropertyValue('--cds-chart-width')).toBe('100%');
    expect(el().style.getPropertyValue('--cds-chart-min-width')).toBe('380px');
    expect(el().getAttribute('data-width')).toBe('fill');
  });
});

describe('StatusCard: its outline', () => {
  it('is off by default, and the card’s with `outline`', () => {
    const el = () => screen.getByRole('group', { name: 'Error rate' });
    render(<StatusCard {...GOOD} />);
    expect(el().classList.contains('cds-kit-card--outline')).toBe(false);
    cleanup();
    render(<StatusCard {...GOOD} outline />);
    expect(el().classList.contains('cds-kit-card--outline')).toBe(true);
  });
});
