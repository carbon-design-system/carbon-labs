/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { useRef, useState } from 'react';
import {
  beginLayout,
  signalMotion,
  useSnapSurface,
} from '@carbon-labs/v12-motion';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { Popover, PopoverContent } from '../index';
import { useFloatingPresence } from '../components/useFloatingPresence';

setReducedMotion(true);

/* The anchor moving on its own, with no scroll and no resize: a re-render
 * moves it, as new data moves a chart's mark. jsdom has no layout, so each
 * trigger's box is read from `boxes`, by its text. */

const boxes: Record<string, { left: number; top: number }> = {};

beforeEach(() => {
  boxes.Anchor = { left: 100, top: 120 };
  boxes.Trigger = { left: 100, top: 120 };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      const at = boxes[this.textContent ?? ''];
      return DOMRect.fromRect(
        at
          ? { x: at.left, y: at.top, width: 40, height: 20 }
          : { x: 0, y: 0, width: 0, height: 0 }
      );
    }
  );
});

afterEach(() => vi.restoreAllMocks());

const placeOf = (el: HTMLElement) => ({
  left: parseFloat(el.style.left),
  top: parseFloat(el.style.top),
});

/** Waits a few frames of jsdom's animation clock. */
const frames = (n = 4) =>
  act(
    () =>
      new Promise<void>((done) => {
        const step = (left: number) =>
          left ? requestAnimationFrame(() => step(left - 1)) : done();
        step(n);
      })
  );

function Mark({ x, open = true }: { x: number; open?: boolean }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <div className="before">Before</div>
      <div className="row">
        <button ref={setAnchor} style={{ marginInlineStart: x }}>
          Anchor
        </button>
      </div>
      <div className="after">After</div>
      <Popover open={open && anchor !== null} anchor={anchor} label="Reading">
        <p>12.4</p>
      </Popover>
    </>
  );
}

