/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// The foot's soft edge: where CSS cannot ask whether the foot is stuck (no
// scroll-state containers), the nav marks the foot's place with a sentinel and
// an observer sets `data-stuck`. Where it can, the nav adds nothing.

import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { SideNav, SideNavButton, SideNavLink } from '../components/SideNav';

const Icon = () => <svg aria-hidden="true" />;

setReducedMotion(true);

type Entry = { isIntersecting: boolean };

/** Records each observer the nav makes and what it watches. */
class FakeObserver {
  static all: FakeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;
  constructor(
    private callback: (entries: Entry[]) => void,
    readonly options: IntersectionObserverInit = {}
  ) {
    FakeObserver.all.push(this);
  }
  observe(el: Element) {
    this.observed.push(el);
  }
  unobserve() {}
  disconnect() {
    this.disconnected = true;
  }
  /** Reports the sentinel in view (`true`) or out of it. */
  report(isIntersecting: boolean) {
    this.callback([{ isIntersecting }]);
  }
}

/** The observers that watch a foot's sentinel. */
const sentinelObservers = () =>
  FakeObserver.all.filter((o) =>
    o.observed.some((el) => el.classList.contains('sidenav__foot-sentinel'))
  );

const nav = (props: Record<string, unknown> = { collapsible: true }) => (
  <SideNav aria-label="Main" {...props}>
    <SideNavLink href="#a" current renderIcon={Icon}>
      Overview
    </SideNavLink>
    <SideNavLink href="#b" renderIcon={Icon}>
      Projects
    </SideNavLink>
  </SideNav>
);

describe('SideNav foot: stuck state', () => {
  beforeEach(() => {
    FakeObserver.all = [];
    vi.stubGlobal('IntersectionObserver', FakeObserver);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('without scroll-state containers', () => {
    beforeEach(() => {
      vi.stubGlobal('CSS', { supports: vi.fn(() => false) });
    });

    it('puts a sentinel after the foot and sets data-stuck from it', () => {
      const { container } = render(nav());
      const foot = container.querySelector('.sidenav__foot')!;
      const sentinel = container.querySelector('.sidenav__foot-sentinel')!;
      expect(sentinel).not.toBeNull();
      expect(sentinel.getAttribute('aria-hidden')).toBe('true');
      expect(foot.nextElementSibling).toBe(sentinel);

      const [observer] = sentinelObservers();
      expect(observer.observed).toEqual([sentinel]);

      act(() => observer.report(false));
      expect(foot.hasAttribute('data-stuck')).toBe(true);
      act(() => observer.report(true));
      expect(foot.hasAttribute('data-stuck')).toBe(false);
    });

    it('watches against where the foot is held: the scroller’s padding and its own offset', () => {
      render(nav());
      const [observer] = sentinelObservers();
      // No scroller in jsdom: the viewport, with no padding to leave.
      expect(observer.options.root).toBeNull();
      expect(observer.options.rootMargin).toMatch(/^0px 0px -?0px 0px$/);
    });

    it('reads the foot’s hold again when the frame or the size changes', () => {
      const { container, rerender } = render(nav({ collapsible: true }));
      const foot = container.querySelector('.sidenav__foot')!;
      const [first] = sentinelObservers();
      act(() => first.report(false));
      expect(foot.hasAttribute('data-stuck')).toBe(true);

      rerender(nav({ collapsible: true, frame: 'flush' }));
      const frameObservers = sentinelObservers();
      expect(first.disconnected).toBe(true);
      expect(frameObservers).toHaveLength(2);
      expect(frameObservers[1].disconnected).toBe(false);
      expect(foot.hasAttribute('data-stuck')).toBe(false);

      rerender(nav({ collapsible: true, frame: 'flush', size: 'sm' }));
      expect(frameObservers[1].disconnected).toBe(true);
      expect(sentinelObservers()).toHaveLength(3);
    });

    it('keeps its observer when other props change', () => {
      const { rerender } = render(nav({ collapsible: true }));
      rerender(nav({ collapsible: true, className: 'x' }));
      rerender(nav({ collapsible: true, className: 'y', 'aria-label': 'Z' }));
      expect(sentinelObservers()).toHaveLength(1);
      expect(sentinelObservers()[0].disconnected).toBe(false);
    });

    it('lets go of the observer and the attribute when it unmounts', () => {
      const { container, unmount } = render(nav());
      const foot = container.querySelector('.sidenav__foot')!;
      const [observer] = sentinelObservers();
      act(() => observer.report(false));
      expect(foot.hasAttribute('data-stuck')).toBe(true);
      unmount();
      expect(observer.disconnected).toBe(true);
    });

    it('marks a bottom group’s foot too', () => {
      const { container } = render(
        nav({
          pinnable: true,
          bottom: <SideNavButton renderIcon={Icon}>Help</SideNavButton>,
        })
      );
      expect(container.querySelector('.sidenav__foot-sentinel')).not.toBeNull();
      expect(sentinelObservers()).toHaveLength(1);
    });

    it('adds nothing to a nav with no foot', () => {
      const { container } = render(nav({}));
      expect(container.querySelector('.sidenav__foot')).toBeNull();
      expect(container.querySelector('.sidenav__foot-sentinel')).toBeNull();
      expect(sentinelObservers()).toHaveLength(0);
    });
  });

  describe('with scroll-state containers', () => {
    beforeEach(() => {
      vi.stubGlobal('CSS', {
        supports: vi.fn((prop: string, value?: string) =>
          prop === 'container-type' ? value === 'scroll-state' : false
        ),
      });
    });

    it('leaves the foot to the stylesheet: no sentinel, no observer', () => {
      const { container } = render(nav());
      expect(container.querySelector('.sidenav__foot')).not.toBeNull();
      expect(container.querySelector('.sidenav__foot-sentinel')).toBeNull();
      expect(sentinelObservers()).toHaveLength(0);
      expect(
        container.querySelector('.sidenav__foot')!.hasAttribute('data-stuck')
      ).toBe(false);
    });
  });
});
