/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// ResourceIndex's batch bar is flush with the tools it covers.

import { cleanup, render } from '@testing-library/react';
import { ContextualBar } from '@carbon-labs/react-contextual-bar';
import { afterEach, describe, expect, it } from 'vitest';
import { ResourceIndexScreen } from '../components/ResourceIndex';

// jsdom has no canvas: the bar reads its colors through one, and goes without.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];
window.matchMedia ??= (query: string) =>
  ({
    matches: query.includes('reduce'),
    media: query,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }) as unknown as MediaQueryList;
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

afterEach(cleanup);

/** The bar in the recipe's toolbar row. */
function bar(props: { inset?: 'default' | 'flush' }) {
  render(
    <ResourceIndexScreen
      pageHeader={<h1>Things</h1>}
      main={<p>Table</p>}
      batch={
        <ContextualBar label="Selection" open {...props}>
          1 selected
        </ContextualBar>
      }
    />
  );
  return document.querySelector('.cds-contextual-bar') as HTMLElement;
}

describe('ResourceIndex: the batch bar', () => {
  it('is in the toolbar row, flush', () => {
    const el = bar({});
    expect(el.classList).toContain('cds-contextual-bar--toolbar');
    expect(el.classList).toContain('cds-contextual-bar--flush');
  });

  it('keeps an inset of its own', () => {
    expect(bar({ inset: 'default' }).classList).not.toContain(
      'cds-contextual-bar--flush'
    );
  });
});
