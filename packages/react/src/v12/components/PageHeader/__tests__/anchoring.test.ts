/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { anchorGate } from '../components/anchoring';

/** A scroller's inline style, as far as the gate reads and writes it. */
function scroller(value = '', priority = '') {
  const props = new Map<string, [string, string]>();
  if (value) {
    props.set('overflow-anchor', [value, priority]);
  }
  const style = {
    getPropertyValue: (p: string) => props.get(p)?.[0] ?? '',
    getPropertyPriority: (p: string) => props.get(p)?.[1] ?? '',
    setProperty: (p: string, v: string, prio = '') => {
      props.set(p, [v, prio]);
    },
    removeProperty: (p: string) => {
      props.delete(p);
    },
  };
  return {
    el: { style } as unknown as HTMLElement,
    now: () => [
      style.getPropertyValue('overflow-anchor'),
      style.getPropertyPriority('overflow-anchor'),
    ],
  };
}

const frames = new Map<number, () => void>();
let ids = 0;
/** One animation frame. */
function frame() {
  const due = [...frames.values()];
  frames.clear();
  for (const f of due) {
    f();
  }
}
/** Every frame due, and any they ask for. */
function land() {
  for (let i = 0; i < 6; i++) {
    frame();
  }
}

beforeEach(() => {
  frames.clear();
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => {
    frames.set(++ids, f);
    return ids;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
});
afterEach(() => vi.unstubAllGlobals());

/** A move that ends when told to. */
function move() {
  let end!: () => void;
  let cancel!: () => void;
  const finished = new Promise<Animation>((resolve, reject) => {
    end = () => resolve({} as Animation);
    cancel = () => reject(new Error('canceled'));
  });
  return { finished, end, cancel };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('scroll anchoring while the header changes height', () => {
  it('leaves the scroller alone until a change', () => {
    const s = scroller('auto');
    anchorGate(s.el);
    expect(s.now()).toEqual(['auto', '']);
  });

  it('is off for the change, then what it was before', () => {
    for (const [value, priority] of [
      ['', ''],
      ['auto', ''],
      ['none', ''],
      ['auto', 'important'],
    ] as const) {
      const s = scroller(value, priority);
      anchorGate(s.el).hold();
      expect(s.now()[0]).toBe('none');
      frame();
      expect(s.now()[0]).toBe('none');
      land();
      expect(s.now()).toEqual([value, priority]);
    }
  });

  it('waits for the move, finished or canceled', async () => {
    for (const how of ['end', 'cancel'] as const) {
      const s = scroller('auto');
      const m = move();
      anchorGate(s.el).hold(m);
      land();
      expect(s.now()[0]).toBe('none');
      m[how]();
      await tick();
      land();
      expect(s.now()[0]).toBe('auto');
    }
  });

  it('lets a later change take over from an earlier one', async () => {
    const s = scroller();
    const gate = anchorGate(s.el);
    const first = move();
    const second = move();
    gate.hold(first);
    gate.hold(second);
    first.cancel();
    await tick();
    land();
    expect(s.now()[0]).toBe('none');
    second.end();
    await tick();
    land();
    expect(s.now()[0]).toBe('');
  });

  it('stays off while any header sharing the scroller is changing', async () => {
    const s = scroller('auto');
    const a = anchorGate(s.el);
    const b = anchorGate(s.el);
    const first = move();
    const second = move();
    a.hold(first);
    b.hold(second);
    first.end();
    await tick();
    land();
    expect(s.now()[0]).toBe('none');
    second.end();
    await tick();
    land();
    expect(s.now()[0]).toBe('auto');
  });

  it('gives it back at once when dropped, as on unmount', () => {
    const s = scroller('auto');
    const a = anchorGate(s.el);
    const b = anchorGate(s.el);
    a.hold(move());
    b.hold(move());
    a.drop();
    a.drop();
    expect(s.now()[0]).toBe('none');
    b.drop();
    expect(s.now()[0]).toBe('auto');
    expect(frames.size).toBe(0);
  });
});
