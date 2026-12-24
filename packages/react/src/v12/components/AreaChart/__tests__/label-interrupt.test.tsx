/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A second data change may cut into the first. Every label then starts from
// where it is drawn, and is checked against the others from there.

import React, { useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RevealClock } from '@carbon-labs/react-charts/plot';
import { useLabelTravel } from '../components/shared/labelTravel';

const CLOCK = { duration: 240, delay: 0 } as RevealClock;

/** Where each label is laid out, by key: left, top. */
type Places = Record<string, [number, number]>;

function Labels({ data, at }: { data: unknown; at: Places }) {
  const ref = useRef<HTMLDivElement>(null);
  useLabelTravel(ref, data, 'full', () => CLOCK);
  return (
    <div ref={ref}>
      {Object.entries(at).map(([key, [left, top]]) => (
        <span key={key} data-label={key} style={{ left, top }}>
          {key}
        </span>
      ))}
    </div>
  );
}

// jsdom lays nothing out: a label sits where its style puts it.
const SIZES = {
  offsetLeft: (el: HTMLElement) => parseFloat(el.style.left) || 0,
  offsetTop: (el: HTMLElement) => parseFloat(el.style.top) || 0,
  offsetWidth: () => 40,
  offsetHeight: () => 16,
};

interface Call {
  el: HTMLElement;
  keyframes: Keyframe[];
  from: unknown;
  cancel: ReturnType<typeof vi.fn>;
  pause: ReturnType<typeof vi.fn>;
}

/** How far along every running animation is, from 0 to 1. */
let progress = 0;
let calls: Call[] = [];

beforeEach(() => {
  progress = 0;
  calls = [];
  for (const [key, read] of Object.entries(SIZES)) {
    Object.defineProperty(HTMLElement.prototype, key, {
      configurable: true,
      get(this: HTMLElement) {
        return read(this);
      },
    });
  }
  HTMLElement.prototype.animate = function (
    this: HTMLElement,
    keyframes: Keyframe[]
  ) {
    const cancel = vi.fn();
    const pause = vi.fn();
    const from = keyframes[0].translate;
    calls.push({ el: this, keyframes, from, cancel, pause });
    return {
      cancel,
      pause,
      effect: { getComputedTiming: () => ({ progress }) },
    } as unknown as Animation;
  } as typeof HTMLElement.prototype.animate;
  HTMLElement.prototype.getAnimations = function (this: HTMLElement) {
    return calls.filter(
      (c) => c.el === this && !c.cancel.mock.calls.length
    ) as unknown as Animation[];
  };
});

afterEach(() => {
  cleanup();
  for (const key of [...Object.keys(SIZES), 'animate', 'getAnimations']) {
    delete (HTMLElement.prototype as unknown as Record<string, unknown>)[key];
  }
});

/** The moves a label has had, in order. */
const movesOf = (key: string) =>
  calls.filter((c) => c.el.textContent === key && c.from !== undefined);

describe('a data change that cuts into another', () => {
  it('moves a label on from where it is drawn', () => {
    const view = render(<Labels data={1} at={{ a: [0, 0] }} />);
    view.rerender(<Labels data={2} at={{ a: [200, 0] }} />);
    progress = 0.5;
    view.rerender(<Labels data={3} at={{ a: [300, 0] }} />);
    const [first, second] = movesOf('a');
    expect(first.cancel).toHaveBeenCalled();
    // Drawn at 100, laid out at 300.
    expect(second.from).toBe('-200px 0px');
    expect(second.cancel).not.toHaveBeenCalled();
  });

  it('counts a label still on its way where it is, not where it lands', () => {
    const view = render(<Labels data={1} at={{ a: [0, 0], b: [150, 30] }} />);
    view.rerender(<Labels data={2} at={{ a: [300, 0], b: [150, 30] }} />);
    progress = 0.5;
    // `b` passes through the row where `a` is, well short of where `a` lands.
    view.rerender(<Labels data={3} at={{ a: [300, 0], b: [150, -200] }} />);
    expect(movesOf('a')[1].from).toBe('-150px 0px');
    // They would meet on the way, so one of the two lands at once.
    expect(movesOf('a')[1].cancel).toHaveBeenCalled();
  });

  it('fades a label that leaves on its way out where it had got to', () => {
    const view = render(<Labels data={1} at={{ a: [0, 0] }} />);
    view.rerender(<Labels data={2} at={{ a: [200, 40] }} />);
    progress = 0.5;
    view.rerender(<Labels data={3} at={{}} />);
    expect(movesOf('a')[0].cancel).toHaveBeenCalled();
    const gone = view.container.querySelector<HTMLElement>('[data-leaving]')!;
    expect([gone.style.left, gone.style.top]).toEqual(['100px', '20px']);
  });

  it('fades a label out from the opacity it has, not from full', () => {
    const view = render(<Labels data={1} at={{ a: [0, 0] }} />);
    view.rerender(<Labels data={2} at={{ a: [0, 0], b: [100, 0] }} />);
    progress = 0.1;
    // `b` leaves while it is still fading in.
    view.rerender(<Labels data={3} at={{ a: [0, 0] }} />);
    const [coming, going] = calls.filter((c) => c.el.textContent === 'b');
    expect(coming.pause).toHaveBeenCalled();
    // With no first keyframe, it starts from what the label shows.
    expect(going.keyframes).toEqual([{ opacity: 0 }]);
  });

  it('takes away the copies still fading from the change before', () => {
    const view = render(<Labels data={1} at={{ a: [0, 0], b: [100, 0] }} />);
    view.rerender(<Labels data={2} at={{ b: [100, 0] }} />);
    const gone = view.container.querySelector('[data-leaving]')!;
    expect(gone.textContent).toBe('a');
    view.rerender(<Labels data={3} at={{ b: [200, 0] }} />);
    expect(gone.isConnected).toBe(false);
    expect(view.container.querySelectorAll('[data-leaving]')).toHaveLength(0);
  });
});