describe('Popover follows its anchor', () => {
  it('moves with an anchor a re-render moves, with no scroll or resize', async () => {
    const { rerender } = render(<Mark x={0} />);
    await screen.findByRole('dialog');
    const surface = document.querySelector<HTMLElement>('.cds-popover')!;
    await waitFor(() => expect(surface.style.left).not.toBe(''));
    const before = placeOf(surface);

    boxes.Anchor = { left: 300, top: 170 };
    rerender(<Mark x={200} />);
    // Placed as the change lands, before the next frame.
    await act(async () => {});
    expect(placeOf(surface)).toEqual({
      left: before.left + 200,
      top: before.top + 50,
    });
  });

  it('moves with the v11 form’s trigger too', async () => {
    function V11({ x }: { x: number }) {
      return (
        <Popover open style={{ marginInlineStart: x }}>
          <span>Trigger</span>
          <PopoverContent>
            <span>Inside</span>
          </PopoverContent>
        </Popover>
      );
    }
    // The v11 form's container is its anchor: give it the trigger's box.
    boxes['TriggerInside'] = boxes.Trigger;
    const { rerender } = render(<V11 x={0} />);
    const surface = document.querySelector<HTMLElement>('.cds-popover')!;
    await waitFor(() => expect(surface.style.left).not.toBe(''));
    const before = placeOf(surface);

    boxes['TriggerInside'] = { left: 160, top: 120 };
    rerender(<V11 x={60} />);
    await act(async () => {});
    expect(placeOf(surface).left).toBe(before.left + 60);
  });

  it('runs no frame loop while its anchor is still', async () => {
    render(<Mark x={0} />);
    await screen.findByRole('dialog');
    await frames(6);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    await act(() => new Promise((done) => setTimeout(done, 120)));
    expect(raf).not.toHaveBeenCalled();
  });

  it('stops following once it is closed', async () => {
    const { rerender } = render(<Mark x={0} />);
    await screen.findByRole('dialog');
    const surface = document.querySelector<HTMLElement>('.cds-popover')!;
    await waitFor(() => expect(surface.style.left).not.toBe(''));
    rerender(<Mark x={0} open={false} />);
    await frames();
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const at = surface.style.left;
    boxes.Anchor = { left: 300, top: 170 };
    rerender(<Mark x={200} open={false} />);
    await act(() => new Promise((done) => setTimeout(done, 60)));
    expect(raf).not.toHaveBeenCalled();
    expect(surface.style.left).toBe(at);
  });

  it('follows a move during a CSS transition, which changes nothing in the DOM', async () => {
    render(<Mark x={0} />);
    await screen.findByRole('dialog');
    const surface = document.querySelector<HTMLElement>('.cds-popover')!;
    await waitFor(() => expect(surface.style.left).not.toBe(''));
    await frames(6);
    const before = placeOf(surface);
    const anchor = screen.getByText('Anchor');
    act(() => {
      anchor.dispatchEvent(new Event('transitionrun', { bubbles: true }));
    });
    boxes.Anchor = { left: 160, top: 120 };
    await frames(1);
    expect(placeOf(surface).left).toBe(before.left + 60);
  });

  it('is not woken by changes inside its own layer', async () => {
    render(<Mark x={0} />);
    await screen.findByRole('dialog');
    const surface = document.querySelector<HTMLElement>('.cds-popover')!;
    await waitFor(() => expect(surface.style.left).not.toBe(''));
    await frames(6);
    const before = placeOf(surface);
    boxes.Anchor = { left: 160, top: 120 };
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    await act(async () => {
      surface.querySelector('p')!.textContent = '12.5';
    });
    await act(() => new Promise((done) => setTimeout(done, 60)));
    expect(raf).not.toHaveBeenCalled();
    expect(placeOf(surface)).toEqual(before);
    // The same change outside it is a move.
    await act(async () => {
      document.body.dataset.changed = 'yes';
    });
    expect(placeOf(surface).left).toBe(before.left + 60);
    delete document.body.dataset.changed;
  });

  it('follows a script animation (`element.animate`) while it runs, then stops', async () => {
    const running = {
      playState: 'running',
      pending: false,
      effect: {
        getTiming: () => ({ iterations: 1 }),
        getKeyframes: () => [{ offset: 0, translate: '0px' }],
      },
    } as unknown as Animation;
    let animations: Animation[] = [];
    (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations =
      function (this: HTMLElement) {
        return this.textContent === 'Anchor' ? animations : [];
      };
    try {
      render(<Mark x={0} />);
      await screen.findByRole('dialog');
      const surface = document.querySelector<HTMLElement>('.cds-popover')!;
      await waitFor(() => expect(surface.style.left).not.toBe(''));
      await frames(6);
      const before = placeOf(surface);
      // Started with a change (a state, a class), as the kit's motion is.
      animations = [running];
      await act(async () => {
        document.body.dataset.moving = 'yes';
      });
      for (const dx of [20, 45, 80]) {
        boxes.Anchor = { left: 100 + dx, top: 120 };
        await frames(1);
        expect(placeOf(surface).left).toBe(before.left + dx);
      }
      // Finished and still: the loop stops.
      animations = [];
      await frames(4);
      const raf = vi.spyOn(window, 'requestAnimationFrame');
      await act(() => new Promise((done) => setTimeout(done, 60)));
      expect(raf).not.toHaveBeenCalled();
      delete document.body.dataset.moving;
    } finally {
      delete (HTMLElement.prototype as { getAnimations?: unknown })
        .getAnimations;
    }
  });

  it('runs no frame loop for a scroll-driven animation, which never ends', async () => {
    class DocumentTimeline {}
    const scrollDriven = {
      playState: 'running',
      pending: false,
      timeline: {},
      effect: {
        getTiming: () => ({ iterations: 1 }),
        getKeyframes: () => [{ offset: 0, translate: '0px' }],
      },
    } as unknown as Animation;
    const g = globalThis as { DocumentTimeline?: unknown };
    const had = g.DocumentTimeline;
    g.DocumentTimeline = DocumentTimeline;
    (HTMLElement.prototype as { getAnimations?: unknown }).getAnimations =
      function (this: HTMLElement) {
        return this.textContent === 'Anchor' ? [scrollDriven] : [];
      };
    try {
      render(<Mark x={0} />);
      await screen.findByRole('dialog');
      await act(async () => {
        document.body.dataset.moving = 'yes';
      });
      await frames(4);
      const raf = vi.spyOn(window, 'requestAnimationFrame');
      await act(() => new Promise((done) => setTimeout(done, 60)));
      expect(raf).not.toHaveBeenCalled();
      delete document.body.dataset.moving;
    } finally {
      g.DocumentTimeline = had;
      delete (HTMLElement.prototype as { getAnimations?: unknown })
        .getAnimations;
    }
  });

  it('is not placed from an anchor with no box (hidden or gone)', async () => {
    render(<Mark x={0} />);
    await screen.findByRole('dialog');
    const surface = document.querySelector<HTMLElement>('.cds-popover')!;
    await waitFor(() => expect(surface.style.left).not.toBe(''));
    await frames(6);
    const before = placeOf(surface);
    const anchor = screen.getByText('Anchor');
    // `display: none`: no client rects, a zero box.
    const rects = vi
      .spyOn(anchor, 'getClientRects')
      .mockReturnValue([] as unknown as DOMRectList);
    boxes.Anchor = { left: 0, top: 0 };
    await act(async () => {
      anchor.style.display = 'none';
    });
    await frames(3);
    expect(placeOf(surface)).toEqual(before);
    // Shown again, somewhere else: placed there.
    rects.mockRestore();
    boxes.Anchor = { left: 160, top: 120 };
    await act(async () => {
      anchor.style.display = '';
    });
    expect(placeOf(surface).left).toBe(before.left + 60);
  });

  describe('the motion signal (a script animation started with nothing else changing)', () => {
    /** Open, placed and still: no frame loop running. */
    const settled = async () => {
      render(<Mark x={0} />);
      await screen.findByRole('dialog');
      const surface = document.querySelector<HTMLElement>('.cds-popover')!;
      await waitFor(() => expect(surface.style.left).not.toBe(''));
      await frames(6);
      return { surface, before: placeOf(surface) };
    };

    it('reads its anchor once a frame from the signal until the motion settles', async () => {
      const { surface, before } = await settled();
      let end = () => {};
      const motion = new Promise<void>((done) => (end = done));
      // No DOM change, no CSS motion, no `getAnimations`: only the signal.
      act(() => signalMotion(document.querySelector('.row'), motion));
      for (const dx of [5, 25, 60, 90]) {
        boxes.Anchor = { left: 100 + dx, top: 120 };
        await frames(1);
        expect(placeOf(surface).left).toBe(before.left + dx);
      }
      // A still stretch while it runs (an ease's slow start) keeps reading.
      await frames(4);
      boxes.Anchor = { left: 220, top: 120 };
      await frames(1);
      expect(placeOf(surface).left).toBe(before.left + 120);
      await act(async () => end());
      await frames(4);
      const raf = vi.spyOn(window, 'requestAnimationFrame');
      await act(() => new Promise((done) => setTimeout(done, 60)));
      expect(raf).not.toHaveBeenCalled();
    });

    it('wakes for a layout transaction before its anchor (a resize pushes what follows)', async () => {
      const { surface, before } = await settled();
      const tx = beginLayout(document.querySelector<HTMLElement>('.before')!, {
        ms: 200,
      });
      // Its attribute lands before anything has moved; the move comes later.
      await act(async () => {});
      await frames(4);
      for (const dx of [10, 40]) {
        boxes.Anchor = { left: 100 + dx, top: 120 };
        await frames(1);
        expect(placeOf(surface).left).toBe(before.left + dx);
      }
      await act(async () => tx.end());
    });

    it('ignores motion that can’t move its anchor (after it in the document)', async () => {
      await settled();
      const raf = vi.spyOn(window, 'requestAnimationFrame');
      act(() =>
        signalMotion(document.querySelector('.after'), new Promise(() => {}))
      );
      await act(() => new Promise((done) => setTimeout(done, 60)));
      expect(raf).not.toHaveBeenCalled();
    });

    it('listens to nothing while closed', async () => {
      const add = vi.spyOn(document, 'addEventListener');
      render(<Mark x={0} open={false} />);
      await frames(2);
      expect(add.mock.calls.map(([type]) => type)).not.toContain(
        'cds-motion-signal'
      );
    });
  });

  it('places a move during its own motion (`settling`) once that ends', async () => {
    let end = () => {};
    let busy: Promise<void> | null = null;
    const reflow = vi.fn();
    function Harness() {
      const ref = useRef<HTMLDivElement>(null);
      const surface = useSnapSurface(ref);
      useFloatingPresence(surface, {
        open: true,
        enter: () => {},
        onExited: () => {},
        follow: {
          reflow,
          anchor: () => document.querySelector('.row button'),
          own: () => ref.current,
          settling: () => busy,
        },
      });
      return (
        <>
          <div className="row">
            <button>Anchor</button>
          </div>
          <div ref={ref} />
        </>
      );
    }
    render(<Harness />);
    await frames(4);
    reflow.mockClear();
    busy = new Promise<void>((done) => (end = done));
    boxes.Anchor = { left: 160, top: 120 };
    await act(async () => {
      document.body.dataset.changed = 'yes';
    });
    await frames(2);
    expect(reflow).not.toHaveBeenCalled();
    busy = null;
    await act(async () => end());
    expect(reflow).toHaveBeenCalledTimes(1);
    // Its anchor moved, not the page.
    expect(reflow).toHaveBeenCalledWith('anchor');
    delete document.body.dataset.changed;
  });

  it('doesn’t wait on its own animations that have finished or are paused', async () => {
    const reflow = vi.fn();
    const done = (playState: string) =>
      ({
        playState,
        pending: false,
        finished: new Promise(() => {}),
      }) as unknown as Animation;
    function Harness() {
      const ref = useRef<HTMLDivElement>(null);
      const surface = useSnapSurface(ref);
      useFloatingPresence(surface, {
        open: true,
        enter: () => {},
        onExited: () => {},
        follow: {
          reflow,
          anchor: () => document.querySelector('.row button'),
          own: () => ref.current,
          settling: () => [done('finished'), done('paused')],
        },
      });
      return (
        <>
          <div className="row">
            <button>Anchor</button>
          </div>
          <div ref={ref} />
        </>
      );
    }
    render(<Harness />);
    await frames(4);
    reflow.mockClear();
    boxes.Anchor = { left: 160, top: 120 };
    await act(async () => {
      document.body.dataset.changed = 'yes';
    });
    expect(reflow).toHaveBeenCalledTimes(1);
    delete document.body.dataset.changed;
  });
});
