/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// Pressed below an inline bar, its scroll takes up its room only when the
// scroll can move by all of it. Where it can move by less (content that runs
// past its view by less than the room, or only reaches it), the room pushes
// what follows (on the bar's clock) rather than the scroll stopping short and
// the rest landing at once.

import { afterEach, describe, expect, it } from 'vitest';
import { canTakeUp } from '../components/ContextualBar';

// The scroller's sizes are with the bar's room in.
function stage(
  scrollHeight: number,
  clientHeight: number,
  { scrollTop = 0, room = 120 } = {}
) {
  const scroller = document.createElement('div');
  scroller.style.overflowY = 'auto';
  Object.defineProperty(scroller, 'scrollHeight', { value: scrollHeight });
  Object.defineProperty(scroller, 'clientHeight', { value: clientHeight });
  Object.defineProperty(scroller, 'scrollTop', { value: scrollTop });
  const dock = document.createElement('div');
  Object.defineProperty(dock, 'offsetHeight', { value: room });
  scroller.append(dock);
  document.body.append(scroller);
  return dock;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('whether the scroll takes up the room', () => {
  it('takes it up when the scroll can move by all of it', () => {
    expect(canTakeUp(stage(1400, 600))).toBe(true);
    expect(canTakeUp(stage(1400, 600, { scrollTop: 680 }))).toBe(true);
  });

  it('pushes when the content only reaches the view (the scroll height is never less)', () => {
    expect(canTakeUp(stage(600, 600))).toBe(false);
  });

  it('pushes when the scroll can move by less than the room', () => {
    expect(canTakeUp(stage(620, 600))).toBe(false);
    expect(canTakeUp(stage(1400, 600, { scrollTop: 700 }))).toBe(false);
  });

  it('reads the room unfolded, and leaves the margin it holds', () => {
    const dock = stage(1400, 600);
    dock.style.marginBlockEnd = '-120px';
    expect(canTakeUp(dock)).toBe(true);
    expect(dock.style.marginBlockEnd).toBe('-120px');
  });

  it('pushes with no bar, or a bar with no room', () => {
    expect(canTakeUp(null)).toBe(false);
    expect(canTakeUp(stage(1400, 600, { room: 0 }))).toBe(false);
  });
});
