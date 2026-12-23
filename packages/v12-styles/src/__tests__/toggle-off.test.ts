/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// An off toggle's track (`--cds-toggle-off`, styles/_surface.scss) takes a step
// per ground: the page and layers 01, 02 and 03 in each theme, and the quiet
// surface's for a kit surface (and for the page's, as panels, tables and forms
// paint the surface on the page). A layer zone takes its layer's step; a kit
// surface the quiet surface's.
//
// On every theme the track is a quiet fill and the knob carries the contrast:
// the track is 1.2:1 to 1.7:1 against its ground. The bound is v12's
// quiet fills: the top is the secondary Button's fill, the quiet fill with no
// hairline, 1.44–1.66:1 off what it sits on; the floor is a step more than the
// quiet surface (1.17–1.18:1 off the page), as the track has no hairline to
// show its extent. The off knob (`--cds-toggle-off-knob`: `$icon-primary` on a
// light theme, `$icon-on-color` on a dark one) is 3:1 or more against the
// track and 5:1 or more against the ground, and the tonal toggle's knob
// (`$icon-primary`) 3:1 or more on its off and on tracks. On stays clearly
// apart from off: the inverse's on track (`$background-inverse`) 3:1 or more
// from the off track, the tonal's (`$layer-selected`, a step of the text off
// it) 1.3:1 or more.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');
const surface = path.join(packages, 'v12-styles/src/styles/_surface.scss');
// The v12 themes' source, as the Storybook previews them.
const v12Themes = path.join(
  packages,
  'react/.storybook/v12-themes/themes.json'
);

const css = compileString(fs.readFileSync(surface, 'utf8'), {
  loadPaths: [nodeModules],
  url: pathToFileURL(surface),
}).css;

/** The rules of a flat stylesheet, its comments out: each selector list and its declarations. */
const rules = [
  ...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g),
].map((m) => ({
  selectors: m[1].split(',').map((s) => s.trim()),
  decls: Object.fromEntries(
    [...m[2].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((d) => [
      d[1],
      d[2].trim(),
    ])
  ),
}));

type Rgb = [number, number, number];

/** The CSS names the compiler writes for a mix it can name (gray 20–30). */
const NAMED: Record<string, string> = { lightgray: '#d3d3d3' };

/** A color as the stylesheet writes it: hex, a name, or `rgb()` in percentages (a mix of two palette grays). */
const hexRgb = (input: string): Rgb => {
  const color = NAMED[input] ?? input;
  const pct = color.match(/^rgb\(([\d.]+)%,\s*([\d.]+)%,\s*([\d.]+)%\)$/);
  if (pct) {
    return pct.slice(1).map((v) => Math.round((Number(v) / 100) * 255)) as Rgb;
  }
  const h = color.replace('#', '');
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
};
const toLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) =>
  255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
/** OKLCH to sRGB, clamped to the gamut as the browser paints it. */
const oklchRgb = (l: number, c: number, h: number): Rgb => {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((v) => Math.round(Math.min(255, Math.max(0, fromLinear(v))))) as Rgb;
};
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
const contrast = (x: Rgb, y: Rgb) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

/** A v12 theme's color, from its source (the OKLCH it paints): `layer.01`, `icon.primary`. */
function v12Color(theme: 'light' | 'dark', group: string, n: string): Rgb {
  const json = JSON.parse(fs.readFileSync(v12Themes, 'utf8'));
  const [l, c, h] = json.themes[theme][group][n].$value.components;
  return oklchRgb(l, c, h);
}
const v12Layer = (theme: 'light' | 'dark', n: string) =>
  v12Color(theme, 'layer', n);

/**
 * A theme's value for a custom property in this stylesheet: the last
 * declaration on a selector that names the theme (`:root` is white's), else
 * Carbon's.
 */
function value(theme: string, prop: string, carbon?: string): string {
  const own = (s: string) =>
    s.includes(`[data-carbon-theme='${theme}']`) ||
    s === `.cds--${theme}` ||
    s === `.cds--${theme}[class]` ||
    (theme === 'white' && (s === ':root' || s === 'html:root'));
  let found = carbon;
  for (const r of rules) {
    if (r.selectors.some(own) && r.decls[prop]) {
      found = r.decls[prop];
    }
  }
  if (!found) {
    throw new Error(`${theme} has no ${prop}`);
  }
  return found;
}

