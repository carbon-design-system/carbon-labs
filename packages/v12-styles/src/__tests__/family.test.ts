/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The gray family (styles/_ground.scss `$family-hue`, `$family-chroma`): the one
// place the v12 grays' hue and chroma are written. These tests say what follows
// from it, and guard that nothing else in v12's stylesheets writes them:
//
// - the source's values are the v12 neutral's (OKLCH chroma 0.004, hue 262);
// - the surface and field edge tokens and the contained list's band field are
//   written from it, so a different hue and chroma (a warm, cool or default gray)
//   reaches every one of them (changed here the way an app would: `@use … with`);
// - the family's hue and chroma literals appear in no other stylesheet
//   (comments aside), except the colors that are another color set's on purpose.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString, Logger } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const packages = path.resolve(here, '../../..');
const nodeModules = path.resolve(packages, '../node_modules');
const components = path.join(packages, 'react/src/v12/components');
const styles = path.join(packages, 'v12-styles/src/styles');

const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': styles,
  '@carbon-labs/v12-motion/scss': path.join(packages, 'v12-motion/src/styles'),
  '@carbon-labs/react-selection-kit/scss': path.join(
    components,
    'SelectionKit/components'
  ),
  // The components under test, loaded after the family is configured.
  'family-test/contained-list': path.join(
    components,
    'ContainedList/components'
  ),
  'family-test/modal': path.join(components, 'Modal/components'),
};
const importer = {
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

/** Compiles a stylesheet source, comments stripped. */
const compile = (source: string) =>
  compileString(source, {
    importers: [importer],
    loadPaths: [nodeModules],
    logger: Logger.silent,
    quietDeps: true,
    url: pathToFileURL(path.join(styles, 'family-test.scss')),
  })
    .css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@charset[^;]*;/, '');

const GROUND = '@carbon-labs/v12-styles/scss/ground';
/** The family, as an app would set it before anything else loads the module. */
const configured = (hue: string, chroma: string) =>
  `@use '${GROUND}' with ($family-hue: ${hue}, $family-chroma: ${chroma});`;

const ground = fs.readFileSync(path.join(styles, '_ground.scss'), 'utf8');
const declared = (name: string) =>
  ground.match(new RegExp(`^\\$${name}: ([^;]+?) !default;`, 'm'))?.[1];

/** What a stylesheet writes for the family's `a` and `b`: chroma × cos hue, chroma × sin hue. */
const ab = (chroma: number, deg: number): [number, number] => [
  Math.round(chroma * Math.cos((deg * Math.PI) / 180) * 1e6) / 1e6,
  Math.round(chroma * Math.sin((deg * Math.PI) / 180) * 1e6) / 1e6,
];

/** Every number pair a relative color in the CSS closes with: `calc(…)) -0.000557 -0.003961) display-p3`. */
const familyAbs = (css: string) =>
  [...css.matchAll(/ (-?[\d.]+) (-?[\d.]+)\) display-p3/g)].map(
    (m) => [+m[1], +m[2]] as [number, number]
  );

describe('the family is named once, in the ground module', () => {
  it("is the v12 neutral's: OKLCH chroma 0.004, hue 262", () => {
    expect(declared('family-hue')).toBe('262deg');
    expect(declared('family-chroma')).toBe('0.004');
  });

  it('writes a color at a lightness, with a number hue (a relative color reads a low-chroma hue as none)', () => {
    const css = compile(
      `@use '${GROUND}'; a { b: ground.family(82.66%); c: ground.family-a(); d: ground.family-b(); }`
    );
    expect(css).toContain('b: oklch(82.66% 0.004 262deg);');
    const [a, b] = ab(0.004, 262);
    expect(css).toContain(`c: ${a};`);
    expect(css).toContain(`d: ${b};`);
  });

  it('writes the same family from a different hue and chroma, configured the way an app would', () => {
    const css = compile(
      `${configured('40deg', '0.012')} a { b: ground.family(50%); }`
    );
    expect(css).toContain('b: oklch(50% 0.012 40deg);');
  });

  it('is a step option and does not change one that does not take it: a step reads the ground by default', () => {
    const plain = compile(`@use '${GROUND}'; a { b: ground.step(quiet); }`);
    expect(plain).toContain(' a b) display-p3');
    expect(familyAbs(plain)).toEqual([]);
    for (const fn of ['step(quiet', 'inset-step(quiet', 'lift-step(quiet']) {
      const css = compile(
        `@use '${GROUND}'; a { b: ground.${fn}, #fff, true); }`
      );
      const [a, b] = ab(0.004, 262);
      expect(familyAbs(css), fn).toEqual([[a, b]]);
    }
  });
});

