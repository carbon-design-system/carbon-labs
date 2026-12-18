/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

/** @jsxRuntime automatic */

import { useLayoutEffect, useState, type ReactNode } from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import { SkeletonReveal, SkeletonText, SkeletonWave } from '../index';

setReducedMotion(false);
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const phaseOf = (id: string) =>
  screen.getByTestId(id).getAttribute('data-phase');
const said = () =>
  document.querySelector('[data-skeleton-wave] > [role="status"]')?.textContent;

function Part({ id, loading }: { id: string; loading: boolean }) {
  return (
    <SkeletonReveal
      data-testid={id}
      loading={loading}
      skeleton={<SkeletonText />}>
      {id}
    </SkeletonReveal>
  );
}

describe('a page that loads again', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  const twoParts = (a: boolean, b: boolean, groupMs?: number) => (
    <SkeletonWave groupMs={groupMs}>
      <Part id="a" loading={a} />
      <Part id="b" loading={b} />
    </SkeletonWave>
  );

  it('turns parts whose data lands mid-return round together, when the page’s window closes', () => {
    // A window shorter than the return, so both turn round mid-return.
    const { rerender } = render(twoParts(false, false, 30));
    rerender(twoParts(true, true, 30));
    expect(phaseOf('a')).toBe('unload');
    act(() => void vi.advanceTimersByTime(10));
    // a's data is back mid-return: it waits for the window it opens.
    rerender(twoParts(false, true, 30));
    expect(phaseOf('a')).toBe('unload');
    act(() => void vi.advanceTimersByTime(10));
    rerender(twoParts(false, false, 30));
    act(() => void vi.advanceTimersByTime(15));
    expect(phaseOf('a')).toBe('unload');
    expect(phaseOf('b')).toBe('unload');
    act(() => void vi.advanceTimersByTime(10));
    expect(phaseOf('a')).toBe('handoff');
    expect(phaseOf('b')).toBe('handoff');
  });

  it('reveals a part whose return finished inside the window with the others', () => {
    const { rerender } = render(twoParts(false, false));
    rerender(twoParts(true, true));
    act(() => void vi.advanceTimersByTime(10));
    rerender(twoParts(false, true));
    act(() => void vi.advanceTimersByTime(50));
    rerender(twoParts(false, false));
    // The returns end (fast-01) before the window (fast-02) does.
    act(() => void vi.advanceTimersByTime(50));
    expect(phaseOf('a')).toBe('loading');
    expect(phaseOf('b')).toBe('loading');
    act(() => void vi.advanceTimersByTime(25));
    expect(phaseOf('a')).toBe('handoff');
    expect(phaseOf('b')).toBe('handoff');
  });

  it('says it has loaded again when the new waveKey comes with the parts going busy', () => {
    const page = (key: number, loading: boolean) => (
      <SkeletonWave waveKey={key} announce="Page loaded">
        <Part id="a" loading={loading} />
      </SkeletonWave>
    );
    const { rerender } = render(page(0, true));
    rerender(page(0, false));
    act(() => void vi.advanceTimersByTime(400));
    expect(said()).toBe('Page loaded');
    // One commit: a new page load, and its part loading.
    rerender(page(1, true));
    expect(said()).toBe('');
    act(() => void vi.advanceTimersByTime(400));
    rerender(page(1, false));
    act(() => void vi.advanceTimersByTime(400));
    expect(said()).toBe('Page loaded');
  });
});

describe('the wave reads the settled layout', () => {
  it('places each block on the sweep after the layout effects above it', async () => {
    // A shell that settles its layout in its own layout effect (as a size
    // class does): before, the block stands 1000px down; settled, at the top.
    function Shell({ children }: { children: ReactNode }) {
      const [settled, setSettled] = useState(false);
      useLayoutEffect(() => setSettled(true), []);
      return <div data-settled={settled ? '' : undefined}>{children}</div>;
    }
    const rect = (top: number) =>
      ({
        x: 0,
        y: top,
        top,
        left: 0,
        width: 100,
        height: 16,
        right: 100,
        bottom: top + 16,
        toJSON: () => ({}),
      }) as DOMRect;
    const box = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return this.hasAttribute('data-skeleton') &&
          !this.closest('[data-settled]')
          ? rect(1000)
          : rect(0);
      });
    const pulses: Animation[] = [];
    const animate = Element.prototype.animate;
    const spy = vi
      .spyOn(Element.prototype, 'animate')
      .mockImplementation(function (
        this: Element,
        frames: Keyframe[] | PropertyIndexedKeyframes | null,
        options?: number | KeyframeAnimationOptions
      ) {
        const a = animate.call(this, frames, options);
        if (typeof options === 'object' && options.pseudoElement === '::before')
          pulses.push(a);
        return a;
      });
    await act(async () => {
      render(
        <Shell>
          <SkeletonWave>
            <SkeletonText />
          </SkeletonWave>
        </Shell>
      );
    });
    expect(pulses).toHaveLength(1);
    // At the root's corner: no lag on the sweep.
    expect(pulses[0].startTime).toBe(0);
    spy.mockRestore();
    box.mockRestore();
  });
});
