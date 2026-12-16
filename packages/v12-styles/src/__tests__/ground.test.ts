/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Grounds and steps (styles/_ground.scss): a fill is a step off the ground it
// sits on, a contrast ratio, the same on every v12 ground. The steps are read
// from what the module emits (the lightness solve, then the Display P3 and sRGB
// clamps) and evaluated here on each ground's color; the solve is checked
// against values worked by hand. Every stepped value comes after a fixed
// fallback and is gated to the v12 themes.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString, Logger } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const styles = path.resolve(here, '../styles');
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');

const sourceImporter = {
  findFileUrl(url: string) {
    const prefix = '@carbon-labs/v12-styles/scss';
    if (url.startsWith(prefix)) {
      const rest = url.slice(prefix.length).replace(/^\//, '') || 'index';
      return pathToFileURL(path.join(styles, rest));
    }
    return null;
  },
};

/** Compiles a Sass source with the packages on its load path, comments stripped. */
const compile = (source: string) =>
  compileString(source, {
    importers: [sourceImporter],
    loadPaths: [nodeModules],
    logger: Logger.silent,
    quietDeps: true,
  })
    .css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@charset[^;]*;/, '');

const GROUND = `@use '@carbon-labs/v12-styles/scss/ground';`;

/** What a call of the module compiles to. */
const emitted = (call: string) =>
  compile(`${GROUND} a { b: ground.${call}; }`).match(/b: (.*);/)?.[1] ?? '';

/* ── color ────────────────────────────────────────────────────────────── */

type Rgb = [number, number, number];
const dec = (v: number) =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const enc = (v: number) =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
const clamp = (lo: number, v: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));
const mul = (m: number[][], v: number[]) =>
  m.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]) as Rgb;
const SRGB_TO_P3 = [
  [0.8224621, 0.177538, 0],
  [0.0331941, 0.9668058, 0],
  [0.0170827, 0.0723974, 0.9105199],
];
const P3_TO_SRGB = [
  [1.2249401, -0.2249404, 0],
  [-0.0420569, 1.0420571, 0],
  [-0.0196376, -0.0786361, 1.0982735],
];
const rgb = (hex: string): Rgb => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Rgb;
};
/** sRGB to OKLCH (hue in radians). */
function oklch(c: Rgb): Rgb {
  const [r, g, b] = c.map(dec);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), Math.atan2(B, A)];
}
/** OKLCH to Display P3, clamped, to sRGB, clamped: the module's pipeline. */
function toSrgb([L, C, H]: Rgb): Rgb {
  const [A, B] = [C * Math.cos(H), C * Math.sin(H)];
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const lin: Rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  const p3 = mul(SRGB_TO_P3, lin).map((v) => dec(clamp(0, enc(v), 1)));
  return mul(P3_TO_SRGB, p3).map((v) => clamp(0, enc(v), 1)) as Rgb;
}
const luminance = (c: Rgb) => {
  const [r, g, b] = c.map(dec);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (x: Rgb, y: Rgb) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

/* ── the steps, as emitted ────────────────────────────────────────────── */

/** The ratios (standard and strong are one step). */
const RATIO = {
  quiet: 1.14,
  standard: 1.22,
  strong: 1.22,
  line: 1.27,
  secondary: 1.35,
  'secondary-hover': 1.16,
};
type Step = keyof typeof RATIO;
const PIPELINE_TAIL =
  ' display-p3 clamp(0, r, 1) clamp(0, g, 1) clamp(0, b, 1)) srgb clamp(0, r, 1) clamp(0, g, 1) clamp(0, b, 1))';
/** After the lightness: the ground's own `a` and `b`, which every step reads unless it takes the family's. */
const PIPELINE = ` a b)${PIPELINE_TAIL}`;
/** The gray family (`$family-hue`, `$family-chroma`). */
const FAMILY = { c: 0.004, h: (262 * Math.PI) / 180 };

/** The lightness expression of a step: the `calc()` between `oklab(from <ground>` and its pipeline. */
function lightness(value: string): string {
  const at = value.indexOf('color(from color(from oklab(from ');
  expect(at, value).toBeGreaterThanOrEqual(0);
  const start = value.indexOf(' calc(', at) + 1;
  let depth = 0;
  let end = start;
  for (; end < value.length; end++) {
    if (value[end] === '(') {
      depth++;
    }
    if (value[end] === ')' && --depth === 0) {
      break;
    }
  }
  const after = value.slice(end + 1);
  // The ground's own `a` and `b`, or (a neutral ground that takes the family's) the family's as numbers.
  const family = after.match(/^ (-?[\d.]+) (-?[\d.]+)\)/);
  expect(
    after.startsWith(PIPELINE) ||
      (family && after.slice(family[0].length).startsWith(PIPELINE_TAIL)),
    'OKLab, P3, sRGB'
  ).toBeTruthy();
  return value.slice(start, end + 1);
}

