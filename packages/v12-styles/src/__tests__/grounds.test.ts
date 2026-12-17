/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Grounds and steps (styles/_ground.scss): each migrated static fill is its
// step off the ground it sits on, a contrast ratio, on every v12 ground, and a
// line stays above every fill inside it. The steps are read from what the
// module emits (the lightness solve, then the Display P3 and sRGB clamps) and
// evaluated here on each ground's color; the solve is checked against values
// worked by hand. Without relative color the fills are today's: their
// fallbacks are the fixed values they had.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString, Logger } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');
const components = path.join(packages, 'react/src/v12/components');

const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': path.join(packages, 'v12-styles/src/styles'),
  '@carbon-labs/v12-motion/scss': path.join(packages, 'v12-motion/src/styles'),
  '@carbon-labs/react-selection-kit/scss': path.join(
    components,
    'SelectionKit/components'
  ),
};
const sourceImporter = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url.startsWith(prefix)) {
        const rest = url.slice(prefix.length).replace(/^\//, '') || 'index';
        return pathToFileURL(path.join(dir, rest));
      }
    }
    return null;
  },
};

/** Compiles a stylesheet (a file, or a string) with the packages on its load path, comments stripped. */
const compile = (file: string | null, source?: string) =>
  compileString(source ?? fs.readFileSync(file as string, 'utf8'), {
    importers: [sourceImporter],
    loadPaths: [nodeModules],
    logger: Logger.silent,
    quietDeps: true,
    url: file ? pathToFileURL(file) : undefined,
  })
    .css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@charset[^;]*;/, '');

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
const hex = (c: Rgb) =>
  '#' +
  c
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('');
/** Two colors mixed half and half in sRGB (`color-mix(in srgb, a, b)`). */
const mix = (a: string, b: string) =>
  hex(rgb(a).map((v, i) => (v + rgb(b)[i]) / 2) as Rgb);
const contrast = (x: Rgb, y: Rgb) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((m, n) => n - m);
  return (hi + 0.05) / (lo + 0.05);
};

/* ── the steps, as emitted ────────────────────────────────────────────── */

/** The ratios, from the scale tuned on the v12 light page base (standard and strong are one step). */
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
/** After the lightness: the ground's own `a` and `b`, which every step reads unless it is the family's. */
const PIPELINE = ` a b)${PIPELINE_TAIL}`;
/** The gray family (styles/_ground.scss `$family-hue`, `$family-chroma`): the band's field reads its `a` and `b`. */
const FAMILY = { c: 0.004, h: (262 * Math.PI) / 180 };

/** What a call of the module compiles to. */
const emitted = (call: string) =>
  compile(
    null,
    `@use '@carbon-labs/v12-styles/scss/ground'; a { b: ground.${call}; }`
  ).match(/b: (.*);/)?.[1] ?? '';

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
const LIFT_STANDARD = lightness(emitted('lift-step(standard)'));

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

/* ── the v12 grounds ──────────────────────────────────────────────────── */

const surface = compile(
  path.join(packages, 'v12-styles/src/styles/_surface.scss')
);
const rules = [...surface.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
  selectors: m[1].split(',').map((s) => s.trim()),
  decls: Object.fromEntries(
    [...m[2].matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((d) => [
      d[1],
      d[2].trim(),
    ])
  ),
}));
/** v12's last fixed value for a property on a selector naming the theme. */
function v12Value(theme: string, prop: string): string {
  let found: string | undefined;
  for (const r of rules) {
    const v = r.decls[prop];
    if (
      v &&
      !r.selectors.some((s) => s.includes(':where(')) &&
      r.selectors.some(
        (s) =>
          s.replace(/['"]/g, '').includes(`[data-carbon-theme=${theme}]`) ||
          s === `.cds--${theme}`
      )
    ) {
      found = v;
    }
  }
  if (!found) {
    throw new Error(`v12 names no ${prop} for ${theme}`);
  }
  return found;
}

/** The v12 themes' layers (Carbon's v12 light and dark, previewed in the v12 Storybook). */
const LAYERS: Record<string, [string, string]> = {
  'v12-light': ['#f4f5f8', '#ffffff'],
  'v12-dark': ['#151618', '#1e1f21'],
};
/** Each theme's ink: its text, its off knob (dark on light, white on dark) and its hero rim. */
const INK: Record<string, { text: string; knob: string; dir: number }> = {
  'v12-light': { text: '#1e1f21', knob: '#1e1f21', dir: -1 },
  'v12-dark': { text: '#eaebee', knob: '#ffffff', dir: 1 },
};

interface Ground {
  theme: string;
  name: string;
  color: string;
}

/** Every v12 ground a fill sits on: what each one paints. */
const GROUNDS: Ground[] = ['v12-light', 'v12-dark'].flatMap((t) => {
  const other = t === 'v12-light' ? 'v12-dark' : 'v12-light';
  const fixed = (prop: string) => {
    const v = v12Value(t, prop);
    return v.startsWith('#') ? v : v12Value(t, '--cds-surface');
  };
  return [
    { name: 'page', color: v12Value(t, '--cds-background') },
    { name: 'layer two', color: LAYERS[t][0] },
    { name: 'layer three', color: LAYERS[t][1] },
    {
      name: 'card, tile, side panel, popover',
      color: v12Value(t, '--cds-surface'),
    },
    { name: 'workspace, review app', color: v12Value(t, '--cds-surface') },
    { name: 'card in the workspace', color: fixed('--cds-surface-up') },
    {
      // A table's rows in the workspace: half its fill, half the content's step.
      name: 'data table in the workspace',
      color: mix(v12Value(t, '--cds-surface'), fixed('--cds-surface-up')),
    },
    {
      name: 'modal',
      color:
        t === 'v12-dark'
          ? v12Value(t, '--cds-surface-raised')
          : v12Value(t, '--cds-surface'),
    },
  ]
    .map((g): Ground => ({ theme: t, ...g }))
    .concat({
      // A zone of the other theme: its own ink, on its own base.
      theme: other,
      name: `zone on a ${t} page`,
      color: v12Value(other, '--cds-background'),
    });
});

describe('the v12 grounds', () => {
  it('names a color for every ground', () => {
    for (const g of GROUNDS) {
      expect(g.color, `${g.theme} ${g.name}`).toMatch(/^#[0-9a-f]{6}$/i);
    }
  });
});

describe('each migrated fill is its ratio off its ground', () => {
  const MIGRATED: [fill: string, step: Step][] = [
    ['the content switcher track', 'quiet'],
    ["inset tabs', vertical tabs' and a select list's track", 'quiet'],
    ["the toggle's off track", 'strong'],
    [
      "the slider's track (the track and knob shapes, the read-only bar)",
      'strong',
    ],
    ['a divider in a card, a tile, an options tile or a modal', 'line'],
    [
      'a divider in a side panel, a popover, a data table, a ghost page header or the workspace',
      'line',
    ],
    [
      "a data table's header, sort buttons and zebra stripes, a tearsheet's influencer",
      'quiet',
    ],
  ];
  for (const g of GROUNDS) {
    const { dir, text, knob } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    for (const [fill, name] of MIGRATED) {
      it(`${fill}, ${at}`, () => {
        const got = step(name, ground, dir);
        expect(contrast(got, ground)).toBeCloseTo(RATIO[name], 1);
        expect(contrast(got, ground)).toBeGreaterThanOrEqual(
          RATIO[name] - 0.01
        );
        // The theme's way: darker on light, lighter on dark.
        expect(Math.sign(oklch(got)[0] - oklch(ground)[0])).toBe(dir);
      });
    }

    it(`a line stays above every fill, ${at}`, () => {
      const line = contrast(step('line', ground, dir), ground);
      for (const name of ['quiet', 'standard', 'strong'] as Step[]) {
        expect(line).toBeGreaterThan(contrast(step(name, ground, dir), ground));
      }
    });

    it(`a raised row reads on its fill and keeps its ink, ${at}`, () => {
      // A data table's header and stripes, off the cells' fill: toward the ink,
      // 1.14:1 on every ground (a fixed raised step sat 1.00 to 1.10 off it).
      const raised = step('quiet', ground, dir);
      expect(contrast(raised, ground)).toBeGreaterThanOrEqual(
        RATIO.quiet - 0.01
      );
      expect(Math.sign(oklch(raised)[0] - oklch(ground)[0])).toBe(dir);
      expect(contrast(rgb(text), raised), 'its label').toBeGreaterThanOrEqual(
        7
      );
    });

    it(`the code well steps off its ground, away from the ink where there is room, ${at}`, () => {
      const [l] = oklch(ground);
      // Away from the ink while the ratio can be reached that way (light:
      // L <= 0.9550, lighter; dark: L >= 0.1913, darker), toward it past that.
      const room = dir < 0 ? l <= 0.955 : l >= 0.1913;
      const well = step('quiet', ground, dir, INSET);
      expect(contrast(well, ground), 'off its ground').toBeGreaterThanOrEqual(
        RATIO.quiet - 0.01
      );
      expect(contrast(well, ground)).toBeLessThan(RATIO.quiet + 0.05);
      expect(Math.sign(oklch(well)[0] - l)).toBe(room ? -dir : dir);
      expect(
        contrast(rgb(text), well),
        'the code on it'
      ).toBeGreaterThanOrEqual(7);
      // The well never reads as a selection or a raised row: it is the quiet step.
      expect(contrast(well, ground)).toBeLessThan(
        contrast(step('standard', ground, dir), ground)
      );
    });

    it(`the toggle's knob keeps 3:1 on its off track, ${at}`, () => {
      expect(
        contrast(rgb(knob), step('strong', ground, dir))
      ).toBeGreaterThanOrEqual(3);
    });

    it(`the selectors read on a selection track, ${at}`, () => {
      // The content switcher's, inset tabs', vertical tabs' and a select list's.
      const track = step('quiet', ground, dir);
      const tonal = step('standard', track, dir);
      // A divider on the track (a select list's) stays above every fill on it.
      const divider = contrast(step('line', track, dir), track);
      expect(divider, 'a divider over the tonal selector').toBeGreaterThan(
        contrast(tonal, track)
      );
      expect(
        contrast(tonal, track),
        'tonal on the track'
      ).toBeGreaterThanOrEqual(1.1);
      expect(contrast(rgb(text), tonal), 'its label').toBeGreaterThanOrEqual(
        4.5
      );
      // Hero: blue 60, with a blue 50 rim on dark; 3:1 or more off the track.
      const hero = Math.max(
        contrast(rgb('#0f62fe'), track),
        dir > 0 ? contrast(rgb('#4589ff'), track) : 0
      );
      expect(hero, 'hero on the track').toBeGreaterThanOrEqual(3);
      // Outlined: a lift off the track, quiet for the outline-led fill (the
      // default), standard for the full fill; its label stays text.
      for (const [fill, expr] of [
        ['outline-led', LIFT],
        ['full', LIFT_STANDARD],
      ] as const) {
        const outlined = step('quiet', track, dir, expr);
        expect(oklch(outlined)[0], `${fill}: lighter`).toBeGreaterThan(
          oklch(track)[0]
        );
        expect(
          contrast(outlined, track),
          `outlined ${fill} on the track`
        ).toBeGreaterThanOrEqual(1.1);
        expect(
          contrast(rgb(text), outlined),
          `outlined ${fill}: its label`
        ).toBeGreaterThanOrEqual(4.5);
        expect(divider, `a divider over outlined ${fill}`).toBeGreaterThan(
          contrast(outlined, track)
        );
        // Its hairline: the line step off its own fill, toward the ink, so
        // outlined stays distinct from tonal.
        const hairline = step('line', outlined, dir);
        expect(
          contrast(hairline, outlined),
          `outlined ${fill}: its hairline off its fill`
        ).toBeGreaterThanOrEqual(RATIO.line - 0.01);
        expect(
          Math.sign(oklch(hairline)[0] - oklch(outlined)[0]),
          `outlined ${fill}: its hairline toward the ink`
        ).toBe(dir);
        expect(
          contrast(hairline, outlined),
          `outlined ${fill}: its hairline over the tonal selector`
        ).toBeGreaterThan(contrast(tonal, track));
      }
    });
  }
});

/* ── fields ───────────────────────────────────────────────────────────── */

/** The last value a stylesheet names for a property on a rule naming the theme (as `v12Value`, for any sheet). */
function laneIn(css: string, theme: string, prop: string): string {
  let found: string | undefined;
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const v = m[2].match(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+);`))?.[1];
    if (
      v &&
      m[1]
        .split(',')
        .some(
          (sel) =>
            sel.replace(/['"]/g, '').includes(`[data-carbon-theme=${theme}]`) ||
            sel.trim() === `.cds--${theme}`
        )
    ) {
      found = v.trim();
    }
  }
  if (!found) {
    throw new Error(`no ${prop} for ${theme}`);
  }
  return found;
}

/** Carbon's gray ramp, and the half-step ladder the fields' edges are drawn on: a gray, or the sRGB middle of two. */
const GRAYS = [
  '#f4f4f4',
  '#e0e0e0',
  '#c6c6c6',
  '#a8a8a8',
  '#8d8d8d',
  '#6f6f6f',
  '#525252',
  '#393939',
  '#262626',
  '#161616',
];
const LADDER = GRAYS.flatMap((g, i) => [
  oklch(rgb(g))[0],
  ...(i < GRAYS.length - 1 ? [oklch(rgb(mix(g, GRAYS[i + 1])))[0]] : []),
]);
/** A ladder step in the v12 neutral (OKLCH chroma 0.004, hue 262), as the screen shows it (8 bits a channel). */
const neutral = (l: number): Rgb =>
  toSrgb([l, 0.004, (262 * Math.PI) / 180]).map(
    (v) => Math.round(v * 255) / 255
  ) as Rgb;
/** The lightness (0 to 1) a token names: `oklch(34.46% 0.004 262deg)`. */
const tokenL = (token: string) =>
  parseFloat(token.match(/oklch\(([\d.]+)%/)?.[1] ?? 'NaN') / 100;
/** The ladder step toward the ink from a fill whose contrast is nearest the target. */
function nearestStep(fill: Rgb, dir: number, target: number): number {
  const lf = oklch(fill)[0];
  return LADDER.filter((l) => Math.sign(l - lf) === dir).sort(
    (a, b) =>
      Math.abs(contrast(neutral(a), fill) - target) -
      Math.abs(contrast(neutral(b), fill) - target)
  )[0];
}
const TARGETS = [
  ['', 1.4],
  ['-hover', 2.0],
  ['-press', 3.0],
] as const;

/** The contained list's band: Carbon's `$layer-background` in v12 light and dark. */
const BAND: Record<string, string> = {
  'v12-light': '#ffffff',
  'v12-dark': '#161616',
};

const fieldFill = compile(
  path.join(packages, 'v12-styles/src/styles/_field-fill.scss')
);

interface FieldGround extends Ground {
  edge: (suffix: string) => string;
  /** The field's fill steps toward the ink (the contained list's band), not away from it. */
  towardInk?: boolean;
}

/** Every ground a field sits on, and the edge tokens it names. */
const FIELD_GROUNDS: FieldGround[] = ['v12-light', 'v12-dark'].flatMap((t) => {
  const { dir } = INK[t];
  const card = v12Value(t, '--cds-surface');
  const modal = t === 'v12-dark' ? v12Value(t, '--cds-surface-raised') : card;
  // The influencer: the quiet step off the tearsheet's fill, toward the ink.
  const influencer = hex(step('quiet', rgb(modal), dir));
  const named = (k: string) => (suffix: string) =>
    v12Value(t, `--cds-surface-${k}field-edge${suffix}`);
  return [
    {
      name: 'page',
      color: v12Value(t, '--cds-background'),
      edge: (suffix: string) =>
        laneIn(fieldFill, t, `--cds-field-edge${suffix}`),
    },
    {
      name: 'card, tile, side panel, popover',
      color: card,
      edge: named(''),
    },
    { name: 'modal, tearsheet', color: modal, edge: named('') },
    {
      name: "a tearsheet's influencer",
      color: influencer,
      edge: named('influencer-'),
    },
    {
      name: "the contained list's band",
      color: BAND[t],
      edge: named('band-'),
      towardInk: true,
    },
  ].map((g) => ({ theme: t, ...g }));
});

describe('fields are the inset quiet step off every ground, their edges the ladder', () => {
  for (const g of FIELD_GROUNDS) {
    const { dir, text } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;
    const [l] = oklch(ground);
    // Away from the ink while the ratio can be reached that way, toward it past that.
    const room = dir < 0 ? l <= 0.955 : l >= 0.1913;
    // The band's field steps toward the ink; every other ground's away from it, where there is room.
    const fill = step(
      'quiet',
      ground,
      dir,
      g.towardInk ? EXPR.quiet : INSET,
      g.towardInk
    );

    it(`a field's fill is 1.14:1 off its ground, ${
      g.towardInk ? 'toward the ink' : 'away from the ink where there is room'
    }, ${at}`, () => {
      expect(contrast(fill, ground)).toBeGreaterThanOrEqual(RATIO.quiet - 0.01);
      expect(contrast(fill, ground)).toBeLessThan(RATIO.quiet + 0.05);
      expect(Math.sign(oklch(fill)[0] - l)).toBe(
        g.towardInk || !room ? dir : -dir
      );
      // Quiet: never as strong as a selection.
      expect(contrast(fill, ground)).toBeLessThan(
        contrast(step('standard', ground, dir), ground)
      );
      expect(contrast(rgb(text), fill), 'its text').toBeGreaterThanOrEqual(7);
    });

    it(`a field's edge is the ladder step nearest 1.40, 2.0 and 3.0:1 off its fill, ${at}`, () => {
      const q = fill.map((v) => Math.round(v * 255) / 255) as Rgb;
      const seen: number[] = [];
      for (const [suffix, target] of TARGETS) {
        const token = tokenL(g.edge(suffix));
        // The step on the ladder nearest the target, or a tie with it (within 0.01:1 of its distance):
        // the dark page keeps gray 80–90 at rest, 0.004 behind gray 80, so a v11 zone in it is unchanged.
        const dist = (l: number) => Math.abs(contrast(neutral(l), q) - target);
        expect(dist(token), `the edge${suffix}`).toBeLessThanOrEqual(
          dist(nearestStep(q, dir, target)) + 0.01
        );
        const ratio = contrast(neutral(token), q);
        expect(Math.abs(ratio - target), `${target}:1`).toBeLessThan(
          0.12 * target
        );
        // Toward the ink from the fill, so it reads as an edge on the fill.
        expect(Math.sign(oklch(neutral(token))[0] - oklch(q)[0])).toBe(dir);
        seen.push(ratio);
      }
      // Each state steps off the one before it.
      expect(seen[1]).toBeGreaterThan(seen[0] + 0.25);
      expect(seen[2]).toBeGreaterThan(seen[1] + 0.25);
    });
  }

  it("v12 dark's page field is the inset step off its page", () => {
    const page = rgb(v12Value('v12-dark', '--cds-background'));
    const want = step('quiet', page, 1, INSET);
    const got = rgb(laneIn(surface, 'v12-dark', '--cds-field'));
    got.forEach((v, i) => expect(v * 255).toBeCloseTo(want[i] * 255, -0.5));
    expect(contrast(got, page)).toBeGreaterThanOrEqual(RATIO.quiet - 0.01);
    // A near-black page leaves no room below the field, so it steps up.
    expect(oklch(got)[0]).toBeGreaterThan(oklch(page)[0]);
  });

  it("the contained list's band keeps its field apart from it on every ground it sits on", () => {
    // The field's fill off the band (1.14:1), where off the page it was level with it
    // (1.00 on the dark page and on a light card or modal).
    for (const t of ['v12-light', 'v12-dark']) {
      const band = rgb(BAND[t]);
      const field = step('quiet', band, INK[t].dir, EXPR.quiet, true);
      expect(contrast(field, band)).toBeGreaterThanOrEqual(RATIO.quiet - 0.01);
    }
  });

  it("the contained list's band field steps toward the ink, in the gray family: #eff0f3 on the light band, #212224 on the dark", () => {
    // The lightness is the neutral step's (#f0f0f0, the inset step it was on white; #222222 on #161616):
    // the family's chroma and hue are carried at the same OKLab L, so the ratio is the quiet step's.
    const light = rgb(BAND['v12-light']);
    const neutralLight = step('quiet', light, -1, EXPR.quiet);
    expect(hex(neutralLight)).toBe('#f0f0f0');
    expect(hex(neutralLight)).toBe(hex(step('quiet', light, -1, INSET)));
    const tinted = step('quiet', light, -1, EXPR.quiet, true);
    expect(hex(tinted)).toBe('#eff0f3');
    expect(oklch(tinted)[0]).toBeCloseTo(oklch(neutralLight)[0], 4);
    const dark = rgb(BAND['v12-dark']);
    const neutralDark = step('quiet', dark, 1, EXPR.quiet);
    expect(hex(neutralDark)).toBe('#222222');
    const fill = step('quiet', dark, 1, EXPR.quiet, true);
    expect(hex(fill)).toBe('#212224');
    expect(oklch(fill)[0]).toBeCloseTo(oklch(neutralDark)[0], 4);
    expect(contrast(fill, dark)).toBeCloseTo(1.14, 2);
    // The inset step it was is darker than the band (#030303), not lighter.
    expect(oklch(step('quiet', dark, 1, INSET))[0]).toBeLessThan(
      oklch(dark)[0]
    );
    expect(oklch(fill)[0]).toBeGreaterThan(oklch(dark)[0]);
  });

  describe("the contained list's band field is in the gray family, on each ground the band sits on", () => {
    // The band paints Carbon's `$layer-background` (white, #161616) on every ground, so its field is one
    // color a theme; each context is the ground behind the list, and the field must read as one of the
    // family's grays beside what is around it. Hue is within 5 degrees of the family where the chroma is
    // nonzero, on the color before the screen rounds it to 8 bits.
    const family = (t: string) => {
      const band = rgb(BAND[t]);
      const fill = step('quiet', band, INK[t].dir, EXPR.quiet, true);
      const [L, C, H] = oklch(fill);
      return { band, fill, L, C, deg: ((H * 180) / Math.PI + 360) % 360 };
    };
    const around: Record<string, [string, string][]> = {
      'v12-light': [
        ['page', v12Value('v12-light', '--cds-background')],
        ['card', v12Value('v12-light', '--cds-surface')],
        ['modal', v12Value('v12-light', '--cds-surface')],
      ],
      'v12-dark': [
        ['page', v12Value('v12-dark', '--cds-background')],
        ['card', v12Value('v12-dark', '--cds-surface')],
        ['modal', v12Value('v12-dark', '--cds-surface-raised')],
      ],
    };
    for (const t of ['v12-light', 'v12-dark']) {
      for (const [name, ground] of around[t]) {
        it(`${t}, band on a ${name} (${ground}): the family's hue and chroma, the quiet ratio, the same lightness`, () => {
          const { band, fill, L, C, deg } = family(t);
          expect(Math.abs(deg - 262), 'hue, degrees').toBeLessThan(5);
          expect(C, 'chroma').toBeCloseTo(0.004, 4);
          // Unchanged against the neutral it was: the same OKLab lightness, so the same 1.14:1.
          const was = step('quiet', band, INK[t].dir, EXPR.quiet);
          expect(L).toBeCloseTo(oklch(was)[0], 5);
          expect(contrast(fill, band)).toBeCloseTo(1.14, 2);
          // As the screen shows it (8 bits a channel), still 1.14 and within a rounding of the family.
          const shown = fill.map((v) => Math.round(v * 255) / 255) as Rgb;
          expect(contrast(shown, band)).toBeGreaterThanOrEqual(1.13);
          expect(contrast(shown, band)).toBeLessThanOrEqual(1.15);
          // Nearer the family than the neutral it was (a hair of chroma, in the family's direction).
          expect(oklch(shown)[1]).toBeGreaterThan(0.002);
          // The ground behind the list is the family's: the field sits beside it, within a few of its levels.
          const behind = rgb(ground);
          const [, bc] = oklch(behind);
          expect(bc, `${name} is a family gray`).toBeGreaterThan(0.002);
          expect(Math.abs(C - bc), 'chroma off the ground behind').toBeLessThan(
            0.002
          );
        });
      }
    }

    it('the edges stay the ladder steps nearest 1.40, 2.0 and 3.0:1 off the family-tinted fill', () => {
      for (const t of ['v12-light', 'v12-dark']) {
        const { fill } = family(t);
        const q = fill.map((v) => Math.round(v * 255) / 255) as Rgb;
        TARGETS.forEach(([k, target]) => {
          const token = tokenL(
            v12Value(t, `--cds-surface-band-field-edge${k}`)
          );
          const dist = (l: number) =>
            Math.abs(contrast(neutral(l), q) - target);
          // The nearest step on the ladder, or a tie with it (within 0.01:1 of its distance).
          expect(dist(token), `${t} edge${k}`).toBeLessThanOrEqual(
            dist(nearestStep(q, INK[t].dir, target)) + 0.01
          );
        });
      }
    });
  });

  it("the contained list's band field, off the ground behind the list", () => {
    // Dark: about 1.24 off the page, 1.06 off a card and 1.04 off a modal. Light: 1.09, 1.05, 1.05.
    const behind: Record<string, [string, number][]> = {
      'v12-light': [
        [v12Value('v12-light', '--cds-background'), 1.09],
        [v12Value('v12-light', '--cds-surface'), 1.05],
        [v12Value('v12-light', '--cds-surface'), 1.05],
      ],
      'v12-dark': [
        [v12Value('v12-dark', '--cds-background'), 1.24],
        [v12Value('v12-dark', '--cds-surface'), 1.06],
        [v12Value('v12-dark', '--cds-surface-raised'), 1.04],
      ],
    };
    for (const [t, grounds] of Object.entries(behind)) {
      const fill = step('quiet', rgb(BAND[t]), INK[t].dir, EXPR.quiet, true);
      for (const [color, want] of grounds) {
        expect(contrast(fill, rgb(color)), `${t} ${color}`).toBeCloseTo(
          want,
          1
        );
        expect(
          Math.abs(contrast(fill, rgb(color)) - want),
          `${t} ${color}`
        ).toBeLessThan(0.02);
      }
    }
  });

  it("the dark band's field edges are the ladder steps nearest 1.40, 2.0 and 3.0:1 off its #212224 fill", () => {
    // The family-tinted fill (#212224: #222222's lightness, in the gray family).
    const fill = rgb('#212224');
    // gray 80, 70 and 60 of the v12 neutral (the influencer's), 1.38, 2.03 and 3.16:1 off the field.
    const want = [34.46, 43.86, 54.17];
    const seen = ['', '-hover', '-press'].map((k, i) => {
      const token = v12Value('v12-dark', `--cds-surface-band-field-edge${k}`);
      expect(tokenL(token) * 100, `band edge${k}`).toBeCloseTo(want[i], 2);
      // The nearest ladder step, by the ladder method.
      expect(tokenL(token)).toBeCloseTo(nearestStep(fill, 1, TARGETS[i][1]), 3);
      return contrast(neutral(tokenL(token)), fill);
    });
    expect(seen[0]).toBeCloseTo(1.38, 1);
    expect(seen[1]).toBeCloseTo(2.03, 1);
    expect(seen[2]).toBeCloseTo(3.16, 1);
    // The light band's edges are unchanged, gray 20–30, 40 and 50.
    expect(
      ['', '-hover', '-press'].map((k) =>
        v12Value('v12-light', `--cds-surface-band-field-edge${k}`)
      )
    ).toEqual([
      'oklch(86.69% 0.004 262deg)',
      'oklch(73.16% 0.004 262deg)',
      'oklch(64.34% 0.004 262deg)',
    ]);
  });
});

