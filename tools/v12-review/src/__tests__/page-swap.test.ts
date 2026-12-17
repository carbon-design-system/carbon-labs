/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { act, createElement, useContext } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** Each change the swap plays: stand-ins for the page change's animations (jsdom has none). */
interface Played {
  leaving: HTMLElement;
  arriving: HTMLElement;
  options: Record<string, unknown>;
  settle: () => void;
  out: { cancel: ReturnType<typeof vi.fn> };
  in: { cancel: ReturnType<typeof vi.fn> };
}
const played: Played[] = [];

vi.mock('@carbon-labs/v12-motion', () => ({
  usePrefersReducedMotion: () => false,
  playPageChange: (
    leaving: HTMLElement,
    arriving: HTMLElement,
    options: Record<string, unknown>
  ) => {
    let settle = () => {};
    const done = new Promise<void>((resolve) => {
      settle = resolve;
    });
    const out = { cancel: vi.fn() };
    const inn = { cancel: vi.fn() };
    played.push({ leaving, arriving, options, settle, out, in: inn });
    return {
      ms: 100,
      way: 'bottom-to-top',
      outAnimation: out,
      inAnimation: inn,
      frameAnimation: null,
      done,
    };
  },
}));

const { PageSwap, PageLeavingContext } = await import('../PageSwap');

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const ORDER = ['home', 'button', 'link'];

let host: HTMLDivElement;
let root: Root;
let errors: ReturnType<typeof vi.spyOn>;
let scrollTo: ReturnType<typeof vi.fn>;

/** The window's scroll, as a reader scrolled it (jsdom keeps it at 0). */
function scrolledTo(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
}

/** A page's content: its text the id's, and whether the page round it is going out. */
function Probe({ id }: { id: string }) {
  const leaving = useContext(PageLeavingContext);
  return createElement(
    'span',
    { 'data-leaving': String(leaving) },
    `page ${id}`
  );
}

/** Shows the page of `id`, its text the id's. */
function show(id: string) {
  act(() => {
    root.render(
      createElement(PageSwap, {
        id,
        order: ORDER,
        children: createElement(Probe, { id }),
      })
    );
  });
}

/** The change `index` is done. */
async function finish(index: number) {
  await act(async () => {
    played[index].settle();
    await Promise.resolve();
  });
}

/** The swap's pages, as drawn. */
function pages() {
  return [...host.querySelectorAll<HTMLElement>('.v12r-swap__page')];
}

function texts() {
  return pages().map((p) => p.textContent);
}

/** Sets the app's motion level, as the workbench does on `<html>`. */
function level(value: string | null) {
  if (value) {
    document.documentElement.setAttribute('data-motion-level', value);
  } else {
    document.documentElement.removeAttribute('data-motion-level');
  }
}

beforeEach(() => {
  played.length = 0;
  level('full');
  scrolledTo(0);
  scrollTo = vi.fn((options: ScrollToOptions) => scrolledTo(options.top ?? 0));
  window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  level(null);
  errors.mockRestore();
});

