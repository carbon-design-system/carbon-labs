/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The icon-only secondary (IconButton, and the Button's `hasIconOnly`, which
// hands off to it) takes the text secondary Button's quiet fill, its hover
// and its ink in the v12 themes, so the two match side by side: read from the
// compiled stylesheets. White, g10, g90 and g100 keep Carbon's
// `$button-secondary`, and the selected look keeps its own.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const components = path.resolve(here, '../..');
const packages = path.resolve(components, '../../../..');
const nodeModules = path.resolve(packages, '../node_modules');

// The v12 Sass from source, not from a build.
const sources: Record<string, string> = {
  '@carbon-labs/v12-styles/scss': path.join(packages, 'v12-styles/src/styles'),
  '@carbon-labs/v12-motion/scss': path.join(packages, 'v12-motion/src/styles'),
};
const importer = {
  findFileUrl(url: string) {
    for (const [prefix, dir] of Object.entries(sources)) {
      if (url.startsWith(prefix)) {
        return pathToFileURL(path.join(dir, url.slice(prefix.length + 1)));
      }
    }
    return null;
  },
};

const compile = (file: string) =>
  compileString(fs.readFileSync(file, 'utf8'), {
    importers: [importer],
    loadPaths: [nodeModules],
    url: pathToFileURL(file),
    silenceDeprecations: ['if-function'],
  })
    .css.replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/@charset[^;]*;/, '');

interface Rule {
  /** The at-rules round it, outermost first. */
  at: string[];
  selectors: string[];
  decls: Record<string, string>;
}

/** Every style rule in a compiled sheet, with the at-rules it sits in. */
function rules(css: string): Rule[] {
  const out: Rule[] = [];
  const stack: string[] = [];
  let buf = '';
  for (const ch of css) {
    if (ch === '{') {
      stack.push(buf.trim());
      buf = '';
    } else if (ch === '}') {
      const prelude = stack.pop() ?? '';
      if (!prelude.startsWith('@') && buf.trim()) {
        const decls: Record<string, string> = {};
        for (const d of buf.split(/;(?![^(]*\))/)) {
          const i = d.indexOf(':');
          // Whitespace collapsed: nesting indents a value's lines.
          if (i > 0) {
            decls[d.slice(0, i).trim()] = d
              .slice(i + 1)
              .replace(/\s+/g, ' ')
              .replace(/\( /g, '(')
              .trim();
          }
        }
        out.push({
          at: stack.filter((p) => p.startsWith('@')),
          selectors: prelude.split(/,(?![^(]*\))/).map((s) => s.trim()),
          decls,
        });
      }
      buf = '';
    } else {
      buf += ch;
    }
  }
  return out;
}

const tooltipCss = compile(
  path.join(components, 'Tooltip/components/tooltip.scss')
);
const tooltip = rules(tooltipCss);
const button = rules(
  compile(path.join(components, 'Button/components/button.scss'))
);

const V12_QUERY = '@container style(--cds-ground-on: 1)';
const V11_SCOPES = ['white', 'g10', 'g90', 'g100'];

/** The declarations a selector gets outside any at-rule, merged in order. */
const fixed = (sheet: Rule[], selector: string) =>
  Object.assign(
    {},
    ...sheet
      .filter((r) => !r.at.length && r.selectors.includes(selector))
      .map((r) => r.decls)
  ) as Record<string, string>;

/** The rule inside the v12 query (not the relative color step's) whose selector starts with `prefix`. */
const v12Rule = (prefix: string) => {
  const found = tooltip.filter(
    (r) =>
      r.at.includes(V12_QUERY) &&
      !r.at.some((a) => a.startsWith('@supports')) &&
      r.selectors.some((s) => s.startsWith(prefix))
  );
  expect(found).toHaveLength(1);
  return found[0];
};

const PAINT = ['--rollover-rest', '--rollover-hover', 'color'] as const;

type Specificity = [number, number, number];

/** Splits on `sep` outside parentheses and brackets. */
function splitTop(text: string, sep: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (ch === '(' || ch === '[') {
      depth++;
    }
    if (ch === ')' || ch === ']') {
      depth--;
    }
    if (ch === sep && depth === 0) {
      parts.push(cur);
      cur = '';
    } else {
      cur += ch;
    }
  }
  return [...parts, cur];
}