/* ── a read-only field's edge ─────────────────────────────────────────── */

describe("a read-only field's edge at rest is the line step off its ground", () => {
  for (const g of FIELD_GROUNDS) {
    const { dir } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    it(`1.27:1 off the ground, toward the ink, ${at}`, () => {
      const edge = step('line', ground, dir);
      expect(contrast(edge, ground)).toBeGreaterThanOrEqual(RATIO.line - 0.01);
      expect(contrast(edge, ground)).toBeLessThan(RATIO.line + 0.02);
      expect(Math.sign(oklch(edge)[0] - oklch(ground)[0])).toBe(dir);
      // A line stays above the field's quiet fill step on the same ground.
      expect(contrast(edge, ground)).toBeGreaterThan(RATIO.quiet + 0.1);
    });

    it(`hover and press stay the ladder's, each above the rest edge, ${at}`, () => {
      const rest = contrast(step('line', ground, dir), ground);
      for (const suffix of ['-hover', '-press']) {
        expect(
          contrast(neutral(tokenL(g.edge(suffix))), ground),
          `${suffix} off the ground`
        ).toBeGreaterThan(rest);
      }
    });
  }

  const textInput = split(
    compile(path.join(components, 'TextInput/components/text-input.scss'))
  );
  const readonlyField =
    '.cds-text-input--readonly:not(.cds-text-input--ghost, .cds-text-input--disabled, .cds-select--inline, .cds-dropdown--inline) .cds-text-input__field';

  it('an inline Select or Dropdown stays without a hairline at rest when read-only', () => {
    // Their inline rules clear the edge at a lower specificity than the read-only rule, so the read-only rule has to leave them out.
    for (const inline of ['.cds-select--inline', '.cds-dropdown--inline']) {
      expect(readonlyField).toContain(inline);
    }
    const select = split(
      compile(path.join(components, 'Select/components/select.scss'))
    );
    const dropdown = split(
      compile(path.join(components, 'Dropdown/components/dropdown.scss'))
    );
    expect(
      declared(
        select.fixed,
        '.cds-select--inline .cds-text-input__field',
        '--tf-edge'
      )
    ).toEqual(['transparent']);
    expect(
      declared(
        dropdown.fixed,
        '.cds-dropdown--inline .cds-text-input__field',
        '--tf-edge'
      )
    ).toEqual(['transparent']);
  });

  it('the shared field class draws it in the v12 themes, and keeps the ladder step without relative color', () => {
    const [edge, ...more] = declared(
      textInput.relative,
      readonlyField,
      '--tf-edge'
    );
    expect(more).toEqual([]);
    expect(lightness(edge)).toBe(EXPR.line);
    expect(edge).toContain('oklab(from var(--cds-ground,');
    // Without relative color the read-only edge is the field's own (the ladder step, then `$border-subtle`).
    expect(declared(textInput.fixed, readonlyField, '--tf-edge')).toEqual([]);
    expect(
      declared(textInput.fixed, '.cds-text-input__field', '--tf-edge')[0]
    ).toBe(`var(--cds-field-edge, ${theme('$border-subtle')})`);
    // A ghost frame and a disabled field keep their none, and the rule names neither.
    expect(readonlyField).toContain(
      ':not(.cds-text-input--ghost, .cds-text-input--disabled'
    );
  });

  it('reads the ground the field sits on, so every ground takes it (the band and the influencer publish theirs)', () => {
    // The step is solved off the nearest `--cds-ground`, on the field's own element.
    const [edge] = declared(textInput.relative, readonlyField, '--tf-edge');
    expect(
      edge.startsWith('color(from color(from oklab(from var(--cds-ground,')
    ).toBe(true);
  });

  it('hover and press draw on the ::after, as before, so the read-only edge changes only at rest', () => {
    for (const k of ['hover', 'press']) {
      expect(textInput.fixed).toMatch(
        new RegExp(`--tf-edge:\\s*var\\(\\s*--cds-field-edge-${k},`)
      );
    }
    // The rule that sets the read-only edge sits on the field, which the ::after inherits and its own steps override.
    expect(readonlyField.endsWith('.cds-text-input__field')).toBe(true);
  });

  it('a multi-field input takes it on its own edge', () => {
    const multi = split(
      compile(
        path.join(components, 'TextInput/components/multi-field-input.scss')
      )
    );
    const segment =
      '.cds-multi-field.cds-text-input--readonly:not(.cds-text-input--disabled) .cds-multi-field__segment';
    expect(lightness(declared(multi.relative, segment, '--mf-rest')[0])).toBe(
      EXPR.line
    );
    expect(declared(multi.fixed, segment, '--mf-rest')).toEqual([]);
    // The segment's rest hairline reads it, and falls back to the ladder step and then Carbon's hairline.
    expect(multi.fixed).toContain(
      `var(--mf-rest, var(--cds-field-edge, ${theme('$border-subtle')}))`
    );
  });
});

/* ── the fallback: today's values without relative color ─────────────── */

const SUPPORTS =
  '@supports (color: oklab(from red l a b)) and (width: calc(1px * pow(2, 2)))';

/** A stylesheet split in two: outside the relative color blocks, and inside them. */
function split(css: string): { fixed: string; relative: string } {
  let fixed = '';
  let relative = '';
  let at = 0;
  for (;;) {
    const start = css.indexOf(SUPPORTS, at);
    if (start < 0) {
      break;
    }
    fixed += css.slice(at, start);
    let depth = 0;
    let end = css.indexOf('{', start);
    for (; end < css.length; end++) {
      if (css[end] === '{') {
        depth++;
      }
      if (css[end] === '}' && --depth === 0) {
        break;
      }
    }
    relative += css.slice(css.indexOf('{', start) + 1, end);
    at = end + 1;
  }
  return { fixed: fixed + css.slice(at), relative };
}

/** A selector list's selectors (commas inside `:is()` and the like don't split). */
function topLevel(list: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of list) {
    depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
    if (ch === ',' && depth === 0) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  return [...out, cur.trim()];
}

/** The v12 themes' scopes and the v11 themes', as they compile (`ground.v12`). */
const V12 =
  ':is([data-carbon-theme=v12-light], [data-carbon-theme=v12-dark], .cds--v12-light, .cds--v12-dark)';
const V11 =
  ':not(:is([data-carbon-theme=white], [data-carbon-theme=g10], [data-carbon-theme=g90], [data-carbon-theme=g100], .cds--white, .cds--g10, .cds--g90, .cds--g100))';

/** The switch the nearest theme scope sets (styles/_grounds.scss). */
const GATE = '@container style(--cds-ground-on: 1)';
/** A selector without its v12 scope: not a v11 scope itself (`.x:not(…)`, in the gate) or a v12 one (`.x:is(…)`). */
const unscoped = (selector: string) =>
  selector.replace(V11, '').replace(V12, '');

/** Every style rule in a stylesheet, with the at-rules round it. */
function walk(
  css: string
): { at: string[]; selectors: string[]; body: string }[] {
  const out: { at: string[]; selectors: string[]; body: string }[] = [];
  const stack: string[] = [];
  let start = 0;
  for (let i = 0; i < css.length; i++) {
    if (css[i] === '{') {
      const prelude = css.slice(start, i).trim();
      const close = css.indexOf('}', i);
      const open = css.indexOf('{', i + 1);
      if (!prelude.startsWith('@') && (open < 0 || close < open)) {
        out.push({
          at: [...stack],
          selectors: topLevel(prelude),
          body: css.slice(i + 1, close),
        });
        i = close;
      } else {
        stack.push(prelude);
      }
      start = i + 1;
    } else if (css[i] === '}') {
      stack.pop();
      start = i + 1;
    } else if (css[i] === ';' && !stack.length) {
      start = i + 1;
    }
  }
  return out;
}

