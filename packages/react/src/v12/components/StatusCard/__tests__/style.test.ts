/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The card's controls draw the lane's focus ring: the text color, 2px,
// never Carbon blue. The pill sits in the opposite theme, so its ring takes
// the card's text color (`--cds-status-card-focus`); the plot's pips stand on
// the card itself. Read from the compiled stylesheet.

import { describe, expect, it } from 'vitest';
import { compiled, rule } from '../../Charts/__tests__/scss';

const css = compiled('StatusCard/components/status-card.scss');
const TEXT_PRIMARY = 'var\\(--cds-text-primary(, #[0-9a-f]+)?\\)';
const FORCED = '@media (forced-colors: active)';

describe('the freshness pill’s focus', () => {
  const sel = '.cds-status-card__pill--control:focus-visible';

  it('rings 2px outside, in the card’s text color', () => {
    const ring = rule(css, sel);
    expect(ring.outline).toMatch(new RegExp(`^2px solid ${TEXT_PRIMARY}$`));
    expect(ring['outline-offset']).toBe('2px');
    expect(ring['outline-color']).toBe('var(--cds-status-card-focus)');
    expect(rule(css, '.cds-status-card')['--cds-status-card-focus']).toMatch(
      new RegExp(`^${TEXT_PRIMARY}$`)
    );
  });

  it('is Highlight in forced colors, the card’s color overridden', () => {
    const blocks = css.filter((b) => b.selector === sel && b.query === FORCED);
    expect(blocks.length).toBeGreaterThan(0);
    // The last rule that sets the color is the forced one.
    const last = css
      .filter((b) => b.selector === sel && 'outline-color' in b.decl)
      .pop();
    expect(last?.query).toBe(FORCED);
    expect(last?.decl['outline-color']).toBe('Highlight');
  });
});

describe('the plot pip’s focus', () => {
  it('rings in the lane’s ring, a little further out', () => {
    const ring = rule(css, '.cds-status-card__plot-pip:focus-visible');
    expect(ring.outline).toMatch(new RegExp(`^2px solid ${TEXT_PRIMARY}$`));
    expect(ring['outline-offset']).toBe('0.25rem');
  });
});

describe('the card’s focus colors', () => {
  it('are never Carbon blue', () => {
    expect(JSON.stringify(css)).not.toContain('--cds-focus');
  });
});

// Past the threshold is the warning (or danger) color; in forced colors that
// color is gone, so a past bar is drawn in Highlight with an outline.
describe('a bar past its threshold, in forced colors', () => {
  const forced = (selector: string) => {
    const decl: Record<string, string> = {};
    for (const b of css) {
      if (b.query === FORCED && b.selector.split(', ').includes(selector)) {
        Object.assign(decl, b.decl);
      }
    }
    return decl;
  };

  it.each([
    '.cds-status-card__strip-bar[data-past]',
    '.cds-status-card__meter-bar[data-past]',
  ])('%s is Highlight inside a CanvasText outline', (selector) => {
    const decl = forced(selector);
    expect(decl.background).toBe('Highlight');
    expect(decl.outline).toBe('2px solid CanvasText');
    expect(decl['outline-offset']).toBe('-2px');
  });

  it('stays Highlight on a danger card', () => {
    for (const bar of ['strip-bar', 'meter-bar']) {
      const decl = forced(
        `.cds-status-card--danger .cds-status-card__${bar}[data-past]`
      );
      expect(decl.background).toBe('Highlight');
    }
  });
});
