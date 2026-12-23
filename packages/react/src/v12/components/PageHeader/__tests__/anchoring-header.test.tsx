/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// When the header holds its scroller's scroll anchoring off: from before a
// collapse is laid out until its height has landed. jsdom has no layout or
// animation clock, so the heights are given, and animations and frames end
// when a test says.

import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { holdScrollAnchoring } from '@carbon-labs/react-util';
import { PageHeader } from '../components/PageHeader';

const frames = new Map<number, () => void>();
let ids = 0;
/** Every frame due, and any they ask for. */
function land() {
  act(() => {
    for (let i = 0; i < 8; i++) {
      const due = [...frames.values()];
      frames.clear();
      due.forEach((f) => f());
    }
  });
}

let ends: (() => void)[] = [];
/** An animation that runs until `finishMoves`. */
function running(): Animation {
  let end!: () => void;
  const a = {
    playState: 'running',
    currentTime: 0,
    effect: null,
    ready: Promise.resolve(),
    cancel() {},
    finish() {},
    play() {},
    pause() {},
    addEventListener() {},
    removeEventListener() {},
  } as unknown as Record<string, unknown>;
  a.finished = new Promise((resolve) => {
    end = () => resolve(a);
  });
  ends.push(end);
  return a as unknown as Animation;
}
async function finishMoves() {
  await act(async () => {
    ends.forEach((end) => end());
    ends = [];
    await new Promise((r) => setTimeout(r, 0));
  });
}

const rect = Element.prototype.getBoundingClientRect;
const animate = Element.prototype.animate;
const animations = Element.prototype.getAnimations;

beforeEach(() => {
  frames.clear();
  ends = [];
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => {
    frames.set(++ids, f);
    return ids;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  Element.prototype.animate = running;
  Element.prototype.getBoundingClientRect = function box(this: Element) {
    const height = !this.classList.contains('cds-page-header')
      ? 0
      : this.classList.contains('cds-page-header--collapsed')
        ? 48
        : 120;
    const width = height ? 1024 : 0;
    return {
      x: 0,
      y: 0,
      top: 0,
      left: 0,
      right: width,
      bottom: height,
      width,
      height,
    } as DOMRect;
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Element.prototype.animate = animate;
  Element.prototype.getAnimations = animations;
  Element.prototype.getBoundingClientRect = rect;
});

/** A header on a scroller of the page's own, with its collapse toggle. */
function page(onCollapsedChange?: () => void) {
  const view = render(
    <div style={{ overflowY: 'auto' }}>
      <PageHeader
        title="Atlas"
        subtitle="What it runs."
        hasCollapseHeaderToggle
        onCollapsedChange={onCollapsedChange}
      />
    </div>
  );
  const scroller = view.container.firstElementChild as HTMLElement;
  scroller.style.setProperty('overflow-anchor', 'auto', 'important');
  return {
    view,
    scroller,
    anchoring: () => scroller.style.getPropertyValue('overflow-anchor'),
    priority: () => scroller.style.getPropertyPriority('overflow-anchor'),
    toggle: () =>
      fireEvent.click(
        view.container.querySelector(
          '.cds-page-header__grid [data-ph-item="toggle"]'
        )!
      ),
  };
}

describe('PageHeader and scroll anchoring', () => {
  it('has it off before the change is laid out, and gives it back', () => {
    setReducedMotion(true);
    let atChange = '';
    const p = page(() => (atChange = p.anchoring()));
    expect(p.anchoring()).toBe('auto');
    p.toggle();
    expect(atChange).toBe('none');
    land();
    expect([p.anchoring(), p.priority()]).toEqual(['auto', 'important']);
  });

  it('has it off as the change is laid out, however late it is drawn', () => {
    setReducedMotion(true);
    const seen: string[] = [];
    let changed = false;
    // Frames pass between the change and its commit.
    const p = page(() => {
      land();
      changed = true;
    });
    Element.prototype.getAnimations = () => {
      if (changed) seen.push(p.anchoring());
      return [];
    };
    p.toggle();
    expect(seen.length).toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(['none']));
  });

  it('keeps it off while the header’s height moves', async () => {
    setReducedMotion(false);
    const p = page();
    p.toggle();
    expect(ends.length).toBeGreaterThan(0);
    land();
    expect(p.anchoring()).toBe('none');
    await finishMoves();
    land();
    expect(p.anchoring()).toBe('auto');
  });

  it('gives it back at once when it unmounts while moving', () => {
    setReducedMotion(false);
    const p = page();
    p.toggle();
    p.view.rerender(<div style={{ overflowY: 'auto' }} />);
    expect(p.anchoring()).toBe('auto');
  });

  it('leaves it off for another part still holding it', async () => {
    setReducedMotion(false);
    const p = page();
    const letGo = holdScrollAnchoring(p.scroller);
    p.toggle();
    await finishMoves();
    land();
    expect(p.anchoring()).toBe('none');
    letGo();
    expect(p.anchoring()).toBe('auto');
  });

  it('stays off when another part lets go while it moves', async () => {
    setReducedMotion(false);
    const p = page();
    const letGo = holdScrollAnchoring(p.scroller);
    p.toggle();
    letGo();
    expect(p.anchoring()).toBe('none');
    await finishMoves();
    land();
    expect(p.anchoring()).toBe('auto');
  });
});