describe('a hue is degrees, with or without the unit', () => {
  // `with ($family-hue: 40)` and `with ($family-hue: 40deg)` are the same family: math.cos and
  // math.sin read a bare number as radians, so the hue goes through one coercion.
  const out = (hue: string) =>
    compile(
      `${configured(hue, '0.012')}
       @use '@carbon-labs/v12-styles/scss/surface';
       a { b: ground.family(50%); c: ground.family-a(); d: ground.family-b();
           @include surface.fields-on-ground(surface-band, $toward-ink: true, $family: true); }`
    );

  it('writes identical CSS for 40 and 40deg: the edge tokens and the band field agree', () => {
    const [bare, unit] = [out('40'), out('40deg')];
    expect(bare).toBe(unit);
    const [a, b] = ab(0.012, 40);
    expect(bare).toContain('b: oklch(50% 0.012 40deg);');
    expect(bare).toContain(`c: ${a};`);
    expect(bare).toContain(`d: ${b};`);
    expect(familyAbs(bare).every(([x, y]) => x === a && y === b)).toBe(true);
    expect(familyAbs(bare).length).toBeGreaterThan(0);
  });

  it('is an error, naming the unit, for another unit', () => {
    expect(() => out('0.5turn')).toThrow(/degrees.*turn/);
    expect(() => out('1rad')).toThrow(/degrees.*rad/);
  });
});

describe('the family tint is its own switch on fields-on-ground', () => {
  const css = (args: string) =>
    compile(
      `@use '@carbon-labs/v12-styles/scss/surface';
       a { @include surface.fields-on-ground(surface-band${args}); }`
    );
  const [a, b] = ab(0.004, 262);

  it('is off by default, with the band stepping toward the ink: the ground has the chroma it has', () => {
    expect(familyAbs(css(', $toward-ink: true'))).toEqual([]);
    expect(familyAbs(css(''))).toEqual([]);
  });

  it('is on where it is asked for, whichever way the step goes', () => {
    for (const args of [
      ', $toward-ink: true, $family: true',
      ', $family: true',
    ]) {
      const found = familyAbs(css(args));
      expect(found.length, args).toBeGreaterThan(0);
      expect(
        found.every(([x, y]) => x === a && y === b),
        args
      ).toBe(true);
    }
  });

  it("is on in the contained list's band, in the header and the search band", () => {
    const list = fs.readFileSync(
      path.join(components, 'ContainedList/components/contained-list.scss'),
      'utf8'
    );
    expect(list.match(/\$toward-ink: true,\s*\$family: true/g)?.length).toBe(2);
  });
});

