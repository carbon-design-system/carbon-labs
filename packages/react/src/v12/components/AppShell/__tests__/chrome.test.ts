/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The AppShell chrome in the page's theme, as compiled: the header bar, the
// nav column and the frame round an inset workspace are the quiet step off the
// page's ground (v12 light and dark, with relative color), the canvas is the
// ground, and what stands on the chrome steps off it. A chrome in a theme of
// its own, v11 and a browser without relative color keep their fixed fills.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString, Logger } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../../../../..');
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
/** The v12 page base the chrome is measured on (the page's `--cds-background` in the Storybook themes). The step is solved off whatever the page's background is; these are the values the documented hexes and ratios use. */
const PAGE: Record<string, string> = {
  'v12-light': '#f9fafd',
  'v12-dark': '#0a0b0d',
};
/** The last fixed value for a property on a selector naming the theme. */
function themeValue(theme: string, prop: string): string {
  if (prop === '--cds-background') {
    return PAGE[theme] as string;
  }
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
    throw new Error(`the sheet names no ${prop} for ${theme}`);
  }
  return found;
}

/** The v12 themes' layers (Carbon's v12 light and dark, previewed in Storybook). */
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
    const v = themeValue(t, prop);
    return v.startsWith('#') ? v : themeValue(t, '--cds-surface');
  };
  return [
    { name: 'page', color: themeValue(t, '--cds-background') },
    { name: 'layer two', color: LAYERS[t][0] },
    { name: 'layer three', color: LAYERS[t][1] },
    {
      name: 'card, tile, side panel, popover',
      color: themeValue(t, '--cds-surface'),
    },
    { name: 'workspace, review app', color: themeValue(t, '--cds-surface') },
    { name: 'card in the workspace', color: fixed('--cds-surface-up') },
    {
      // A table's rows in the workspace: half its fill, half the content's step.
      name: 'data table in the workspace',
      color: mix(themeValue(t, '--cds-surface'), fixed('--cds-surface-up')),
    },
    {
      name: 'modal',
      color:
        t === 'v12-dark'
          ? themeValue(t, '--cds-surface-raised')
          : themeValue(t, '--cds-surface'),
    },
  ]
    .map((g): Ground => ({ theme: t, ...g }))
    .concat({
      // A zone of the other theme: its own ink, on its own base.
      theme: other,
      name: `zone on a ${t} page`,
      color: themeValue(other, '--cds-background'),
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
  // A flush layout: where the rail's edge line is drawn.
  const flushShell =
    '.cds-app-shell:not([data-cds-theme]):not([data-main-frame=inset])';
  const flushBody = `${flushShell} > .cds-app-shell__body`;
  const flushColumn = `${flushBody} > :is(.cds-app-shell__nav-col, .cds-scroller.cds-app-shell__nav)`;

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

  it('the header keeps its hairline, and a flush layout’s rail gets one at its canvas edge, the line step off the chrome', () => {
    const header = `${shell} > .cds-app-shell__header > .cds-app-header:not(.cds-app-header--ghost)`;
    const line = 'var(--cds-app-shell-line)';
    expect(
      declared(css.relative, `${header}:not([data-cds-theme])`, 'box-shadow')
    ).toEqual([`inset 0 -1px 0 ${line}`]);
    // At the end of the column, and of the scroller in it (which paints over the column's), mirrored right to left.
    for (const sel of [
      flushColumn,
      `${flushBody} > .cds-app-shell__nav-col > .cds-scroller.cds-app-shell__nav`,
    ]) {
      expect(declared(css.relative, sel, 'box-shadow'), sel).toEqual([
        `inset -1px 0 0 ${line}`,
      ]);
      expect(
        declared(css.relative, `${sel}:dir(rtl)`, 'box-shadow'),
        sel
      ).toEqual([`inset 1px 0 0 ${line}`]);
    }
    // A floating rail's track paints over both, with round corners: the line is its last pixel column.
    const track = `${flushBody} > .cds-app-shell__nav-col--float > .sidenav:not([data-floating]) > .sel.sidenav__track`;
    expect(declared(css.relative, track, 'background-image')).toEqual([
      `linear-gradient(to right, transparent calc(100% - 1px), ${line} 0)`,
    ]);
    expect(
      declared(css.relative, `${track}:dir(rtl)`, 'background-image')
    ).toEqual([
      `linear-gradient(to left, transparent calc(100% - 1px), ${line} 0)`,
    ]);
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

  /** The body of the first at-rule that starts with `query` (braces matched). */
  const atRule = (text: string, query: string) => {
    const at = text.indexOf(query);
    expect(at, query).toBeGreaterThanOrEqual(0);
    const open = text.indexOf('{', at);
    let depth = 0;
    let end = open;
    for (; end < text.length; end++) {
      if (text[end] === '{') {
        depth++;
      }
      if (text[end] === '}' && --depth === 0) {
        break;
      }
    }
    return text.slice(open + 1, end);
  };

  it('in forced colors the header’s foot and a flush layout’s rail edge are borders, which keep the layout', () => {
    // Forced colors drop box shadows: the hairline and the edge line are borders in a system color there. The
    // rail's is on a pseudo-element on the end of the column (logical, so mirrored right to left), so the
    // column's width holds; the header is border-box, so its 48px does. An inset layout draws no rail line, so
    // it has no border either (its workspace has its own).
    const forced = atRule(
      compile(path.join(components, 'AppShell/components/app-shell.scss')),
      '@media (forced-colors: active)'
    );
    const rules = [...forced.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
      sel: m[1].replace(/\s+/g, ' ').trim(),
      body: m[2],
    }));
    const at = (sel: string, prop: string) =>
      rules
        .filter((r) => r.sel === sel)
        .flatMap((r) => [
          ...r.body.matchAll(new RegExp(`${prop}:\\s*([^;]+);`, 'g')),
        ])
        .map((d) => d[1].trim());
    expect(
      at('.cds-app-header:not(.cds-app-header--ghost)', 'border-block-end')
    ).toEqual(['1px solid CanvasText']);
    const edge = `${flushColumn}::after`;
    expect(at(edge, 'border-inline-end')).toEqual([
      'var(--cds-app-shell-edge, 0px) solid CanvasText',
    ]);
    expect(at(edge, 'inset-inline-end')).toEqual(['0']);
    expect(at(edge, 'inset-block')).toEqual(['0']);
    expect(at(edge, 'position')).toEqual(['absolute']);
    // The width is set in the v12 gate, on the column, so v11 and a chrome in a theme of its own have none.
    expect(forced).toMatch(/--cds-app-shell-edge: 1px/);
    expect(forced).toContain('@container style(--cds-ground-on: 1)');
    expect(forced).not.toMatch(/border-inline-end: 1px/);
    // The column holds it in a container; a floating rail's open panel has its own edge.
    expect(
      at(
        `${flushShell}.cds-app-shell--container > .cds-app-shell__body > :is(.cds-app-shell__nav-col, .cds-scroller.cds-app-shell__nav)`,
        'position'
      )
    ).toEqual(['relative']);
    expect(
      at(
        `${flushBody} > .cds-app-shell__nav-col--float:has(> .sidenav[data-floating])::after`,
        'content'
      )
    ).toEqual(['none']);
    // No rule in forced colors draws or positions a rail edge outside a flush layout.
    for (const r of rules) {
      if (/app-shell__nav/.test(r.sel)) {
        expect(r.sel, 'a rail edge outside a flush layout').toContain(
          ':not([data-main-frame=inset])'
        );
      }
    }
    expect(at(`${column}::after`, 'border-inline-end')).toEqual([]);
  });

  it('the page’s mat stops at the workspace on the nav’s side, mirrored right to left, and never reaches over the rail', () => {
    // On the page the mat was over the nav column's last 8px (z 7970), by a physical clip (the wrong side right to
    // left); it is logical now.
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
        expect(themeValue(theme, '--cds-surface-up')).toBe(want);
      }
    });

    for (const theme of ['v12-light', 'v12-dark']) {
      it(`the raised surface is the page's quiet surface off the canvas, the ratio a flush main has, ${theme}`, () => {
        const canvas = rgb(themeValue(theme, '--cds-background'));
        const raised = rgb(themeValue(theme, '--cds-surface'));
        const old = rgb(themeValue(theme, '--cds-surface-up'));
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
      const ground = rgb(themeValue(theme, '--cds-background'));
      expect(hex(step('quiet', ground, INK[theme].dir, INSET))).toBe(want);
    }
  });
});
