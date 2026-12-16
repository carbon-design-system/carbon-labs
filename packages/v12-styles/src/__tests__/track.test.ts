/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The content switcher's track on the page (`--cds-surface-track`, else the
// quiet surface `--cds-surface`; styles/_surface.scss) against the page
// (`--cds-background`), in each theme whose page v12 sets.
//
// The track has no hairline to show its extent, so on a dark page it is the
// quiet track band's (toggle-off.test.ts): 1.2:1 to 1.7:1 off the page, where
// the quiet surface alone is 1.17–1.18:1 and hard to see. It stays a step
// under the tonal selector (`$layer-selected`), 1.3:1 or more apart, so the
// selection still shows on it. The light pages keep Carbon's layer step
// (1.10–1.14:1): a track past it would cross the tonal selector, which is
// lighter than the track's band there; on them the selector stays 1.1:1 or
// more off the track.
//
// These are the fixed values, the track a browser without relative color
// paints. With it, the track is the quiet step off the ground it sits on
// (styles/_ground.scss; grounds.test.ts).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');
const surface = path.join(packages, 'v12-styles/src/styles/_surface.scss');

const css = compileString(fs.readFileSync(surface, 'utf8'), {
  loadPaths: [nodeModules],
  url: pathToFileURL(surface),
}).css.replace(/\/\*[\s\S]*?\*\//g, '');

/** The rules of the flat stylesheet: each selector list and its custom properties. */
const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1].split(',').map((s) => s.trim()),
  decls: Object.fromEntries(
    [...m[2].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((d) => [
      d[1],
      d[2].trim(),
    ])
  ),
}));

/**
 * A theme's last value for a property, on a selector that names the theme (`:root` is white's).
 * The zero-specificity resets (`:where(…)`) are not a theme's value.
 */
function value(theme: string, prop: string): string | undefined {
  const own = (s: string) =>
    s.replace(/['"]/g, '').includes(`[data-carbon-theme=${theme}]`) ||
    s === `.cds--${theme}` ||
    s === `.cds--${theme}[class]` ||
    (theme === 'white' && s === ':root');
  let found: string | undefined;
  for (const r of rules) {
    if (r.selectors.some((s) => s.includes(':where('))) {
      continue;
    }
    if (r.selectors.some(own) && r.decls[prop]) {
      found = r.decls[prop];
    }
  }
  return found;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
};
const linear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
const contrast = (x: Rgb, y: Rgb) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

/** The track on the page: the page's own track, else the quiet surface. */
const track = (theme: string) =>
  rgb(
    value(theme, '--cds-surface-track') ??
      (value(theme, '--cds-surface') as string)
  );
const page = (theme: string) => rgb(value(theme, '--cds-background') as string);

/** The tonal selector, `$layer-selected` (Carbon's; the v12 themes take their base theme's). */
const SELECTED: Record<string, string> = {
  white: '#e0e0e0',
  'v12-light': '#e0e0e0',
  g100: '#393939',
  'v12-dark': '#393939',
};

describe('the content switcher track on the page', () => {
  for (const theme of ['g100', 'v12-dark']) {
    it(`reads on the ${theme} page, a step under the tonal selector`, () => {
      const ratio = contrast(track(theme), page(theme));
      expect(ratio, `${theme}: the track shows`).toBeGreaterThanOrEqual(1.2);
      expect(ratio, `${theme}: a quiet fill`).toBeLessThanOrEqual(1.7);
      expect(
        contrast(rgb(SELECTED[theme]), track(theme)),
        `${theme}: the tonal selector on the track`
      ).toBeGreaterThanOrEqual(1.3);
    });
  }

  for (const theme of ['white', 'v12-light']) {
    it(`keeps the tonal selector off the track on the ${theme} page`, () => {
      expect(
        contrast(track(theme), page(theme)),
        `${theme}: the track shows`
      ).toBeGreaterThan(1.05);
      expect(
        contrast(rgb(SELECTED[theme]), track(theme)),
        `${theme}: the tonal selector on the track`
      ).toBeGreaterThanOrEqual(1.1);
    });
  }
});
