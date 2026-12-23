/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The family's look where it meets the kit's: the legend chip's hover,
// press, ring and type, the card's corner and padding, the tooltip's type
// and the captions, read from the compiled stylesheets and the design
// values.

import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHART_DESIGN, CHART_SIZES, chartCardVars, swatchSvg } from '../index';
import { compiled, rule } from './scss';

const legend = compiled('Charts/components/legend.scss');
const hover = compiled('Charts/components/plot/hover.scss');
const tag = compiled('Tag/components/tag.scss');

const TEXT_PRIMARY = 'var\\(--cds-text-primary(, #[0-9a-f]+)?\\)';

describe('the legend chip', () => {
  const chip = rule(legend, '.cds-chart-legend__chip');

  it('hovers and presses as the selectable Tag does', () => {
    expect(chip['--rollover-hover']).toMatch(
      new RegExp(`^color-mix\\(in srgb, ${TEXT_PRIMARY} 8%, transparent\\)$`)
    );
    expect(chip['--rollover-press']).toMatch(
      new RegExp(`^color-mix\\(in srgb, ${TEXT_PRIMARY} 16%, transparent\\)$`)
    );
    const selectable = rule(tag, '.cds-tag--selectable');
    expect(chip['--rollover-hover']).toBe(selectable['--rollover-hover']);
    expect(chip['--rollover-press']).toBe(selectable['--rollover-press']);
    expect(chip['--rollover-rest']).toBe('transparent');
  });

  it('reads those steps from the stylesheet, as the Tag does', () => {
    const source = fs.readFileSync(
      fileURLToPath(new URL('../components/SeriesLegend.tsx', import.meta.url)),
      'utf8'
    );
    expect(source).toMatch(/attachRollover\(el, \{[^}]*colors: 'tokens'/s);
  });

  it('keeps its 8px corner and takes no hover growth', () => {
    expect(chip['border-radius']).toBe('8px');
    expect(chip['--rollover-expand']).toBe('0px');
  });

  it('draws the kit’s focus ring, in the text color, not Carbon blue', () => {
    const ring = rule(legend, '.cds-chart-legend__chip:focus-visible');
    expect(ring.outline).toMatch(new RegExp(`^2px solid ${TEXT_PRIMARY}$`));
    expect(ring['outline-offset']).toBe('2px');
    expect(
      rule(
        legend,
        '.cds-chart-legend__chip:focus-visible',
        '@media (forced-colors: active)'
      )['outline-color']
    ).toBe('Highlight');
    expect(JSON.stringify(legend)).not.toContain('--cds-focus');
  });

  it('lets a series switched off sit at 0.6', () => {
    expect(CHART_DESIGN.legend.off).toBe(0.6);
    expect(
      rule(
        legend,
        '.cds-chart-legend__chip[aria-pressed=false] .cds-chart-legend__content'
      ).opacity
    ).toContain('--cds-chart-legend-off');
  });
});

describe('the captions', () => {
  it('are the kit’s label-01: 12px over 16, tracked, sans, in sentence case', () => {
    for (const size of CHART_SIZES) {
      expect(CHART_DESIGN.type[size].caption).toBe(12);
      expect(CHART_DESIGN.type[size].captionLine).toBe(16);
    }
    expect(CHART_DESIGN.tracking.caption).toBeCloseTo(0.32 / 12, 6);
    const vars = chartCardVars('sm') as Record<string, string>;
    expect(vars['--cds-chart-caption']).toBe('12px');
    expect(vars['--cds-chart-caption-line']).toBe('16px');
    expect(vars['--cds-chart-caption-tracking']).toMatch(/em$/);
  });

  it('are not set in the legend’s mono capitals', () => {
    const list = rule(legend, '.cds-chart-legend');
    expect(list['font-family']).toContain('IBM Plex Sans');
    expect(list['font-family']).not.toContain('Mono');
    expect(list['font-weight']).toBe('400');
    expect(list['text-transform']).toBeUndefined();
    expect(
      rule(legend, '.cds-chart-legend__chip')['text-transform']
    ).toBeUndefined();
  });
});

describe('the card’s corner and padding', () => {
  it.each(CHART_SIZES)('are the v12 Card’s at %s', (size) => {
    const layout = CHART_DESIGN.layout[size];
    // Card's `$_radius` and `$_pad`: 8px and 1rem.
    expect(layout.radius).toBe(8);
    expect([layout.padX, layout.padTop, layout.padBottom]).toEqual([
      16, 16, 16,
    ]);
    const vars = chartCardVars(size) as Record<string, string>;
    expect(vars['--cds-chart-radius']).toBe('8px');
    expect(vars['--cds-chart-pad-x']).toBe('16px');
    expect(vars['--cds-chart-pad-top']).toBe('16px');
    expect(vars['--cds-chart-pad-bottom']).toBe('16px');
  });

  it('match the numbers the Card’s stylesheet holds', () => {
    const source = fs.readFileSync(
      fileURLToPath(
        new URL('../../Card/components/card.scss', import.meta.url)
      ),
      'utf8'
    );
    expect(source).toMatch(/\$_radius: 8px;/);
    expect(source).toMatch(/\$_pad: 1rem;/);
  });
});

describe('the tooltip', () => {
  it('is set in body-compact-01, the v12 Tooltip’s 14px', () => {
    const tip = rule(hover, '.cds-chart-hover__tip');
    expect(tip['font-size']).toBe(
      'var(--cds-body-compact-01-font-size, 0.875rem)'
    );
    expect(tip['line-height']).toContain('--cds-body-compact-01-line-height');
    expect(tip.padding).toBe('0.5rem 0.75rem');
  });

  it('leaves no type, padding or corner of its own in the design', () => {
    expect(Object.keys(CHART_DESIGN.tooltip).sort()).toEqual([
      'contrast',
      'snap',
      'snapProfile',
    ]);
  });

  it('writes no tooltip custom properties for the card', () => {
    for (const size of CHART_SIZES) {
      expect(
        Object.keys(chartCardVars(size)).filter((k) => k.includes('-tip-'))
      ).toEqual([]);
    }
  });

  it('spaces a key from its label in logical directions', () => {
    const key = swatchSvg('solid', '#123456');
    expect(key).toContain(
      'margin-block-end:var(--cds-chart-swatch-margin-block-end,2px)'
    );
    expect(key).toContain(
      'margin-inline-end:var(--cds-chart-swatch-margin-inline-end,6px)'
    );
    expect(key).not.toMatch(/margin:/);
    // A legend chip spaces it by its gap.
    const slot = rule(legend, '.cds-chart-legend__key');
    expect(slot['--cds-chart-swatch-margin-block-end']).toBe('0');
    expect(slot['--cds-chart-swatch-margin-inline-end']).toBe('0');
  });
});

describe('the theme check', () => {
  const look = compiled(
    '../../../../v12-styles/src/styles/_chart-look.scss'
  ).filter((block) => '--cds-chart-classic' in block.decl);
  const of = (name: string) =>
    look.find((block) => block.selector.includes(name))!.decl;

  it('says a v11 theme is classic and a v12 one is not', () => {
    for (const theme of ['white', 'g10', 'g90', 'g100']) {
      expect(of(theme)['--cds-chart-classic']).toBe('none');
    }
    expect(of('v12-light')['--cds-chart-classic']).toBe('initial');
    expect(of('v12-light')['--cds-chart-v12-ink']).toBe('currentColor');
  });
});
