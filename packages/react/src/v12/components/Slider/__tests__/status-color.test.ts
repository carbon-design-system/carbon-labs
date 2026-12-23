/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The status colors read every CSS color space through the seam's color
// parser. The sRGB results are the ones the canvas reader gave in a browser
// before (pinned below); a color in any other space reads as the same color,
// and one outside sRGB is mapped into it with its lightness and hue held.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  contrastRatio,
  cssHex,
  solveStatusColor,
  solveSurface,
  surfaceOf,
} from '../components/statusColor';

// No canvas in jsdom: text the parser can't read comes back as no color.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

/** sRGB in, as the canvas reader turned it to `#rrggbb` in a browser (null: not opaque, or not a color). */
const SRGB: [string, string | null][] = [
  ['#24a148', '#24a148'],
  ['#24A148', '#24a148'],
  ['#fff', '#ffffff'],
  ['#ffff', '#ffffff'],
  ['#161616', '#161616'],
  ['#00000080', null],
  ['#f1c21bff', '#f1c21b'],
  ['rgb(36, 161, 72)', '#24a148'],
  ['rgb(36 161 72)', '#24a148'],
  ['rgba(36, 161, 72, 1)', '#24a148'],
  ['rgb(10.5 20.4 30.6)', '#0b141f'],
  ['rgb(0 0 0 / 0)', null],
  ['rgba(255, 0, 0, 0)', null],
  ['rgba(255, 0, 0, 0.5)', null],
  ['rgb(255 0 0 / 0.9985)', '#ff0000'],
  ['hsl(140 64% 39%)', '#24a34e'],
  ['hsl(0, 100%, 50%)', '#ff0000'],
  ['color(srgb 0.3 0 0.7)', '#4d00b3'],
  ['color(srgb 1 1 1)', '#ffffff'],
  ['transparent', null],
  ['nonsense', null],
  ['', null],
  // sRGB colors written in other spaces, as the canvas reader gave them too.
  ['oklch(0.97 0.004 262)', '#f4f5f8'],
  ['oklch(97% 0.004 262deg)', '#f4f5f8'],
  ['oklch(0.24 0.004 262)', '#1e1f21'],
  ['oklab(0.5 0.05 0.02)', '#7f5755'],
  ['lab(50 40 30)', '#bb5846'],
  ['lch(50 40 30)', '#b25d57'],
  ['oklch(0.6 0.12 145)', '#4d9351'],
  ['color(display-p3 0.5 0.6 0.4)', '#799a60'],
];

/** The same sRGB colors as a browser serializes them in each space (a `color-mix()` of the color with itself). */
const SPACES: Record<string, string[]> = {
  '#24a148': [
    'oklch(0.623438 0.166067 148.082)',
    'oklab(0.623438 -0.140959 0.0878012)',
    'lab(58.3533 -49.071 35.8881)',
    'lch(58.3533 60.7941 143.82)',
    'color(display-p3 0.309119 0.62224 0.322902)',
    'color(rec2020 0.341542 0.56788 0.272092)',
    'color(srgb-linear 0.0176421 0.3564 0.0648033)',
    'color(xyz-d50 0.154231 0.263346 0.0811193)',
  ],
  '#f1c21b': [
    'oklch(0.832134 0.165546 90.4263)',
    'oklab(0.832134 -0.00123161 0.165541)',
    'lab(80.9113 7.46557 78.199)',
    'lch(80.9113 78.5546 84.5466)',
    'color(display-p3 0.91597 0.76782 0.280696)',
  ],
  '#0043ce': [
    'oklch(0.453999 0.22101 262.634)',
    'lab(33.4874 29.1327 -77.6197)',
    'color(display-p3 0.0996579 0.258281 0.77724)',
    'color(srgb-linear -2.98023e-8 0.0561285 0.617207)',
  ],
  '#161616': [
    'oklch(0.200192 0.00000992829 none)',
    'lch(7.2471 0.00352286 none)',
    'color(display-p3 0.0862875 0.0862682 0.0862657)',
  ],
};

