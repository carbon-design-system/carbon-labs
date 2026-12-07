/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The measured dots' shades: steps from the data, each a palette neutral that
// holds contrast on both themes' page and card.

import {
  CHART_THEMES,
  LARGE_MARK_MIN,
  contrastRatio,
  paletteColor,
  paletteSurfaces,
} from '@carbon-labs/react-charts';
import { describe, expect, it } from 'vitest';
import { SHADE_LADDER, shadeOf, stepBand } from '../components/shade';

describe('the shade ladder', () => {
  it.each(CHART_THEMES)(
    'holds the large-mark contrast on the %s page and card at every step',
    (theme) => {
      const { page, card } = paletteSurfaces(theme);
      for (const name of SHADE_LADDER[theme]) {
        expect(contrastRatio(paletteColor(name), page)).toBeGreaterThanOrEqual(
          LARGE_MARK_MIN
        );
        expect(contrastRatio(paletteColor(name), card)).toBeGreaterThanOrEqual(
          LARGE_MARK_MIN
        );
      }
    }
  );

  it.each(CHART_THEMES)(
    'runs from the lightest to the strongest on %s',
    (theme) => {
      const { card } = paletteSurfaces(theme);
      const ratios = SHADE_LADDER[theme].map((n) =>
        contrastRatio(paletteColor(n), card)
      );
      expect(ratios).toEqual([...ratios].sort((a, b) => a - b));
      expect(new Set(ratios).size).toBe(ratios.length);
    }
  );
});

describe('shadeOf', () => {
  it('takes two steps for each doubling, three at least and five at most', () => {
    expect(shadeOf([4, 5]).steps).toBe(3);
    expect(shadeOf([4, 10]).steps).toBe(4);
    expect(shadeOf([1, 2, 4, 8]).steps).toBe(5);
    expect(shadeOf([1, 1000]).steps).toBe(5);
  });

  it('puts a value on the step its edges say', () => {
    const shade = shadeOf([1, 2, 4, 8]);
    expect(shade.stepOf(1)).toBe(0);
    expect(shade.stepOf(8)).toBe(shade.steps - 1);
    const steps = [1, 2, 4, 8].map((v) => shade.stepOf(v));
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });

  it('keeps one step for flat data, and no edges', () => {
    const shade = shadeOf([5, 5, 5]);
    expect(shade.steps).toBe(1);
    expect(shade.edges).toEqual([]);
    expect(shade.stepOf(5)).toBe(0);
    expect(stepBand(shade, 0, String)).toBe('');
  });

  it('survives no values', () => {
    expect(shadeOf([]).steps).toBe(1);
  });

  it('colors the strongest step with the theme’s strongest neutral', () => {
    const shade = shadeOf([1, 2, 4, 8]);
    expect(shade.color(shade.steps - 1, 'light')).toBe(
      paletteColor(SHADE_LADDER.light.at(-1)!)
    );
    expect(shade.color(0, 'dark')).toBe(paletteColor(SHADE_LADDER.dark[0]));
  });

  it('reads a step as a range in words', () => {
    const shade = shadeOf([1, 2, 4, 8]);
    const write = (v: number) => String(v);
    expect(stepBand(shade, 0, write)).toMatch(/^under /);
    expect(stepBand(shade, 1, write)).toMatch(/^[\d.]+ to [\d.]+$/);
    expect(stepBand(shade, shade.steps - 1, write)).toMatch(/ or more$/);
  });
});
