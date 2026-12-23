/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// The compact row beside a toolbar folds the page actions only when there
// isn't room, counting the breadcrumb and the action bar that share the row.
// jsdom has no layout, so the widths are given.

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../../vitest.dom';
import { Button } from '@carbon-labs/react-button';
import { Share } from '@carbon-labs/react-motion-icons';
import { PageHeader } from '../components/PageHeader';
import {
  fitPageHeaderActions,
  type PageHeaderFitInput,
} from '../components/fit';

let headerWidth = 1024;
/** Each of the two crumbs, px. */
let crumbWidth = 100;

const offsetWidth = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetWidth'
)!;
const rect = Element.prototype.getBoundingClientRect;
const computed = window.getComputedStyle;

/** The toolbar 200px, each page action 118, each bar button 32, a crumb as set. */
function widthOf(el: Element) {
  if (el.classList.contains('cds-page-header__grid')) {
    return headerWidth - 32;
  }
  if (el.classList.contains('cds-page-header__toolbar')) {
    return 200;
  }
  if (el.parentElement?.classList.contains('cds-page-header__toolbar')) {
    return 200;
  }
  if (el.classList.contains('cds-breadcrumb__item')) {
    return crumbWidth;
  }
  if (el.getAttribute('data-ph-size') === 'title-floor') {
    return 128;
  }
  const key = el.getAttribute('data-ph-key');
  return key === 'share-bar' ? 32 : key ? 118 : 0;
}

beforeEach(() => {
  headerWidth = 1024;
  crumbWidth = 100;
  window.getComputedStyle = (el) => computed(el);
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get: () => headerWidth,
  });
  Element.prototype.getBoundingClientRect = function box(this: Element) {
    const width = widthOf(this);
    return { x: 0, y: 0, top: 0, left: 0, right: width, width } as DOMRect;
  };
});

afterEach(() => {
  cleanup();
  window.getComputedStyle = computed;
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
  Element.prototype.getBoundingClientRect = rect;
});

const header = () => document.querySelector<HTMLElement>('.cds-page-header')!;
const trail = [
  { key: 'home', label: 'Home', href: '#home' },
  { key: 'services', label: 'Services', href: '#services' },
];

/** The collapsed header's overflow: two page actions (236px) and a toolbar (200px). */
function overflow({
  crumbs = false,
  toolbar = true,
}: { crumbs?: boolean; toolbar?: boolean } = {}) {
  render(
    <PageHeader
      title="Atlas"
      collapseHeader
      breadcrumbs={crumbs ? trail : []}
      toolbar={toolbar ? <Button>Filter</Button> : undefined}
      pageActions={[
        { key: 'export', label: 'Export' },
        { key: 'deploy', label: 'Deploy' },
      ]}
      actionBarItems={[
        { key: 'share-bar', renderIcon: Share, iconDescription: 'Share' },
      ]}
    />
  );
  return header().dataset.overflow;
}

describe('PageHeader: the compact row beside a toolbar', () => {
  it('keeps the page actions out where they fit, with no breadcrumb', () => {
    // 992 of row: 436 of actions and toolbar, and 32 of bar, beside the title.
    expect(overflow()).toBeUndefined();
  });

  it('keeps them out where they fit beside the breadcrumb', () => {
    expect(overflow({ crumbs: true })).toBeUndefined();
  });

  it('folds them when the breadcrumb leaves no room', () => {
    crumbWidth = 200;
    expect(overflow({ crumbs: true })).toBe('page-actions');
  });

  it('keeps them out at that width with no breadcrumb', () => {
    headerWidth = 672;
    expect(overflow()).toBeUndefined();
  });

  it('counts the breadcrumb at that width', () => {
    headerWidth = 672;
    expect(overflow({ crumbs: true })).toBe('page-actions');
  });

  it('leaves a header with no toolbar to its share of the row', () => {
    // 40% of 984 is 393: the actions and the bar fit; at 672 they don't.
    headerWidth = 672;
    expect(overflow({ toolbar: false })).toBe('page-actions');
  });
});

describe('PageHeader: widening a collapsed compact header with a breadcrumb', () => {
  const observers = new Set<Watch>();
  class Watch {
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
  const Real = window.ResizeObserver;
  /** The compact collapsed row hides the breadcrumb, unless it is read out of flow. */
  const unshown = (el: Element) =>
    el.classList.contains('cds-page-header__crumbs') &&
    !(el as HTMLElement).style.display &&
    !!el.closest('.cds-page-header--collapsed[data-size-class="compact"]');

  beforeEach(() => {
    window.ResizeObserver = Watch as unknown as typeof ResizeObserver;
    window.getComputedStyle = (el) => {
      const style = computed(el);
      return unshown(el)
        ? new Proxy(style, {
            get: (target, name) =>
              name === 'display' ? 'none' : Reflect.get(target, name),
          })
        : style;
    };
    Element.prototype.getBoundingClientRect = function box(this: Element) {
      const crumbs = this.closest('.cds-page-header__crumbs');
      const width = crumbs && unshown(crumbs) ? 0 : widthOf(this);
      return { x: 0, y: 0, top: 0, left: 0, right: width, width } as DOMRect;
    };
  });
  afterEach(() => {
    window.ResizeObserver = Real;
    observers.clear();
  });

  it('has the breadcrumb’s width in the first fit', async () => {
    // Narrow enough to fold the actions even in a row of their own.
    headerWidth = 240;
    expect(overflow({ crumbs: true })).toBe('page-actions');
    const seen: MutationRecord[] = [];
    const changes = new MutationObserver((records) => seen.push(...records));
    changes.observe(header(), { attributeFilter: ['data-overflow'] });
    headerWidth = 700;
    await act(async () => {
      for (const o of [...observers]) {
        if (o.targets.has(header())) {
          o.callback([
            {
              target: header(),
              borderBoxSize: [{ inlineSize: headerWidth }],
            },
          ]);
        }
      }
    });
    expect(header().dataset.sizeClass).not.toBe('compact');
    seen.push(...changes.takeRecords());
    changes.disconnect();
    expect(header().dataset.overflow).toBe('page-actions');
    // Never unfolded on the way: a fit without the breadcrumb would have.
    expect(seen).toEqual([]);
  });
});

describe('PageHeader fit: `beside`', () => {
  const INPUT: PageHeaderFitInput = {
    form: 'collapsed',
    stacked: false,
    room: 900,
    gap: 8,
    pageActions: [{ key: 'deploy', width: 100 }],
    pageMenu: 140,
    fixedActions: 300,
    pageGap: 8,
    bar: [{ key: 'share', width: 32 }],
    barGap: 2,
    barEnd: -8,
    toggle: 0,
    trigger: 32,
  };

  it('gives the actions and the bar the rest of the row, not its share', () => {
    // The share is 40% of 892: 356, less than the 432 they take.
    expect(fitPageHeaderActions(INPUT).pageFolded).toBe(true);
    expect(fitPageHeaderActions({ ...INPUT, beside: 444 })).toEqual({
      pageFolded: false,
      bar: [],
    });
  });

  it('counts the row’s gaps once, in `beside`', () => {
    // 476 leaves 424: the set (400) and the bar (24) exactly, the gap between
    // the two already in `beside`.
    expect(fitPageHeaderActions({ ...INPUT, beside: 476 })).toEqual({
      pageFolded: false,
      bar: [],
    });
  });

  it('folds them when what is beside them leaves too little', () => {
    // 476 leaves 424: the set (400) fits, but not beside the bar (24).
    expect(fitPageHeaderActions({ ...INPUT, beside: 476.6 }).pageFolded).toBe(
      true
    );
  });
});