/** Evaluates a lightness expression on a ground's lightness, the theme's direction and the scale's defaults. */
function evaluate(expr: string, l: number, dir: number): number {
  const js = expr
    .replace(/var\(--cds-step-dir, -1\)/g, `(${dir})`)
    .replace(/var\(--cds-step-([\w-]+), ([\d.]+)\)/g, (_, step, v) => {
      expect(+v, `the ${step} ratio's default`).toBe(RATIO[step as Step]);
      return `(${v})`;
    })
    .replace(/\bcalc\(/g, '(')
    .replace(/\bclamp\(/g, 'cl(')
    .replace(/\bpow\(/g, 'Math.pow(')
    .replace(/\bmax\(/g, 'Math.max(')
    .replace(/\bmin\(/g, 'Math.min(')
    .replace(/\bl\b/g, `(${l})`);
  expect(
    js.replace(/Math\.(max|min|pow)|cl/g, ''),
    'only numbers and the math left'
  ).toMatch(/^[\d\s.()+\-*/,]*$/);
  return new Function('cl', `return ${js}`)(clamp);
}

const EXPR = Object.fromEntries(
  (Object.keys(RATIO) as Step[]).map((s) => [
    s,
    lightness(emitted(`step(${s})`)),
  ])
) as Record<Step, string>;
const INSET = lightness(emitted('inset-step(quiet)'));
const LIFT = lightness(emitted('lift-step(quiet)'));

/** A step off a ground, as the browser paints it. */
function step(
  name: Step,
  ground: Rgb,
  dir: number,
  expr = EXPR[name],
  family = false
): Rgb {
  const [l, c, h] = oklch(ground);
  return toSrgb([
    evaluate(expr, l, dir),
    family ? FAMILY.c : c,
    family ? FAMILY.h : h,
  ]);
}

/** Each v12 theme's grounds (the page, the second and third layers, a card, a modal) and its direction. */
const GROUNDS = [
  { theme: 'light', dir: -1, name: 'page', color: '#f9fafd' },
  { theme: 'light', dir: -1, name: 'layer two', color: '#f4f5f8' },
  { theme: 'light', dir: -1, name: 'layer three', color: '#ffffff' },
  { theme: 'dark', dir: 1, name: 'page', color: '#0a0b0d' },
  { theme: 'dark', dir: 1, name: 'layer two', color: '#151618' },
  { theme: 'dark', dir: 1, name: 'layer three', color: '#1e1f21' },
  { theme: 'dark', dir: 1, name: 'card', color: '#1c1d1f' },
  { theme: 'dark', dir: 1, name: 'modal', color: '#242527' },
];

describe('the steps, worked by hand', () => {
  // [case, expression, ground L, direction, the lightness worked by hand from
  // L' = cbrt(r(L³ + 0.05) − 0.05) lighter, cbrt((L³ + 0.05)/r − 0.05) darker]
  const CASES: [string, string, number, number, number][] = [
    ['quiet, light, L 0.98', EXPR.quiet, 0.98, -1, 0.93579],
    ['quiet, dark, L 0.15', EXPR.quiet, 0.15, 1, 0.22137],
    ['line, dark, L 0.15', EXPR.line, 0.15, 1, 0.26103],
    ['strong, dark, L 0', EXPR.strong, 0, 1, 0.2224],
    ['standard, light, L 0.9401', EXPR.standard, 0.9401, -1, 0.87591],
    ['secondary, light, L 0.98', EXPR.secondary, 0.98, -1, 0.88118],
    ['secondary, dark, L 0.15', EXPR.secondary, 0.15, 1, 0.28044],
    [
      'secondary hover, light, L 0.8812',
      EXPR['secondary-hover'],
      0.8812,
      -1,
      0.83538,
    ],
    ['quiet, light, L 0.10: clamps at black', EXPR.quiet, 0.1, -1, 0],
    ['quiet, dark, L 0.99: clamps at white', EXPR.quiet, 0.99, 1, 1],
    // The room rule: an inset steps away from the ink while the ratio can be
    // reached that way (light: L ≤ 0.9550; dark: L ≥ 0.1913).
    ['inset, light, L 0.954: room, lighter', INSET, 0.954, -1, 0.99893],
    ['inset, light, L 0.956: no room, darker', INSET, 0.956, -1, 0.91269],
    ['inset, dark, L 0.193: room, darker', INSET, 0.193, 1, 0.05494],
    ['inset, dark, L 0.19: no room, lighter', INSET, 0.19, 1, 0.24563],
    // A lift is lighter on every theme.
    ['lift, light, L 0.5', LIFT, 0.5, -1, 0.53074],
    ['lift, dark, L 0.5', LIFT, 0.5, 1, 0.53074],
    ['lift, light, L 0.99: clamps at white', LIFT, 0.99, -1, 1],
  ];
  for (const [name, expr, l, dir, want] of CASES) {
    it(name, () => {
      expect(evaluate(expr, l, dir)).toBeCloseTo(want, 4);
    });
  }
});

describe('the ladder is quiet 1.14, standard and strong 1.22, line 1.27', () => {
  it('standard and strong are one value, and both names keep working', () => {
    expect(emitted('step(standard)')).toContain(
      'var(--cds-step-standard, 1.22)'
    );
    expect(emitted('step(strong)')).toContain('var(--cds-step-strong, 1.22)');
    // The same solve, off the same ratio: their lightness expressions differ only in the name.
    expect(EXPR.strong.replaceAll('strong', 'standard')).toBe(EXPR.standard);
    expect(RATIO.standard).toBe(RATIO.strong);
  });

  it('names an unknown step in its error', () => {
    expect(() => emitted('step(bogus)')).toThrow(
      /quiet, standard, strong, line, secondary or secondary-hover/
    );
  });

  for (const g of GROUNDS) {
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    it(`each step is its ratio off the ground, in order, ${at}`, () => {
      const r = (name: Step) => contrast(step(name, ground, g.dir), ground);
      expect(r('quiet')).toBeGreaterThanOrEqual(1.14 - 0.01);
      expect(r('standard')).toBeCloseTo(1.22, 1);
      expect(r('standard')).toBeGreaterThanOrEqual(1.22 - 0.01);
      expect(r('standard')).toBeCloseTo(r('strong'), 6);
      expect(r('line')).toBeGreaterThanOrEqual(1.27 - 0.01);
      expect(r('quiet')).toBeLessThan(r('standard'));
      expect(r('standard')).toBeLessThan(r('line'));
      // Toward the ink: darker on a light theme, lighter on a dark one.
      expect(
        Math.sign(oklch(step('quiet', ground, g.dir))[0] - oklch(ground)[0])
      ).toBe(g.dir);
    });

    it(`the secondary fill is 1.35:1 off the ground and its hover 1.16:1 off its rest, ${at}`, () => {
      const rest = step('secondary', ground, g.dir);
      const hover = step('secondary-hover', rest, g.dir);
      expect(contrast(rest, ground)).toBeGreaterThanOrEqual(1.35 - 0.01);
      expect(contrast(rest, ground)).toBeLessThan(1.35 + 0.02);
      expect(contrast(hover, rest)).toBeGreaterThanOrEqual(1.16 - 0.01);
      expect(contrast(hover, ground)).toBeGreaterThan(contrast(rest, ground));
    });

    it(`a line stays above every fill, and an inset or a lift steps the right way, ${at}`, () => {
      const [l] = oklch(ground);
      const line = contrast(step('line', ground, g.dir), ground);
      for (const name of ['quiet', 'standard', 'strong'] as Step[]) {
        expect(line).toBeGreaterThan(
          contrast(step(name, ground, g.dir), ground)
        );
      }
      // An inset steps away from the ink where the ratio can be reached that way.
      const room = g.dir < 0 ? l <= 0.955 : l >= 0.1913;
      const inset = step('quiet', ground, g.dir, INSET);
      expect(Math.sign(oklch(inset)[0] - l)).toBe(room ? -g.dir : g.dir);
      // A lift is lighter on every theme.
      const lift = step('quiet', ground, g.dir, LIFT);
      expect(oklch(lift)[0]).toBeGreaterThanOrEqual(l - 1e-6);
    });
  }

  it('on the white ground the secondary still reads as a fill', () => {
    const white = rgb('#ffffff');
    const rest = step('secondary', white, -1);
    expect(contrast(rest, white)).toBeGreaterThanOrEqual(1.34);
    expect(
      contrast(step('secondary-hover', rest, -1), rest)
    ).toBeGreaterThanOrEqual(1.15);
  });
});

describe("a step keeps its ground's own hue: it reads a and b, never c and h", () => {
  // Chrome 158 reads `h` as `none` (hue 0, a pink) in `oklch(from <origin> l c h)` for an origin
  // that is not an `oklch()` color and has chroma up to about 0.02: `oklch(from #f9fafd l c h)` came
  // back #fdf9fa. `oklab(from <ground> L a b)` carries the same chroma and hue and is read the same
  // way in every browser tested. These assertions read the emitted CSS, so they fail on a `c h` form.
  const CALLS = [
    'step(quiet)',
    'step(standard)',
    'step(strong)',
    'step(line)',
    'step(secondary)',
    'step(secondary-hover, var(--rest))',
    'inset-step(quiet)',
    'inset-step(standard)',
    'lift-step(quiet)',
    'lift-step(standard)',
    'fill(inset, var(--x))',
    'fill(lift standard)',
    'fill(line)',
    'step(quiet, #f9fafd)',
    'step(quiet, oklch(94% 0.004 262deg))',
  ];
  const EMITTED_FORM =
    /^color\(from color\(from oklab\(from .+ calc\(.+\) a b\) display-p3 clamp\(0, r, 1\) clamp\(0, g, 1\) clamp\(0, b, 1\)\) srgb clamp\(0, r, 1\) clamp\(0, g, 1\) clamp\(0, b, 1\)\)$/;
  for (const call of CALLS) {
    it(`ground.${call} solves the lightness in OKLab and carries a and b`, () => {
      const value = emitted(call);
      expect(value).toMatch(EMITTED_FORM);
      expect(value).not.toContain(' c h)');
      expect(value).not.toMatch(/\b(?:ok)?lch\(\s*from|\bh(?:sl|wb)\(\s*from/);
      expect(value.match(/oklab\(from /g)).toHaveLength(1);
      expect(value.endsWith(PIPELINE)).toBe(true);
    });
  }

  it('the module reads no relative color in a polar space', () => {
    const code = fs
      .readFileSync(path.join(styles, '_ground.scss'), 'utf8')
      .replace(/\/\/[^\n]*/g, '');
    expect(code).not.toMatch(/\b(?:ok)?lch\(\s*from|\bh(?:sl|wb)\(\s*from/);
    expect(code).not.toContain('in oklch');
  });
});

describe('a floor is one more step, solved in OKLab and read as a and b: step-floor', () => {
  const FLOOR = emitted('step-floor(line, var(--t))');

  it('compiles to the line step, the token and a floor of the two, mapped into P3 and sRGB', () => {
    expect(
      FLOOR.startsWith('color(from color(from oklab(from color-mix(')
    ).toBe(true);
    expect(FLOOR.endsWith(PIPELINE_TAIL)).toBe(true);
    expect(FLOOR).toContain('var(--cds-step-line, 1.27)');
    expect(FLOOR).toContain('var(--cds-step-dir, -1)');
    expect(FLOOR).not.toContain(' c h)');
    expect(FLOOR).not.toMatch(/\b(?:ok)?lch\(|\bh(?:sl|wb)\(/);
    expect(FLOOR).not.toContain('in oklch');
  });

  it('takes any ratio, and a ground of its own', () => {
    expect(emitted('step-floor(standard, var(--t), var(--g))')).toContain(
      'var(--cds-step-standard, 1.22)'
    );
    expect(emitted('step-floor(standard, var(--t), var(--g))')).toContain(
      'oklab(from var(--g) l 0 0)'
    );
    expect(() => emitted('step-floor(bogus, var(--t))')).toThrow();
  });

  it('replaces a token nearer the ground than the step, and keeps one farther away', () => {
    const FLOOR_CALC = (() => {
      const at = FLOOR.indexOf('oklab(from color-mix(');
      const start = FLOOR.indexOf(' calc(', at) + 1;
      let depth = 0;
      let end = start;
      for (; end < FLOOR.length; end++) {
        if (FLOOR[end] === '(') {
          depth++;
        }
        if (FLOOR[end] === ')' && --depth === 0) {
          break;
        }
      }
      return FLOOR.slice(start, end + 1);
    })();
    // The expression reads the ground and the token through their carried mix:
    // `l` is half the ground's lightness and `a` is half the token's.
    const floored = (ground: string, token: string, dir: number) => {
      const groundL = oklch(rgb(ground))[0];
      const tokenL = oklch(rgb(token))[0];
      const expr = FLOOR_CALC.replace(/\ba\b/g, `(${tokenL / 2})`);
      return {
        out: evaluate(expr, groundL / 2, dir),
        tokenL,
        stepL: evaluate(EXPR.line, groundL, dir),
      };
    };
    // Light ground (steps darker), token too close: the step wins.
    const nearLight = floored('#f9fafd', '#f4f5f8', -1);
    expect(nearLight.out).toBeCloseTo(nearLight.stepL, 6);
    expect(nearLight.out).toBeLessThan(nearLight.tokenL);
    // Light ground, token farther toward the ink: it is kept.
    const farLight = floored('#f9fafd', '#8d8d8d', -1);
    expect(farLight.out).toBeCloseTo(farLight.tokenL, 6);
    expect(farLight.out).toBeLessThan(farLight.stepL);
    // Dark ground (steps lighter), token too close: the step wins.
    const nearDark = floored('#0a0b0d', '#151618', 1);
    expect(nearDark.out).toBeCloseTo(nearDark.stepL, 6);
    expect(nearDark.out).toBeGreaterThan(nearDark.tokenL);
    // Dark ground, token farther toward the ink: it is kept.
    const farDark = floored('#0a0b0d', '#6f6f6f', 1);
    expect(farDark.out).toBeCloseTo(farDark.tokenL, 6);
    expect(farDark.out).toBeGreaterThan(farDark.stepL);
  });

  it('leaves the other steps as they are', () => {
    expect(emitted('step(line)')).toContain('pow(l, 3)');
    expect(emitted('step(line)')).not.toContain('pow(2 * l, 3)');
    expect(emitted('inset-step(quiet)')).not.toContain('pow(2 * l, 3)');
  });
});

describe('a step can take the gray family instead of its ground', () => {
  const [a, b] = [
    Math.round(0.004 * Math.cos((262 * Math.PI) / 180) * 1e6) / 1e6,
    Math.round(0.004 * Math.sin((262 * Math.PI) / 180) * 1e6) / 1e6,
  ];

  it('writes the family at a lightness, with a number hue', () => {
    const css = compile(
      `${GROUND} a { b: ground.family(82.66%); c: ground.family-a(); d: ground.family-b(); }`
    );
    expect(css).toContain('b: oklch(82.66% 0.004 262deg);');
    expect(css).toContain(`c: ${a};`);
    expect(css).toContain(`d: ${b};`);
  });

  it('reads the family in a step only when asked to', () => {
    expect(emitted('step(quiet)')).toContain(' a b) display-p3');
    expect(emitted('step(quiet, #fff, true)')).toContain(
      ` ${a} ${b}) display-p3`
    );
    expect(emitted('inset-step(quiet, #fff, true)')).toContain(
      ` ${a} ${b}) display-p3`
    );
    expect(emitted('lift-step(quiet, #fff, true)')).toContain(
      ` ${a} ${b}) display-p3`
    );
  });

  it('is a different gray when configured, a bare hue being degrees', () => {
    const configured = (hue: string) =>
      compile(
        `@use '@carbon-labs/v12-styles/scss/ground' with ($family-hue: ${hue}, $family-chroma: 0.012);
         a { b: ground.family(50%); c: ground.family-a(); d: ground.family-b(); }`
      );
    expect(configured('40deg')).toContain('b: oklch(50% 0.012 40deg);');
    expect(configured('40')).toBe(configured('40deg'));
    expect(() => configured('1turn')).toThrow(/angle in degrees/);
  });

  it('has a neutral step land in the family: a near-white step off white carries its hue', () => {
    const white = rgb('#ffffff');
    const fill = step('quiet', white, -1, INSET, true);
    const [, c, h] = oklch(fill);
    expect(c).toBeGreaterThan(0.001);
    expect(Math.cos(h)).toBeCloseTo(Math.cos(FAMILY.h), 1);
    expect(Math.sin(h)).toBeCloseTo(Math.sin(FAMILY.h), 1);
  });
});

/* ── the mixins ───────────────────────────────────────────────────────── */

const V12 =
  ':is([data-carbon-theme=v12-light], [data-carbon-theme=v12-dark], .cds--v12-light, .cds--v12-dark)';
const GATE = '@container style(--cds-ground-on: 1)';

describe('paint: a fixed fallback first, the stepped value in the v12 themes only', () => {
  const css = compile(
    `${GROUND} .a { @include ground.paint(color, ground.step(line), #ccc, CanvasText); }`
  );

  it('writes the fixed value, then the stepped one behind relative color and pow()', () => {
    expect(css.indexOf('color: #ccc;')).toBeGreaterThanOrEqual(0);
    const supports = css.indexOf(
      '@supports (color: oklab(from red l a b)) and (width: calc(1px * pow(2, 2)))'
    );
    expect(supports).toBeGreaterThan(css.indexOf('color: #ccc;'));
    expect(css.indexOf('oklab(from ')).toBeGreaterThan(supports);
  });

  it('applies where the nearest theme scope is v12: in the gate and not on a v11 scope, or on a v12 scope', () => {
    expect(css).toContain(GATE);
    expect(css).toMatch(
      /\.a:not\(:is\(\[data-carbon-theme=white\], \[data-carbon-theme=g10\], \[data-carbon-theme=g90\], \[data-carbon-theme=g100\], \.cds--white, \.cds--g10, \.cds--g90, \.cds--g100\)\)/
    );
    expect(css).toContain(`.a${V12}`);
  });

  it('puts a forced-colors color after the stepped value, at the same selectors', () => {
    const forced = css.indexOf('@media (forced-colors: active)');
    expect(forced).toBeGreaterThan(css.lastIndexOf('oklab(from '));
    const block = css.slice(forced);
    expect(block).toContain('color: CanvasText;');
    expect(block).toContain(`.a${V12}`);
    expect(block).toContain('.a {');
  });

  it('writes no forced-colors rule without `$forced`', () => {
    expect(
      compile(
        `${GROUND} .a { @include ground.paint(color, ground.step(line), #ccc); }`
      )
    ).not.toContain('forced-colors');
  });

  it('keeps a custom property its inherited value in a browser without relative color', () => {
    const bare = compile(
      `${GROUND} .a { @include ground.paint(--x, ground.step(line), null); }`
    );
    expect(bare).not.toMatch(/^\s*--x:[^;]*;\s*\n\s*@supports/m);
    expect(bare.indexOf('--x:')).toBeGreaterThan(bare.indexOf('@supports'));
  });
});

describe('line-shadow: a hairline off the ground it is drawn on', () => {
  it('writes the fixed shadow, then the line step as the shadow color', () => {
    const css = compile(
      `${GROUND} .a { @include ground.line-shadow(inset 0 0 0 1px, #ddd); }`
    );
    expect(css).toContain('box-shadow: inset 0 0 0 1px #ddd;');
    expect(css).toMatch(
      /box-shadow: inset 0 0 0 1px color\(from color\(from oklab\(from var\(--cds-ground, var\(--cds-background, #ffffff\)\)/
    );
    expect(css).toContain('var(--cds-step-line, 1.27)');
  });

  it('takes a list of edges, one solve each, and a ground of its own', () => {
    const css = compile(
      `${GROUND} .a { @include ground.line-shadow((inset 0 1px 0, inset 1px 0 0), #ddd, var(--g)); }`
    );
    expect(css).toContain(
      'box-shadow: inset 0 1px 0 #ddd, inset 1px 0 0 #ddd;'
    );
    // One solve per edge, written in the v12 gate and again on the v12 scope.
    expect(css.split('oklab(from var(--g) calc(').length - 1).toBe(2 * 2);
  });
});

describe('ground: paint a surface and publish it for what is inside', () => {
  it('a fixed fill paints, then publishes the ground, its base and the step base, in the v12 themes only', () => {
    const css = compile(
      `${GROUND} .a { @include ground.ground(var(--fill)); }`
    );
    expect(css).toContain('background-color: var(--fill);');
    for (const prop of [
      '--cds-ground',
      '--cds-ground-base',
      '--cds-ground-step-from',
    ]) {
      expect(css).toContain(`${prop}: var(--fill);`);
    }
    // The published properties sit inside the v12 gate and scope, never on the plain rule.
    expect(css).toMatch(/\.a \{\s*background-color: var\(--fill\);\s*\}/);
  });

  it('`$paint: false` publishes without painting', () => {
    const css = compile(
      `${GROUND} .a { @include ground.ground(var(--fill), $paint: false); }`
    );
    expect(css).not.toContain('background-color');
    expect(css).toContain('--cds-ground: var(--fill);');
  });

  it('a stepped ground needs its fixed fallback, and steps off the ground it sits on', () => {
    expect(() =>
      compile(`${GROUND} .a { @include ground.ground(quiet); }`)
    ).toThrow(/needs a fixed \$fallback/);
    const css = compile(
      `${GROUND} .a { @include ground.ground(quiet, #eaebee); }`
    );
    expect(css).toContain('background-color: #eaebee;');
    expect(css).toContain('--cds-ground: #eaebee;');
    expect(css).toContain('var(--cds-ground-step-from, ');
    expect(css).not.toContain('--cds-ground-step-from: color(');
    // Without `$nested` it publishes no step base of its own.
    expect(css).not.toMatch(/--cds-ground-step-from: (?:#|color)/);
  });

  it('a nested stepped ground steps off the fixed base and publishes itself as the step base', () => {
    const css = compile(
      `${GROUND} .a { @include ground.ground(quiet, #eaebee, $nested: true); }`
    );
    expect(css).toContain('--cds-ground-step-from: #eaebee;');
    expect(css).toMatch(/--cds-ground-step-from: color\(from color\(from/);
    expect(css).toContain('oklab(from var(--cds-ground-base, ');
    expect(css).not.toContain('oklab(from var(--cds-ground-step-from');
  });
});

describe('the page grounds sheet (styles/_grounds.scss)', () => {
  const css = compile(`@use '@carbon-labs/v12-styles/scss/grounds';`);

  it('switches the grounds off in the v11 themes and on in the v12 ones, after them', () => {
    const off = css.indexOf('--cds-ground-on: 0;');
    const on = css.indexOf('--cds-ground-on: 1;');
    expect(off).toBeGreaterThanOrEqual(0);
    expect(on).toBeGreaterThan(off);
    expect(css.slice(0, off)).toContain('.cds--g100');
    expect(css.slice(off, on)).toContain('.cds--v12-dark');
  });

  it('publishes the page base at zero specificity, and the layers as grounds', () => {
    expect(css).toMatch(
      /:where\([^)]*\.cds--v12-dark\) \{\s*--cds-ground-on: 1;\s*--cds-ground: var\(--cds-background\);\s*--cds-ground-base: var\(--cds-background\);\s*--cds-ground-step-from: var\(--cds-background\);/
    );
    expect(css).toContain('--cds-ground: var(--cds-layer-01);');
    expect(css).toContain('--cds-ground: var(--cds-layer-02);');
    // A layer publishes its ground and paints nothing.
    expect(css).not.toContain('background-color');
  });

  it('sets nothing on a plain element: no style outside a theme scope or a layer', () => {
    const selectors = [...css.matchAll(/([^{}]+)\{/g)].map((m) =>
      m[1].replace(/\s+/g, ' ').trim()
    );
    for (const sel of selectors) {
      expect(sel, sel).toMatch(
        /^(@container|:where\(|:is\(|\.cds--layer-|\.cds--layer-(two|three))/
      );
    }
  });
});
