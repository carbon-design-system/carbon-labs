/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom
/** @jsxRuntime automatic */

import { useState } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { signalMotion } from '@carbon-labs/v12-motion';
import '../../../vitest.setup';
import { setReducedMotion } from '../../../vitest.dom';
import { Menu, MenuItem } from '../index';

setReducedMotion(true);

/* The menu stays on its trigger when the trigger moves while it's open,
 * with no scroll and no resize. jsdom has no layout: the trigger's box is
 * `at`. */

let at = { left: 100, top: 120 };

beforeEach(() => {
  at = { left: 100, top: 120 };
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    function (this: HTMLElement) {
      // The trigger; the root menu under it; its submenu row, inside it.
      const root =
        this.classList.contains('cds-menu') &&
        !!this.querySelector('[aria-haspopup]');
      const row =
        this.classList.contains('sel__item') &&
        this.getAttribute('aria-haspopup') !== null;
      return DOMRect.fromRect(
        this.textContent === 'Trigger'
          ? { x: at.left, y: at.top, width: 80, height: 32 }
          : root
            ? { x: at.left, y: at.top + 36, width: 160, height: 80 }
            : row
              ? { x: at.left, y: at.top + 76, width: 160, height: 32 }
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

function Moving({
  x,
  open = true,
  nested = false,
}: {
  x: number;
  open?: boolean;
  nested?: boolean;
}) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  return (
    <>
      <div className="row">
        <button ref={setAnchor} style={{ marginInlineStart: x }}>
          Trigger
        </button>
      </div>
      <Menu
        label="Actions"
        open={open && anchor !== null}
        anchor={anchor}
        onClose={() => {}}>
        <MenuItem label="Duplicate" />
        <MenuItem label="Archive" />
        {nested ? (
          <MenuItem label="Share">
            <MenuItem label="Email" />
            <MenuItem label="Link" />
          </MenuItem>
        ) : null}
      </Menu>
    </>
  );
}

/** Open, placed, and still. */
async function opened(x = 0) {
  const view = render(<Moving x={x} />);
  await screen.findByRole('menu');
  const surface = document.querySelector<HTMLElement>('.cds-menu')!;
  await waitFor(() => expect(surface.style.left).not.toBe(''));
  await frames(6);
  return { ...view, surface, before: placeOf(surface) };
}

describe('Menu follows its trigger', () => {
  it('moves with a trigger a re-render moves, before the next frame', async () => {
    const { surface, before, rerender } = await opened();
    at = { left: 300, top: 170 };
    rerender(<Moving x={200} />);
    await act(async () => {});
    expect(placeOf(surface)).toEqual({
      left: before.left + 200,
      top: before.top + 50,
    });
  });

  it('follows a layout transition (CSS), which changes nothing in the DOM', async () => {
    const { surface, before } = await opened();
    act(() => {
      document
        .querySelector('.row')!
        .dispatchEvent(new Event('transitionrun', { bubbles: true }));
    });
    for (const dx of [12, 40]) {
      at = { left: 100 + dx, top: 120 };
      await frames(1);
      expect(placeOf(surface).left).toBe(before.left + dx);
    }
  });

  it('follows a script animation started with nothing else changing, through the motion signal', async () => {
    const { surface, before } = await opened();
    let end = () => {};
    act(() =>
      signalMotion(
        document.querySelector('.row'),
        new Promise<void>((done) => (end = done))
      )
    );
    await frames(4);
    for (const dx of [8, 30, 64]) {
      at = { left: 100 + dx, top: 120 };
      await frames(1);
      expect(placeOf(surface).left).toBe(before.left + dx);
    }
    await act(async () => end());
    await frames(4);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    await act(() => new Promise((done) => setTimeout(done, 60)));
    expect(raf).not.toHaveBeenCalled();
  });

  it('runs no frame loop while open and still, and listens to nothing while closed', async () => {
    const add = vi.spyOn(document, 'addEventListener');
    const { rerender } = await opened();
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    await act(() => new Promise((done) => setTimeout(done, 120)));
    expect(raf).not.toHaveBeenCalled();
    rerender(<Moving x={0} open={false} />);
    await frames(4);
    const remove = vi.spyOn(document, 'removeEventListener');
    add.mockClear();
    at = { left: 300, top: 170 };
    rerender(<Moving x={200} open={false} />);
    await act(() => new Promise((done) => setTimeout(done, 60)));
    expect(add).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
  });

  it('keeps an open submenu open on its row when the trigger moves', async () => {
    const { rerender } = render(<Moving x={0} nested />);
    await screen.findByRole('menu');
    const share = screen.getByRole('menuitem', { name: 'Share' });
    await act(async () => {
      share.focus();
      share.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
      );
    });
    await waitFor(() => expect(screen.getAllByRole('menu')).toHaveLength(2));
    const sub = () => document.querySelectorAll<HTMLElement>('.cds-menu')[1];
    await waitFor(() => expect(sub().style.left).not.toBe(''));
    await frames(6);
    const before = placeOf(sub());
    at = { left: 160, top: 150 };
    rerender(<Moving x={60} nested />);
    await act(async () => {});
    await frames(2);
    expect(screen.getAllByRole('menu')).toHaveLength(2);
    expect(placeOf(sub())).toEqual({
      left: before.left + 60,
      top: before.top + 30,
    });
  });
});