const add = (a: Specificity, b: Specificity): Specificity => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];
const compare = (a: Specificity, b: Specificity) =>
  a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/**
 * A complex selector's specificity (Selectors 4): `:is()` and `:not()` count
 * their most specific argument, `:where()` nothing.
 */
function specificity(selector: string): Specificity {
  let total: Specificity = [0, 0, 0];
  const re =
    /#[\w-]+|\.[\w-]+|\[[^\]]*\]|::[\w-]+|:([\w-]+)(\((?:[^()]|\([^()]*\))*\))?|[a-zA-Z][\w-]*|\*/g;
  for (const m of selector.matchAll(re)) {
    const [tok, name, args] = m;
    if (tok.startsWith('#')) {
      total = add(total, [1, 0, 0]);
    } else if (tok.startsWith('.') || tok.startsWith('[')) {
      total = add(total, [0, 1, 0]);
    } else if (tok.startsWith('::')) {
      total = add(total, [0, 0, 1]);
    } else if (name === 'where') {
      continue;
    } else if (name === 'is' || name === 'not' || name === 'has') {
      const list = splitTop(args.slice(1, -1), ',').map((s) =>
        specificity(s.trim())
      );
      total = add(total, list.sort(compare).pop() ?? [0, 0, 0]);
    } else if (name) {
      total = add(total, [0, 1, 0]);
    } else if (tok !== '*') {
      total = add(total, [0, 0, 1]);
    }
  }
  return total;
}

