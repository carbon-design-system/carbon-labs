/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

// An inset workspace on the page is taller than the window, so the round
// corners that show are those of the mat over its gutters (the main column's
// `::before`), not the ones its own clip draws. While a panel pushes it, the
// mat's end moves with the clipped edge; a mat left at its full width cuts
// that edge square.

import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setReducedMotion } from '../../../vitest.dom';
import {
  SidePanel,
  type SidePanelPlacement,
} from '@carbon-labs/react-side-panel';
import { AppShell, type AppShellProps } from '../index';

interface Played {
  el: Element;
  keyframes: Keyframe[];
  options: KeyframeAnimationOptions;
  canceled: boolean;
}
let played: Played[] = [];

const offsetWidth = Object.getOwnPropertyDescriptor(
  HTMLElement.prototype,
  'offsetWidth'
)!;

beforeEach(() => {
  played = [];
  setReducedMotion(false);
  const animate = Element.prototype.animate;
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
    this: Element,
    keyframes,
    options
  ) {
    const a = animate.call(this, keyframes, options);
    const run: Played = {
      el: this,
      keyframes: keyframes as Keyframe[],
      options: options as KeyframeAnimationOptions,
      canceled: false,
    };
    a.cancel = () => {
      run.canceled = true;
    };
    played.push(run);
    return a;
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: Element) {
      const width = this.classList.contains('cds-app-shell__main-col')
        ? 1000
        : 0;
      return { left: 0, top: 0, width, height: 0 } as DOMRect;
    }
  );
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return this.classList.contains('cds-side-panel') ? 300 : 0;
    },
  });
});

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(HTMLElement.prototype, 'offsetWidth', offsetWidth);
  setReducedMotion(true);
});

function Page({
  open,
  placement,
  ...shell
}: Partial<AppShellProps> & {
  open: boolean;
  placement?: SidePanelPlacement;
}) {
  return (
    <AppShell
      sizeClass="large"
      frame="inset"
      windowScroller={false}
      panel={<SidePanel open={open} title="Row" placement={placement} />}
      {...shell}>
      <p>Page</p>
    </AppShell>
  );
}

const col = () =>
  document.querySelector<HTMLElement>('.cds-app-shell__main-col')!;
/** The mat's moves: the main column's `::before`. */
const mats = () =>
  played.filter(
    (p) => p.el === col() && p.options.pseudoElement === '::before'
  );
/** The workspace's moves: its clip. */
const clips = () =>
  played.filter(
    (p) =>
      p.el.hasAttribute('data-side-panel-window') &&
      p.keyframes[0]?.clipPath != null
  );
/** A clip's inset on the right and left, px. */
const sides = (k: Keyframe) => {
  const v = String(k.clipPath).match(/^inset\(([^)]*?)(?:\s+round[^)]*)?\)$/);
  const [, right = 0, , left = 0] = (v?.[1] ?? '')
    .split(/\s+/)
    .map((x) => parseFloat(x) || 0);
  return { right, left };
};

describe.each(['reveal', 'held'] as const)(
  'the workspace’s corners as a panel pushes (%s)',
  (panelPush) => {
    it.each([
      ['end', 'right', 'marginRight'],
      ['start', 'left', 'marginLeft'],
    ] as const)(
      'at the %s, the mat’s end moves with the clipped edge, open and closed',
      async (placement, side, margin) => {
        const at = { panelPush, placement };
        const { rerender } = render(<Page {...at} open={false} />);
        for (const open of [true, false]) {
          played = [];
          rerender(<Page {...at} open={open} />);
          const [clip] = clips();
          const [mat] = mats();
          expect(clip).toBeTruthy();
          expect(mat).toBeTruthy();
          expect(mat!.keyframes.map((k) => k[margin])).toEqual(
            clip!.keyframes.map((k) => `${sides(k)[side]}px`)
          );
          expect(mat!.options.duration).toBe(clip!.options.duration);
          expect(mat!.options.easing).toBe(clip!.options.easing);
          // Once landed, the mat is let go with the clip.
          await act(async () => await Promise.resolve());
          expect(mat!.canceled).toBe(true);
          expect(clip!.canceled).toBe(true);
        }
      }
    );

    it('a shell in a container has no mat to move', () => {
      const { rerender } = render(
        <Page panelPush={panelPush} scope="container" open={false} />
      );
      rerender(<Page panelPush={panelPush} scope="container" open />);
      expect(clips()).toHaveLength(1);
      expect(mats()).toHaveLength(0);
    });
  }
);
