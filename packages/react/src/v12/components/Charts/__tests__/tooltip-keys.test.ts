/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The gray keys on the tooltip's surface, which is in the theme opposite the
// card's: each one reads the tooltip theme's gray of the same step
// (_keys.scss), seen on that surface, told from the others, and in the marks'
// order. Hues and status colors, and a v11 theme, keep the card's.

import { describe, expect, it } from 'vitest';
import {
  CHART_TOKEN_VALUES,
  resolveChartSkin,
  type ChartTheme,
} from '../components/color';
import { contrastRatio, oklchToHex } from '../components/color-space';
import {
  chartKeyColor,
  neutralSteps,
  PALETTE_NEUTRALS,
  paletteColor,
  paletteOther,
  paletteSeriesByMark,
} from '../components/palette';
import { compiled } from './scss';
import { KEY_QUERY, tipKey } from './tip-keys';

describe.each([
  ['light', 'dark'],
  ['dark', 'light'],
] as [ChartTheme, ChartTheme][])(
  'the tooltip keys of a %s card',
  (card, tip) => {
    const skin = resolveChartSkin(card);
    const key = (color: string) =>
      tipKey(chartKeyColor(card, skin, color), tip);
    const surface = oklchToHex(CHART_TOKEN_VALUES[tip].surface);
    const ratio = (color: string) => contrastRatio(color, surface);

    it('take the opposite theme’s steps, seen and told apart', () => {
      const steps = neutralSteps(card).map(key);
      expect(steps).toEqual(neutralSteps(tip));
      steps.forEach((c) => expect(ratio(c)).toBeGreaterThanOrEqual(3));
      // The strongest mark keeps the strongest key, each 2:1 from the next.
      expect(contrastRatio(steps[0], steps[1])).toBeGreaterThanOrEqual(2);
      expect(contrastRatio(steps[1], steps[2])).toBeGreaterThanOrEqual(2);
      expect(ratio(steps[0])).toBeGreaterThan(ratio(steps[1]));
      expect(ratio(steps[1])).toBeGreaterThan(ratio(steps[2]));
    });

    it('take the opposite theme’s small marks’ grays, Other and quiet ink', () => {
      const small = (theme: ChartTheme) =>
        PALETTE_NEUTRALS[theme].small.map(paletteColor);
      expect(small(card).map(key)).toEqual(small(tip));
      expect(key(paletteOther(card))).toBe(paletteOther(tip));
      expect(key(skin.inkSoft)).toBe(resolveChartSkin(tip).inkSoft);
      for (const c of [paletteOther(card), skin.inkSoft]) {
        expect(ratio(key(c))).toBeGreaterThanOrEqual(3);
      }
    });

    // Forced colors keeps an SVG's fill while the tooltip's surface turns
    // into the system's, so there a key has to fall back to the card's color.
    it('set nothing in forced colors, leaving each key the card’s', () => {
      const sheet = compiled('Charts/components/plot/hover.scss');
      const colors = [
        ...neutralSteps(card),
        ...PALETTE_NEUTRALS[card].small.map(paletteColor),
        skin.inkSoft,
      ];
      for (const color of colors) {
        const [, name, fallback] = /^var\((--[\w-]+), (#[0-9a-f]{6})\)$/i.exec(
          chartKeyColor(card, skin, color)
        )!;
        expect(fallback).toBe(color);
        const queries = sheet.filter((b) => name in b.decl).map((b) => b.query);
        expect(queries, name).not.toHaveLength(0);
        expect(new Set(queries), name).toEqual(new Set([KEY_QUERY]));
      }
    });

    it('leave hues and status colors as the card has them', () => {
      const { large, small } = paletteSeriesByMark(card, 10);
      for (const c of [
        ...large,
        ...small,
        skin.success,
        skin.danger,
        skin.warning,
        skin.accent,
      ]) {
        expect(chartKeyColor(card, skin, c)).toBe(c);
      }
    });

    it('leave a v11 theme’s keys as they were', () => {
      const classic = resolveChartSkin(card, undefined, true);
      for (const c of [...neutralSteps(card), classic.inkSoft]) {
        expect(chartKeyColor(card, classic, c)).toBe(c);
      }
    });
  }
);
