/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

/** @jsxRuntime automatic */

// A bar docked over content that moves with its scroll (the page's): the
// page scrolls on its own frame and the stuck bar holds still on it, so
// anything drawn on the container round the bar is a frame behind. What's
// round it is painted by the dock instead, which moves with the bar; the
// container takes no mask. A container that is its scroll holds still with a
// stuck bar, and keeps its mask.

import type React from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { ContextualBar } from '../index';

setReducedMotion(true);
// No canvas in jsdom: what measures text with one gets none.
HTMLCanvasElement.prototype.getContext = (() =>
  null) as unknown as HTMLCanvasElement['getContext'];

const box = (top: number, height: number) =>
  ({
    left: 0,
    top,
    width: 600,
    height,
    right: 600,
    bottom: top + height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  }) as DOMRect;

/**
 * jsdom has no layout: the container 200px scrolled past the view's top, the
 * bar 40px into it in the flow, and stuck at the top (its line, 0) unless its
 * stickiness is off.
 */
function lay(container: HTMLElement, scrolls: boolean) {
  const dock = container.querySelector<HTMLElement>('.cds-contextual-bar')!;
  const bar = dock.querySelector<HTMLElement>('.cds-contextual-bar__bar')!;
  const frame = dock.querySelector<HTMLElement>('.cds-contextual-bar__frame')!;
  const top = () => (dock.style.position === 'static' ? -160 : 0);
  container.getBoundingClientRect = () => box(scrolls ? 0 : -200, 1000);
  for (const el of [dock, bar, frame])
    el.getBoundingClientRect = () => box(top(), 48);
  Object.defineProperty(bar, 'offsetHeight', { value: 48 });
  if (scrolls) Object.defineProperty(container, 'scrollTop', { value: 200 });
  return dock;
}

const scrollPage = async () => {
  await act(async () => {
    window.dispatchEvent(new Event('scroll'));
  });
};

function Page({ scrolls = false }: { scrolls?: boolean }) {
  return (
    <div className="page" style={{ overflowY: scrolls ? 'auto' : 'visible' }}>
      <ContextualBar label="Draft" open>
        <span>Draft · 1 change</span>
      </ContextualBar>
      <p>The page goes on below the bar.</p>
    </div>
  );
}

/** Rendered with every ancestor in the flow: the document is the scroll. */
const renderPage = (ui: React.ReactElement) => {
  for (const el of [document.documentElement, document.body])
    el.style.overflowY = 'visible';
  const host = document.createElement('div');
  host.style.overflowY = 'visible';
  document.body.append(host);
  return render(ui, { container: host });
};

afterEach(() => {
  cleanup();
  document.body.replaceChildren();
  document.body.removeAttribute('style');
  document.documentElement.removeAttribute('style');
});

describe('the dock while the page scrolls under it', () => {
  it('is backed by the dock, not masked on a container that moves with the scroll', async () => {
    const { container } = renderPage(<Page />);
    const page = container.querySelector<HTMLElement>('.page')!;
    const dock = lay(page, false);
    await scrollPage();

    expect(page.hasAttribute('data-cds-contextual-bar-fade')).toBe(false);
    expect(dock.hasAttribute('data-backed')).toBe(true);
    expect(dock.dataset.stuck).toBe('page');
    // Carried past a soft edge's travel: the soft edge below at full strength.
    expect(dock.style.getPropertyValue('--cds-contextual-bar-carried')).toBe(
      '1'
    );
    expect(dock.style.getPropertyValue('--cds-contextual-bar-h')).toBe('48px');
  });

  it('keeps the mask on a container that is its scroll', async () => {
    const { container } = renderPage(<Page scrolls />);
    const page = container.querySelector<HTMLElement>('.page')!;
    const dock = lay(page, true);
    await scrollPage();

    expect(page.hasAttribute('data-cds-contextual-bar-fade')).toBe(true);
    expect(dock.hasAttribute('data-backed')).toBe(false);
    expect(dock.dataset.stuck).toBe('scroller');
  });
});
