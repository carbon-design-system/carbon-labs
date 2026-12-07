/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A ring's state against the limit and its color: the palette's well under,
// the warning color from 80% of the limit, the error color at and past it,
// the warning's edge on a light card only, and contrast on both themes.

import { describe, expect, it } from 'vitest';
import {
  CHART_THEMES,
  contrastRatio,
  oklchToHex,
  paletteSeriesByMark,
  resolveChartSkin,
} from '@carbon-labs/react-charts';
import {
  NEAR_SHARE,
  WARNING_EDGE,
  ringEdge,
  ringInk,
  ringState,
} from '../components/ring-state';

describe('a ring’s state', () => {
  it('is under below the near threshold', () => {
    expect(ringState(0, 90)).toBe('under');
    expect(ringState(71.9, 90)).toBe('under');
  });

  it('is near at the near threshold and up to the limit', () => {
    expect(NEAR_SHARE).toBe(0.8);
    expect(ringState(72, 90)).toBe('near');
    expect(ringState(89.9, 90)).toBe('near');
  });

  it('keeps the threshold exact where the division is not: 2.4 of 3', () => {
    expect(2.4 / 3 >= NEAR_SHARE).toBe(false);
    expect(ringState(2.4, 3)).toBe('near');
    expect(ringState(2.39, 3)).toBe('under');
  });

  it('is over at the limit and past it', () => {
    expect(ringState(90, 90)).toBe('over');
    expect(ringState(99, 90)).toBe('over');
  });

  it('is under with no limit, or a limit that is not above 0', () => {
    expect(ringState(100, undefined)).toBe('under');
    expect(ringState(100, 0)).toBe('under');
    expect(ringState(100, -5)).toBe('under');
    expect(ringState(100, NaN)).toBe('under');
  });
});

describe('a ring’s color', () => {
  it('is the palette’s under the limit, warning near it, error at and past it', () => {
    for (const theme of CHART_THEMES) {
      const skin = resolveChartSkin(theme);
      expect(ringInk('#0f62fe', 'under', skin)).toBe('#0f62fe');
      expect(ringInk('#0f62fe', 'near', skin)).toBe(skin.warning);
      expect(ringInk('#0f62fe', 'over', skin)).toBe(skin.danger);
    }
  });

  it('is told from the other states by more than hue where it can be', () => {
    // Blue and error match in lightness, so a viewer who cannot tell their
    // hues apart gets the tick and the words; warning differs in lightness.
    for (const theme of CHART_THEMES) {
      const skin = resolveChartSkin(theme);
      const blue = paletteSeriesByMark(theme, 1).large[0];
      expect(contrastRatio(blue, skin.warning)).toBeGreaterThan(1.5);
    }
  });
});

describe('the warning edge', () => {
  it('is Carbon’s yellow-50', () => {
    expect(oklchToHex(WARNING_EDGE)).toBe('#b28600');
  });

  it('is drawn on a light card, on a ring near the limit only', () => {
    expect(ringEdge('near', 'light')).toEqual({
      stroke: '#b28600',
      lineWidth: 1.5,
    });
    expect(ringEdge('under', 'light')).toEqual({});
    expect(ringEdge('over', 'light')).toEqual({});
  });

  it('is not drawn on a dark card', () => {
    for (const state of ['under', 'near', 'over'] as const) {
      expect(ringEdge(state, 'dark')).toEqual({});
    }
  });
});

describe('contrast of the status colors on the card', () => {
  it('holds 3:1 for error on both themes, and for the warning on dark', () => {
    for (const theme of CHART_THEMES) {
      const skin = resolveChartSkin(theme);
      expect(contrastRatio(skin.danger, skin.layer)).toBeGreaterThanOrEqual(3);
    }
    const dark = resolveChartSkin('dark');
    expect(contrastRatio(dark.warning, dark.layer)).toBeGreaterThanOrEqual(3);
  });

  it('has the warning under 3:1 on a light card, and the edge restores it', () => {
    const light = resolveChartSkin('light');
    expect(contrastRatio(light.warning, light.layer)).toBeLessThan(3);
    expect(contrastRatio(WARNING_EDGE, light.layer)).toBeGreaterThanOrEqual(3);
  });
});