/** OKLab of `#rrggbb`, to check what a mapped color holds. */
function oklab(hex: string) {
  const lin = [1, 3, 5].map((i) => {
    const s = parseInt(hex.slice(i, i + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = lin as [number, number, number];
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { L, hue: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}

describe('cssHex', () => {
  it.each(SRGB)('reads %s as it did: %s', (css, hex) => {
    expect(cssHex(css)).toBe(hex);
  });

  it.each(Object.entries(SPACES))(
    'reads %s in every space it is written in',
    (hex, written) => {
      for (const css of written) {
        expect(cssHex(css), css).toBe(hex);
      }
    }
  );

  it('reads color-mix() results as browsers compute them', () => {
    expect(cssHex('oklch(0.539974 0.285457 326.643)')).toMatch(
      /^#[0-9a-f]{6}$/
    );
    // The canvas reader gave the same bytes for it (177, 218, 182).
    expect(cssHex('oklab(0.849372 -0.0563561 0.0351325)')).toBe('#b1dab6');
    expect(cssHex('lch(52.6948 114.908 61.036)')).toMatch(/^#[0-9a-f]{6}$/);
    // Half see-through (the shimmer band's edge): not an opaque color.
    expect(cssHex('color(srgb 1.09302 -0.22669 -0.150073 / 0.5)')).toBeNull();
  });

  it('maps a color outside sRGB into it, lightness and hue held, not clipped', () => {
    for (const [css, L, hue] of [
      ['oklch(0.7 0.25 30)', 0.7, 30],
      ['oklch(0.62 0.3 145)', 0.62, 145],
      ['color(display-p3 0.2 0.8 0.3)', null, null],
      ['color(display-p3 1 0 0)', null, null],
      ['lch(50 120 300)', null, null],
    ] as const) {
      const hex = cssHex(css);
      expect(hex, css).toMatch(/^#[0-9a-f]{6}$/);
      if (L != null) {
        const o = oklab(hex!);
        expect(Math.abs(o.L - L), css).toBeLessThan(0.01);
        expect(Math.abs(o.hue - hue), css).toBeLessThan(2);
      }
    }
    // Clipped per channel, oklch(0.7 0.25 30) is #ff412d, its hue shifted; mapped, it isn't.
    expect(cssHex('oklch(0.7 0.25 30)')).not.toBe('#ff412d');
    // Display P3's green is more than sRGB's: held at its hue, not flattened to #00ff00.
    expect(cssHex('color(display-p3 0 1 0)')).not.toBe('#00ff00');
  });
});

describe('contrastRatio', () => {
  it('measures #rrggbb as it did', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 10);
    expect(contrastRatio('#24a148', '#ffffff')).toBeCloseTo(3.3511, 3);
    expect(contrastRatio('#f1c21b', '#ffffff')).toBeCloseTo(1.6837, 3);
  });

  it('measures any CSS color the parser reads', () => {
    expect(contrastRatio('oklch(1 0 0)', 'oklch(0 0 0)')).toBeCloseTo(21, 6);
    expect(contrastRatio('oklch(0.623438 0.166067 148.082)', '#ffffff')).toBe(
      contrastRatio('#24a148', '#ffffff')
    );
    expect(contrastRatio('rgb(255 255 255)', 'color(srgb 0 0 0)')).toBe(
      contrastRatio('#ffffff', '#000000')
    );
  });
});

describe('solveStatusColor', () => {
  it.each([
    ['#ffffff', '#ffffff', '#939393'],
    ['#f1c21b', '#ffffff', '#b4900e'],
    ['#161616', '#161616', '#646464'],
    ['#0b141f', '#161616', '#5b6471'],
    ['#4d00b3', '#161616', '#7e38e1'],
    ['#663399', '#161616', '#814cb4'],
    ['#f4f5f8', '#ffffff', '#919295'],
    ['#1e1f21', '#161616', '#646567'],
    ['#7f5755', '#161616', '#825957'],
    ['#24a148', '#ffffff', '#24a148'],
    ['#24A148', '#ffffff', '#24A148'],
  ])('solves %s on %s as it did: %s', (base, surface, out) => {
    expect(solveStatusColor(base, surface)).toBe(out);
  });

  it('solves a base or a surface in any space as its sRGB color', () => {
    expect(
      solveStatusColor('oklch(0.832134 0.165546 90.4263)', '#ffffff')
    ).toBe('#b4900e');
    expect(
      solveStatusColor('#f1c21b', 'oklch(1 0 0)'),
      'a surface in OKLCH'
    ).toBe('#b4900e');
    expect(
      solveStatusColor('color(display-p3 0.309119 0.62224 0.322902)', '#ffffff')
    ).toBe('#24a148');
    // An rgb() surface (the contextual bar's tonal fill) is measured, not skipped.
    expect(solveStatusColor('#f1c21b', 'rgb(255 255 255)')).toBe('#b4900e');
  });

  it('solves a color outside sRGB to the ratio, as #rrggbb', () => {
    for (const [base, surface] of [
      ['color(display-p3 0.2 0.85 0.3)', '#ffffff'],
      ['oklch(0.9 0.2 95)', 'oklch(0.97 0.004 262)'],
      ['color(display-p3 0.9 0.1 0.1)', 'oklch(0.2 0.004 262)'],
    ]) {
      const c = solveStatusColor(base!, surface!);
      expect(c, base).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrastRatio(c, surface!), base).toBeGreaterThanOrEqual(3);
    }
  });
});

/** Stubs `getComputedStyle`: each element's background, and the status tokens on the slider. */
function stubStyles(
  backgrounds: Map<Element, string>,
  tokens: Record<string, string>
) {
  const real = window.getComputedStyle;
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el: Element) => {
    const cs = real(el);
    return new Proxy(cs, {
      get(target, key) {
        if (key === 'backgroundColor') {
          return backgrounds.get(el) ?? 'rgba(0, 0, 0, 0)';
        }
        if (key === 'getPropertyValue') {
          return (name: string) => tokens[name] ?? '';
        }
        const v = Reflect.get(target, key);
        return typeof v === 'function' ? v.bind(target) : v;
      },
    });
  });
}

describe('the slider’s surface and status colors', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  const tree = () => {
    const page = document.createElement('div');
    const layer = document.createElement('div');
    const slider = document.createElement('div');
    layer.append(slider);
    page.append(layer);
    document.body.append(page);
    return { page, layer, slider };
  };

  it('finds the first opaque surface in any space, see-through ones passed over', () => {
    const { page, layer, slider } = tree();
    stubStyles(
      new Map<Element, string>([
        [layer, 'oklch(0.97 0.004 262 / 0)'],
        [page, 'oklch(0.97 0.004 262)'],
      ]),
      {}
    );
    expect(surfaceOf(slider)).toBe('#f4f5f8');
  });

  it('writes the same colors for a theme in OKLCH as for the same theme in hex', () => {
    const solve = (surface: string, tokens: Record<string, string>) => {
      const { page, slider } = tree();
      stubStyles(new Map([[page, surface]]), tokens);
      solveSurface(slider);
      const out = [
        '--cds-slider-surface',
        '--cds-slider-success',
        '--cds-slider-warning',
        '--cds-slider-error',
        '--cds-slider-info',
      ].map((p) => slider.style.getPropertyValue(p));
      vi.restoreAllMocks();
      document.body.innerHTML = '';
      return out;
    };
    const hex = solve('rgb(244, 245, 248)', {
      '--cds-support-success': '#24a148',
      '--cds-support-warning': '#f1c21b',
      '--cds-support-error': '#da1e28',
      '--cds-support-info': '#0043ce',
    });
    expect(hex).toEqual([
      '#f4f5f8',
      '#24a148',
      '#f1c21b',
      '#da1e28',
      '#0043ce',
    ]);
    const oklch = solve('oklch(0.97 0.004 262)', {
      '--cds-support-success': 'oklch(0.623438 0.166067 148.082)',
      '--cds-support-warning': 'oklch(83.2134% 0.165546 90.4263deg)',
      '--cds-support-error': 'oklch(0.569242 0.217428 25.9303)',
      '--cds-support-info': 'oklch(0.453999 0.22101 262.634)',
    });
    expect(oklch).toEqual(hex);
  });

  it('solves Display P3 status tokens on a dark OKLCH surface to 3:1', () => {
    const { page, slider } = tree();
    stubStyles(new Map([[page, 'oklch(0.2 0.004 262)']]), {
      '--cds-support-success': 'color(display-p3 0.1 0.45 0.2)',
      '--cds-support-warning': 'color(display-p3 0.95 0.78 0.1)',
      '--cds-support-error': 'color(display-p3 0.6 0.1 0.1)',
      '--cds-support-info': 'color(display-p3 0.1 0.25 0.7)',
    });
    solveSurface(slider);
    const surface = slider.style.getPropertyValue('--cds-slider-surface');
    expect(surface).toMatch(/^#[0-9a-f]{6}$/);
    for (const s of ['success', 'warning', 'error', 'info']) {
      const c = slider.style.getPropertyValue(`--cds-slider-${s}`);
      expect(c, s).toMatch(/^#[0-9a-f]{6}$/);
      expect(contrastRatio(c, surface), s).toBeGreaterThanOrEqual(3);
    }
  });
});