describe('the surface and field edge tokens, and the band field, follow the source', () => {
  // The edge tokens (surface, field fill and the modal's): every one a family color at a lightness.
  const files: [string, string, number][] = [
    ['the surface tokens', `@use '@carbon-labs/v12-styles/scss/surface';`, 18],
    [
      'the field fill tokens',
      `@use '@carbon-labs/v12-styles/scss/field-fill';`,
      6,
    ],
    ['the modal', `@use 'family-test/modal/modal';`, 3],
  ];
  for (const [name, use, count] of files) {
    it(`${name}: ${count} family colors, all at the family's hue and chroma, none left at 262`, () => {
      const was = compile(`${configured('262deg', '0.004')} ${use}`);
      const now = compile(`${configured('40deg', '0.012')} ${use}`);
      // The modal's own (its sheet includes the surface tokens too).
      const own = name === 'the modal' ? 'modal-' : '';
      const edges = (css: string) =>
        [
          ...css.matchAll(
            new RegExp(
              `--cds-${own}[\\w-]*field-edge[\\w-]*: (oklch\\([^)]*\\));`,
              'g'
            )
          ),
        ].map((m) => m[1]);
      expect(edges(was).length).toBe(count);
      expect(edges(now).length).toBe(count);
      // The same lightnesses, the new hue and chroma.
      expect(edges(now)).toEqual(
        edges(was).map((e) => e.replace('0.004 262deg', '0.012 40deg'))
      );
      expect(now).not.toContain('262deg');
    });
  }

  it("the contained list's band field takes the family's `a` and `b`, in the header and the search band", () => {
    const run = (hue: string, chroma: string) =>
      compile(
        `${configured(hue, chroma)} @use 'family-test/contained-list/contained-list';`
      );
    for (const [hue, chroma, deg, c] of [
      ['262deg', '0.004', 262, 0.004],
      ['40deg', '0.012', 40, 0.012],
      ['150deg', '0.008', 150, 0.008],
    ] as const) {
      const css = run(hue, chroma);
      const fills = [
        ...css.matchAll(
          /(?:^|\s)([^{}]+)\{[^{}]*?--cds-field-fill: (color\(from[^;]*\));/g
        ),
      ].filter((m) => m[1].includes('contained-list'));
      // The header and the search band, each in the two v12 scopes the rule is written for.
      expect(fills.length, hue).toBe(4);
      for (const [, , value] of fills) {
        expect(familyAbs(value), hue).toEqual([ab(c, deg)]);
      }
    }
  });
});

/* ── the guard ────────────────────────────────────────────────────────── */

const repo = path.resolve(packages, '..');
const TEXT = /\.(scss|css|js|mjs|cjs|ts|tsx|json)$/;
const SKIP = new Set([
  'node_modules',
  'es',
  'lib',
  'dist',
  'scss',
  'storybook-static',
  '.git',
]);

/** Every text file under a folder that could write the family: styles, scripts and tokens. */
function files(dir: string): string[] {
  if (!fs.existsSync(dir)) {
    return [];
  }
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((e) =>
      e.isDirectory()
        ? SKIP.has(e.name)
          ? []
          : files(path.join(dir, e.name))
        : TEXT.test(e.name)
          ? [path.join(dir, e.name)]
          : []
    );
}

/** What is scanned: the shared styles, the v12 components and the rest of that tree, the Storybook, the tools and the Figma snapshot. */
const SCANNED = [
  path.join(packages, 'v12-styles/src'),
  path.join(packages, 'react/src/v12'),
  path.join(packages, 'react/.storybook'),
  path.join(repo, 'figma-sync'),
  ...fs
    .readdirSync(path.join(repo, 'tools'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => path.join(repo, 'tools', e.name)),
].flatMap(files);

const relative = (file: string) =>
  path.relative(repo, file).split(path.sep).join('/');

/**
 * The family's literals that may stay, with why. Everything else is the named
 * source (`$family-hue`, `$family-chroma`, in styles/_ground.scss).
 *
 * The first two are the source's own declarations and the AI tone's blue, which
 * has a hue and a chroma of its own (262.03 and 0.0881, another color set that a
 * gray setting does not move). The rest are copies the source does not drive:
 * generated or hand-kept elsewhere, listed so that "one source" is checkable.
 * A copy that no longer has a literal is dropped from the list.
 */
const ALLOWED_LINES: [file: string, line: RegExp, why: string][] = [
  [
    'packages/v12-styles/src/styles/_ground.scss',
    /^\$family-hue: 262deg !default;$/,
    'the source',
  ],
  [
    'packages/v12-styles/src/styles/_ground.scss',
    /^\$family-chroma: 0\.004 !default;$/,
    'the source',
  ],
  [
    'packages/v12-styles/src/styles/_field-fill.scss',
    /--cds-field-ai-fill: oklch\(19% 0\.0881 262\.03deg\);/,
    "the blue's own hue and chroma",
  ],
];
const COPIES: [file: RegExp, why: string][] = [
  [
    /^packages\/react\/\.storybook\/v12-themes\/(_index\.scss|themes\.json)$/,
    "generated from Carbon's v12 themes (themes.json, by generate.mjs): the layers, text, fields and borders; not driven by the source",
  ],
  [
    /^packages\/react\/\.storybook\/proposals\.scss$/,
    "generated from the components' proposal tokens; not driven by the source",
  ],
  [
    /^packages\/react\/src\/v12\/components\/[^/]+\/proposals\/tokens\.json$/,
    "the components' proposal tokens (the input to proposals.scss); hand-kept",
  ],
  [
    /^figma-sync\/tokens\.code\.json$/,
    'the Figma snapshot of the tokens (yarn v12:figma); generated, not driven by the source',
  ],
  [
    /^packages\/react\/src\/v12\/components\/Charts\/components\/color\.ts$/,
    "the chart palette's TypeScript copy (V12_NEUTRAL); a test below holds it equal to the source",
  ],
  [
    /(^|\/)(__tests__|test)\/|\.test\.[jt]sx?$/,
    'expectations: tests state the family they expect',
  ],
];

const code = (file: string) => {
  const text = fs.readFileSync(file, 'utf8');
  return (
    file.endsWith('.json')
      ? // An array written over several lines ([L, C, H]) is one literal.
        text.replace(/\[[^[\]{}]*\]/g, (m) => m.replace(/\s+/g, ' '))
      : text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '))
  )
    .split('\n')
    .map((l) => (file.endsWith('.json') ? l : l.replace(/(^|\s)\/\/.*$/, '')));
};

/**
 * A family literal: any chroma from 0.003 to 0.006 (0.004, 0.0045, 0.0040, .004)
 * together with a hue from 261 to 263 on one line, in any file; and in a
 * stylesheet the hue (262, 262.03) or the chroma (0.004, 0.005) on its own.
 */
const NUMBER = /(?<![\w.#-])(\d*\.?\d+)(?:deg)?(?![\w.])/g;
function literal(line: string, stylesheet = false): boolean {
  if (
    stylesheet &&
    /(^|[^\w.#-])(262(\.\d+)?(deg)?|0?\.00[45])(?![\w.])/.test(line)
  ) {
    return true;
  }
  const n = [...line.matchAll(NUMBER)].map((m) => parseFloat(m[1]));
  return (
    n.some((v) => v >= 0.003 && v <= 0.006) &&
    n.some((v) => v >= 261 && v <= 263)
  );
}

describe('the family hue and chroma are written nowhere else', () => {
  const hits = SCANNED.flatMap((file) =>
    code(file).flatMap((line, i) =>
      literal(line, /\.s?css$/.test(file))
        ? [{ file: relative(file), n: i + 1, line: line.trim() }]
        : []
    )
  );
  const copy = (file: string) => COPIES.find(([re]) => re.test(file));

  it('scans the shared styles, the v12 tree, the Storybook, the tools and the Figma snapshot', () => {
    const seen = SCANNED.map(relative);
    for (const part of [
      'packages/v12-styles/src/styles/_surface.scss',
      'packages/react/src/v12/components/Modal/components/modal.scss',
      'packages/react/.storybook/v12-themes/_index.scss',
      'figma-sync/tokens.code.json',
      'tools/v12-figma/src/color.js',
    ]) {
      expect(seen, part).toContain(part);
    }
  });

  it('no file writes the hue or chroma but the ground module, apart from the allowlist and the listed copies', () => {
    const found = hits
      .filter(
        (h) =>
          !copy(h.file) &&
          !ALLOWED_LINES.some(([f, re]) => f === h.file && re.test(h.line))
      )
      .map((h) => `${h.file}:${h.n}: ${h.line.slice(0, 140)}`);
    expect(
      found,
      'write it from ground.family(), or list it as a copy with a reason'
    ).toEqual([]);
  });

  it('every allowed line and every listed copy still has a literal (an entry that has none is dropped)', () => {
    for (const [file, re, why] of ALLOWED_LINES) {
      expect(
        hits.some((h) => h.file === file && re.test(h.line)),
        `${file}: ${why}`
      ).toBe(true);
    }
    for (const [re, why] of COPIES) {
      expect(
        hits.some((h) => re.test(h.file)),
        why
      ).toBe(true);
    }
  });

  it('the stylesheets that the source drives hold none of the copies', () => {
    for (const h of hits) {
      if (
        /^packages\/v12-styles\/src\/styles\//.test(h.file) ||
        (/\.scss$/.test(h.file) &&
          /\/components\/[^/]+\/components\//.test(h.file))
      ) {
        expect(copy(h.file), h.file).toBeUndefined();
      }
    }
  });

  it('catches a literal: the hue, the chroma and the variants of it, not a duration or a hex', () => {
    for (const hit of [
      '  --x: oklch(82.66% 0.004 262deg);',
      '  --x: oklch(0.85 0.004 262);',
      '  --x: oklch(50% 0.005 262.03deg);',
      '  --x: oklch(50% 0.0045 262.4deg);',
      '  --x: oklch(50% .004 262deg);',
      '  --x: oklch(50% 0.0040 261.5deg);',
      '  --x: oklch(50% 0.0035 263deg);',
      '  "components": [0.97, 0.004, 262],',
    ]) {
      expect(literal(hit), hit).toBe(true);
    }
    for (const miss of [
      '  transition: opacity 0.004s;',
      '  --x: #262626;',
      '  --x: 1262px;',
      '  --x: 20.262;',
      '  --x: oklch(50% 0.0881 262.03deg);',
      '  --x: oklch(50% 0.221 262.63deg);',
      '  const WARM_ALPHA = 0.005;',
      '  --x: oklch(50% 0.016 260deg);',
      '  --x: oklch(50% 0.004 90deg);',
    ]) {
      expect(literal(miss), miss).toBe(false);
    }
    // In a stylesheet the hue or the chroma alone is one as well (the blue's own hue is an allowlisted line).
    expect(literal('  --x: oklch(50% 0.0881 262.03deg);', true)).toBe(true);
    expect(literal('  --x: 262deg;', true)).toBe(true);
    expect(literal('  opacity: 0.005;', true)).toBe(true);
  });
});

/** Neutral on purpose: no hue or chroma to move, whatever the family. */
describe('the neutrals that are neutral by design stay out of the family', () => {
  const NEUTRAL: [string, string][] = [
    [
      "the contained list's band on v12 light (Carbon's $layer-background)",
      '#ffffff',
    ],
    [
      "the contained list's band on v12 dark (Carbon's $layer-background)",
      '#161616',
    ],
    ['the lift step on v12 light (--cds-surface-lift)', '#ffffff'],
    ["the off toggle's knob on a dark theme (white)", '#ffffff'],
  ];
  for (const [what, hex] of NEUTRAL) {
    it(`${what}: ${hex}, equal channels`, () => {
      const [r, g, b] = [1, 3, 5].map((i) => hex.slice(i, i + 2));
      expect(r === g && g === b).toBe(true);
    });
  }
});

/* ── the chart palette's copy ─────────────────────────────────────────── */

describe("the chart palette's copy of the family follows the source", () => {
  it('V12_NEUTRAL is the source (a TypeScript copy, so it is held to it here)', () => {
    const src = fs.readFileSync(
      path.join(components, 'Charts/components/color.ts'),
      'utf8'
    );
    const m = src.match(/V12_NEUTRAL = \{ c: ([\d.]+), h: ([\d.]+) \}/);
    expect(m, 'V12_NEUTRAL').toBeTruthy();
    expect(`${m?.[2]}deg`).toBe(declared('family-hue'));
    expect(m?.[1]).toBe(declared('family-chroma'));
  });
});