/** Carbon's v11 themes (@carbon/themes): the page, the layers, the off toggle's track, its knobs, the selected layers and the text. */
const CARBON: Record<string, Record<string, string>> = {
  white: {
    background: '#ffffff',
    layer01: '#f4f4f4',
    layer02: '#ffffff',
    layer03: '#f4f4f4',
    toggleOff: '#8d8d8d',
    iconOnColor: '#ffffff',
    iconPrimary: '#161616',
    layerSelected01: '#e0e0e0',
    layerSelected02: '#e0e0e0',
    layerSelected03: '#e0e0e0',
    textPrimary: '#161616',
  },
  g10: {
    background: '#f4f4f4',
    layer01: '#ffffff',
    layer02: '#f4f4f4',
    layer03: '#ffffff',
    toggleOff: '#8d8d8d',
    iconOnColor: '#ffffff',
    iconPrimary: '#161616',
    layerSelected01: '#e0e0e0',
    layerSelected02: '#e0e0e0',
    layerSelected03: '#e0e0e0',
    textPrimary: '#161616',
  },
  g90: {
    background: '#262626',
    layer01: '#393939',
    layer02: '#525252',
    layer03: '#6f6f6f',
    toggleOff: '#8d8d8d',
    iconOnColor: '#ffffff',
    iconPrimary: '#f4f4f4',
    layerSelected01: '#525252',
    layerSelected02: '#6f6f6f',
    layerSelected03: '#525252',
    textPrimary: '#f4f4f4',
  },
  g100: {
    background: '#161616',
    layer01: '#262626',
    layer02: '#393939',
    layer03: '#525252',
    toggleOff: '#6f6f6f',
    iconOnColor: '#ffffff',
    iconPrimary: '#f4f4f4',
    layerSelected01: '#393939',
    layerSelected02: '#525252',
    layerSelected03: '#6f6f6f',
    textPrimary: '#f4f4f4',
  },
};
const carbonTheme = (t: string) => CARBON[t];

/** Each theme's grounds: the page, its layers, and the quiet surface where v12 sets one. */
const GROUNDS: Record<string, Record<string, Rgb>> = {
  'v12-light': {
    page: hexRgb(value('v12-light', '--cds-background')),
    'layer-01': v12Layer('light', '01'),
    'layer-02': v12Layer('light', '02'),
    'layer-03': v12Layer('light', '03'),
    surface: hexRgb(value('v12-light', '--cds-surface')),
  },
  'v12-dark': {
    page: hexRgb(value('v12-dark', '--cds-background')),
    'layer-01': v12Layer('dark', '01'),
    'layer-02': v12Layer('dark', '02'),
    'layer-03': v12Layer('dark', '03'),
    surface: hexRgb(value('v12-dark', '--cds-surface')),
    'surface-raised': hexRgb(value('v12-dark', '--cds-surface-raised')),
  },
  ...Object.fromEntries(
    ['white', 'g10', 'g90', 'g100'].map((t) => {
      const c = carbonTheme(t);
      const page =
        t === 'white' || t === 'g100'
          ? value(t, '--cds-background')
          : c.background;
      const grounds: Record<string, Rgb> = {
        page: hexRgb(page),
        'layer-01': hexRgb(c.layer01),
        'layer-02': hexRgb(c.layer02),
        'layer-03': hexRgb(c.layer03),
      };
      if (t === 'white' || t === 'g100') {
        grounds.surface = hexRgb(value(t, '--cds-surface'));
      }
      // The dark themes' modal paints the raised fill.
      if (t === 'g100') {
        grounds['surface-raised'] = hexRgb(value(t, '--cds-surface-raised'));
      }
      return [t, grounds];
    })
  ),
};

/** The step a theme names for a ground: the page's, a layer's, or the quiet surface's (layer-01's). */
function step(theme: string, ground: string): string {
  const prop =
    ground === 'page'
      ? '--cds-toggle-off-page'
      : ground.startsWith('layer-')
        ? `--cds-toggle-off-${ground.slice(6)}`
        : '--cds-toggle-off-01';
  return value(theme, prop);
}

/** The dark themes, whose off knob is white (`$icon-on-color`); the light ones' is `$icon-primary`. */
const DARK = new Set(['v12-dark', 'g90', 'g100']);
/** A track's band against its ground (see the top of this file). */
const QUIET = { min: 1.2, max: 1.7 };

/** A theme's knobs: the off knob (`--cds-toggle-off-knob`) and the tonal toggle's (`$icon-primary`). */
function knobs(theme: string): { off: Rgb; tonal: Rgb } {
  const white = hexRgb(CARBON.white.iconOnColor);
  const tonal = theme.startsWith('v12')
    ? v12Color(theme === 'v12-dark' ? 'dark' : 'light', 'icon', 'primary')
    : hexRgb(carbonTheme(theme).iconPrimary);
  return { off: DARK.has(theme) ? white : tonal, tonal };
}

/** `color-mix(in srgb, a, b share)`. */
const mix = (a: Rgb, b: Rgb, share: number): Rgb =>
  a.map((v, i) => Math.round(v * (1 - share) + b[i] * share)) as Rgb;

/**
 * The tonal toggle's on track on a ground (toggle.scss): `$layer-selected` (the
 * page's and a surface's is layer-01's), `--cds-toggle-tonal-on-share` of
 * `$text-primary` off it. The v12 themes take their base theme's selected
 * layers (white's and g100's) and their own text.
 */