describe('PageSwap', () => {
  it('keeps the page going out, inert and hidden, over the new one, then removes it', async () => {
    show('home');
    expect(played).toHaveLength(0);
    scrolledTo(600);
    show('button');
    // During the run: home, inert and hidden, fixed where it was, and the new page.
    expect(texts()).toEqual(['page home', 'page button']);
    const [home, button] = pages();
    expect(home.inert).toBe(true);
    expect(home.getAttribute('aria-hidden')).toBe('true');
    expect(home.style.position).toBe('fixed');
    expect(button.inert).toBe(false);
    expect(button.hasAttribute('aria-hidden')).toBe(false);
    expect(played).toHaveLength(1);
    expect(played[0].leaving).toBe(home);
    expect(played[0].arriving).toBe(button);
    // The window is at the top for the new page; the page going out stays
    // where it was read.
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    expect(window.scrollY).toBe(0);
    await finish(0);
    expect(texts()).toEqual(['page button']);
    expect(pages()[0]).toBe(button);
    expect(errors).not.toHaveBeenCalled();
  });

  it('goes forward and deeper into a page, back and deeper out of it, and along the inline axis between siblings', async () => {
    show('home');
    show('button');
    expect(played[0].options).toMatchObject({
      direction: 'forward',
      travel: 'block',
      dim: true,
      blur: true,
      frame: null,
      level: 'full',
    });
    await finish(0);
    show('link');
    expect(played[1].options).toMatchObject({
      direction: 'forward',
      travel: 'inline',
      dim: false,
      blur: false,
    });
    await finish(1);
    show('button');
    expect(played[2].options).toMatchObject({
      direction: 'back',
      travel: 'inline',
    });
    await finish(2);
    show('home');
    expect(played[3].options).toMatchObject({
      direction: 'back',
      travel: 'block',
      dim: true,
    });
    await finish(3);
  });

  it('tells what the page holds that it is going out', async () => {
    show('home');
    show('button');
    const flags = () =>
      pages().map((p) => p.querySelector('span')?.dataset.leaving);
    expect(flags()).toEqual(['true', 'false']);
    await finish(0);
    expect(flags()).toEqual(['false']);
    expect(errors).not.toHaveBeenCalled();
  });

  it('keeps the page going out when the change goes back to it, as the same element', async () => {
    show('home');
    scrolledTo(600);
    show('button');
    const home = pages()[0];
    // Back during the run: it stops and the page stays, one page, live, the
    // window where the page was read.
    show('home');
    expect(window.scrollY).toBe(600);
    expect(pages()).toHaveLength(1);
    expect(pages()[0]).toBe(home);
    expect(home.textContent).toBe('page home');
    expect(home.inert).toBe(false);
    expect(home.hasAttribute('aria-hidden')).toBe(false);
    expect(home.style.position).toBe('');
    expect(played[0].out.cancel).toHaveBeenCalled();
    expect(played[0].in.cancel).toHaveBeenCalled();
    // The stopped run's end changes nothing.
    await finish(0);
    expect(texts()).toEqual(['page home']);
    // The next change plays as any other: no copy of it left behind.
    show('link');
    expect(texts()).toEqual(['page home', 'page link']);
    await finish(1);
    expect(texts()).toEqual(['page link']);
    expect(errors).not.toHaveBeenCalled();
  });

  it('goes on from the page shown when the change comes during a run', async () => {
    show('home');
    show('button');
    // A third page while home is still going out: home is dropped, the page
    // shown leaves, and never two pages of one id.
    show('link');
    expect(played[0].out.cancel).toHaveBeenCalled();
    expect(played).toHaveLength(2);
    expect(texts()).toEqual(['page button', 'page link']);
    expect(pages()[0].inert).toBe(true);
    expect(pages()[1].inert).toBe(false);
    expect(played[1].leaving).toBe(pages()[0]);
    // The first run's end is stale: it leaves the second alone.
    await finish(0);
    expect(texts()).toEqual(['page button', 'page link']);
    await finish(1);
    expect(texts()).toEqual(['page link']);
    expect(pages()[0].inert).toBe(false);
    expect(errors).not.toHaveBeenCalled();
  });

  it('stops a run on unmount without a stuck page or an error', async () => {
    show('home');
    show('button');
    act(() => root.render(null));
    expect(played[0].out.cancel).toHaveBeenCalled();
    await finish(0);
    expect(errors).not.toHaveBeenCalled();
    root = createRoot(host);
  });

  it('fades at the reduced level', async () => {
    level('reduced');
    show('home');
    show('button');
    expect(played[0].options).toMatchObject({ level: 'reduced' });
    expect(texts()).toEqual(['page home', 'page button']);
    await finish(0);
    expect(texts()).toEqual(['page button']);
  });

  it('lands at once at the none level, at the top of the window', () => {
    level('none');
    show('home');
    scrolledTo(600);
    show('button');
    expect(played).toHaveLength(0);
    expect(texts()).toEqual(['page button']);
    expect(pages()[0].inert).toBe(false);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'instant' });
    expect(errors).not.toHaveBeenCalled();
  });

  it('keeps the scroll to the top from the page going out, once', () => {
    show('home');
    scrolledTo(600);
    const seen = vi.fn();
    window.addEventListener('scroll', seen);
    show('button');
    // The window's one scroll to the top is not seen by what listens on it...
    document.dispatchEvent(new Event('scroll', { bubbles: true }));
    expect(seen).not.toHaveBeenCalled();
    // ...and a reader's own scroll after it is.
    document.dispatchEvent(new Event('scroll', { bubbles: true }));
    expect(seen).toHaveBeenCalledTimes(1);
    window.removeEventListener('scroll', seen);
  });
});