describe('the secondary icon-only button', () => {
  const text = fixed(button, '.cds-btn--secondary');
  const textDisabled = fixed(button, '.cds-btn--disabled.cds-btn--secondary');

  it("takes the text secondary's fill, hover and ink in the v12 themes", () => {
    const { decls } = v12Rule('.cds-icon-btn--secondary:not(');
    for (const prop of PAINT) {
      expect(text[prop], prop).toBeTruthy();
      expect(decls[prop], prop).toBe(text[prop]);
    }
    expect(text['--rollover-rest']).toContain('var(--cds-surface-secondary');
    expect(text['--rollover-hover']).toContain(
      'var(--cds-surface-secondary-hover'
    );
  });

  const step = (sheet: Rule[], selector: string) =>
    sheet.filter(
      (r) =>
        r.at.includes(V12_QUERY) &&
        r.at.some((a) => a.startsWith('@supports')) &&
        r.selectors.some((s) => s.startsWith(selector))
    );
  const iconStep = step(
    tooltip,
    '.cds-icon-btn--secondary:not(.cds-icon-btn--selected, .cds-icon-btn--disabled)'
  );
  const textStep = step(button, '.cds-btn--secondary:not(');

  it('takes the secondary step off the ground, with relative color, in the v12 themes', () => {
    expect(iconStep).toHaveLength(2);
    for (const prop of ['--rollover-rest', '--rollover-hover']) {
      expect(
        iconStep.map((r) => r.decls[prop]).find(Boolean) as string,
        prop
      ).toContain('oklab(from ');
    }
    // The disabled and selected looks take none.
    expect(
      tooltip.some(
        (r) =>
          r.at.some((a) => a.startsWith('@supports')) &&
          r.selectors.some((s) =>
            s.startsWith('.cds-icon-btn--secondary.cds-icon-btn--disabled')
          )
      )
    ).toBe(false);
  });

  // The text Button's stylesheet takes the same step; the two match side by side once it does.
  it.skipIf(textStep.length === 0)(
    "takes the text secondary's step off the ground, as the text Button does",
    () => {
      expect(textStep).toHaveLength(2);
      for (const prop of ['--rollover-rest', '--rollover-hover']) {
        const pick = (rs: Rule[]) =>
          rs.map((r) => r.decls[prop]).find(Boolean) as string;
        expect(pick(iconStep), prop).toBe(pick(textStep));
      }
    }
  );

  it("takes the text secondary's disabled fill and ink in the v12 themes", () => {
    const { decls } = v12Rule(
      '.cds-icon-btn--secondary.cds-icon-btn--disabled'
    );
    const icon = fixed(
      tooltip,
      '.cds-icon-btn--disabled.cds-icon-btn--secondary'
    );
    expect(icon['--rollover-rest']).toBe(textDisabled['--rollover-rest']);
    expect(decls.color).toBe(textDisabled.color);
  });

  it('counts specificity as the cascade does', () => {
    expect(specificity('.a.b')).toEqual([0, 2, 0]);
    expect(specificity('.a:not(.b, [c=d]):is(.e, #f)')).toEqual([1, 2, 0]);
    expect(specificity('.a:where(.b, #c) svg')).toEqual([0, 1, 1]);
  });

  it("wins over the fixed disabled rule, which comes later, so disabled takes the text one's ink", () => {
    const later = '.cds-icon-btn--disabled.cds-icon-btn--secondary';
    const fixedRule = tooltip.findIndex(
      (r) => !r.at.length && r.selectors.includes(later) && r.decls.color
    );
    expect(fixedRule).toBeGreaterThan(-1);
    // Both v12 rules: in the style query, and on a v12 scope itself.
    const v12 = tooltip
      .map((r, i) => ({ r, i }))
      .filter(({ r }) =>
        r.selectors.some(
          (s) =>
            s.startsWith('.cds-icon-btn--secondary.cds-icon-btn--disabled') &&
            r.decls.color
        )
      );
    expect(v12).toHaveLength(2);
    for (const { r, i } of v12) {
      expect(i).toBeLessThan(fixedRule);
      for (const s of r.selectors) {
        expect(compare(specificity(s), specificity(later)), s).toBeGreaterThan(
          0
        );
      }
    }
  });

  it("writes none of the surface tokens' rules into the tooltip sheet", () => {
    expect(tooltipCss).not.toMatch(/--cds-surface-secondary\s*:/);
    expect(tooltipCss).not.toMatch(/--cds-surface\s*:/);
    const partial = compileString(
      "@use '@carbon-labs/v12-styles/scss/secondary';",
      { importers: [importer], loadPaths: [nodeModules] }
    ).css;
    expect(partial.trim()).toBe('');
  });

  it('applies only where the nearest theme scope is a v12 one', () => {
    for (const prefix of [
      '.cds-icon-btn--secondary:not(',
      '.cds-icon-btn--secondary.cds-icon-btn--disabled',
    ]) {
      const { selectors } = v12Rule(prefix);
      const own = selectors.find((s) => s.startsWith(prefix)) ?? '';
      for (const theme of V11_SCOPES) {
        expect(own).toContain(`[data-carbon-theme=${theme}]`);
        expect(own).toContain(`.cds--${theme}`);
      }
    }
  });

  it('leaves the selected and disabled looks to their own rules', () => {
    const { selectors } = v12Rule('.cds-icon-btn--secondary:not(');
    expect(selectors[0]).toMatch(
      /^\.cds-icon-btn--secondary:not\(\.cds-icon-btn--selected, \.cds-icon-btn--disabled\)/
    );
  });

  it("keeps Carbon's secondary in white, g10, g90 and g100", () => {
    const icon = fixed(tooltip, '.cds-icon-btn--secondary');
    expect(icon['--rollover-rest']).toBe(
      'var(--cds-button-secondary, #393939)'
    );
    expect(icon['--rollover-hover']).toBe(
      'var(--cds-button-secondary-hover, #474747)'
    );
    expect(icon.color).toBe('var(--cds-icon-on-color, #ffffff)');
  });
});
