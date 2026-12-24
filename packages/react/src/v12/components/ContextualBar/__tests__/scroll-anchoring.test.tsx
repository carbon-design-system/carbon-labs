/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

/** @jsxRuntime automatic */

// The bar's scroll glide shares its scroller with a part that holds scroll
// anchoring off itself (a page header collapsing): whichever of the two ends
// first, anchoring stays off until the other has, then the page's own value is
// back. jsdom has no layout, so the sizes are given.

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { holdScrollAnchoring } from '@carbon-labs/react-util';
import { ContextualBar } from '../index';

// No canvas in jsdom: what measures text with one gets none.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];
// jsdom has no DOMMatrix: every transform here is at rest.
(globalThis as Record<string, unknown>).DOMMatrixReadOnly ??= class {
  m41 = 0;
  m42 = 0;
};

const frames = new Map<number, (now: number) => void>();
let ids = 0;
let time = 0;
/** Frames far enough apart that every clock has run out. */
function land() {
  act(() => {
    for (let i = 0; i < 8; i++) {
      const due = [...frames.values()];
      frames.clear();
      time += 10_000;
      due.forEach((f) => f(time));
    }
  });
}

const sizes = ['offsetHeight', 'offsetWidth'] as const;
const real = sizes.map(
  (name) => Object.getOwnPropertyDescriptor(HTMLElement.prototype, name)!
);

beforeEach(() => {
  frames.clear();
  setReducedMotion(false);
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => {
    frames.set(++ids, f);
    return ids;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  sizes.forEach((name) =>
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get: () => 48,
    })
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  sizes.forEach((name, i) =>
    Object.defineProperty(HTMLElement.prototype, name, real[i]!)
  );
});

const tree = (open: boolean) => (
  <div style={{ overflowY: 'auto' }}>
    <ContextualBar label="Selection" open={open}>
      <span>1 selected</span>
    </ContextualBar>
    <p>Rows</p>
  </div>
);

/** A closed inline bar over rows, in a scroller with room to scroll. */
function page() {
  const view = render(tree(false));
  const scroller = view.container.firstElementChild as HTMLElement;
  Object.defineProperty(scroller, 'scrollHeight', { value: 1000 });
  Object.defineProperty(scroller, 'clientHeight', { value: 500 });
  Object.defineProperty(scroller, 'scrollTop', { value: 0, writable: true });
  scroller.style.setProperty('overflow-anchor', 'auto', 'important');
  return {
    scroller,
    anchoring: () => scroller.style.getPropertyValue('overflow-anchor'),
    priority: () => scroller.style.getPropertyPriority('overflow-anchor'),
    /** Pressed below the bar, so its scroll takes up its room. */
    open() {
      fireEvent.pointerDown(window, { clientX: 20, clientY: 100 });
      view.rerender(tree(true));
    },
    close: () => view.rerender(tree(false)),
  };
}

/** The page with its scroll about to glide: the bar opening, or closing. */
function gliding(when: 'opens' | 'closes') {
  const p = page();
  if (when === 'closes') {
    p.open();
    land();
  }
  return {
    ...p,
    start: () => (when === 'opens' ? p.open() : p.close()),
  };
}

describe.each(['opens', 'closes'] as const)(
  'the bar’s scroll glide, as it %s, beside another holder',
  (when) => {
    it('holds anchoring off while it glides, then gives it back', () => {
      const p = gliding(when);
      p.start();
      expect(p.anchoring()).toBe('none');
      land();
      expect([p.anchoring(), p.priority()]).toEqual(['auto', 'important']);
      // The scroll took up the room: the glide ran.
      expect(p.scroller.scrollTop).not.toBe(when === 'opens' ? 0 : 48);
    });

    it('stays off when the other lets go while it glides', () => {
      const p = gliding(when);
      const letGo = holdScrollAnchoring(p.scroller);
      p.start();
      act(() => letGo());
      expect(p.anchoring()).toBe('none');
      land();
      expect([p.anchoring(), p.priority()]).toEqual(['auto', 'important']);
    });

    it('stays off when it lands while the other still holds', () => {
      const p = gliding(when);
      p.start();
      const letGo = holdScrollAnchoring(p.scroller);
      land();
      expect(p.anchoring()).toBe('none');
      letGo();
      expect([p.anchoring(), p.priority()]).toEqual(['auto', 'important']);
    });
  }
);