function tonalOn(theme: string, ground: string): Rgb {
  const base =
    theme === 'v12-dark' ? 'g100' : theme === 'v12-light' ? 'white' : theme;
  const c = carbonTheme(base);
  const n = ground.startsWith('layer-') ? ground.slice(6) : '01';
  const text = theme.startsWith('v12')
    ? v12Color(theme === 'v12-dark' ? 'dark' : 'light', 'text', 'primary')
    : hexRgb(c.textPrimary);
  const share =
    parseFloat(value(theme, '--cds-toggle-tonal-on-share', '0%')) / 100;
  return mix(hexRgb(c[`layerSelected${n}`]), text, share);
}

/** The inverse toggle's on track: `$background-inverse`, gray 10 on the dark themes, gray 80 on the light. */
const inverseOn = (theme: string): Rgb =>
  hexRgb(DARK.has(theme) ? '#f4f4f4' : '#393939');

describe('the off toggle track, a step per ground', () => {
  for (const [theme, grounds] of Object.entries(GROUNDS)) {
    const { off, tonal } = knobs(theme);
    /** The track's rule for a pair: a quiet fill, the off knob 3:1 or more on it and 5:1 on the ground. */
    const holds = (track: Rgb, ground: Rgb, what: string) => {
      const ratio = contrast(track, ground);
      expect(ratio, `${what}: a quiet fill`).toBeLessThanOrEqual(QUIET.max);
      expect(ratio, `${what}: the track still shows`).toBeGreaterThanOrEqual(
        QUIET.min
      );
      expect(
        contrast(off, ground),
        `${what}: knob on the ground`
      ).toBeGreaterThanOrEqual(5);
      expect(
        contrast(off, track),
        `${what}: knob on the track`
      ).toBeGreaterThanOrEqual(3);
      expect(
        contrast(tonal, track),
        `${what}: tonal knob on the track`
      ).toBeGreaterThanOrEqual(3);
    };

    it(`is a quiet fill on every ground in ${theme}, the knob carrying the 3:1`, () => {
      for (const [ground, rgb] of Object.entries(grounds)) {
        holds(
          hexRgb(step(theme, ground)),
          rgb,
          `${theme} ${ground}: ${step(theme, ground)}`
        );
      }
      // The page's step on the quiet surface, which some of the page's panels paint without re-stepping.
      if (grounds.surface) {
        holds(
          hexRgb(step(theme, 'page')),
          grounds.surface,
          `${theme} page step on the surface`
        );
      }
    });

    // The off track is as quiet as a selected layer.
    it(`keeps on clearly apart from off in ${theme}`, () => {
      for (const ground of Object.keys(grounds)) {
        const track = hexRgb(step(theme, ground));
        const on = tonalOn(theme, ground);
        const what = `${theme} ${ground}`;
        expect(
          contrast(inverseOn(theme), track),
          `${what}: the inverse's on track`
        ).toBeGreaterThanOrEqual(3);
        expect(
          contrast(on, track),
          `${what}: the tonal's on track`
        ).toBeGreaterThanOrEqual(1.3);
        expect(
          contrast(tonal, on),
          `${what}: tonal knob on its on track`
        ).toBeGreaterThanOrEqual(3);
      }
    });
  }

  it('takes the knob that contrasts with a quiet fill: dark on light, white on dark', () => {
    for (const theme of ['white', 'g10', 'v12-light']) {
      expect(value(theme, '--cds-toggle-off-knob'), theme).toMatch(
        /^var\(--cds-icon-primary\b/
      );
    }
    for (const theme of ['g90', 'g100', 'v12-dark']) {
      expect(value(theme, '--cds-toggle-off-knob'), theme).toMatch(
        /^var\(--cds-icon-on-color\b/
      );
    }
  });

  it('is the page’s step at each theme scope v12 sets it on', () => {
    for (const theme of [
      'white',
      'g10',
      'g90',
      'g100',
      'v12-light',
      'v12-dark',
    ]) {
      expect(value(theme, '--cds-toggle-off'), theme).toBe(
        'var(--cds-toggle-off-page)'
      );
    }
  });

  it('is contextual: a layer zone takes its layer’s step, a kit surface the quiet surface’s', () => {
    const decl = (selector: string) =>
      rules.find((r) => r.selectors.includes(selector))?.decls[
        '--cds-toggle-off'
      ];
    expect(decl('.cds--layer-one')).toBe('var(--cds-toggle-off-01)');
    expect(decl('.cds--layer-two')).toBe('var(--cds-toggle-off-02)');
    expect(decl('.cds--layer-three')).toBe('var(--cds-toggle-off-03)');
    expect(decl('.cds-side-panel')).toBe('var(--cds-toggle-off-01)');
    expect(decl('.cds-modal__container')).toBe('var(--cds-toggle-off-01)');
  });

  it('is the quiet surface’s in the components that paint it', () => {
    const components = path.join(packages, 'react/src/v12/components');
    for (const file of ['FormLayout/components/unsaved-changes-bar.scss']) {
      const scss = fs.readFileSync(path.join(components, file), 'utf8');
      expect(
        scss.includes('--cds-toggle-off: var(--cds-toggle-off-01);'),
        file
      ).toBe(true);
    }
  });
});
