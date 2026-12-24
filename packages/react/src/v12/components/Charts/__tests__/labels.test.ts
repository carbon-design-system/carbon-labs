/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// What a data change may move or fade: nothing that would draw one label's
// text over another's.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  endLabelMoves,
  stopLabelClashes,
  type ChartLabelMove,
} from '../components/labels';

/** A 40 by 16 label laid out at a place, in the root. */
function label(root: HTMLElement, x: number, y = 0, attribute = 'data-label') {
  const el = document.createElement('span');
  el.setAttribute(attribute, '');
  for (const [key, value] of Object.entries({
    offsetLeft: x,
    offsetTop: y,
    offsetWidth: 40,
    offsetHeight: 16,
  })) {
    Object.defineProperty(el, key, { value });
  }
  root.append(el);
  return el;
}

/** A move of a label from `dx`, `dy` off its place, with its cancel watched. */
function move(el: HTMLElement, dx: number, dy = 0) {
  const cancel = vi.fn();
  const one: ChartLabelMove = {
    el,
    dx,
    dy,
    animation: { cancel } as unknown as Animation,
  };
  return { one, cancel };
}

function root() {
  const el = document.createElement('div');
  document.body.append(el);
  return el;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('stopLabelClashes', () => {
  it('keeps the moves that stay clear of every label', () => {
    const at = root();
    const first = move(label(at, 0), 30);
    const second = move(label(at, 100), 30);
    stopLabelClashes(at, [first.one, second.one]);
    expect(first.cancel).not.toHaveBeenCalled();
    expect(second.cancel).not.toHaveBeenCalled();
  });

  it('lands two labels that would swap places', () => {
    const at = root();
    const first = move(label(at, 0), 100);
    const second = move(label(at, 100), -100);
    stopLabelClashes(at, [first.one, second.one]);
    expect(first.cancel).toHaveBeenCalled();
    expect(second.cancel).toHaveBeenCalled();
  });

  it('lands a label that would cross one that came in', () => {
    const at = root();
    const mover = move(label(at, 100), -100);
    label(at, 0);
    stopLabelClashes(at, [mover.one]);
    expect(mover.cancel).toHaveBeenCalled();
    expect(mover.one.dx).toBe(0);
  });

  it('lands a label that would cross one that does not travel', () => {
    const at = root();
    const mover = move(label(at, 200), -200);
    label(at, 100, 0, 'data-label-still');
    stopLabelClashes(at, [mover.one]);
    expect(mover.cancel).toHaveBeenCalled();
  });

  it('takes away a leaving label that another would be drawn over', () => {
    const at = root();
    label(at, 0);
    const under = label(at, 20, 8, 'data-leaving');
    const clear = label(at, 100, 0, 'data-leaving');
    stopLabelClashes(at, []);
    expect(under.isConnected).toBe(false);
    expect(clear.isConnected).toBe(true);
  });

  it('lands a label that would cross one it has just landed', () => {
    const at = root();
    // Across the row first, and clear of the next one while that one moves.
    const across = move(label(at, 200), -150);
    const up = move(label(at, 100), 0, 100);
    label(at, 100, 50, 'data-label-still');
    stopLabelClashes(at, [across.one, up.one]);
    expect(up.cancel).toHaveBeenCalled();
    expect(across.cancel).toHaveBeenCalled();
  });
});

describe('endLabelMoves', () => {
  it('stops each move and says how far it still had to go', () => {
    const at = root();
    const part = move(label(at, 0), 100, -40);
    const done = move(label(at, 100), 100);
    const timing = (progress: number | null) =>
      ({ getComputedTiming: () => ({ progress }) }) as AnimationEffect;
    Object.assign(part.one.animation, { effect: timing(0.75) });
    // A move that has finished has no progress.
    Object.assign(done.one.animation, { effect: timing(null) });
    const under = endLabelMoves([part.one, done.one]);
    expect(under.get(part.one.el)).toEqual([25, -10]);
    expect(under.get(done.one.el)).toEqual([0, 0]);
    expect(part.cancel).toHaveBeenCalled();
    expect(done.cancel).toHaveBeenCalled();
  });
});
