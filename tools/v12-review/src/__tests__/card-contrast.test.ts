/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The All components page's cards: the secondary text (the summary, an outline
// tag) reads at least 4.5:1 on the card at rest, on its hover glow and on its
// press, in v12 light and v12 dark. The lifts are read from review.scss; the
// theme's text colors and the card's painted fills (what the rollover draws at
// the pointer, read from Chromium pixels) are pinned here.

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Rgb = [number, number, number];

const hex = (h: string): Rgb => [
  parseInt(h.slice(1, 3), 16),
  parseInt(h.slice(3, 5), 16),
  parseInt(h.slice(5, 7), 16),
];

const lin = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const luminance = ([r, g, b]: Rgb) =>
  0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

/** `color-mix(in srgb, from, to N%)`, as the browser rounds it to 8 bits. */
const mix = (from: Rgb, to: Rgb, percent: number): Rgb =>
  from.map((v, i) => Math.round(v + ((to[i] - v) * percent) / 100)) as Rgb;

const scss = readFileSync(
  join(dirname(fileURLToPath(import.meta.url)), '../review.scss'),
  'utf8'
);

/** The lift the list publishes: the default (light), or the one in the dark container. */
function liftOf(theme: 'light' | 'dark'): number {
  const dark = scss.match(
    /@container style\(--cds-step-dir: 1\) \{[^}]*--v12r-card-secondary-lift:\s*(\d+)%/
  );
  const base = scss.match(/--v12r-card-secondary-lift:\s*(\d+)%;/);
  const found = theme === 'dark' ? dark : base;
  if (!found) {
    throw new Error(`review.scss has no ${theme} secondary lift`);
  }
  return Number(found[1]);
}

const THEMES = {
  light: {
    secondary: hex('#5c5e60'),
    primary: hex('#1e1f21'),
    fills: {
      rest: hex('#e3e4e6'),
      'hover peak': hex('#d5d6d9'),
      'hover mid': hex('#d8d9dc'),
      press: hex('#c7c8cb'),
    },
  },
  dark: {
    secondary: hex('#a3a5a7'),
    primary: hex('#eaebee'),
    fills: {
      rest: hex('#2b2c2f'),
      'hover peak': hex('#393b3d'),
      'hover mid': hex('#37383a'),
      press: hex('#47484a'),
    },
  },
} as const;

describe('card secondary text', () => {
  for (const theme of ['light', 'dark'] as const) {
    const { secondary, primary, fills } = THEMES[theme];
    const text = mix(secondary, primary, liftOf(theme));

    for (const [state, fill] of Object.entries(fills)) {
      it(`reads 4.5:1 on a ${theme} card's ${state}`, () => {
        expect(ratio(text, fill)).toBeGreaterThanOrEqual(4.5);
      });
    }
  }

  it("needs the lift: the theme's own secondary text fails on the press", () => {
    expect(
      ratio(THEMES.light.secondary, THEMES.light.fills.press)
    ).toBeLessThan(4.5);
    expect(ratio(THEMES.dark.secondary, THEMES.dark.fills.press)).toBeLessThan(
      4.5
    );
  });
});
