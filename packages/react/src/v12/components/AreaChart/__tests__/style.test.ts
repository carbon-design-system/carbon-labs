/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The range strip's look where it meets the lane's: the window and the ends
// draw the lane's focus ring in the text color (never Carbon blue), an end is
// the Slider's thumb (a pill with a stroke, a 24px hit area, hover, press and
// the keyboard's ring) that eases on a motion token, the strip's lines are
// the card's, and the captions are label-01 in sentence case. Read from the
// compiled stylesheet.

import { describe, expect, it } from 'vitest';
import { compiled, rule } from '../../Charts/__tests__/scss';

const css = compiled('AreaChart/components/area-chart.scss');
const TEXT_PRIMARY = 'var\\(--cds-text-primary(, #[0-9a-f]+)?\\)';
const FORCED = '@media (forced-colors: active)';

describe('the range strip’s focus', () => {
  it('rings the window inside, in the text color', () => {
    const ring = rule(css, '.cds-area-chart__range-window:focus-visible');
    expect(ring.outline).toMatch(new RegExp(`^2px solid ${TEXT_PRIMARY}$`));
    expect(ring['outline-offset']).toBe('-2px');
    expect(ring['box-shadow']).toBeUndefined();
    expect(
      rule(css, '.cds-area-chart__range-window:focus-visible', FORCED)[
        'outline-color'
      ]
    ).toBe('Highlight');
  });

  it('rings an end outside its pill, in the text color, with the surface between', () => {
    const ring = rule(
      css,
      '.cds-area-chart__range-track:not([data-input=pointer]) .cds-area-chart__range-handle:focus-visible::before'
    );
    expect(ring.outline).toMatch(new RegExp(`^2px solid ${TEXT_PRIMARY}$`));
    expect(ring['outline-offset']).toBe('2px');
    expect(ring['box-shadow']).toBe('0 0 0 2px var(--_surface)');
    expect(
      rule(
        css,
        '.cds-area-chart__range-track:not([data-input=pointer]) .cds-area-chart__range-handle:focus-visible::before',
        FORCED
      )['outline-color']
    ).toBe('Highlight');
  });

  it('uses no Carbon focus color anywhere', () => {
    expect(JSON.stringify(css)).not.toContain('--cds-focus');
  });
});

const HANDLE = '.cds-area-chart__range-handle';
const TRACK = '.cds-area-chart__range-track';

describe('the range strip’s ends', () => {
  it('draw the Slider’s pill: a 3px stroke in the knob color round the surface, 9 by 16px', () => {
    const pill = rule(css, `${HANDLE}::before`);
    expect(pill.border).toBe('var(--_ring) solid var(--_knob)');
    expect(pill['background-color']).toBe('var(--_surface)');
    expect(pill['inline-size']).toBe(
      'calc(9px - 2 * var(--cds-area-range-press))'
    );
    expect(pill['block-size']).toBe(
      'calc(16px - 2 * var(--cds-area-range-press))'
    );
    const strip = rule(css, TRACK);
    expect(strip['--_ring']).toBe('3px');
    expect(strip['--_knob']).toContain('--cds-layer-selected-inverse');
  });

  it('hold a hit area of 24px across and the strip’s height, bigger than the pill', () => {
    const hit = rule(css, HANDLE);
    expect(hit['inline-size']).toBe('24px');
    expect(hit['block-size']).toBe('100%');
    expect(hit.cursor).toBe('ew-resize');
  });

  it('grow 1px a side on hover, return to rest under a pointer, go 1px in under a key or a touch', () => {
    const both = (state: string, value: string) =>
      `${TRACK}[data-${state}-start=${value}] ${HANDLE}[data-edge=start]::before, ${TRACK}[data-${state}-end=${value}] ${HANDLE}[data-edge=end]::before`;
    const grow = rule(
      css,
      `${TRACK}[data-hover=start] ${HANDLE}[data-edge=start]::before, ${TRACK}[data-hover=end] ${HANDLE}[data-edge=end]::before`,
      '@media (hover: hover)'
    );
    expect(grow['--cds-area-range-press']).toBe('var(--_grow)');
    expect(rule(css, TRACK)['--_grow']).toBe('-1px');
    expect(rule(css, TRACK)['--_pressed']).toBe('0px');
    expect(rule(css, both('press', 'pointer'))['--cds-area-range-press']).toBe(
      'var(--_pressed)'
    );
    expect(rule(css, both('press', 'inset'))['--cds-area-range-press']).toBe(
      '1px'
    );
  });

  it('ease their size on a motion token, at once off the full level', () => {
    const pill = rule(css, `${HANDLE}::before`);
    expect(pill.transition).toBe(
      '--cds-area-range-press var(--cds-motion-duration-fast-01) var(--cds-motion-easing-standard-productive)'
    );
    expect(pill.transition).not.toMatch(/\d(ms|s)\b/);
    expect(
      rule(css, `${TRACK}:not([data-level=full]) ${HANDLE}::before`)[
        'transition-duration'
      ]
    ).toBe('var(--cds-motion-duration-floor)');
  });

  it('keep a stroke and a center in system colors in forced colors', () => {
    const forced = rule(css, `${HANDLE}::before`, FORCED);
    expect(forced['border-color']).toBe('CanvasText');
    expect(forced['background-color']).toBe('Canvas');
    expect(forced['forced-color-adjust']).toBe('none');
  });
});

describe('the range strip’s lines', () => {
  it('draws the strip’s base line as the card’s divider hairline', () => {
    const track = rule(css, '.cds-area-chart__range-track');
    expect(track['border-block-end']).toBe(
      '1px solid var(--cds-surface-divider)'
    );
  });

  it('frames the window in the strong border, which holds 3:1 where the line step would not', () => {
    const frame = rule(css, '.cds-area-chart__range-window');
    expect(frame.border).toMatch(/^1px solid /);
    expect(frame.border).not.toContain('--cds-step-line');
  });
});

describe('the captions', () => {
  it('are label-01: sans, 400, sentence case', () => {
    const label = rule(css, '.cds-area-chart__label');
    expect(label['font-family']).toContain('IBM Plex Sans');
    expect(label['font-weight']).toBe('400');
    expect(label['font-size']).toBe('var(--cds-chart-caption)');
    expect(label['text-transform']).toBeUndefined();
  });
});
