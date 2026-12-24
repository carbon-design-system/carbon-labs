/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

/** @jsxRuntime automatic */

// The tonal bar's fill and status outline are read from the surface behind it
// and the theme's support color, in whatever space the theme writes them: a
// theme in OKLCH gives the same bar as the same theme in hex, and a Display P3
// support color is solved like any other.

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { ContextualBar } from '../index';
import { contrastRatio } from '@carbon-labs/react-slider';

setReducedMotion(true);

// No canvas in jsdom: what measures text with one gets none.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

// jsdom has no DOMMatrix: every transform here is at rest.
(globalThis as Record<string, unknown>).DOMMatrixReadOnly ??= class {
  m41 = 0;
  m42 = 0;
};

/** What the stubbed styles give: the page's background and the support tokens on the bar. */
let page = '';
let tokens: Record<string, string> = {};
const computed = window.getComputedStyle;
window.getComputedStyle = ((el: Element, pseudo?: string | null) => {
  const cs = computed(el, pseudo);
  const isPage = el instanceof HTMLElement && el.dataset.page != null;
  return new Proxy(cs, {
    get(target, key) {
      if (key === 'opacity') {
        return target.opacity || '1';
      }
      if (key === 'transform') {
        return target.transform || 'none';
      }
      if (key === 'backgroundColor') {
        return isPage ? page : 'rgba(0, 0, 0, 0)';
      }
      if (key === 'getPropertyValue') {
        return (name: string) =>
          name in tokens ? tokens[name] : target.getPropertyValue(name);
      }
      const v = Reflect.get(target, key);
      return typeof v === 'function' ? v.bind(target) : v;
    },
  });
}) as typeof window.getComputedStyle;

afterEach(() => {
  cleanup();
  page = '';
  tokens = {};
});

/** A tonal bar with `kind` on a page of `background`, the support color `support`: its fill and outline. */
function tonal(
  background: string,
  support: string,
  kind: 'warning' | 'error' = 'warning'
) {
  page = background;
  tokens = { [`--cds-support-${kind}`]: support };
  const { container } = render(
    <div data-page="">
      <ContextualBar open label="Selection" variant="tonal" kind={kind}>
        <span>2 items selected</span>
      </ContextualBar>
    </div>
  );
  const bar = container.querySelector<HTMLElement>('.cds-contextual-bar__bar')!;
  const out = {
    fill: bar.style.getPropertyValue('--cds-contextual-bar-fill'),
    edge: bar.style.getPropertyValue('--cds-contextual-bar-edge'),
  };
  cleanup();
  return out;
}

describe('the tonal bar’s colors', () => {
  it('reads an sRGB theme: the fill a step off the page, warning stepped off it to 3:1', () => {
    const { fill, edge } = tonal('rgb(244, 245, 248)', '#f1c21b');
    expect(fill).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
    expect(fill).not.toBe('rgb(244 245 248)');
    expect(edge).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(edge, fill)).toBeGreaterThanOrEqual(3);
  });

  it('gives the same bar for the theme in OKLCH as in hex', () => {
    const hex = tonal('rgb(244, 245, 248)', '#f1c21b');
    expect(
      tonal('oklch(0.97 0.004 262)', 'oklch(0.832134 0.165546 90.4263)')
    ).toEqual(hex);
    expect(
      tonal('oklch(97% 0.004 262deg)', 'lab(80.9113 7.46557 78.199)')
    ).toEqual(hex);
    const dark = tonal('rgb(22, 22, 22)', '#da1e28', 'error');
    expect(
      tonal(
        'oklch(0.200192 0.00000992829 none)',
        'color(display-p3 0.78517 0.208494 0.197156)',
        'error'
      )
    ).toEqual(dark);
  });

  it('solves a Display P3 status on a Display P3 page', () => {
    const { fill, edge } = tonal(
      'color(display-p3 0.95 0.96 0.98)',
      'color(display-p3 1 0.8 0)'
    );
    expect(fill).toMatch(/^rgb\(\d+ \d+ \d+\)$/);
    expect(edge).toMatch(/^#[0-9a-f]{6}$/);
    expect(contrastRatio(edge, fill)).toBeGreaterThanOrEqual(3);
  });
});
