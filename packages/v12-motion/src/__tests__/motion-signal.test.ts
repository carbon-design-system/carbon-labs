/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The motion signal: a helper's motion starting reaches a watcher, with
// when it settles.

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOTION_SIGNAL,
  attachStack,
  beginLayout,
  motionTokens,
  playContentSwap,
  signalMotion,
  watchMotion,
} from '../index';

afterEach(() => {
  document.body.innerHTML = '';
});

describe('the motion signal', () => {
  it('bubbles from the moving element to a watcher, with its end', async () => {
    const row = document.createElement('div');
    document.body.append(row);
    const seen = vi.fn();
    const stop = watchMotion(document, seen);
    let end = () => {};
    const settled = new Promise<void>((done) => (end = done));
    signalMotion(row, settled);
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0][0]).toBe(row);
    end();
    await expect(seen.mock.calls[0][1]).resolves.toBeUndefined();
    stop();
    signalMotion(row, Promise.resolve());
    expect(seen).toHaveBeenCalledTimes(1);
  });

  it('is the documented event type', () => {
    const row = document.createElement('div');
    const types: string[] = [];
    row.addEventListener(MOTION_SIGNAL, (e) => types.push(e.type));
    signalMotion(row, Promise.resolve());
    expect(types).toEqual(['cds-motion-signal']);
  });

  it('reads a layout transaction starting as the same signal', async () => {
    const root = document.createElement('div');
    document.body.append(root);
    const seen = vi.fn();
    const stop = watchMotion(document, seen);
    const tx = beginLayout(root, { ms: 100 });
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0][0]).toBe(root);
    tx.end();
    await expect(seen.mock.calls[0][1]).resolves.toBe('ended');
    stop();
  });

  it('is sent by the seam’s content swap for the content it moves', () => {
    const out = document.createElement('div');
    const incoming = document.createElement('div');
    document.body.append(out, incoming);
    const stub = () =>
      ({
        finished: Promise.resolve(),
        finish() {},
        cancel() {},
      }) as unknown as Animation;
    for (const el of [out, incoming]) {
      el.animate = stub;
      el.getAnimations = () => [];
    }
    const seen = vi.fn();
    const stop = watchMotion(document, seen);
    playContentSwap({ out, in: incoming, direction: 1, level: 'reduced' });
    expect(seen.mock.calls.map(([el]) => el)).toEqual([out, incoming]);
    stop();
  });

  it('is sent by the seam’s stack when its items start to move, not for its countdown', async () => {
    const root = document.createElement('div');
    const item = document.createElement('div');
    root.append(item);
    document.body.append(root);
    let running: Animation[] = [];
    const move = (id = '') => {
      let end = () => {};
      const a = {
        id,
        playState: 'running',
        pending: false,
        effect: { getTiming: () => ({ iterations: 1 }) },
        finished: new Promise<void>((done) => (end = done)),
      } as unknown as Animation;
      running.push(a);
      return end;
    };
    root.getAnimations = () => running;
    const stack = attachStack(root);
    const seen = vi.fn();
    const stop = watchMotion(document, seen);
    // A countdown is not a move.
    move('stack-timer');
    stack.reflow();
    expect(seen).not.toHaveBeenCalled();
    // A reflow called on it that starts a move.
    const end = move();
    stack.reflow();
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen.mock.calls[0][0]).toBe(root);
    let settled = false;
    void seen.mock.calls[0][1].then(() => (settled = true));
    await Promise.resolve();
    expect(settled).toBe(false);
    end();
    await new Promise((done) => setTimeout(done, 0));
    expect(settled).toBe(true);
    // A move it starts itself, as an item comes: seen as the change lands.
    move();
    root.append(document.createElement('div'));
    await new Promise((done) => setTimeout(done, 0));
    expect(seen).toHaveBeenCalledTimes(2);
    // Gone: nothing more.
    stack.destroy();
    move();
    root.append(document.createElement('div'));
    await new Promise((done) => setTimeout(done, 0));
    expect(seen).toHaveBeenCalledTimes(2);
    running = [];
    stop();
  });

  it('settles every signal a watcher gets, even one sent with a promise that never does', async () => {
    vi.useFakeTimers();
    try {
      const row = document.createElement('div');
      document.body.append(row);
      const seen = vi.fn();
      const stop = watchMotion(document, seen);
      signalMotion(row, new Promise(() => {}));
      let settled = false;
      void seen.mock.calls[0][1].then(() => (settled = true));
      // The cap: the longest duration token, twice, at a 4x time scale.
      const longest = Math.max(...Object.values(motionTokens.duration));
      await vi.advanceTimersByTimeAsync(8 * longest - 1);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(settled).toBe(true);
      stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('waits on running animations only: a paused one never finishes', async () => {
    const out = document.createElement('div');
    const incoming = document.createElement('div');
    document.body.append(out, incoming);
    const paused = {
      id: '',
      playState: 'paused',
      pending: false,
      effect: { getTiming: () => ({ iterations: 1 }) },
      finished: new Promise(() => {}),
    } as unknown as Animation;
    for (const el of [out, incoming]) {
      el.animate = () =>
        ({ finished: Promise.resolve(), finish() {}, cancel() {} }) as never;
      el.getAnimations = () => [];
    }
    const seen = vi.fn();
    const stop = watchMotion(document, seen);
    playContentSwap({ out, in: incoming, direction: 1, level: 'reduced' });
    // Now paused on both: the swap's signals wait on nothing.
    out.getAnimations = () => [paused];
    let settled = 0;
    for (const [, s] of seen.mock.calls) {
      void s.then(() => (settled += 1));
    }
    await new Promise((done) => setTimeout(done, 0));
    expect(settled).toBe(2);
    stop();
  });

  it('gives a stack no observer while nothing watches', () => {
    const observe = vi.spyOn(MutationObserver.prototype, 'observe');
    const disconnect = vi.spyOn(MutationObserver.prototype, 'disconnect');
    const root = document.createElement('div');
    root.getAnimations = () => [];
    document.body.append(root);
    const stack = attachStack(root);
    const ours = () =>
      observe.mock.calls.filter(([target]) => target === root).length;
    // carbon-motion's own stack observes its root (two); the seam adds none.
    const base = ours();
    const stop = watchMotion(document, () => {});
    expect(ours()).toBe(base + 1);
    disconnect.mockClear();
    stop();
    expect(disconnect).toHaveBeenCalledTimes(1);
    stack.destroy();
    observe.mockRestore();
    disconnect.mockRestore();
  });
});