/** A property's values on a rule whose selector list includes `selector` (in the v12 scope or not). */
function declared(css: string, selector: string, prop: string): string[] {
  return (
    [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((m) =>
        topLevel(m[1])
          .map(unscoped)
          // A long :not() list compiles across lines.
          .map((sel) => sel.replace(/\s+/g, ' '))
          .includes(selector)
      )
      .flatMap((m) =>
        [
          ...m[2].matchAll(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+);`, 'g')),
        ].map((d) => d[1].trim())
      )
      // The v12 scope writes a rule twice (in the gate, and on a v12 scope): one value.
      .filter((v, i, all) => all.indexOf(v) === i)
  );
}

const theme = (name: string) =>
  compile(
    null,
    `@use '@carbon/react/scss/theme'; a { b: #{theme.${name}}; }`
  ).match(/b: (.*);/)?.[1] ?? '';

/** What a stepped ground steps off: the ground it sits on (`--cds-ground-step-from`), else the fixed one. */
const STEP_FROM =
  'var(--cds-ground-step-from, var(--cds-ground-base, var(--cds-background, #ffffff)))';

/** The step inside a relative value that wraps it (`oklch(from <step> l …)`). */
const inner = (value: string) => lightness(value.replace(/^oklch\(from /, ''));

describe('without relative color, the fills are today’s', () => {
  it("vertical tabs' scroll edges are the track", () => {
    const css = split(
      compile(path.join(components, 'Tabs/components/vertical-tabs.scss'))
    );
    const list = '.vtabs__list:not(.vtabs__list--ghost, .vtabs__list--line)';
    expect(declared(css.fixed, '.vtabs__list', '--vtabs-fade')).toEqual([
      `var(--cds-surface, ${theme('$layer')})`,
    ]);
    expect(declared(css.fixed, list, '--vtabs-fade')).toEqual([]);
    expect(declared(css.relative, list, '--vtabs-fade')).toEqual(
      declared(css.relative, `${list} .sel.vtabs__track`, '--cds-ground')
    );
  });

  it("a code snippet's well is the fixed code fill, the inset quiet step off its ground with relative color", () => {
    const css = split(
      compile(path.join(components, 'CodeSnippet/components/code-snippet.scss'))
    );
    // Today's fill, wherever the grounds don't apply: the kit's code fill.
    expect(
      declared(css.fixed, '.cds-snippet-inline', '--cds-snippet-fill')
    ).toEqual(['var(--cds-surface-code)']);
    expect(declared(css.fixed, '.cds-snippet', '--cds-snippet-fill')).toEqual([
      'var(--cds-surface-code)',
      'var(--_snippet-well, var(--cds-surface-code))',
    ]);
    expect(declared(css.fixed, '.cds-snippet', 'background-color')).toEqual([
      'var(--cds-snippet-fill)',
    ]);
    // In the v12 themes it reads the ground it publishes: the inset quiet step off the fixed ground.
    expect(declared(css.fixed, '.cds-snippet', '--_snippet-well')).toEqual([
      'var(--cds-ground)',
    ]);
    expect(declared(css.fixed, '.cds-snippet', '--cds-ground')).toEqual([
      'var(--cds-surface-code)',
    ]);
    const [well, ...more] = declared(
      css.relative,
      '.cds-snippet',
      '--cds-ground'
    );
    expect(more).toEqual([]);
    expect(lightness(well)).toBe(INSET);
    expect(well).toContain(`oklab(from ${STEP_FROM}`);
    // Not a field's own rule: it paints nothing but the well.
    expect(css.relative).not.toContain('--cds-surface-code');
  });

  it("the toggle's off track is the fixed step per ground", () => {
    const css = split(
      compile(path.join(components, 'Toggle/components/toggle.scss'))
    );
    expect(declared(css.fixed, '.cds-toggle__track', '--_off-track')).toContain(
      theme('$toggle-off')
    );
    const [off] = declared(css.relative, '.cds-toggle__track', '--_off-track');
    expect(lightness(off)).toBe(EXPR.strong);
    const [tonal] = declared(
      css.relative,
      '.cds-toggle--tonal .cds-toggle__track',
      '--_off-track'
    );
    expect(inner(tonal)).toBe(EXPR.strong);
  });

  /** The fields' edges a surface names in the v12 themes: the ground's own ladder steps. */
  const EDGES = (name: string) =>
    ['', '-hover', '-press'].map((k) => `var(--cds-${name}-field-edge${k})`);

  const fieldSurfaces: [file: string, selector: string][] = [
    ['Card/components/card.scss', '.cds-kit-card'],
    ['Tile/components/tile.scss', '.cds-kit-tile'],
    ['OptionsTile/components/options-tile.scss', '.cds-options-tile'],
    ['Popover/components/popover.scss', '.cds-popover'],
  ];
  for (const [file, selector] of fieldSurfaces) {
    it(`the fields on ${selector} are the surface's fixed field and edges, the inset quiet step and the ladder with relative color`, () => {
      const css = split(compile(path.join(components, file)));
      // Today's: the surface's field token, and the page's edges (none named here).
      expect(declared(css.fixed, selector, '--cds-field-fill')).toEqual([
        'var(--cds-surface-field)',
      ]);
      for (const k of ['', '-hover', '-press']) {
        expect(declared(css.fixed, selector, `--cds-field-edge${k}`)).toEqual(
          []
        );
      }
      const [fill, ...more] = declared(
        css.relative,
        selector,
        '--cds-field-fill'
      );
      expect(more).toEqual([]);
      expect(lightness(fill)).toBe(INSET);
      expect(fill).toContain('oklab(from var(--cds-ground,');
      expect(
        ['', '-hover', '-press'].map(
          (k) => declared(css.relative, selector, `--cds-field-edge${k}`)[0]
        )
      ).toEqual(EDGES('surface'));
    });
  }

  it("a tearsheet's influencer is the fixed raised step, the quiet step off the tearsheet with relative color", () => {
    const css = split(
      compile(path.join(components, 'Tearsheet/components/tearsheet.scss'))
    );
    const influencer = '.cds-tearsheet__influencer';
    expect(declared(css.fixed, influencer, 'background-color')).toEqual([
      `var(--cds-surface-raised, ${theme('$layer-02')})`,
    ]);
    const [step] = declared(css.relative, influencer, 'background-color');
    expect(lightness(step)).toBe(EXPR.quiet);
    expect(step).toContain('oklab(from var(--cds-ground-base');
  });

  it("the side panel's fields take the same fill and edges, from its own stylesheet", () => {
    const css = split(
      compile(path.join(components, 'SidePanel/components/side-panel.scss'))
    );
    expect(declared(css.fixed, '.cds-side-panel', '--cds-field-fill')).toEqual([
      'var(--cds-surface-field)',
    ]);
    expect(
      lightness(
        declared(css.relative, '.cds-side-panel', '--cds-field-fill')[0]
      )
    ).toBe(INSET);
    expect(
      ['', '-hover', '-press'].map(
        (k) =>
          declared(css.relative, '.cds-side-panel', `--cds-field-edge${k}`)[0]
      )
    ).toEqual(EDGES('surface'));
  });

  it("a modal's fields keep its fixed field and edges, and take the inset quiet step and the surface's ladder with relative color", () => {
    const css = split(
      compile(path.join(components, 'Modal/components/modal.scss'))
    );
    const container = '.cds-modal__container';
    expect(declared(css.fixed, container, '--cds-field-fill')).toEqual([
      'var(--cds-modal-field)',
    ]);
    expect(declared(css.fixed, container, '--cds-field-edge')).toEqual([
      'var(--cds-modal-field-edge)',
    ]);
    expect(
      lightness(declared(css.relative, container, '--cds-field-fill')[0])
    ).toBe(INSET);
    expect(
      ['', '-hover', '-press'].map(
        (k) => declared(css.relative, container, `--cds-field-edge${k}`)[0]
      )
    ).toEqual(EDGES('surface'));
  });

  it("a tearsheet's fields, and its influencer's, step off the fill they sit on", () => {
    const css = split(
      compile(path.join(components, 'Tearsheet/components/tearsheet.scss'))
    );
    for (const [selector, edges] of [
      ['.cds-tearsheet__container', 'surface'],
      ['.cds-tearsheet__influencer', 'surface-influencer'],
    ]) {
      const [fill, ...more] = declared(
        css.relative,
        selector,
        '--cds-field-fill'
      );
      expect(more).toEqual([]);
      expect(lightness(fill), selector).toBe(INSET);
      expect(fill).toContain('oklab(from var(--cds-ground,');
      expect(
        ['', '-hover', '-press'].map(
          (k) => declared(css.relative, selector, `--cds-field-edge${k}`)[0]
        ),
        selector
      ).toEqual(EDGES(edges));
    }
    // The fixed field is whatever the surface set: the tearsheet adds none of its own.
    expect(
      declared(css.fixed, '.cds-tearsheet__influencer', '--cds-field-fill')
    ).toEqual([]);
    // The influencer is a ground itself, the quiet step off the tearsheet, so its fields step off it.
    expect(
      lightness(
        declared(css.relative, '.cds-tearsheet__influencer', '--cds-ground')[0]
      )
    ).toBe(EXPR.quiet);
  });

  it("a modal's field edge follows the zone it is in", () => {
    const css = compile(path.join(components, 'Modal/components/modal.scss'));
    // (After its own, with relative color, the surface's ladder: `fields-on-ground`.)
    expect(declared(css, '.cds-modal__container', '--cds-field-edge')).toEqual([
      'var(--cds-modal-field-edge)',
      'var(--cds-surface-field-edge)',
    ]);
    // Every theme scope, a zone too, names its own page edge…
    const zones = [...css.matchAll(/:where\(([^)]*)\)\s*\{([^}]*)\}/g)].find(
      (m) => m[2].includes('--cds-modal-field-edge')
    );
    expect(zones?.[2]).toContain(
      '--cds-modal-field-edge: var(--cds-field-edge)'
    );
    for (const scope of [
      '[data-carbon-theme=v12-light]',
      '[data-carbon-theme=v12-dark]',
      '.cds--v12-light',
      '.cds--v12-dark',
    ]) {
      expect(zones?.[1].split(',').map((s) => s.trim())).toContain(scope);
    }
    // …and v12 dark the steps on the ladder nearest 1.40, 2.0 and 3.0:1 on
    // its modal field: rest, hover and press each a step further off it.
    const edges = ['', '-hover', '-press'].map(
      (k) => declared(css, '.cds--v12-dark', `--cds-modal-field-edge${k}`)[0]
    );
    expect(edges).toEqual([
      'oklch(39.42% 0.004 262deg)',
      'oklch(43.86% 0.004 262deg)',
      'oklch(54.17% 0.004 262deg)',
    ]);
    for (const k of ['-hover', '-press']) {
      expect(zones?.[2]).toContain(
        `--cds-modal-field-edge${k}: var(--cds-field-edge${k})`
      );
      expect(
        declared(css, '.cds-modal__container', `--cds-field-edge${k}`)
      ).toEqual([
        `var(--cds-modal-field-edge${k})`,
        `var(--cds-surface-field-edge${k})`,
      ]);
    }
    // The modal's field: the raised fill with 4.2% of the text, in OKLab.
    const [fl, fa, fb] = [0.2926, -0.0004, -0.004];
    const field = toSrgb([fl, Math.hypot(fa, fb), Math.atan2(fb, fa)]);
    const ratios = [0.3942, 0.4386, 0.5417].map((l) =>
      contrast(toSrgb([l, 0.004, (262 * Math.PI) / 180]), field)
    );
    expect(ratios[0]).toBeGreaterThan(1.4);
    expect(ratios[1]).toBeGreaterThan(ratios[0] + 0.25);
    expect(ratios[2]).toBeGreaterThan(ratios[1] + 0.25);
  });

  it("a popover's divider is the line step off its fill; its edge keeps its own", () => {
    const css = split(
      compile(path.join(components, 'Popover/components/popover.scss'))
    );
    const content = '.cds-popover__content';
    expect(declared(css.fixed, content, '--cds-surface-divider')).toEqual([]);
    const [line] = declared(css.relative, content, '--cds-surface-divider');
    expect(lightness(line)).toBe(EXPR.line);
    expect(line).toContain('oklab(from var(--cds-ground,');
    expect(
      declared(css.relative, '.cds-popover', '--cds-surface-divider')
    ).toEqual([]);
  });

  it("a select list's divider is the fixed hairline, the line step off its track", () => {
    const css = split(
      compile(path.join(components, 'SelectList/components/select-list.scss'))
    );
    const divider = '.sel.sl:not(.sel--ghost) .sl__divider';
    expect(declared(css.fixed, '.sl__divider', 'background')).toEqual([
      theme('$border-subtle'),
    ]);
    expect(declared(css.fixed, divider, 'background-color')).toEqual([]);
    const [line] = declared(css.relative, divider, 'background-color');
    expect(lightness(line)).toBe(EXPR.line);
    expect(line).toContain('oklab(from var(--cds-ground,');
  });

  it("every field is the text input's: the Select reads the same edge ladder, rest through press", () => {
    const input = split(
      compile(path.join(components, 'TextInput/components/text-input.scss'))
    );
    // The field's edge: the ladder's rest step, then hover and press, each with Carbon's
    // hairline as the fallback where a theme names no ladder.
    expect(
      declared(input.fixed, '.cds-text-input__field', '--tf-edge')[0]
    ).toBe(`var(--cds-field-edge, ${theme('$border-subtle')})`);
    for (const k of ['hover', 'press']) {
      expect(input.fixed).toMatch(
        new RegExp(`--tf-edge:\\s*var\\(\\s*--cds-field-edge-${k},`)
      );
    }
    // The Select paints no edge of its own but the inline Select's transparent one at rest: its field
    // is the text input's, by class, so the ladder is the one every field reads.
    const select = fs
      .readFileSync(
        path.join(components, 'Select/components/select.scss'),
        'utf8'
      )
      .replace(/\/\*[\s\S]*?\*\//g, '');
    expect(select).not.toContain('field-edge');
    expect(select.match(/--tf-edge:\s*([^;]+);/g)).toEqual([
      '--tf-edge: transparent;',
    ]);
    const tsx = fs.readFileSync(
      path.join(components, 'Select/components/Select.tsx'),
      'utf8'
    );
    expect(tsx).toContain(
      'className="cds-text-input__field cds-select__field"'
    );
  });

  it("the contained list's band is a ground, and its field steps off it toward the ink", () => {
    const css = split(
      compile(
        path.join(components, 'ContainedList/components/contained-list.scss')
      )
    );
    for (const selector of [
      '.cds-contained-list--on-page .cds-contained-list__header',
      '.cds-contained-list__search',
    ]) {
      // The band keeps its fixed `$layer-background`, and publishes it as the ground.
      expect(declared(css.fixed, selector, 'background')).toEqual([
        theme('$layer-background'),
      ]);
      expect(declared(css.fixed, selector, '--cds-ground')).toEqual([
        theme('$layer-background'),
      ]);
      // The band's field steps toward the ink, not away from it (the inset step it was).
      expect(
        lightness(declared(css.relative, selector, '--cds-field-fill')[0]),
        selector
      ).toBe(EXPR.quiet);
      expect(
        declared(css.relative, selector, '--cds-field-fill')[0],
        selector
      ).toContain('oklab(from var(--cds-ground,');
      // It reads the family's `a` and `b` (chroma × cos hue, chroma × sin hue), not the band's own (0).
      const [, a, b] = declared(
        css.relative,
        selector,
        '--cds-field-fill'
      )[0].match(/ (-?[\d.]+) (-?[\d.]+)\) display-p3/) ?? [NaN, NaN, NaN];
      expect(+a, `${selector} a`).toBeCloseTo(FAMILY.c * Math.cos(FAMILY.h), 5);
      expect(+b, `${selector} b`).toBeCloseTo(FAMILY.c * Math.sin(FAMILY.h), 5);
      expect(
        ['', '-hover', '-press'].map(
          (k) => declared(css.relative, selector, `--cds-field-edge${k}`)[0]
        ),
        selector
      ).toEqual(EDGES('surface-band'));
    }
  });

  const dividers: [file: string, selector: string][] = [
    ['Modal/components/modal.scss', '.cds-modal__container'],
    ['Tearsheet/components/tearsheet.scss', '.cds-tearsheet__container'],
    ['SidePanel/components/side-panel.scss', '.cds-side-panel'],
    ['Card/components/card.scss', '.cds-kit-card'],
    ['Tile/components/tile.scss', '.cds-kit-tile'],
    ['OptionsTile/components/options-tile.scss', '.cds-options-tile'],
  ];
  for (const [file, selector] of dividers) {
    it(`a divider in ${selector} keeps the divider it inherits`, () => {
      const css = split(compile(path.join(components, file)));
      expect(declared(css.fixed, selector, '--cds-surface-divider')).toEqual(
        []
      );
      const [line] = declared(css.relative, selector, '--cds-surface-divider');
      expect(lightness(line)).toBe(EXPR.line);
      expect(line).toContain('oklab(from var(--cds-ground,');
      expect(declared(css.fixed, selector, '--cds-ground').length).toBe(1);
    });
  }
});

describe('the page grounds are written once', () => {
  it('styles/_surface.scss, which every kit stylesheet uses, publishes none', () => {
    // It reads the ground (a field's step) but publishes no ground itself.
    expect(surface).not.toMatch(/--cds-ground(-base)?:/);
  });

  it('styles/_grounds.scss publishes the page and the layers', () => {
    const css = compile(
      path.join(packages, 'v12-styles/src/styles/_grounds.scss')
    );
    const on = (v: string) =>
      walk(css).filter((r) => r.body.includes(`--cds-ground-on: ${v};`));
    // v11 scopes switch the grounds off, v12 scopes on, after them.
    expect(on('0')).toHaveLength(1);
    expect(on('1')).toHaveLength(1);
    expect(on('0')[0].selectors[0]).toContain('.cds--g100');
    expect(on('1')[0].selectors[0]).toContain('.cds--v12-dark');
    expect(css.indexOf('--cds-ground-on: 0')).toBeLessThan(
      css.indexOf('--cds-ground-on: 1')
    );
    expect(on('1')[0].body).toContain('--cds-ground: var(--cds-background)');
    expect(declared(css, '.cds--layer-two', '--cds-ground')).toEqual([
      'var(--cds-layer-01)',
    ]);
    expect(declared(css, '.cds--layer-three', '--cds-ground')).toEqual([
      'var(--cds-layer-02)',
    ]);
  });
});

describe('the AppShell chrome in the page’s theme', () => {
  // The header bar, the nav column (the rail) and the frame round an inset workspace are the quiet step off the
  // page's ground (the inset step: away from the ink where there is room, toward it where there is none), and the
  // canvas is the ground, so each seam is 1.14:1; the header's hairline and, in a flush layout, the rail's edge line
  // are the line step off the chrome (an inset layout has no rail line: its canvas is rounded). Only a chrome in the
  // page's theme (no zone of its own) takes them: a dark chrome, white, g10, g90 and g100 and a browser without
  // relative color keep the fixed fills.
  const css = split(
    compile(path.join(components, 'AppShell/components/app-shell.scss'))
  );
  const shell = '.cds-app-shell:not([data-cds-theme])';
  const body = `${shell} > .cds-app-shell__body`;
  const column = `${body} > :is(.cds-app-shell__nav-col, .cds-scroller.cds-app-shell__nav)`;

  it('the shell solves the chrome as the inset quiet step off the ground it stands on', () => {
    const [ground] = declared(css.relative, shell, '--cds-app-shell-ground');
    expect(ground).toBe(
      'var(--cds-ground-base, var(--cds-background, #ffffff))'
    );
    const [chrome] = declared(css.relative, shell, '--cds-app-shell-chrome');
    expect(lightness(chrome)).toBe(INSET);
    expect(chrome).toContain('oklab(from var(--cds-app-shell-ground) ');
    // The line is the line step off the chrome, solved once, where the chrome is.
    const [line] = declared(css.relative, shell, '--cds-app-shell-line');
    expect(lightness(line)).toBe(EXPR.line);
    expect(line).toContain('oklab(from var(--cds-app-shell-chrome) ');
  });

  it('paints the chrome where it is the chrome, and the canvas the ground', () => {
    const chrome = 'var(--cds-app-shell-chrome)';
    const ground = 'var(--cds-app-shell-ground)';
    expect(declared(css.relative, shell, 'background-color')).toEqual([chrome]);
    expect(
      declared(
        css.relative,
        `${shell} > .cds-app-shell__header`,
        'background-color'
      )
    ).toEqual([chrome]);
    expect(declared(css.relative, column, 'background-color')).toEqual([
      chrome,
    ]);
    expect(
      declared(
        css.relative,
        `${body} > .cds-app-shell__nav-col > .cds-scroller.cds-app-shell__nav`,
        'background-color'
      )
    ).toEqual([chrome]);
    expect(
      declared(
        css.relative,
        `${body} > .cds-side-panel.cds-app-shell__nav-sheet .cds-side-panel__frame`,
        'background-color'
      )
    ).toEqual([chrome]);
    // A flush main paints the ground over its column; an inset workspace's fill (and its page header's) is it.
    expect(
      declared(
        css.relative,
        `${shell}:not([data-main-frame=inset]) > .cds-app-shell__body > .cds-app-shell__main-col`,
        'background-color'
      )
    ).toEqual([ground]);
    const workspace = `${shell}[data-main-frame=inset] > .cds-app-shell__body > .cds-app-shell__main-col > .cds-app-shell__workspace[data-frame=inset]:not([data-cds-theme])`;
    expect(declared(css.relative, workspace, '--cds-workspace-fill')).toEqual([
      ground,
    ]);
    expect(
      declared(css.relative, workspace, '--cds-page-header-ground')
    ).toEqual([ground]);
    // An inset panel is a second canvas: the ground too.
    expect(
      declared(
        css.relative,
        `${body} > .cds-app-shell__panel-zone:not([data-cds-theme]) > .cds-side-panel.cds-app-shell__panel--inset`,
        '--cds-surface'
      )
    ).toEqual([ground]);
    // The mat over an inset page's gutters is the chrome.
    expect(
      declared(
        css.relative,
        `${shell}.cds-app-shell--page[data-main-frame=inset] > .cds-app-shell__body > .cds-app-shell__main-col`,
        '--cds-app-shell-mat'
      )
    ).toEqual([chrome]);
  });

  it('an inset layout draws no rail line: the canvas is rounded and has none on its other sides', () => {
    // The page-themed column, its scroller and a floating rail's track carry no line outside the flush gate.
    expect(declared(css.relative, column, 'box-shadow')).toEqual([]);
    expect(declared(css.relative, `${column}:dir(rtl)`, 'box-shadow')).toEqual(
      []
    );
    for (const r of walk(css.relative)) {
      // The rail's own: the nav's column, its scroller and a floating rail's track (not the header's hairline).
      if (!/--cds-app-shell-line/.test(r.body)) {
        continue;
      }
      for (const sel of r.selectors) {
        if (/nav-col|cds-app-shell__nav|sidenav__track/.test(sel)) {
          expect(sel, 'a rail line outside a flush layout').toContain(
            ':not([data-main-frame=inset])'
          );
        }
      }
    }
    // The fill is the seam: the rail is the chrome and the canvas the ground, 1.14:1 apart.
    expect(declared(css.relative, column, 'background-color')).toEqual([
      'var(--cds-app-shell-chrome)',
    ]);
  });

  it('what stands on the chrome steps off it: the header, the column, the sheet and the dock publish it', () => {
    for (const selector of [
      `${shell} > .cds-app-shell__header`,
      column,
      `${body} > .cds-side-panel.cds-app-shell__nav-sheet`,
      `${body} > .cds-app-shell__fold-dock`,
    ]) {
      for (const prop of [
        '--cds-ground',
        '--cds-ground-base',
        '--cds-ground-step-from',
        '--sel-ghost-page',
      ]) {
        expect(
          declared(css.relative, selector, prop),
          `${selector} ${prop}`
        ).toEqual(['var(--cds-app-shell-chrome)']);
      }
    }
  });

  it('a bar in a zone of the page’s own theme is the same chrome; one of the other theme keeps its surface', () => {
    const bar = `${shell} > .cds-app-shell__header > .cds-app-header:not(.cds-app-header--ghost)`;
    const text = compile(
      path.join(components, 'AppShell/components/app-shell.scss')
    );
    // The two zones sit behind a style query on the page's direction (the parent's, read from the bar); the
    // bar of the other theme is in neither, so it keeps its surface.
    const block = (query: string) => {
      const at = text.indexOf(query);
      expect(at, query).toBeGreaterThanOrEqual(0);
      let depth = 0;
      let end = text.indexOf('{', at);
      const open = end;
      for (; end < text.length; end++) {
        if (text[end] === '{') {
          depth++;
        }
        if (text[end] === '}' && --depth === 0) {
          break;
        }
      }
      return text.slice(open, end);
    };
    const light = block('@container style(--cds-step-dir: -1)');
    const dark = block('@container style(--cds-step-dir: 1)');
    expect(light).toContain(`${bar}[data-cds-theme=light]`);
    expect(light).not.toContain('[data-cds-theme=dark]');
    expect(dark).toContain(`${bar}[data-cds-theme=dark]`);
    expect(dark).not.toContain('[data-cds-theme=light]');
    expect(
      declared(css.fixed, bar, 'background-color'),
      'the fixed bar is the surface'
    ).toEqual([]);
  });

  it('the page’s mat stops at the workspace on the nav’s side, mirrored right to left, and never reaches over the rail', () => {
    // On the page the mat sits over the nav column's last 8px (z 7970), clipped by a logical inset, so it stays on
    // the workspace's side in both directions.
    const page = `${shell}.cds-app-shell--page[data-main-frame=inset] > .cds-app-shell__body > .cds-app-shell__main-col`;
    expect(declared(css.relative, page, '--cds-app-shell-mat-clip')).toEqual([
      'inset(calc(-1 * 1rem) calc(-1 * 1rem) calc(-1 * 1rem) 0)',
    ]);
    expect(
      declared(css.relative, `${page}:dir(rtl)`, '--cds-app-shell-mat-clip')
    ).toEqual(['inset(calc(-1 * 1rem) 0 calc(-1 * 1rem) calc(-1 * 1rem))']);
    // The fixed clip is the one it was.
    const fixed = compile(
      path.join(components, 'AppShell/components/app-shell.scss')
    );
    expect(fixed).toMatch(
      /clip-path: var\(--cds-app-shell-mat-clip, inset\(calc\(-1 \* 1rem\) calc\(-1 \* 1rem\) calc\(-1 \* 1rem\) calc\(-1 \* 0\.5rem\)\)\)/
    );
  });

  it('keeps the fixed fills for a chrome in a theme of its own, v11 and a browser without relative color', () => {
    // Nothing the chrome paints is declared outside the relative color block: the fixed fills are the ones they were.
    expect(css.fixed).not.toContain('--cds-app-shell-chrome');
    expect(css.fixed).not.toContain('--cds-app-shell-ground');
    expect(css.fixed).not.toContain('--cds-app-shell-line');
    // Every rule that names them is the shell's own, in the page's theme.
    for (const r of walk(css.relative)) {
      if (!/--cds-app-shell-(chrome|ground|line)/.test(r.body)) {
        continue;
      }
      for (const sel of r.selectors) {
        expect(sel, 'a chrome rule outside the page-themed shell').toContain(
          '.cds-app-shell:not([data-cds-theme])'
        );
      }
    }
    // The fills it replaces stay: the header's surface and hairline, the nav's page background.
    const fixed = compile(
      path.join(components, 'AppShell/components/app-shell.scss')
    );
    expect(declared(fixed, '.cds-app-header', 'background')).toEqual([
      `var(--cds-surface, ${theme('$layer-01')})`,
    ]);
    expect(
      declared(fixed, '.cds-scroller.cds-app-shell__nav', 'background')
    ).toEqual([theme('$background')]);
    expect(declared(fixed, '.cds-app-shell__nav-col', 'background')).toEqual([
      theme('$background'),
    ]);
    expect(
      declared(fixed, '.cds-app-shell[data-cds-theme]', 'background')
    ).toEqual([theme('$background')]);
    expect(
      declared(
        fixed,
        '.cds-app-shell__workspace[data-frame=inset]',
        '--cds-workspace-fill'
      )
    ).toEqual([`var(--cds-surface, ${theme('$layer-01')})`]);
  });

  describe('what is raised in an inset workspace is the page’s raised surface, as in a flush main', () => {
    // The inset workspace's content (a card, a tile, a raised region, a table's rows, the skeleton bars) reads
    // `--cds-surface-up`, a fixed token that stood one step off the workspace's old fill. On the canvas, which is the
    // ground now, it sat 1.088:1 lighter on v12 dark where a flush main's cards, which paint `--cds-surface`, are
    // 1.167:1 off it. The inset workspace names `--cds-surface` as the surface up, so both layouts share a ladder.
    const workspace = `${shell}[data-main-frame=inset] > .cds-app-shell__body > .cds-app-shell__main-col > .cds-app-shell__workspace[data-frame=inset]:not([data-cds-theme])`;

    it('names the page’s surface as the surface up, in the v12 themes with relative color only', () => {
      expect(declared(css.relative, workspace, '--cds-surface-up')).toEqual([
        'var(--cds-surface)',
      ]);
      // Without relative color, and for white, g10, g90 and g100, the fixed token stays, and so does the fixed fill.
      expect(declared(css.fixed, workspace, '--cds-surface-up')).toEqual([]);
      const fixed = compile(
        path.join(components, 'AppShell/components/app-shell.scss')
      );
      // (The fixed value comes first; the v12 themes' own follows it, in the gate.)
      expect(
        declared(
          fixed,
          '.cds-app-shell__workspace[data-frame=inset] > *',
          '--cds-surface'
        )[0]
      ).toBe('var(--cds-surface-up)');
    });

    it('is declared nowhere else: a chrome in a theme of its own and an inset workspace in a zone keep the token', () => {
      for (const r of walk(css.relative)) {
        if (
          /--cds-surface-up:/.test(r.body) &&
          /--cds-surface-up:\s*var\(--cds-surface\)/.test(r.body)
        ) {
          for (const sel of r.selectors) {
            expect(sel).toContain('.cds-app-shell:not([data-cds-theme])');
            expect(sel).toContain('[data-main-frame=inset]');
            expect(sel).toContain(':not([data-cds-theme])');
          }
        }
      }
      // The token itself is what it was on every theme scope.
      for (const [theme, want] of [
        ['v12-light', '#f4f5f8'],
        ['v12-dark', '#161616'],
      ]) {
        expect(v12Value(theme, '--cds-surface-up')).toBe(want);
      }
    });

    for (const theme of ['v12-light', 'v12-dark']) {
      it(`the raised surface is the page's quiet surface off the canvas, the ratio a flush main has, ${theme}`, () => {
        const canvas = rgb(v12Value(theme, '--cds-background'));
        const raised = rgb(v12Value(theme, '--cds-surface'));
        const old = rgb(v12Value(theme, '--cds-surface-up'));
        const want = theme === 'v12-dark' ? 1.167 : 1.045;
        expect(contrast(raised, canvas)).toBeCloseTo(want, 2);
        // The surface up was the same on light and 1.088 off the new canvas on dark.
        const was = theme === 'v12-dark' ? 1.088 : 1.045;
        expect(contrast(old, canvas)).toBeCloseTo(was, 2);
        // A step toward the ink, as every raised surface is: darker on light, lighter on dark.
        expect(Math.sign(oklch(raised)[0] - oklch(canvas)[0])).toBe(
          INK[theme].dir
        );
      });
    }
  });

  // On every v12 ground a shell can stand on: the chrome is 1.14:1 off it, away from the ink where there is room
  // and toward it where there is none, the canvas is the ground, and the hairline and the rail's line are 1.27:1
  // off the chrome, so the line stays above the chrome's own step.
  for (const g of GROUNDS) {
    const { dir } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    it(`the chrome is the quiet step off the ground, ${at}`, () => {
      const chrome = step('quiet', ground, dir, INSET);
      expect(contrast(chrome, ground)).toBeCloseTo(RATIO.quiet, 1);
      expect(contrast(chrome, ground)).toBeGreaterThanOrEqual(
        RATIO.quiet - 0.01
      );
      // Away from the ink where the ratio can be reached that way, toward it where it can't.
      const [l] = oklch(ground);
      const room =
        dir === -1
          ? RATIO.quiet * (l ** 3 + 0.05) <= 1.05
          : (l ** 3 + 0.05) / RATIO.quiet >= 0.05;
      expect(Math.sign(oklch(chrome)[0] - l)).toBe(room ? -dir : dir);
      const line = step('line', chrome, dir);
      expect(contrast(line, chrome)).toBeGreaterThanOrEqual(RATIO.line - 0.01);
      expect(contrast(line, chrome)).toBeGreaterThan(contrast(chrome, ground));
    });
  }

  it('is #eaebee on the v12 light page and #1a1b1d on the dark one', () => {
    for (const [theme, want] of [
      ['v12-light', '#eaebee'],
      ['v12-dark', '#1a1b1d'],
    ]) {
      const ground = rgb(v12Value(theme, '--cds-background'));
      expect(hex(step('quiet', ground, INK[theme].dir, INSET))).toBe(want);
    }
  });
});

describe('the v11 themes are unchanged', () => {
  // Every ground, every stepped value and every v12-only override applies in a
  // v12 theme scope, so white, g10, g90 and g100 keep their fixed tokens, with
  // relative color or without.
  const FILES = [
    'v12-styles/src/styles/_grounds.scss',
    'v12-styles/src/styles/_surface.scss',
    'react/src/v12/components/SelectionKit/components/selection-kit.scss',
    'react/src/v12/components/Toggle/components/toggle.scss',
    'react/src/v12/components/Slider/components/slider.scss',
    'react/src/v12/components/Card/components/card.scss',
    'react/src/v12/components/Tile/components/tile.scss',
    'react/src/v12/components/OptionsTile/components/options-tile.scss',
    'react/src/v12/components/Modal/components/modal.scss',
    'react/src/v12/components/Tearsheet/components/tearsheet.scss',
    'react/src/v12/components/SidePanel/components/side-panel.scss',
    'react/src/v12/components/Popover/components/popover.scss',
    'react/src/v12/components/AppShell/components/app-shell.scss',
    'react/src/v12/components/Tabs/components/tabs.scss',
    'react/src/v12/components/Tabs/components/vertical-tabs.scss',
    'react/src/v12/components/SelectList/components/select-list.scss',
    'react/src/v12/components/DataTable/components/data-table.scss',
    'react/src/v12/components/PageHeader/components/page-header.scss',
    'react/src/v12/components/Chat/components/chat-surface.scss',
    'react/src/v12/components/CodeSnippet/components/code-snippet.scss',
    'react/src/v12/components/ContainedList/components/contained-list.scss',
  ];
  /** A declaration only the v12 themes may make. */
  const v12Only = (prop: string, value: string) =>
    (prop.startsWith('--cds-ground') && prop !== '--cds-ground-on') ||
    /pow\((?:2 \* )?l, 3\)/.test(value) ||
    prop === '--_snippet-well' ||
    (prop === '--cds-surface' && value === 'var(--cds-workspace-fill)') ||
    // The AppShell chrome in the page's theme: the properties it solves, and what reads them.
    /--cds-app-shell-(chrome|ground|line)/.test(value) ||
    // An inset workspace's raised surface is the page's, where its canvas is the ground.
    (prop === '--cds-surface-up' && value === 'var(--cds-surface)') ||
    (prop.startsWith('--cds-field-edge') &&
      (value.startsWith('var(--cds-modal-field-edge') ||
        value.startsWith('var(--cds-surface-')));
  /** In the gate and not on a v11 scope, or on a v12 scope: nearest-scope v12 only. */
  const gated = (r: { at: string[]; selectors: string[] }) =>
    r.selectors.every(
      (sel) =>
        (r.at.includes(GATE) && sel.endsWith(V11)) ||
        sel.endsWith(V12) ||
        // The v12 scopes themselves, publishing their base.
        sel === `:where(${V12.slice(4, -1)})`
    );

  for (const file of FILES) {
    it(`${file} makes them where the nearest theme is a v12 one only`, () => {
      const outside: string[] = [];
      for (const r of walk(compile(path.join(packages, file)))) {
        for (const d of r.body.matchAll(/(--[\w-]+):\s*([^;]+);/g)) {
          if (v12Only(d[1], d[2]) && !gated(r)) {
            outside.push(`${r.selectors.join(', ')} { ${d[1]} }`);
          }
        }
      }
      expect(outside).toEqual([]);
    });
  }

  it("the grounds sheet maps a layer's off toggle in the v12 themes only", () => {
    const css = compile(
      path.join(packages, 'v12-styles/src/styles/_grounds.scss')
    );
    for (const r of walk(css)) {
      if (r.body.includes('--cds-toggle-off')) {
        expect(gated(r), r.selectors.join(', ')).toBe(true);
      }
    }
    expect(declared(css, '.cds--layer-two', '--cds-toggle-off')).toEqual([
      'var(--cds-toggle-off-01)',
    ]);
  });
});

/* ── the ladder: standard and strong merged, the secondary step ───────── */

describe('the ladder is quiet 1.14, standard and strong 1.22, line 1.27', () => {
  it('standard and strong are one value, and both names keep working', () => {
    expect(emitted('step(standard)')).toContain(
      'var(--cds-step-standard, 1.22)'
    );
    expect(emitted('step(strong)')).toContain('var(--cds-step-strong, 1.22)');
    // The same solve, off the same ratio: their lightness expressions differ only in the name.
    expect(EXPR.strong.replaceAll('strong', 'standard')).toBe(EXPR.standard);
    expect(RATIO.standard).toBe(RATIO.strong);
    // Each name still takes an override of its own.
    const css = compile(
      null,
      `@use '@carbon-labs/v12-styles/scss/ground'; a { b: ground.step(strong); c: ground.step(standard); }`
    );
    expect(css).toContain('var(--cds-step-strong, 1.22)');
    expect(css).toContain('var(--cds-step-standard, 1.22)');
  });

  for (const g of GROUNDS) {
    const { dir } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    it(`each step is its ratio off the ground, in order, ${at}`, () => {
      const r = (name: Step) => contrast(step(name, ground, dir), ground);
      expect(r('standard')).toBeCloseTo(1.22, 1);
      expect(r('standard')).toBeGreaterThanOrEqual(1.22 - 0.01);
      expect(r('standard')).toBeCloseTo(r('strong'), 6);
      expect(r('quiet')).toBeLessThan(r('standard'));
      expect(r('standard')).toBeLessThan(r('line'));
    });
  }

  for (const g of FIELD_GROUNDS) {
    const { dir } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    it(`a field's edge stays above the rule, and the rule above every fill, and the field's fill reads the quiet step, ${at}`, () => {
      const [l] = oklch(ground);
      const room = dir < 0 ? l <= 0.955 : l >= 0.1913;
      const fill = step(
        'quiet',
        ground,
        dir,
        g.towardInk ? EXPR.quiet : INSET,
        g.towardInk
      );
      const q = fill.map((v) => Math.round(v * 255) / 255) as Rgb;
      const edge = contrast(neutral(tokenL(g.edge(''))), q);
      const line = contrast(step('line', ground, dir), ground);
      // The field's edge is 1.40:1 off its own fill (the ladder's nearest), over the rule's 1.27:1.
      expect(edge, 'the field edge, off the field').toBeGreaterThan(line);
      expect(contrast(fill, ground), 'the fill off its ground').toBeLessThan(
        contrast(step('standard', ground, dir), ground)
      );
      expect(Math.sign(oklch(fill)[0] - l)).toBe(
        g.towardInk || !room ? dir : -dir
      );
      // The rule is above every fill inside it: the field's, a track's, a selected tint's and an off toggle's.
      for (const name of ['quiet', 'standard', 'strong'] as Step[]) {
        expect(line).toBeGreaterThan(contrast(step(name, ground, dir), ground));
      }
      expect(line).toBeGreaterThan(contrast(fill, ground));
    });
  }
});

describe('the secondary fill is its own step: 1.35:1 off the ground, its hover 1.16:1 off its rest', () => {
  it('the step is additive: a new name, off the four of the ladder', () => {
    expect(emitted('step(secondary)')).toContain(
      'var(--cds-step-secondary, 1.35)'
    );
    expect(emitted('step(secondary-hover)')).toContain(
      'var(--cds-step-secondary-hover, 1.16)'
    );
    for (const name of ['quiet', 'standard', 'strong', 'line']) {
      expect(emitted(`step(${name})`)).toContain(`var(--cds-step-${name}, `);
    }
  });

  for (const g of FIELD_GROUNDS) {
    const { dir, text } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;
    const rest = step('secondary', ground, dir);
    const hover = step('secondary-hover', rest, dir);

    it(`rest is 1.35:1 off the ground, toward the ink, ${at}`, () => {
      expect(contrast(rest, ground)).toBeGreaterThanOrEqual(1.35 - 0.01);
      expect(contrast(rest, ground)).toBeLessThan(1.35 + 0.02);
      expect(Math.sign(oklch(rest)[0] - oklch(ground)[0])).toBe(dir);
    });

    it(`hover steps 1.16:1 off the rest fill and further off the ground, ${at}`, () => {
      expect(contrast(hover, rest)).toBeGreaterThanOrEqual(1.16 - 0.01);
      expect(contrast(hover, rest)).toBeLessThan(1.16 + 0.03);
      expect(contrast(hover, ground)).toBeGreaterThan(contrast(rest, ground));
      expect(Math.sign(oklch(hover)[0] - oklch(rest)[0])).toBe(dir);
    });

    it(`the label keeps 7:1 on the rest and the hover fill, ${at}`, () => {
      expect(contrast(rgb(text), rest)).toBeGreaterThanOrEqual(7);
      expect(contrast(rgb(text), hover)).toBeGreaterThanOrEqual(7);
    });

    it(`it stays apart from the off toggle's track, and above the rule, ${at}`, () => {
      const off = step('strong', ground, dir);
      expect(
        contrast(rest, off),
        'the button off the toggle track'
      ).toBeGreaterThanOrEqual(1.1);
      expect(contrast(rest, ground)).toBeGreaterThan(
        contrast(step('line', ground, dir), ground)
      );
    });

    it(`a gray tag on a selected tint (the standard step) stays visible, ${at}`, () => {
      // The tint is 1.22:1 off the ground; the tag is solved off the same ground (a tint publishes none).
      const tint = step('standard', ground, dir);
      expect(contrast(rest, tint)).toBeGreaterThanOrEqual(1.1);
      // At the old strong step (1.23) the tag vanished (about 1.02:1) on the old tint (1.20).
      expect(contrast(rest, tint)).toBeGreaterThan(
        contrast(step('strong', ground, dir), step('standard', ground, dir)) +
          0.08
      );
    });
  }

  it('on the white band the secondary button still reads as a button', () => {
    const band = rgb('#ffffff');
    const rest = step('secondary', band, -1);
    expect(contrast(rest, band)).toBeGreaterThanOrEqual(1.34);
    expect(
      contrast(step('secondary-hover', rest, -1), rest)
    ).toBeGreaterThanOrEqual(1.15);
  });
});

/* ── the toolbar surface, the rule and $border-subtle, the toolbar group, the secondary ── */

/** A component stylesheet, split in the fixed rules and the relative color ones. */
const sheetCache = new Map<string, ReturnType<typeof split>>();
const sheet = (file: string) => {
  if (!sheetCache.has(file)) {
    sheetCache.set(file, split(compile(path.join(components, file))));
  }
  return sheetCache.get(file) as ReturnType<typeof split>;
};
/** The default ground a step reads when the mixin names none. */
const GROUND_DEFAULT = 'var(--cds-ground, var(--cds-background, #ffffff))';
/** The number of line-step solves in a value (one per shadow). */
const solves = (value: string, expr: string) => value.split(expr).length - 1;

describe("the slider's track and its disabled fill are steps off their ground", () => {
  // The track shapes' base (`--_track`) and the read-only bar are the strong step off the ground the
  // slider sits on, the off toggle's (1.22:1 on every ground; the fixed `$layer-accent` swung from
  // 1.06 to 1.70:1 across the six). The disabled fill, which is a control's fill over the track, is the
  // secondary step off that track, and the disabled knob takes the track's own color.
  const slider = 'Slider/components/slider.scss';
  const css = sheet(slider);
  it('the track shapes keep the fixed $layer-accent, and take the strong step off the ground after it', () => {
    expect(declared(css.fixed, '.cds-slider--track', '--_track')).toContain(
      theme('$layer-accent')
    );
    const [track] = declared(css.relative, '.cds-slider--track', '--_track');
    expect(lightness(track)).toBe(EXPR.strong);
    expect(track).toContain(`oklab(from ${GROUND_DEFAULT} calc(`);
    expect(track.endsWith(PIPELINE_TAIL)).toBe(true);
  });

  it("the read-only bar is the same step, off the ground it sits on, on the meter (a pseudo-element can't carry the v12 gate)", () => {
    expect(
      declared(css.fixed, '.cds-slider__meter', '--_meter-track')
    ).toContain(theme('$layer-accent'));
    const [bar] = declared(
      css.relative,
      '.cds-slider__meter',
      '--_meter-track'
    );
    expect(lightness(bar)).toBe(EXPR.strong);
    expect(bar).toContain(`oklab(from ${GROUND_DEFAULT} calc(`);
    expect(
      declared(css.fixed, '.cds-slider__meter::before', 'background')
    ).toEqual(['var(--_meter-track)']);
  });

  it('the disabled fill is the secondary step off the track, and its knob is the track', () => {
    const selector = '.cds-slider--track.cds-slider--disabled';
    const [fixed] = declared(css.fixed, selector, '--_fill');
    expect(fixed.replace(/\s+/g, ' ')).toContain('color-mix( in srgb');
    expect(fixed).toContain(theme('$layer-accent'));
    const [fill] = declared(css.relative, selector, '--_fill');
    // The track solved again off the ground, then the secondary step off it (not `var(--_track)`: the
    // guard below names every property a step reads, and the toggle's `--_track` is transparent read-only).
    const track = emitted('step(strong)');
    const outer = fill.replace(track, 'TRACK');
    expect(outer, 'steps off the strong step').not.toBe(fill);
    expect(lightness(outer)).toBe(EXPR.secondary);
    expect(outer).toContain('oklab(from TRACK calc(');
    // The knob is the track's own color in every theme: the stepped one, or $layer-accent without it.
    expect(declared(css.fixed, selector, '--_knob')).toEqual(['var(--_track)']);
    expect(declared(css.relative, selector, '--_knob')).toEqual([]);
  });

  it('every value is a step in OKLab, never c and h off a plain origin', () => {
    for (const [selector, prop] of [
      ['.cds-slider--track', '--_track'],
      ['.cds-slider__meter', '--_meter-track'],
      ['.cds-slider--track.cds-slider--disabled', '--_fill'],
    ]) {
      for (const value of declared(css.relative, selector, prop)) {
        expect(value, `${selector} ${prop}`).not.toMatch(/oklch\(|color-mix\(/);
        expect(value.startsWith('color(from color(from oklab(from ')).toBe(
          true
        );
      }
    }
  });

  for (const g of FIELD_GROUNDS) {
    const { dir } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;
    const track = step('strong', ground, dir);
    const fill = step('secondary', track, dir);
    // The knob is the page's color, inset in the track.
    const knob = rgb(v12Value(g.theme, '--cds-background'));

    it(`the track is 1.22:1 off the ground, toward the ink, ${at}`, () => {
      expect(contrast(track, ground)).toBeGreaterThanOrEqual(1.22 - 0.01);
      expect(contrast(track, ground)).toBeLessThan(1.22 + 0.02);
      expect(Math.sign(oklch(track)[0] - oklch(ground)[0])).toBe(dir);
      // As the off toggle's track, and above the quiet tracks, below a line.
      expect(contrast(track, ground)).toBeGreaterThan(
        contrast(step('quiet', ground, dir), ground)
      );
      expect(contrast(track, ground)).toBeLessThan(
        contrast(step('line', ground, dir), ground)
      );
    });

    it(`the track keeps the ground's hue and chroma, ${at}`, () => {
      const [, c, h] = oklch(ground);
      const [, tc, th] = oklch(track);
      // A near-neutral ground: the 8 bits a channel can move the hue, never to another family.
      expect(Math.abs(tc - c)).toBeLessThan(0.004);
      if (c > 0.002) {
        const d = Math.abs(((th - h + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        expect(d, 'hue').toBeLessThan((25 * Math.PI) / 180);
      }
    });

    it(`the disabled fill is 1.35:1 off the track, toward the ink, and reads as the range, ${at}`, () => {
      expect(contrast(fill, track)).toBeGreaterThanOrEqual(1.35 - 0.02);
      expect(contrast(fill, track)).toBeLessThan(1.35 + 0.03);
      expect(Math.sign(oklch(fill)[0] - oklch(track)[0])).toBe(dir);
      expect(contrast(fill, ground), 'off the ground').toBeGreaterThan(1.5);
    });

    it(`the knob stays apart from the track it sits in, ${at}`, () => {
      expect(contrast(knob, track)).toBeGreaterThanOrEqual(1.14);
    });
  }
});

describe("the slider's line shape: its 2px line is at least the line step off the ground, and no weaker than $border-subtle", () => {
  // The `line` shape's line is Carbon's `$border-subtle`, one color on every ground: 1.38 (light) and
  // 1.70 (dark) off the page, but 1.06 and 1.16 off a tearsheet's influencer. It is floored at the
  // line step (`ground.step-floor(line, ...)`): where the token is already at least that far off the
  // ground it comes through unchanged, and where it is not the line is the step. The track shapes
  // are not floored; they are a step (above). The line, the filled range's ladder and the ticks read
  // one `--_track`, so a floored line carries them with it.
  const slider = 'Slider/components/slider.scss';
  const css = sheet(slider);
  const token = theme('$border-subtle');
  const FLOOR = emitted('step-floor(line, var(--t))');

  /** The lightness a floor keeps: the `calc()` between the carried lightnesses and the two zeros. */
  function floorLightness(value: string): string {
    const marker = ' 0 l 0)) calc(';
    const at = value.indexOf(marker);
    expect(at, value).toBeGreaterThanOrEqual(0);
    const start = at + marker.length - 5;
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
    return value.slice(start, end + 1);
  }
  const KEPT = floorLightness(FLOOR);

  /** The floor as the browser paints it: the farther toward the ink of the token's lightness and the line step. */
  function floored(ground: Rgb, color: Rgb, dir: number): Rgb {
    const [groundL] = oklch(ground);
    const [tokenL, c, h] = oklch(color);
    // The ground's lightness and the token's, each halved: what the origin carries in `l` and `a`.
    const expr = KEPT.replace(/\ba\b/g, `(${tokenL / 2})`);
    return toSrgb([evaluate(expr, groundL / 2, dir), c, h]);
  }

  /** What `$border-subtle` is on each theme: the three layers' tokens the Storybook names, and Carbon's own. */
  const themes = fs.readFileSync(
    path.join(packages, 'react/.storybook/v12-themes/_index.scss'),
    'utf8'
  );
  const layers = [
    ...themes.matchAll(/--cds-border-subtle-0\d:\s*(#[0-9a-f]{6});/gi),
  ].map((m) => m[1]);
  it('v12 names the three layer tokens of each theme', () => {
    expect(layers).toHaveLength(6);
  });
  const BORDERS: Record<string, string[]> = {
    'v12-light': [...layers.slice(0, 3), '#e0e0e0'],
    'v12-dark': [...layers.slice(3), '#393939'],
  };

  /** The six grounds a slider sits on; a side panel is a card's ground. */
  const SIX = (t: string) =>
    FIELD_GROUNDS.filter((g) => g.theme === t).flatMap((g) =>
      g.name.startsWith('card')
        ? [
            { ...g, name: 'card' },
            { ...g, name: 'side panel' },
          ]
        : [
            {
              ...g,
              name: g.name.replace(
                /^a tearsheet's |^the contained list's /,
                ''
              ),
            },
          ]
    );

  it('keeps $border-subtle as the fixed line, and floors it only in the v12 themes, after it', () => {
    // Today's value, for a browser without relative color and for white, g10, g90 and g100.
    expect(declared(css.fixed, '.cds-slider', '--_track')).toEqual([token]);
    expect(token).toContain('var(--cds-border-subtle');
    const [value, ...more] = declared(css.relative, '.cds-slider', '--_track');
    expect(more).toEqual([]);
    expect(value).toBe(emitted(`step-floor(line, ${token})`));
    // The range's ladder and the ticks read the same custom property, unchanged.
    expect(declared(css.fixed, '.cds-slider', '--_fill-rest')).toEqual([
      'color-mix(in srgb, var(--_knob) 55%, var(--_track))',
    ]);
    expect(declared(css.fixed, '.cds-slider', '--_fill-hover')).toEqual([
      'color-mix(in srgb, var(--_knob) 78%, var(--_track))',
    ]);
  });

  it('is one solve: the ground, the token and the line step, in OKLab, with no c or h read off a plain origin', () => {
    const [value] = declared(css.relative, '.cds-slider', '--_track');
    expect(value).toContain(
      `oklab(from color-mix(in oklab, oklab(from ${GROUND_DEFAULT} l 0 0), oklab(from ${token} 0 l 0)) calc(`
    );
    expect(value).toContain(`oklab(from ${token} 0 a b)) calc(l * 2)`);
    expect(value.endsWith(PIPELINE_TAIL)).toBe(true);
    expect(value).not.toMatch(/\b(?:ok)?lch\(|\bh(?:sl|wb)\(|\bc h\)/);
    expect(value).not.toContain('color-mix(in oklch');
    // The line step is the one the ladder names: the same ratio, the same clamps, solved off the ground's lightness.
    expect(KEPT).toContain('var(--cds-step-line, 1.27)');
    expect(KEPT).not.toContain('var(--cds-step-strong');
    expect(KEPT).toContain('var(--cds-step-dir, -1)');
  });

  it('the track shapes keep their own step, not the floor', () => {
    const [track] = declared(css.relative, '.cds-slider--track', '--_track');
    expect(lightness(track)).toBe(EXPR.strong);
    expect(track).not.toContain('color-mix(');
  });

  it('is the line step where the token is weaker, the token where it is as strong, and never weaker than the token', () => {
    // A worked case by hand: the light influencer (#e5e6e9) against #e0e0e0 is 1.06:1; the floor lifts it to the line.
    const influencer = rgb('#e5e6e9');
    const lifted = floored(influencer, rgb('#e0e0e0'), -1);
    expect(contrast(rgb('#e0e0e0'), influencer)).toBeCloseTo(1.06, 2);
    expect(contrast(lifted, influencer)).toBeCloseTo(RATIO.line, 1);
    expect(contrast(lifted, influencer)).toBeGreaterThanOrEqual(
      RATIO.line - 0.01
    );
    // The light page (#f9fafd) is 1.38:1 off the same token: it stays, to the pixel.
    expect(hex(floored(rgb('#f9fafd'), rgb('#d6d7da'), -1))).toBe('#d6d7da');
    // The dark influencer (#2e2f31) against #393939 is 1.16:1; the dark page (#0a0b0d) 1.70:1.
    expect(contrast(rgb('#393939'), rgb('#2e2f31'))).toBeCloseTo(1.16, 2);
    expect(
      contrast(floored(rgb('#2e2f31'), rgb('#393939'), 1), rgb('#2e2f31'))
    ).toBeCloseTo(RATIO.line, 1);
    expect(hex(floored(rgb('#0a0b0d'), rgb('#393939'), 1))).toBe('#393939');
  });

  for (const t of ['v12-light', 'v12-dark']) {
    const { dir } = INK[t];
    for (const g of SIX(t)) {
      const ground = rgb(g.color);
      const own = contrast(step('line', ground, dir), ground);
      for (const border of BORDERS[t]) {
        const at = `${t}, ${g.name} (${g.color}), $border-subtle ${border}`;
        const before = contrast(rgb(border), ground);
        const got = floored(ground, rgb(border), dir);
        const after = contrast(got, ground);

        it(`the line is at least the line step off the ground, ${at}`, () => {
          expect(after).toBeGreaterThanOrEqual(RATIO.line - 0.01);
          expect(Math.sign(oklch(got)[0] - oklch(ground)[0])).toBe(dir);
        });

        it(`never lowers a line that is already above it, ${at}`, () => {
          expect(after).toBeGreaterThanOrEqual(before - 0.005);
          if (before >= own + 0.005) {
            // Already at or above the line step: the token, to the pixel.
            expect(hex(got), 'the token comes through').toBe(border);
          } else if (before <= own - 0.005) {
            // Lifted to the step, and no further.
            expect(after).toBeLessThan(RATIO.line + 0.02);
          }
        });
      }
    }
  }

  for (const t of ['v12-light', 'v12-dark']) {
    const { dir } = INK[t];
    it(`on every ground the floored line stays under the secondary fill and above the quiet fills, ${t}`, () => {
      for (const g of SIX(t)) {
        const ground = rgb(g.color);
        for (const border of BORDERS[t]) {
          const line = contrast(floored(ground, rgb(border), dir), ground);
          expect(line).toBeGreaterThan(
            contrast(step('quiet', ground, dir), ground)
          );
          expect(line).toBeGreaterThanOrEqual(
            contrast(step('standard', ground, dir), ground)
          );
        }
      }
    });
  }

  // The disabled line is the one place the floor is undone: floored, the light influencer's disabled
  // line (#cecece) sat level with the disabled fill (#c6c6c6), 1.08:1 apart where the token leaves
  // them 1.29:1, and a disabled slider read as one gray bar. Disabled controls are exempt from contrast.
  const DISABLED = '.cds-slider--disabled:not(.cds-slider--track)';
  const disabledFill = rgb(
    theme('$border-disabled').match(/#[0-9a-f]{6}/i)?.[0] as string
  );

  /** The disabled line the cascade gives on a ground: the token where the disabled rule sets it, else the floored line. */
  function disabledLine(ground: Rgb, color: Rgb, dir: number): Rgb {
    const own = declared(css.relative, DISABLED, '--_track');
    return own.length === 1 && own[0] === token
      ? color
      : floored(ground, color, dir);
  }

  it('the disabled line keeps $border-subtle, unfloored, through the same gate and after the floor', () => {
    expect(declared(css.relative, DISABLED, '--_track')).toEqual([token]);
    // The fixed value is the base's own: the disabled rule adds nothing for a browser without relative color.
    expect(declared(css.fixed, DISABLED, '--_track')).toEqual([]);
    const own = walk(compile(path.join(components, slider))).filter((r) =>
      /--_track:/.test(r.body)
    );
    const floor = own.filter((r) => /pow\(2 \* l, 3\)/.test(r.body));
    const disabled = own.filter(
      (r) =>
        !/pow\(2 \* l, 3\)/.test(r.body) && /--disabled/.test(r.selectors[0])
    );
    expect(floor.length).toBeGreaterThan(0);
    expect(disabled.length).toBe(floor.length);
    // The same gates as the floor, and after it. The selector is the floor's own shape (`.cds-slider`
    // there, `.cds-slider--disabled:not(.cds-slider--track)` here, one more class), so it wins in every
    // context the floor applies to; the track shapes keep their own stepped track.
    expect(disabled.map((r) => r.at.join(' '))).toEqual(
      floor.map((r) => r.at.join(' '))
    );
    expect(own.indexOf(floor[0])).toBeLessThan(own.indexOf(disabled[0]));
    for (const r of disabled) {
      expect(r.selectors.every((sel) => sel.startsWith(DISABLED))).toBe(true);
      expect(r.at.join(' ')).toContain(SUPPORTS);
    }
  });

  it("on the light influencer the disabled line is 1.25:1 or more off the disabled fill (1.29 off the token; the floor's 1.08 is level)", () => {
    const g = SIX('v12-light').find((x) => x.name === 'influencer');
    const influencer = rgb((g as { color: string }).color);
    expect(hex(influencer)).toBe('#e5e6e9');
    // By hand: $border-subtle (#e0e0e0, luminance 0.7454) against $border-disabled (#c6c6c6, 0.5647):
    // (0.7454 + 0.05) / (0.5647 + 0.05) = 1.29.
    const line = disabledLine(influencer, rgb('#e0e0e0'), -1);
    expect(hex(line)).toBe('#e0e0e0');
    expect(hex(disabledFill)).toBe('#c6c6c6');
    expect(contrast(line, disabledFill)).toBeGreaterThanOrEqual(1.25);
    expect(contrast(line, disabledFill)).toBeCloseTo(1.29, 1);
    // The floored line is what the rule undoes.
    expect(
      contrast(floored(influencer, rgb('#e0e0e0'), -1), disabledFill)
    ).toBeLessThan(1.1);
  });

  for (const t of ['v12-light', 'v12-dark']) {
    const { dir } = INK[t];
    it(`on every ground the disabled line is the token itself, to the pixel, ${t}`, () => {
      for (const g of SIX(t)) {
        const ground = rgb(g.color);
        for (const border of BORDERS[t]) {
          expect(
            hex(disabledLine(ground, rgb(border), dir)),
            `${g.name} ${border}`
          ).toBe(border);
        }
      }
    });
  }

  it('the enabled line is still floored: the bare token is set only on a disabled slider', () => {
    const bare = new RegExp(
      `--_track:\\s*${token.replace(/[()]/g, '\\$&')}\\s*;?\\s*$`
    );
    const rules = walk(compile(path.join(components, slider))).filter(
      (r) => r.at.join(' ').includes(SUPPORTS) && bare.test(r.body.trim())
    );
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) {
      expect(
        r.selectors.every((sel) => /--disabled/.test(sel)),
        r.selectors.join(', ')
      ).toBe(true);
    }
    expect(declared(css.relative, '.cds-slider', '--_track')).toEqual([
      emitted(`step-floor(line, ${token})`),
    ]);
    // On the influencer, where the floor moves it most: 1.06 as the token, 1.26 as the enabled line.
    const influencer = rgb('#e5e6e9');
    expect(
      contrast(floored(influencer, rgb('#e0e0e0'), -1), influencer)
    ).toBeGreaterThanOrEqual(RATIO.line - 0.01);
    expect(contrast(rgb('#e0e0e0'), influencer)).toBeLessThan(1.1);
  });

  it('is gated to the v12 themes and to a browser with relative color, as every step is', () => {
    const [value] = declared(css.relative, '.cds-slider', '--_track');
    expect(value).toContain('pow(2 * l, 3)');
    // The v12 gate: the rule is in the container query for the grounds, not on a v11 scope.
    const rules = walk(compile(path.join(components, slider))).filter((r) =>
      /--_track:[^;]*pow\(2 \* l, 3\)/.test(r.body)
    );
    expect(rules.length).toBeGreaterThan(0);
    for (const r of rules) {
      expect(
        r.selectors.every(
          (sel) =>
            (r.at.includes(GATE) && sel.endsWith(V11)) || sel.endsWith(V12)
        ),
        r.selectors.join(', ')
      ).toBe(true);
      expect(r.at.join(' ')).toContain(SUPPORTS);
    }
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

  it('leaves the other steps byte for byte as they were', () => {
    // The luminance term is a parameter with its old default.
    expect(emitted('step(line)')).toContain('pow(l, 3)');
    expect(emitted('step(line)')).not.toContain('pow(2 * l, 3)');
    expect(emitted('inset-step(quiet)')).not.toContain('pow(2 * l, 3)');
  });
});

describe('the toolbar surface publishes the fill it paints, so its rule and divider are the line off it', () => {
  const surface = '.cds-toolbar.cds-toolbar--surface';

  it('outweighs the layer zone it makes, wherever the sheets load', () => {
    // The layer zone's own rule is one class (`.cds--layer-two`); this one has two.
    const zone = compile(
      path.join(packages, 'v12-styles/src/styles/_grounds.scss')
    );
    expect(declared(zone, '.cds--layer-two', '--cds-ground')).toEqual([
      'var(--cds-layer-01)',
    ]);
    expect(surface.split('.').length - 1).toBeGreaterThan(1);
  });

  it('is on the fill, not on the layer: the defect it fixes, per theme', () => {
    // The layer zone's ground is the layer's token; the toolbar paints the quiet surface. They are
    // the same color on v12 light (#f4f5f8), and 1.18:1 apart on v12 dark (#151618, #1c1d1f).
    for (const t of ['v12-light', 'v12-dark']) {
      const { dir } = INK[t];
      const fill = rgb(v12Value(t, '--cds-surface'));
      const layer = rgb(LAYERS[t][0]);
      const off = (g: Rgb) => contrast(step('line', g, dir), fill);
      expect(off(fill), `${t}: off its own fill`).toBeGreaterThanOrEqual(1.26);
      if (t === 'v12-dark') {
        // Off the layer's ground the rule lands short of the line step off the fill it bounds.
        expect(off(layer), `${t}: off the layer's ground`).toBeLessThan(1.2);
        expect(contrast(fill, layer)).toBeGreaterThan(1.05);
      } else {
        expect(off(layer)).toBeCloseTo(off(fill), 2);
      }
    }
  });
});

describe('forced colors: a v12 stepped value never beats a system color', () => {
  const FORCED = '@media (forced-colors: active)';
  const inForced = (r: { at: string[] }) => r.at.includes(FORCED);
  const key = (r: { at: string[]; selectors: string[] }) =>
    `${r.at
      // The stepped value is behind relative color support; the system color is not.
      .filter((a) => a !== FORCED && !a.startsWith('@supports'))
      .join(' > ')} | ${r.selectors.join(', ')}`;

  /**
   * Every rule that steps `prop` (a stepped value, outside forced colors) has a forced-colors rule on the
   * same selectors, in the same at-rules, after it: as specific as the stepped one, and later.
   */
  function pinned(css: string, prop: string, forced: string, within = '') {
    const rules = walk(css).map((r, order) => ({ ...r, order }));
    const decl = (body: string) =>
      [
        ...body.matchAll(new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+);`, 'g')),
      ].map((m) => m[1].trim());
    const stepped = rules.filter(
      (r) =>
        !inForced(r) &&
        r.selectors.some((sel) => sel.startsWith(within)) &&
        decl(r.body).some((v) => v.includes('oklab('))
    );
    const system = rules.filter(
      (r) => inForced(r) && decl(r.body).includes(forced)
    );
    return { stepped, system, rules, decl };
  }

  it("paint() emits its `$forced` color at the stepped value's selectors, after it", () => {
    const css = compile(
      null,
      `@use '@carbon-labs/v12-styles/scss/ground';
       .a { @include ground.paint(color, ground.step(line), #ccc, CanvasText); }`
    );
    const { stepped, system } = pinned(css, 'color', 'CanvasText');
    // The plain rule, the gate (not on a v11 scope) and the v12 scope: three selectors, each stepped.
    expect(stepped.length).toBeGreaterThanOrEqual(2);
    for (const r of stepped) {
      const same = system.filter((f) => key(f) === key(r));
      expect(same.length, `${key(r)} has its forced-colors color`).toBe(1);
      expect(
        same[0].order,
        `${key(r)} comes after the stepped value`
      ).toBeGreaterThan(r.order);
    }
    // The element's own forced rule too, for a stepped value the gate does not reach.
    expect(system.some((f) => f.selectors.join() === '.a')).toBe(true);
  });

  it('paint() without `$forced` emits no forced-colors rule', () => {
    const css = compile(
      null,
      `@use '@carbon-labs/v12-styles/scss/ground';
       .a { @include ground.paint(color, ground.step(line), #ccc); }`
    );
    expect(css).not.toContain('forced-colors');
  });
});

describe("the outlined toolbar group's hairline is the line step off the selector's own fill", () => {
  for (const g of FIELD_GROUNDS) {
    const { dir } = INK[g.theme];
    const ground = rgb(g.color);
    const at = `on ${g.theme} ${g.name} (${g.color})`;

    it(`1.27:1 off the selector's fill, toward the ink, over the tonal selector, ${at}`, () => {
      const track = step('quiet', ground, dir);
      for (const [fill, expr] of [
        ['outline-led', LIFT],
        ['full', LIFT_STANDARD],
      ] as const) {
        const selector = step('quiet', track, dir, expr);
        const hairline = step('line', selector, dir);
        expect(contrast(hairline, selector), fill).toBeGreaterThanOrEqual(
          RATIO.line - 0.01
        );
        expect(contrast(hairline, selector), fill).toBeLessThan(
          RATIO.line + 0.02
        );
        expect(Math.sign(oklch(hairline)[0] - oklch(selector)[0]), fill).toBe(
          dir
        );
      }
    });
  }
});

/** A hairline or divider drawn at its use: the fixed rule stays, the line step comes after it. */
interface Use {
  file: string;
  selector: string;
  /** The property the line step is written to. */
  prop: string;
  /** The color it steps off, where it is not the ground the element sits on. */
  from?: string;
  /** The fixed declaration that stays: [property, text it contains]. */
  fixed: [string, string];
  /** The selector it is on, where it is not the one the step is on. */
  fixedOn?: string;
  /** Shadows in the value. */
  shadows?: number;
}

const USES: Use[] = [
  // A surface's own hairline, off the fill it publishes.
  {
    file: 'Modal/components/modal.scss',
    selector: '.cds-modal__frame',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'var(--cds-modal-rule,'],
  },
  {
    file: 'Tearsheet/components/tearsheet.scss',
    selector: '.cds-tearsheet__frame',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'var(--cds-modal-rule,'],
    shadows: 3,
  },
  {
    file: 'SidePanel/components/side-panel.scss',
    selector: '.cds-side-panel__frame',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'var(--cds-surface-rule,'],
  },
  {
    file: 'SidePanel/components/side-panel.scss',
    selector:
      '.cds-side-panel--flush.cds-side-panel--end .cds-side-panel__frame',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'inset 1px 0 0 var(--cds-surface-rule,'],
  },
  {
    file: 'SidePanel/components/side-panel.scss',
    selector:
      '.cds-side-panel--flush.cds-side-panel--start .cds-side-panel__frame',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'inset -1px 0 0 var(--cds-surface-rule,'],
  },
  {
    file: 'SidePanel/components/side-panel.scss',
    selector:
      '.cds-side-panel--flush.cds-side-panel--end .cds-side-panel__frame:dir(rtl)',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'inset -1px 0 0 var(--cds-surface-rule,'],
  },
  {
    file: 'SidePanel/components/side-panel.scss',
    selector:
      '.cds-side-panel--flush.cds-side-panel--start .cds-side-panel__frame:dir(rtl)',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'inset 1px 0 0 var(--cds-surface-rule,'],
  },
  {
    file: 'Tile/components/tile.scss',
    selector: '.cds-kit-tile--radio',
    prop: '--rollover-stroke',
    fixed: ['--rollover-stroke', 'var(--cds-surface-rule,'],
  },
  // A hairline on the ground it sits on: the page, a card, a modal.
  {
    file: 'Accordion/components/accordion.scss',
    selector: '.cds-accordion__item',
    prop: 'border-block-start-color',
    fixed: ['border-block-start', '1px solid var(--cds-surface-rule)'],
  },
  {
    file: 'Accordion/components/accordion.scss',
    selector: '.cds-accordion__item:last-child',
    prop: 'border-block-end-color',
    fixed: ['border-block-end', '1px solid var(--cds-surface-rule)'],
  },
  {
    file: 'Accordion/components/accordion.scss',
    selector:
      '.cds-accordion--rounded:not(.cds-accordion--ghost) > .cds-accordion__item',
    prop: 'border-inline-color',
    fixed: ['border-inline', '1px solid var(--cds-surface-rule)'],
  },
  {
    file: 'Accordion/components/accordion.scss',
    selector: '.cds-accordion--ghost .cds-accordion__item::before',
    prop: 'background-color',
    fixed: ['background', 'var(--cds-surface-rule)'],
  },
  {
    file: 'ContainedList/components/contained-list.scss',
    selector: '.cds-contained-list--on-page .cds-contained-list__header',
    prop: 'border-block-end-color',
    fixed: ['border-block-end', '1px solid var(--cds-surface-rule,'],
  },
  {
    file: 'ContainedList/components/contained-list.scss',
    selector: '.cds-contained-list-item:not(:last-of-type)::after',
    prop: 'background-color',
    fixed: ['background', 'var(--cds-surface-rule,'],
  },
  {
    file: 'Tabs/components/tabs.scss',
    selector: '.tabs--line',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'inset 0 -1px 0 var(--cds-surface-rule,'],
  },
  {
    file: 'Tabs/components/vertical-tabs.scss',
    selector: '.vtabs__list--line .sel.vtabs__track',
    prop: 'box-shadow',
    fixed: ['box-shadow', 'var(--vtabs-rule-x) 0 0 var(--cds-surface-rule,'],
  },
  {
    file: 'ProgressIndicator/components/progress-indicator.scss',
    selector: '.cds-progress-step',
    prop: '--_line',
    fixed: ['--_line', 'var(--cds-surface-rule,'],
  },
  {
    file: 'StructuredList/components/structured-list.scss',
    selector: '.cds-structured-list',
    prop: '--_sl-rule',
    fixed: ['--_sl-rule', 'var(--cds-surface-rule,'],
  },
  {
    file: 'Toggle/components/toggle.scss',
    selector: '.cds-toggle--readonly .cds-toggle__track',
    prop: 'box-shadow',
    fixed: ['box-shadow', theme('$border-subtle')],
  },
  {
    file: 'TagSet/components/tag-set.scss',
    selector: '.cds-tag-set__show-all',
    prop: 'border-block-start-color',
    fixed: ['border-block-start', theme('$border-subtle-01')],
  },
  // A surface that paints the quiet fill and publishes no ground: off the fill it paints.
  {
    file: 'AppShell/components/app-shell.scss',
    selector: '.cds-app-header:not(.cds-app-header--ghost)',
    prop: 'box-shadow',
    from: `var(--cds-surface, ${theme('$layer-01')})`,
    fixed: ['box-shadow', 'inset 0 -1px 0 var(--cds-surface-rule,'],
  },
  {
    file: 'AppShell/components/app-shell.scss',
    selector: '.cds-region--quiet:not(.cds-region--no-outline)',
    prop: 'box-shadow',
    from: `var(--cds-surface, ${theme('$layer-01')})`,
    fixed: ['box-shadow', 'inset 0 0 0 1px var(--cds-surface-rule,'],
  },
  {
    file: 'JobsTray/components/jobs-tray.scss',
    selector: '.cds-jobs__frame',
    prop: 'box-shadow',
    from: 'var(--cds-surface)',
    fixed: ['box-shadow', 'var(--cds-surface-rule)'],
  },
  {
    file: 'NotificationsPanel/components/notifications-panel.scss',
    selector: '.cds-npanel__frame',
    prop: 'box-shadow',
    from: 'var(--cds-surface)',
    fixed: ['box-shadow', 'var(--cds-surface-rule)'],
  },
  {
    file: 'FormLayout/components/unsaved-changes-bar.scss',
    selector: '.cds-unsaved-bar__frame',
    prop: 'box-shadow',
    from: `var(--cds-surface, ${theme('$layer-01')})`,
    fixed: ['box-shadow', 'inset 0 1px 0 var(--cds-surface-rule,'],
  },
  {
    file: 'PageHeader/components/page-header.scss',
    selector: '.cds-page-header:not(.cds-page-header--ghost)',
    prop: 'box-shadow',
    from: 'var(--_ph-line-ground)',
    fixed: ['box-shadow', 'inset 0 -1px 0 var(--cds-surface-rule,'],
  },
  {
    file: 'Button/components/button.scss',
    selector: '.cds-btn--neutral:not(.cds-btn-cell)',
    prop: '--rollover-stroke',
    from: 'var(--cds-surface)',
    fixed: ['--rollover-stroke', 'var(--cds-surface-rule)'],
  },
  {
    file: 'Button/components/button-shell.scss',
    selector: '.cds-btn-shell--neutral',
    prop: '--shell-outline',
    from: 'var(--cds-surface)',
    fixed: ['--shell-outline', 'var(--cds-surface-rule)'],
  },
  {
    file: 'Tag/components/tag.scss',
    selector: '.cds-tag--selectable:not(.cds-tag--selected, .cds-tag--toned)',
    fixedOn: '.cds-tag--selectable',
    prop: '--rollover-stroke',
    fixed: ['--rollover-stroke', 'var(--cds-surface-rule,'],
  },
];

/** The components whose uses are checked here; a use's folder is the first part of its file. */
const CHECKED_USES = new Set([
  'FormLayout',
  'ContainedList',
  'StructuredList',
  'Tag',
  'TagSet',
  'Tile',
  'Toggle',
  'JobsTray',
  'ProgressIndicator',
  'Modal',
  'Tearsheet',
  'SidePanel',
  'NotificationsPanel',
]);

describe('the rule round a surface, and the hairlines that read $border-subtle, are the line step where each is used', () => {
  for (const use of USES.filter((u) =>
    CHECKED_USES.has(u.file.split('/')[0])
  )) {
    const name = `${use.file.split('/')[0]}: ${use.selector} ${use.prop}`;

    it(`${name}: the fixed rule stays, and the line step off ${use.from ?? 'the ground'} follows it`, () => {
      const css = sheet(use.file);
      const [fixedProp, has] = use.fixed;
      // Today's value, for a browser without relative color and for white, g10, g90 and g100.
      const fixed = declared(
        css.fixed,
        use.fixedOn ?? use.selector,
        fixedProp
      ).filter((v) => !v.includes('CanvasText'));
      expect(fixed.length, `${use.selector} keeps its fixed ${fixedProp}`).toBe(
        1
      );
      expect(fixed[0]).toContain(has);
      expect(fixed[0]).not.toContain('oklab(');
      // With relative color, in the v12 themes: the line step, off the ground the element sits on.
      const relative = declared(css.relative, use.selector, use.prop);
      expect(relative.length, `${use.selector} steps ${use.prop}`).toBe(1);
      expect(lightness(relative[0])).toBe(EXPR.line);
      expect(solves(relative[0], EXPR.line)).toBe(use.shadows ?? 1);
      expect(relative[0]).toContain(
        `oklab(from ${use.from ?? GROUND_DEFAULT} `
      );
    });
  }

  it('each is solved on the element that draws it: no custom property carries a ground down', () => {
    // Where the line step is a custom property (a stroke, a list's rule, a step's line), the element that sets
    // it is the one that draws it or the one list that holds every row.
    const carried = USES.filter((u) => u.prop.startsWith('--'));
    expect(carried.map((u) => u.prop).sort()).toEqual([
      '--_line',
      '--_sl-rule',
      '--rollover-stroke',
      '--rollover-stroke',
      '--rollover-stroke',
      '--shell-outline',
    ]);
  });
});

describe('no hairline or fill is solved off a custom property that any variant sets to transparent', () => {
  // The grounds a step reads by name, from every migrated stylesheet: `step(x, var(--name…))`
  // compiles to `oklab(from var(--name…) …`. Relative color keeps the alpha of what it reads, so a
  // ground that is transparent in one variant draws that variant's hairline transparent.
  const files = fs
    .readdirSync(components, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(components, d.name, 'components'))
    .filter((dir) => fs.existsSync(dir))
    .flatMap((dir) =>
      fs
        .readdirSync(dir)
        .filter((f) => f.endsWith('.scss'))
        .map((f) => path.join(dir, f))
    );
  const sources = files.map((f) => ({ f, text: fs.readFileSync(f, 'utf8') }));
  // The ground argument of each call: the second of `step`, `lift-step` and `inset-step`, the third
  // of `line-shadow`.
  const grounds = (text: string) => {
    const out = new Set<string>();
    for (const m of text.matchAll(
      /ground\.(step|lift-step|inset-step|line-shadow)\(/g
    )) {
      const args: string[] = [];
      let depth = 0;
      let cur = '';
      for (let i = (m.index as number) + m[0].length; i < text.length; i++) {
        const ch = text[i];
        if (ch === ')' && depth === 0) {
          break;
        }
        depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
        if (ch === ',' && depth === 0) {
          args.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      args.push(cur.trim());
      // `line-shadow`'s edges may be a parenthesized list, whose commas sit inside it.
      const ground = args[m[1] === 'line-shadow' ? 2 : 1];
      const name = ground?.match(/^var\((--[\w-]+)/)?.[1];
      if (name) {
        out.add(name);
      }
    }
    return out;
  };
  // Published by the grounds themselves, never transparent.
  const OWN = new Set([
    '--cds-ground',
    '--cds-ground-base',
    '--cds-background',
  ]);
  const direct = new Set(
    sources.flatMap(({ text }) => [...grounds(text)]).filter((n) => !OWN.has(n))
  );
  const named = new Set(direct);
  // A ground that another custom property aliases (`--_ph-line-ground: var(--_ph-fill)`) is read
  // through it: what the alias reads is a ground too.
  for (const name of [...named]) {
    for (const { text } of sources) {
      for (const m of text.matchAll(
        new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*var\\((--[\\w-]+)`, 'g')
      )) {
        named.add(m[1]);
      }
    }
  }
  const TRANSPARENT =
    /^(?:transparent|rgba\([^)]*,\s*0\s*\)|rgb\([^)]*\/\s*0\s*\)|#[0-9a-f]{3}0|#[0-9a-f]{6}00)$/i;

  // A rule may make a ground transparent only where the line off it is dealt with in the same rule:
  // the line tabs and the pagination list have no selector and no outline (`--sel-outline:
  // transparent`, and never the outlined track whose outline steps off the selector); a clear page
  // header names the ground its hairline steps off (`--_ph-line-ground`, a color).
  const PAIRED: Record<
    string,
    { prop: string; transparent: boolean; aliased?: boolean }
  > = {
    '--sel-selector': { prop: '--sel-outline', transparent: true },
    // Read through the alias only: a hairline that reads the fill itself is the hazard.
    '--_ph-fill': {
      prop: '--_ph-line-ground',
      transparent: false,
      aliased: true,
    },
  };

  it('none of those grounds is ever declared transparent, but where its line is too', () => {
    const offenders: string[] = [];
    for (const { f, text } of sources) {
      for (const name of named) {
        if (
          !new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;}]+?)\\s*[;}]`).test(
            text
          ) ||
          ![
            ...text.matchAll(
              new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;}]+?)\\s*[;}]`, 'g')
            ),
          ].some((m) => TRANSPARENT.test(m[1]))
        ) {
          continue;
        }
        for (const r of walk(compile(f))) {
          const set = (prop: string) =>
            [
              ...r.body.matchAll(
                new RegExp(`(?:^|;|\\s)${prop}:\\s*([^;]+)`, 'g')
              ),
            ]
              .map((m) => m[1].trim())
              .filter((v, i, all) => all.indexOf(v) === i);
          if (!set(name).some((v) => TRANSPARENT.test(v))) {
            continue;
          }
          const pair =
            PAIRED[name]?.aliased && direct.has(name)
              ? undefined
              : PAIRED[name];
          if (
            pair &&
            set(pair.prop).length &&
            set(pair.prop).every(
              (v) => TRANSPARENT.test(v) === pair.transparent
            )
          ) {
            continue;
          }
          offenders.push(
            `${path.basename(f)}: ${r.selectors.join(', ')}: ${name}`
          );
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it('the guard catches a transparent ground', () => {
    // The page header's fill was one, before its hairline read a line ground.
    expect(TRANSPARENT.test('transparent')).toBe(true);
    expect(TRANSPARENT.test('rgba(0, 0, 0, 0)')).toBe(true);
    expect(TRANSPARENT.test('var(--cds-surface)')).toBe(false);
    expect(
      grounds('@include ground.line-shadow(a, b, var(--_ph-fill));')
    ).toContain('--_ph-fill');
  });
});

describe('the global tokens are not overridden', () => {
  // The rule tokens and Carbon's `$border-subtle` stay what they were: every consumer that is not
  // migrated (the chat, the alternative code snippet, the contextual bar, a scroller, a menu's and a
  // tree's outlined hairlines) keeps the token, in every theme. The slider's line reads the token too,
  // fixed, and in the v12 themes floors it at the line step (its own describe, above).
  const TOKENS =
    /(--cds-border-subtle(?:-0\d)?|--cds-surface-rule|--cds-surface-raised-rule|--cds-modal-rule):\s*([^;]+);/g;
  const FILES = [
    'v12-styles/src/styles/_surface.scss',
    'v12-styles/src/styles/_grounds.scss',
    'react/src/v12/components/Modal/components/modal.scss',
    'react/src/v12/components/AppShell/components/app-shell.scss',
    'react/src/v12/components/ContextualBar/components/contextual-bar.scss',
  ];
  for (const file of FILES) {
    it(`${file} declares no ground-relative value for them`, () => {
      const css = compile(path.join(packages, file));
      const seen = [...css.matchAll(TOKENS)];
      for (const [, prop, value] of seen) {
        expect(value, prop).not.toContain('oklab(');
        expect(value, prop).not.toContain('--cds-ground');
      }
    });
  }

  it('the v12 themes still name the rule and the raised rule, fixed', () => {
    for (const t of ['v12-light', 'v12-dark']) {
      expect(v12Value(t, '--cds-surface-rule')).toMatch(/^#[0-9a-f]{6}$/i);
    }
    expect(v12Value('v12-dark', '--cds-surface-raised-rule')).toBe('#363739');
  });

  it('the chat, the alternative code snippet and the other token readers keep the token', () => {
    const readers = [
      'Chat/components/chat-surface.scss',
      'ChatInput/components/chat-input.scss',
      'ChatThread/components/chat-thread.scss',
      'ChatsPanel/components/chats-panel.scss',
      'ReasoningTrace/components/reasoning-trace.scss',
      'SystemMessage/components/system-message.scss',
      'CodeSnippetAlt/components/code-snippet.scss',
      'ContextualBar/components/contextual-bar.scss',
      'JobsTray/components/jobs-tray.scss',
    ];
    for (const file of readers) {
      const css = compile(path.join(components, file));
      // Each still reads the Carbon token or v12's own, and draws no line step of its own for it.
      expect(css, file).toMatch(/--cds-border-subtle|--cds-surface-rule/);
      const lines = [
        ...css.matchAll(/([\w-]+):\s*([^;]*--cds-step-line[^;]*);/g),
      ];
      for (const [, prop, value] of lines) {
        // The jobs tray's hairline is the one stepped here, off the fill it paints.
        expect(
          file === 'JobsTray/components/jobs-tray.scss',
          `${file} ${prop}`
        ).toBe(true);
        expect(value).toContain('var(--cds-surface)');
      }
    }
  });
});

describe('the secondary fill is the secondary step off the ground, where each secondary paints', () => {
  it('the gray tag, and only the gray tag', () => {
    const css = sheet('Tag/components/tag.scss');
    const [fill, ...more] = declared(
      css.relative,
      '.cds-tag--gray',
      'background-color'
    );
    expect(more).toEqual([]);
    expect(lightness(fill)).toBe(EXPR.secondary);
    expect(fill).toContain(`oklab(from ${GROUND_DEFAULT} `);
    expect(declared(css.fixed, '.cds-tag', 'background')).toEqual([
      `var(--cds-surface-secondary, ${theme('$layer-02')})`,
    ]);
    // No colored, outlined or selectable tag reads the step: each paints its own fill.
    expect(css.relative.match(/background-color/g)?.length).toBe(2);
  });

  it('the fixed fills are untouched: the tokens and their shares are still named', () => {
    for (const t of ['v12-light', 'v12-dark']) {
      expect(v12Value(t, '--cds-surface-secondary')).toMatch(/^#[0-9a-f]{6}$/i);
      expect(v12Value(t, '--cds-surface-secondary-hover')).toMatch(
        /^#[0-9a-f]{6}$/i
      );
    }
  });
});

describe('the new steps and mixins are gated to the v12 themes', () => {
  /** In the gate and not on a v11 scope, or on a v12 scope: nearest-scope v12 only (as the v11 test's). */
  const gated = (r: { at: string[]; selectors: string[] }) =>
    r.selectors.every(
      (sel) =>
        (r.at.includes(GATE) && sel.endsWith(V11)) ||
        sel.endsWith(V12) ||
        sel === `:where(${V12.slice(4, -1)})`
    );
  /** Every declaration (any property) whose value solves a step, outside the gate. */
  const FILES = [
    ...new Set([
      ...USES.map((u) => path.join(components, u.file)),
      path.join(components, 'Toolbar/components/toolbar.scss'),
      path.join(components, 'Slider/components/slider.scss'),
      path.join(components, 'Button/components/button-shell.scss'),
      path.join(components, 'Tooltip/components/tooltip.scss'),
      path.join(components, 'Tag/components/tag.scss'),
      path.join(components, 'Button/components/button.scss'),
    ]),
  ];
  for (const file of FILES) {
    it(`${path.relative(components, file)} steps in the v12 themes only`, () => {
      const outside: string[] = [];
      for (const r of walk(compile(file))) {
        for (const d of r.body.matchAll(/([\w-]+):\s*([^;]+);/g)) {
          const stepped = /pow\((?:2 \* )?l, 3\)/.test(d[2]);
          if (stepped && !gated(r)) {
            outside.push(`${r.selectors.join(', ')} { ${d[1]} }`);
          }
        }
      }
      expect(outside).toEqual([]);
    });
  }
});

/* ── the ground's hue: read as a and b, never as c and h ─────────────── */

describe("a step keeps its ground's own hue: it reads a and b, never c and h", () => {
  // Chrome 158 reads `h` as `none` (hue 0, a pink) in `oklch(from <origin> l c h)` for an origin
  // that is not an `oklch()` color and has chroma up to about 0.02 (lost at a hex chroma of 0.0195,
  // kept from 0.025 to 0.03; at L 0.2, 0.6 and 0.95; origins written as hex, rgb(), color(srgb),
  // color-mix(in srgb) and var()): `oklch(from #f9fafd l c h)` came back #fdf9fa, and a field's
  // fill off that page #eeeaeb, not #eaebee. `oklab(from <ground> L a b)` carries the same chroma
  // and hue and is read the same way in every browser tested. These assertions read the emitted
  // CSS, so they fail on the old `c h` form.
  const CALLS = [
    'step(quiet)',
    'step(standard)',
    'step(strong)',
    'step(line)',
    'step(secondary)',
    'step(secondary-hover, var(--rollover-rest))',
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

  it('the probe is for oklab(from …), the form the steps use', () => {
    expect(
      compile(
        null,
        `@use '@carbon-labs/v12-styles/scss/ground'; a { @include ground.paint(--x, ground.step(quiet), #fff); }`
      )
    ).toContain('@supports (color: oklab(from red l a b))');
  });
});

/* ── the guard: no relative color reads h off a plain origin ─────────── */

/** One relative color, or color-mix in a polar space, found in a source. */
interface Found {
  kind: 'relative' | 'mix';
  fn: string;
  origin: string;
  channels: string[];
  text: string;
  /** A mix's inputs, each the color alone (its percentage dropped). */
  inputs: string[];
  /** A mix with an `oklch-ok: reason` block comment alone on the line above its first line. */
  allowed: boolean;
}

/**
 * Every `oklch|lch|hsl|hwb(from <origin> …)` and `color-mix(in oklch|lch|hsl|hwb …)` in a source,
 * comments aside, whole and on one line. Brackets of every kind (`()`, `{}` for Sass `#{…}`) nest.
 */
function relativeColors(source: string): Found[] {
  // A comment becomes blanks of its own length, so an index in `text` is one in `source`.
  const blank = (m: string) => m.replace(/[^\n]/g, ' ');
  const text = source
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/^\s*\/\/.*$/gm, blank);
  const lines = source.split('\n');
  const out: Found[] = [];
  const close = (from: number) => {
    let depth = 0;
    for (let i = from; i < text.length; i++) {
      if ('({['.includes(text[i])) {
        depth++;
      } else if (')}]'.includes(text[i]) && --depth === 0) {
        return i;
      }
    }
    return text.length - 1;
  };
  const tokens = (inner: string) => {
    const toks: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of inner) {
      if ('({['.includes(ch)) {
        depth++;
      } else if (')}]'.includes(ch)) {
        depth--;
      }
      if (/\s/.test(ch) && depth === 0) {
        if (cur) {
          toks.push(cur);
        }
        cur = '';
      } else {
        cur += ch;
      }
    }
    if (cur) {
      toks.push(cur);
    }
    return toks;
  };
  const flat = (s: string) =>
    s.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
  const commas = (inner: string) => {
    const parts: string[] = [];
    let depth = 0;
    let cur = '';
    for (const ch of inner) {
      if ('({['.includes(ch)) {
        depth++;
      } else if (')}]'.includes(ch)) {
        depth--;
      }
      if (ch === ',' && depth === 0) {
        parts.push(cur);
        cur = '';
      } else {
        cur += ch;
      }
    }
    return [...parts, cur];
  };
  for (const m of text.matchAll(
    /\b(oklch|lch|hsl|hwb)\(\s*from\s|\bcolor-mix\(\s*in\s+(oklch|lch|hsl|hwb)\b/gi
  )) {
    const start = m.index as number;
    const open = text.indexOf('(', start);
    const end = close(open);
    const call = flat(text.slice(start, end + 1));
    if (m[1]) {
      const inner = text.slice(open + 1, end).replace(/^\s*from\s+/, '');
      // Alpha follows a top-level `/`; a `/` inside a calc() is division, not alpha.
      const toks = tokens(flat(inner));
      const slash = toks.indexOf('/');
      const [origin = '', ...channels] =
        slash < 0 ? toks : toks.slice(0, slash);
      out.push({
        kind: 'relative',
        fn: m[1].toLowerCase(),
        origin,
        channels,
        text: call,
        inputs: [],
        allowed: false,
      });
    } else {
      // The inputs follow the `in <space>` part; a leading percentage is not the color.
      const inputs = commas(text.slice(open + 1, end))
        .slice(1)
        .map(
          (part) =>
            tokens(flat(part)).find((t) => !/^[\d.]+%$/.test(t)) as string
        );
      const line = text.slice(0, start).split('\n').length - 1;
      const allowed = /^\s*\/\*\s*oklch-ok:\s*\S[\s\S]*\*\/\s*$/.test(
        lines[line - 1] ?? ''
      );
      out.push({
        kind: 'mix',
        fn: m[2].toLowerCase(),
        origin: '',
        channels: [],
        text: call,
        inputs,
        allowed,
      });
    }
  }
  return out;
}

/** Does a channel read the origin's hue (the keyword `h`, bare or as a var() fallback or in a calc)? */
const readsHue = (channel: string) => /(^|[^\w-])h([^\w-]|$)/.test(channel);

/**
 * Is a mix input provably saturated? An `oklch()` literal with chroma of 0.04 or more (Chrome 158
 * keeps the hue of a plain color from about 0.02 up; a literal keeps its own at any chroma), or
 * `transparent`, which has no hue to lose. A hex, a `var()` or a token is not provable: it can be
 * a near-gray, and v12's own surfaces are.
 */
const provablySaturated = (color: string) =>
  color === 'transparent' ||
  Number(
    color.match(/^oklch\(\s*[\d.]+%?\s+(\d*\.?\d+)(?=[\s/)])/i)?.[1] ?? 0
  ) >= 0.04;

/**
 * A finding: a relative color that reads the origin's hue where the origin is not an `oklch()` literal
 * (Chrome 158 reads it as `none`, a pink, for a plain origin of low chroma), whatever the origin is
 * called and whatever the order of the channels; and a `color-mix` in a polar space (oklch, lch, hsl,
 * hwb) with an input that is not provably saturated, unless an `oklch-ok: reason` block comment is alone
 * on the line above it. A near-gray mixed in a polar space has no hue to interpolate and Chrome 158
 * renders the result at hue 0, a pink: mix in oklab, which keeps the a and b the near-gray has.
 */
function isFinding(f: Found): boolean {
  if (f.kind === 'mix') {
    return (
      !f.allowed && !(f.inputs.length > 1 && f.inputs.every(provablySaturated))
    );
  }
  const literal = new RegExp(`^${f.fn}\\((?!\\s*from)`, 'i').test(f.origin);
  return f.channels.some(readsHue) && !literal;
}

describe('the guard sees what it must: a relative color that reads h off a plain origin', () => {
  const finds = (css: string) => relativeColors(css).filter(isFinding);

  it('flags the three the review found, and the spelled-out forms', () => {
    expect(finds('a { b: oklch(from #f9fafd l c h); }')).toHaveLength(1);
    expect(
      finds('a { b: oklch(from var(--cds-border-subtle) l c h); }')
    ).toHaveLength(1);
    expect(finds('a { b: hsl(from var(--cds-ground) h s l); }')).toHaveLength(
      1
    );
    // Any channel order, a calc, a var() fallback, and Sass interpolation.
    expect(finds('a { b: oklch(from #{$x} h c l); }')).toHaveLength(1);
    expect(
      finds('a { b: oklch(from rgb(1 2 3) calc(l * 2) calc(c) calc(h)); }')
    ).toHaveLength(1);
    expect(finds('a { b: lch(from var(--x) l c var(--y, h)); }')).toHaveLength(
      1
    );
    expect(finds('a { b: hwb(from var(--x) h w b); }')).toHaveLength(1);
    // A division inside a calc() is not the alpha separator: the h after it still counts.
    expect(
      finds('a { b: oklch(from var(--x) l calc(c / 2) h); }')
    ).toHaveLength(1);
    expect(finds('a { b: oklch(from var(--x) l c h / 50%); }')).toHaveLength(1);
    expect(
      finds(
        'a { b: oklch(\n  from color-mix(in srgb, #fff, #000 5%)\n  l c h\n); }'
      )
    ).toHaveLength(1);
    expect(
      finds('a { b: color-mix(in oklch, var(--a), var(--b)); }')
    ).toHaveLength(1);
    // A near-gray ink toward a cool surface, in v12's own spelling (the shimmer band's).
    expect(
      finds(
        'a { b: color-mix(\n  in oklch,\n  var(--ink, #{$x}),\n  var(--page, #f9fafd) var(--mix, 0%)\n); }'
      )
    ).toHaveLength(1);
    expect(
      finds('a { b: color-mix(in oklch, 70% #0f62fe, transparent); }')
    ).toHaveLength(1);
    expect(
      finds(
        'a { b: color-mix(in hsl, oklch(60% 0.02 30), oklch(50% 0.2 260)); }'
      )
    ).toHaveLength(1);
  });

  it('reads the functions in any case', () => {
    expect(
      finds('a { b: color-mix(IN OKLCH, var(--a), var(--b)); }')
    ).toHaveLength(1);
    expect(
      finds('a { b: COLOR-MIX(in Hsl, var(--a), var(--b)); }')
    ).toHaveLength(1);
    expect(finds('a { b: OKLCH(from var(--x) l c h); }')).toHaveLength(1);
    expect(finds('a { b: OKLCH(from OKLCH(94% 0.004 262) l c h); }')).toEqual(
      []
    );
    expect(
      finds(
        'a { b: COLOR-MIX(in oklch, OKLCH(60% 0.15 30), OKLCH(50% 0.2 260)); }'
      )
    ).toEqual([]);
  });

  it('passes a mix of saturated oklch() literals, and a mix with a reason above it', () => {
    expect(
      finds(
        'a { b: color-mix(in oklch, oklch(60% 0.15 30) 70%, oklch(0.5 .2 260)); }'
      )
    ).toEqual([]);
    expect(
      finds(
        'a { b: color-mix(in oklch, oklch(60% 0.15 30) 30%, transparent); }'
      )
    ).toEqual([]);
    expect(
      finds(
        'a {\n  /* oklch-ok: both ends are brand colors, hue wanted */\n  b: color-mix(in oklch, var(--a), var(--b));\n}'
      )
    ).toEqual([]);
    expect(
      finds(
        `a {\n  /* oklch-ok: reason */\n  b: color-mix(in oklch, #fff, #000);\n}`
      )
    ).toEqual([]);
    // Lines of indent and a multi-line mix: the comment is above the line the mix starts on.
    expect(
      finds(
        'a {\n  /* oklch-ok: reason */\n  b: color-mix(\n    in oklch,\n    var(--a),\n    var(--b)\n  );\n}'
      )
    ).toEqual([]);
  });

  it('does not pass a mix whose reason is missing, elsewhere, or not a comment', () => {
    const at = (above: string) =>
      finds(`a {\n${above}\n  b: color-mix(in oklch, var(--a), var(--b));\n}`);
    expect(at('  /* oklch-ok: */')).toHaveLength(1);
    expect(at('  /* oklch-ok */')).toHaveLength(1);
    expect(at('  /* hue is wanted */')).toHaveLength(1);
    expect(at('  // oklch-ok: reason')).toHaveLength(1);
    expect(at('  /* oklch-ok: reason */\n  c: d;')).toHaveLength(1);
    expect(
      finds(
        'a { b: color-mix(in oklch, var(--a), var(--b)); /* oklch-ok: reason */ }'
      )
    ).toHaveLength(1);
    // One reason covers one mix: the next line's mix is a second finding.
    expect(
      finds(
        'a {\n  /* oklch-ok: reason */\n  b: color-mix(in oklch, var(--a), var(--b)),\n  color-mix(in oklch, var(--a), var(--b));\n}'
      )
    ).toHaveLength(1);
  });

  it('passes what keeps its hue or never reads it', () => {
    // An oklch() literal origin keeps its hue; a hue that is set, not read; the a and b form.
    expect(
      finds('a { b: oklch(from oklch(94% 0.004 262deg) l c h); }')
    ).toEqual([]);
    expect(finds('a { b: oklch(from #f9fafd l 0 0deg); }')).toEqual([]);
    expect(finds('a { b: oklab(from #f9fafd l a b); }')).toEqual([]);
    expect(finds('a { b: lab(from #f9fafd calc(l + 6) a b); }')).toEqual([]);
    expect(finds('a { b: color-mix(in oklab, #fff, #000); }')).toEqual([]);
    // Comments are not code.
    expect(finds('/* oklch(from #fff l c h) */ a { b: red; }')).toEqual([]);
  });
});

describe('no stylesheet reads h off a plain origin (Chrome 158 reads it as none)', () => {
  // Chrome 158 reads `h` as `none` (hue 0, a pink) in `oklch(from <origin> l c h)` for any origin
  // that is not an `oklch()` color and has chroma up to about 0.02 (hex, rgb(), color(srgb),
  // color-mix(in srgb), var()). A step keeps its ground's hue as `a` and `b` instead
  // (styles/_ground.scss). This lists every relative color in v12 that reads `h` off a plain
  // origin, with the reason each is there; a new one fails until it is listed or rewritten. A
  // `color-mix` in a polar space (oklch, lch, hsl, hwb) is not listed: it fails unless every input is
  // an `oklch()` literal of chroma 0.04 or more (or `transparent`), or an `oklch-ok: reason` block
  // comment is on the line above it, or its file is listed below with `mixes: true`. A
  // near-gray has no hue to interpolate, so a mix takes oklab, which keeps the a and b it has. The
  // walk reads source, not output.
  const root = path.resolve(packages, '..');
  const SKIP = new Set(['node_modules', 'es', 'lib', 'dist', '__tests__']);
  const walk = (dir: string): string[] =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) {
        // A component's `scss/` is the build's copy of its `components/`.
        const copy =
          e.name === 'scss' && fs.existsSync(path.join(dir, 'components'));
        return SKIP.has(e.name) || copy ? [] : walk(p);
      }
      return /\.(scss|css|ts|tsx|js|mdx)$/.test(e.name) &&
        !/\.test\./.test(e.name)
        ? [p]
        : [];
    });
  const files = [
    ...walk(path.join(packages, 'v12-styles/src')),
    ...walk(path.join(packages, 'react/src/v12')),
    ...walk(path.join(packages, 'react/.storybook')),
    ...walk(path.join(packages, 'v12-motion')),
    ...walk(path.join(root, 'tools')),
  ];
  const found = files.flatMap((f) =>
    relativeColors(fs.readFileSync(f, 'utf8'))
      .filter(isFinding)
      .map((c) => ({ file: path.relative(root, f), ...c }))
  );

  // Why a tonal look is right in Chrome 158 though it reads `h` off a plain origin.
  const TONAL =
    'a tonal look: `--tonal-c` and `--tonal-h`, written by watchTonal from the computed background (read as oklab), override `c` and `h` in a tonal context, which is why it is correct in Chrome 158; without them the fallback `h` reads none';
  const V12 = 'packages/react/src/v12/components/';
  const ALLOWED: {
    file: string;
    match: RegExp;
    reason: string;
    mixes?: boolean;
  }[] = [
    {
      file: `${V12}Chat/components/chat-surface.scss`,
      match: /layer-selected/,
      reason: `the user bubble's background, ${TONAL}`,
    },
    {
      file: `${V12}Chat/components/chat-surface.scss`,
      match: /border-tile/,
      reason: `the user bubble's contour, ${TONAL}`,
    },
    {
      file: `${V12}Chat/components/chat.scss`,
      match: /layer-selected(?!-hover)/,
      reason: `the prompt's send button, ${TONAL}`,
    },
    {
      file: `${V12}Chat/components/chat.scss`,
      match: /layer-selected-hover/,
      reason: `the prompt's send button hover, ${TONAL}`,
    },
    {
      file: `${V12}Chat/components/chat.scss`,
      match: /border-tile/,
      reason: `the prompt's send button contour, ${TONAL}`,
    },
    {
      file: `${V12}Notification/components/notification.scss`,
      match: /layer-selected/,
      reason: `the tonal fill on #e0e0e0 (chroma 0.00005, hue irrelevant); also ${TONAL}`,
    },
    {
      file: `${V12}Toolbar/components/toolbar.scss`,
      match: /layer-selected/,
      reason: `the pressed fill, ${TONAL}`,
    },
    {
      file: `${V12}Toolbar/components/toolbar.scss`,
      match: /border-tile-01/,
      reason: `the pressed contour, ${TONAL}`,
    },
    {
      file: `${V12}Toggle/components/toggle.scss`,
      match: /toggle-off/,
      reason: `the off track's fallback, ${TONAL}`,
    },
    {
      file: `${V12}Toggle/components/toggle.scss`,
      match: /ground\.step\(strong\)/,
      reason: `the off track off its ground (a nested relative color, read cool in Chrome 158 on page, card, modal and influencer); also ${TONAL}`,
    },
    {
      file: `${V12}Toggle/components/toggle.scss`,
      match: /color-mix\(\s*in srgb/,
      reason: `the on track (a color-mix in srgb origin), ${TONAL}`,
    },
    {
      file: `${V12}SelectionKit/components/_track.scss`,
      match: /ground\.step\(standard\)/,
      reason: `the tonal selector off its track (a nested relative color, read cool in Chrome 158 on every ground); also ${TONAL}`,
    },
    {
      file: `${V12}SelectionKit/components/selection-kit.scss`,
      match: /sel-surface|layer-selected|border-tile-01/,
      reason: `the tonal track, selector and contour, ${TONAL}`,
    },
    {
      file: `${V12}Slider/components/slider.scss`,
      match:
        /^oklch\(from color-mix\(in oklch, var\(--_tone\), var\(--_ink, var\(--_knob\)\) calc\(var\(--cds-slider-step\) \/ 2\)\) l calc\(c \/ \(1 - var\(--cds-slider-step\) \/ 200%\)\) h\)$/,
      reason:
        'the warning step: a saturated yellow mixed toward the knob, its chroma divided back out (measured safe in Chrome 158; the mix inside has its own oklch-ok reason)',
    },
    // A polar color-mix is exempt only by an entry with `mixes: true`; the entries above are for
    // relative colors and never cover a mix, whatever tokens its text names.
    {
      file: `${V12}MegaButton/components/mega-button.scss`,
      match: /color-mix\(in oklch/,
      mixes: true,
      reason:
        'not edited in this change; tertiary and ghost mixes take near-gray tokens and lose hue in Chrome 158 (about dE 0.5, on a press ripple); fix in a separate change to that file',
    },
  ];
  // An entry covers a finding of its own kind: a relative color by a plain entry, a mix by `mixes`.
  const covers = (
    a: (typeof ALLOWED)[number],
    f: Pick<(typeof found)[number], 'file' | 'kind' | 'text'>
  ) =>
    a.file === f.file &&
    !!a.mixes === (f.kind === 'mix') &&
    a.match.test(f.text);
  const allowedBy = (
    f: Pick<(typeof found)[number], 'file' | 'kind' | 'text'>
  ) => ALLOWED.filter((a) => covers(a, f));

  it('scans the whole v12 tree, nested directories included', () => {
    expect(files.length).toBeGreaterThan(300);
    expect(
      files.some((f) => f.includes('Chat/components/chat-surface.scss'))
    ).toBe(true);
    expect(files.some((f) => f.includes('.storybook'))).toBe(true);
    // Not the build's copies of a component's sheets.
    expect(files.some((f) => /components\/[^/]+\/scss\//.test(f))).toBe(false);
    expect(found.length).toBeGreaterThan(10);
  });

  it('no allow-list entry for a relative color exempts a mix, whatever tokens its text names', () => {
    const named =
      'color-mix(in oklch, var(--cds-layer-selected, #e0e1e4), #f4f5f8) toggle-off ground.step(strong) ground.step(standard) sel-surface border-tile-01 border-tile layer-selected-hover';
    const plain = ALLOWED.filter((a) => !a.mixes);
    expect(plain.length).toBeGreaterThan(10);
    for (const file of new Set(plain.map((a) => a.file))) {
      expect(allowedBy({ file, kind: 'mix', text: named }), file).toEqual([]);
    }
    // Only the entry that opts in covers a mix, and it covers no relative color.
    const mega = `${V12}MegaButton/components/mega-button.scss`;
    expect(
      allowedBy({ file: mega, kind: 'mix', text: 'color-mix(in oklch, a, b)' })
    ).toHaveLength(1);
    expect(
      allowedBy({ file: mega, kind: 'relative', text: 'oklch(from a l c h)' })
    ).toEqual([]);
  });

  it('the Slider entry is the warning step alone, not any relative color in slider.scss', () => {
    const slider = `${V12}Slider/components/slider.scss`;
    expect(
      allowedBy({
        file: slider,
        kind: 'relative',
        text: 'oklch(from var(--_knob) l c h)',
      })
    ).toEqual([]);
    expect(
      allowedBy({
        file: slider,
        kind: 'relative',
        text: 'oklch(from color-mix(in srgb, var(--_tone), #fff) l c h)',
      })
    ).toEqual([]);
  });

  it('no ground step or v12-styles sheet reads h off a plain origin', () => {
    expect(
      found.filter((f) => f.file.startsWith('packages/v12-styles'))
    ).toEqual([]);
  });
});

describe("a surface that publishes a ground makes everything inside it step off that ground: a tearsheet's influencer", () => {
  const influencer = '.cds-tearsheet__influencer';
  const tearsheet = split(
    compile(path.join(components, 'Tearsheet/components/tearsheet.scss'))
  );

  it('every fixed ground publishes the ground a stepped one steps off, as it does its base', () => {
    // A fixed ground: a surface's fill, as the tearsheet, the modal and the layer zones publish it.
    const one = compile(
      null,
      `@use '@carbon-labs/v12-styles/scss/ground'; .x { @include ground.ground(var(--x), $paint: false); }`
    );
    expect(declared(one, '.x', '--cds-ground-base')).toEqual(['var(--x)']);
    expect(declared(one, '.x', '--cds-ground-step-from')).toEqual(['var(--x)']);
    const page = compile(
      path.join(packages, 'v12-styles/src/styles/_grounds.scss')
    );
    // The v12 theme scopes publish the page's base (as written, with its zero-specificity :where()).
    const scopes = page.match(
      /:where\(\[data-carbon-theme=v12-light\][^{]*\)(?=\s*\{)/
    )?.[0];
    expect(scopes, 'the v12 scopes').toBeTruthy();
    const rule = page.slice(page.indexOf(scopes as string));
    expect(rule.slice(0, rule.indexOf('}'))).toContain(
      '--cds-ground-step-from: var(--cds-background)'
    );
    // A layer zone is a fixed ground of its own, through the module.
    for (const sel of ['.cds--layer-two', '.cds--layer-three']) {
      const base = declared(page, sel, '--cds-ground-base');
      expect(base.length, sel).toBeGreaterThan(0);
      expect(declared(page, sel, '--cds-ground-step-from'), sel).toEqual(base);
    }
    for (const [file, selector] of [
      ['Tearsheet/components/tearsheet.scss', '.cds-tearsheet__container'],
      ['Modal/components/modal.scss', '.cds-modal__container'],
    ]) {
      const css = split(compile(path.join(components, file))).fixed;
      const base = declared(css, selector, '--cds-ground-base');
      expect(base.length, file).toBeGreaterThan(0);
      expect(declared(css, selector, '--cds-ground-step-from'), file).toEqual(
        base
      );
    }
  });

  it('the influencer publishes itself as the ground a stepped one steps off, off the fixed ground (it cannot read its own)', () => {
    const [fixed] = declared(
      tearsheet.fixed,
      influencer,
      '--cds-ground-step-from'
    );
    expect(fixed).toBe(`var(--cds-surface-raised, ${theme('$layer-02')})`);
    const [from] = declared(
      tearsheet.relative,
      influencer,
      '--cds-ground-step-from'
    );
    const [ground] = declared(tearsheet.relative, influencer, '--cds-ground');
    expect(lightness(from)).toBe(EXPR.quiet);
    expect(from, 'the same step as the ground it paints').toBe(ground);
    expect(from).toContain('oklab(from var(--cds-ground-base');
    // A custom property that reads itself is invalid: it must not name the property it sets.
    expect(from).not.toContain('--cds-ground-step-from');
    expect(ground).not.toContain('--cds-ground-step-from');
  });

  for (const position of ['start', 'end']) {
    it(`the influencer at the ${position} publishes the same ground: its position says none`, () => {
      const placed = `.cds-tearsheet__main--influencer-${position} ${influencer}`;
      for (const prop of [
        '--cds-ground',
        '--cds-ground-base',
        '--cds-ground-step-from',
      ]) {
        expect(declared(tearsheet.fixed, placed, prop), placed + prop).toEqual(
          []
        );
        expect(
          declared(tearsheet.relative, placed, prop),
          placed + prop
        ).toEqual([]);
      }
      for (const prop of ['--cds-ground', '--cds-ground-step-from']) {
        expect(
          declared(tearsheet.relative, influencer, prop).length,
          prop
        ).toBe(1);
      }
    });
  }

  const modal = (t: string) =>
    GROUNDS.find((g) => g.theme === t && g.name === 'modal')!;
  for (const t of ['v12-light', 'v12-dark']) {
    const { dir, text } = INK[t];
    for (const position of ['start', 'end']) {
      const at = `v12 ${t.replace('v12-', '')}, influencer at the ${position}`;
      const tearsheetFill = rgb(modal(t).color);
      const influencerFill = step('quiet', tearsheetFill, dir);

      it(`the tracks step off the influencer, 1.14:1, toward the ink, not level with it (${at})`, () => {
        const track = step('quiet', influencerFill, dir);
        expect(contrast(track, influencerFill)).toBeGreaterThanOrEqual(
          RATIO.quiet - 0.01
        );
        expect(contrast(track, influencerFill)).toBeLessThan(
          RATIO.quiet + 0.05
        );
        expect(Math.sign(oklch(track)[0] - oklch(influencerFill)[0])).toBe(dir);
        // Stepped off the tearsheet, as before, the track was the influencer's own fill: 1.00:1.
        const before = step('quiet', tearsheetFill, dir);
        expect(contrast(before, influencerFill)).toBeLessThan(1.01);
        expect(contrast(track, before)).toBeGreaterThan(1.1);
      });

      it(`the main pane's track is 1.14:1 off the tearsheet, as in the influencer (${at})`, () => {
        // The main pane sits on the tearsheet's fill: `--cds-ground-step-from` is its base, so
        // the track is the step off the tearsheet, unchanged by the influencer's step.
        const track = step('quiet', tearsheetFill, dir);
        const inInfluencer = step('quiet', influencerFill, dir);
        expect(contrast(track, tearsheetFill)).toBeGreaterThanOrEqual(
          RATIO.quiet - 0.01
        );
        expect(
          Math.abs(
            contrast(track, tearsheetFill) -
              contrast(inInfluencer, influencerFill)
          ),
          'the same ratio on every ground'
        ).toBeLessThan(0.01);
      });

      it(`the selectors read on the track in the influencer, and the hairline stays above them (${at})`, () => {
        const track = step('quiet', influencerFill, dir);
        const tonal = step('standard', track, dir);
        expect(
          contrast(tonal, track),
          'tonal on the track'
        ).toBeGreaterThanOrEqual(RATIO.standard - 0.01);
        expect(contrast(rgb(text), tonal), 'its label').toBeGreaterThanOrEqual(
          4.5
        );
        // Hero (blue 60, with a blue 50 rim on dark) stays 3:1 or more off the track on the influencer.
        expect(
          Math.max(
            contrast(rgb('#0f62fe'), track),
            dir > 0 ? contrast(rgb('#4589ff'), track) : 0
          ),
          'hero on the track'
        ).toBeGreaterThanOrEqual(3);
        for (const [fill, expr] of [
          ['outline-led', LIFT],
          ['full', LIFT_STANDARD],
        ] as const) {
          const raised = toSrgb([
            evaluate(expr, oklch(track)[0], dir),
            ...oklch(track).slice(1),
          ] as Rgb);
          expect(
            contrast(raised, track),
            `outlined ${fill}`
          ).toBeGreaterThanOrEqual(1.1);
          const hairline = step('line', raised, dir);
          expect(
            contrast(hairline, raised),
            `its hairline, ${fill}`
          ).toBeGreaterThanOrEqual(RATIO.line - 0.01);
          expect(contrast(hairline, raised)).toBeLessThan(RATIO.line + 0.02);
        }
        expect(
          contrast(step('line', track, dir), track),
          'a divider on it'
        ).toBeGreaterThan(contrast(tonal, track));
      });

      it(`the code well is the inset quiet step off the influencer, visible on it (${at})`, () => {
        const well = step('quiet', influencerFill, dir, INSET);
        expect(contrast(well, influencerFill)).toBeGreaterThanOrEqual(
          RATIO.quiet - 0.01
        );
        // Stepped off the tearsheet it was level with the influencer (light) or 1.30 off it (dark).
        const before = step('quiet', tearsheetFill, dir, INSET);
        expect(
          contrast(before, influencerFill) < 1.01 ||
            contrast(before, influencerFill) > 1.25,
          'before: level with the influencer, or louder than a step'
        ).toBe(true);
        expect(contrast(well, influencerFill)).toBeLessThan(RATIO.quiet + 0.05);
      });
    }
  }
});
