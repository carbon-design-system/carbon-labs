/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// What the header does with its layout: a refit when only the grid's box
// changes, and the Tab order of a compact header with a toolbar. jsdom has no
// layout, so the widths are given.

import { act, cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../../vitest.dom';
import { Button } from '@carbon-labs/react-button';
import { PageHeader } from '../components/PageHeader';

let headerWidth = 1024;
let gridWidth = 948;
const observers = new Set<Observer>();

class Observer {
  targets = new Set<Element>();
  constructor(readonly callback: (entries: unknown[]) => void) {
    observers.add(this);
  }
  observe(el: Element) {
    this.targets.add(el);
  }
  unobserve(el: Element) {
    this.targets.delete(el);
  }
  disconnect() {
    observers.delete(this);
  }
}

/** Tells whoever watches `el` that it changed size. */
async function resize(el: Element) {
  await act(async () => {
    for (const o of [...observers]) {
      if (o.targets.has(el)) {
        o.callback([
          { target: el, borderBoxSize: [{ inlineSize: headerWidth }] },
        ]);
      }
    }
  });
}

const offsetWidth = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetWidth'
)!;
const rect = Element.prototype.getBoundingClientRect;
const RealObserver = window.ResizeObserver;
const computed = window.getComputedStyle;

beforeEach(() => {
  headerWidth = 1024;
  gridWidth = 948;
  window.ResizeObserver = Observer as unknown as typeof ResizeObserver;
  // jsdom has no pseudo-element styles; the header reads its soft edge's.
  window.getComputedStyle = (el) => computed(el);
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => headerWidth,
  });
  Element.prototype.getBoundingClientRect = function box(this: Element) {
    const width = this.classList.contains('cds-page-header__grid')
      ? gridWidth
      : this.hasAttribute('data-ph-key')
        ? 118
        : 0;
    return { x: 0, y: 0, top: 0, left: 0, right: width, width } as DOMRect;
  };
});

afterEach(() => {
  cleanup();
  observers.clear();
  window.ResizeObserver = RealObserver;
  window.getComputedStyle = computed;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
  Element.prototype.getBoundingClientRect = rect;
});

const header = () => document.querySelector<HTMLElement>('.cds-page-header')!;
const part = (name: string) =>
  document.querySelector<HTMLElement>(
    `.cds-page-header__grid > .cds-page-header__${name}`
  )!;
const crumbs = [{ key: 'home', label: 'Home', href: '#home' }];
const actions = [
  { key: 'export', label: 'Export' },
  { key: 'share', label: 'Share' },
  { key: 'deploy', label: 'Deploy' },
];

describe('PageHeader: the gutter changing under it', () => {
  it('refits when only the grid’s content box changes', async () => {
    render(
      <PageHeader
        title="Atlas"
        breadcrumbs={crumbs}
        pageActions={actions}
        timeScale={0}
      />
    );
    expect(header().dataset.overflow).toBeUndefined();
    // A PageBody mounting after it: a wider gutter, the same header.
    gridWidth = 870;
    await resize(document.querySelector('.cds-page-header__grid')!);
    expect(header().dataset.overflow).toBe('page-actions');
  });
});

describe('PageHeader with a toolbar: the Tab order', () => {
  const subject = (toolbar = true) => (
    <PageHeader
      title="Atlas"
      breadcrumbs={crumbs}
      subtitle={
        <>
          Read the <a href="#guide">guide</a>
        </>
      }
      toolbar={toolbar ? <Button>Filter</Button> : undefined}
      pageActions={actions.slice(2)}
    />
  );
  const names = ['guide', 'Filter', 'Deploy'];
  /** The first `count` of the named stops, in the order Tab reaches them. */
  const tabbed = async (count = names.length) => {
    const user = userEvent.setup();
    const seen: string[] = [];
    for (let i = 0; i < 6 && seen.length < count; i++) {
      await user.tab();
      const name = document.activeElement?.textContent?.trim() ?? '';
      if (names.includes(name)) {
        seen.push(name);
      }
    }
    return seen;
  };

  it('reaches the subtitle’s link first at 390, as it is drawn', async () => {
    headerWidth = 390;
    render(subject());
    expect(await tabbed()).toEqual(['guide', 'Filter', 'Deploy']);
  });

  it('reaches it after the actions at a wide width', async () => {
    render(subject());
    expect(await tabbed()).toEqual(['Filter', 'Deploy', 'guide']);
  });

  it('is left as it was without a toolbar', async () => {
    headerWidth = 390;
    render(subject(false));
    expect(await tabbed(2)).toEqual(['Deploy', 'guide']);
  });

  it.each(['.cds-page-header__toolbar button', 'a[href="#guide"]'])(
    'keeps the focus on %s across the compact width',
    async (selector) => {
      render(subject());
      const held = document.querySelector<HTMLElement>(selector)!;
      const toolbar = document.querySelector('.cds-page-header__toolbar');
      act(() => held.focus());
      for (const width of [390, 1024, 390]) {
        headerWidth = width;
        await resize(header());
        expect(document.activeElement).toBe(held);
        expect(document.querySelector('.cds-page-header__toolbar')).toBe(
          toolbar
        );
        const before = width === 390 ? part('details') : part('actions');
        expect(
          before.compareDocumentPosition(
            width === 390 ? part('actions') : part('details')
          ) & Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      }
    }
  );
});
