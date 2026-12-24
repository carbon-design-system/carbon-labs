/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A card is its size's width (`fixed`, the default) or its column's (`fill`);
// in a card grid its plot takes the height its row gives it.

import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { CHART_DESIGN, CHART_SIZES, ChartCard, chartCardVars } from '../index';
import { compiled, rule } from './scss';

// jsdom has no layout, no Web Animations and no fonts: stand-ins that finish.
beforeAll(() => {
  Element.prototype.getAnimations = () => [];
  Element.prototype.animate = () =>
    ({
      finished: Promise.resolve(),
      ready: Promise.resolve(),
      cancel() {},
      finish() {},
      addEventListener() {},
      removeEventListener() {},
    }) as unknown as Animation;
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve(), load: () => Promise.resolve([]) },
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener() {},
    removeEventListener() {},
  })) as unknown as typeof window.matchMedia;
});

afterEach(() => cleanup());

const card = () => screen.getByRole('group', { name: 'Requests' });

describe('the card’s width', () => {
  it.each(CHART_SIZES)('is the %s size’s width by default', (size) => {
    render(<ChartCard title="Requests" size={size} />);
    expect(card().style.getPropertyValue('--cds-chart-width')).toBe(
      `${CHART_DESIGN.layout[size].width}px`
    );
    expect(card().style.getPropertyValue('--cds-chart-min-width')).toBe('');
    expect(card().hasAttribute('data-width')).toBe(false);
  });

  it('is the same as `fixed`', () => {
    render(<ChartCard title="Requests" size="lg" width="fixed" />);
    expect(card().style.getPropertyValue('--cds-chart-width')).toBe('640px');
    expect(card().hasAttribute('data-width')).toBe(false);
  });

  it.each(CHART_SIZES)('fills the column at %s', (size) => {
    render(<ChartCard title="Requests" size={size} width="fill" />);
    expect(card().getAttribute('data-width')).toBe('fill');
    expect(card().style.getPropertyValue('--cds-chart-width')).toBe('100%');
    expect(card().style.getPropertyValue('--cds-chart-min-width')).toBe(
      `${CHART_DESIGN.layout[size].width}px`
    );
  });

  it('changes nothing else in the card’s properties', () => {
    for (const size of CHART_SIZES) {
      const fixed = chartCardVars(size) as Record<string, string>;
      const fill = chartCardVars(size, 'fill') as Record<string, string>;
      const {
        '--cds-chart-width': w0,
        '--cds-chart-min-width': m0,
        ...rest0
      } = fixed;
      const {
        '--cds-chart-width': w1,
        '--cds-chart-min-width': m1,
        ...rest1
      } = fill;
      expect(w0).toBe(`${CHART_DESIGN.layout[size].width}px`);
      expect(m0).toBeUndefined();
      expect(w1).toBe('100%');
      expect(m1).toBe(w0);
      expect(rest1).toEqual(rest0);
    }
  });

  it('lets a style prop still win', () => {
    render(
      <ChartCard
        title="Requests"
        width="fill"
        style={{ '--cds-chart-width': '50%' } as React.CSSProperties}
      />
    );
    expect(card().style.getPropertyValue('--cds-chart-width')).toBe('50%');
  });
});

describe('the card’s stylesheet', () => {
  const css = compiled('Charts/components/card.scss');

  it('sizes the card by `--cds-chart-width`, and keeps a card that fills as wide as its size, or its column', () => {
    expect(rule(css, '.cds-chart-card')['inline-size']).toBe(
      'var(--cds-chart-width)'
    );
    expect(rule(css, '.cds-chart-card[data-width=fill]')).toEqual({
      'min-inline-size': 'min(var(--cds-chart-min-width), 100%)',
    });
  });

  it('gives the plot the room a card grid’s row gives it, never less than its height', () => {
    expect(
      rule(css, '.cds-card-grid .cds-chart-card .cds-chart-card__plot')
    ).toEqual({
      flex: '1 1 auto',
      'min-block-size': 'var(--cds-chart-plot-height)',
    });
    // Outside a grid the plot keeps its height.
    expect(rule(css, '.cds-chart-card__plot').flex).toBe('none');
  });
});

describe('the plot and the card’s edges', () => {
  const bleeds = (props: Partial<React.ComponentProps<typeof ChartCard>>) => {
    render(<ChartCard title="Requests" {...props} />);
    const out = card().classList.contains('cds-chart-card--bleed');
    cleanup();
    return out;
  };

  it.each(CHART_SIZES)(
    'runs as the %s size draws it at a fixed width',
    (size) => {
      expect(bleeds({ size })).toBe(CHART_DESIGN.layout[size].plotBleed);
    }
  );

  it.each(CHART_SIZES)(
    'stays inside the padding at `width="fill"` (%s)',
    (size) => {
      expect(bleeds({ size, width: 'fill' })).toBe(false);
    }
  );

  it('is `plotBleed`’s to say at either width', () => {
    expect(bleeds({ size: 'sm', plotBleed: true })).toBe(true);
    expect(bleeds({ size: 'md', width: 'fill', plotBleed: true })).toBe(true);
    expect(bleeds({ size: 'md', plotBleed: false })).toBe(false);
  });

  it('is not an attribute of the element', () => {
    render(<ChartCard title="Requests" plotBleed />);
    expect(card().hasAttribute('plotbleed')).toBe(false);
  });
});
