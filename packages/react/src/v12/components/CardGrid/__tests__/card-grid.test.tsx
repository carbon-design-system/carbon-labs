/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

import React, { createRef } from 'react';
import { renderToString } from 'react-dom/server';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CardGrid } from '../index';

// jsdom has no layout: the grid is as wide as the test says, and the
// observer reports when the test says.
let width = 0;
let observers: Array<() => void> = [];
let frames = new Map<number, FrameRequestCallback>();
let lastFrame = 0;

/** Runs what waits for the next frame. */
function nextFrame() {
  act(() => {
    const due = [...frames.values()];
    frames.clear();
    for (const run of due) {
      run(0);
    }
  });
}

beforeEach(() => {
  width = 0;
  observers = [];
  frames = new Map();
  vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) => {
    frames.set(++lastFrame, run);
    return lastFrame;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => frames.delete(id));
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => width,
  });
  globalThis.ResizeObserver = class {
    private callback: () => void;
    constructor(callback: () => void) {
      this.callback = callback;
      observers.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {
      observers = observers.filter((o) => o !== this.callback);
    }
  } as unknown as typeof ResizeObserver;
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** The grid is `px` wide from now on; the observer says so, and a frame passes. */
function resize(px: number) {
  width = px;
  act(() => {
    for (const notify of observers) {
      notify();
    }
  });
  nextFrame();
}

const cards = (count: number) =>
  Array.from({ length: count }, (_, i) => (
    <div key={i} data-testid="card">
      Card {i}
    </div>
  ));

const grid = () => screen.getByTestId('grid');
const columns = () => grid().getAttribute('data-columns');

const GAP = { columnGap: '16px' };

/** A grid in the default gap, 20rem columns (320px at 16px). */
function renderGrid(
  count: number,
  props: Partial<React.ComponentProps<typeof CardGrid>> = {}
) {
  return render(
    <CardGrid data-testid="grid" style={GAP} {...props}>
      {cards(count)}
    </CardGrid>
  );
}

describe('CardGrid: the columns', () => {
  it('has the most columns of at least `minColumn` that fit its own width, before the first paint', () => {
    width = 1100;
    renderGrid(6);
    // 3 x 320 and two gaps of 16 are 992; four would be 1328.
    expect(columns()).toBe('3');
    expect(grid().style.getPropertyValue('--cds-card-grid-columns')).toBe('3');
  });

  it('takes `maxColumns` at most', () => {
    width = 2000;
    renderGrid(12, { maxColumns: 3 });
    expect(columns()).toBe('3');
  });

  it('takes `minColumn` as px or as a length in rem or px', () => {
    width = 1000;
    renderGrid(12, { minColumn: 480 });
    expect(columns()).toBe('2');
    cleanup();
    renderGrid(12, { minColumn: '10rem' });
    // 160px columns: 5 fit, the cap is 4.
    expect(columns()).toBe('4');
    cleanup();
    renderGrid(12, { minColumn: '480px' });
    expect(columns()).toBe('2');
    expect(grid().style.getPropertyValue('--cds-card-grid-min')).toBe('480px');
  });

  it('counts the cards in the grid: a count that would leave one alone takes fewer columns', () => {
    width = 1100;
    renderGrid(4);
    expect(columns()).toBe('2'); // 2 + 2, not 3 + 1
    expect(grid().hasAttribute('data-span-last')).toBe(false);
  });

  it('lets the last card span the row at two columns', () => {
    width = 700; // two fit
    renderGrid(5);
    expect(columns()).toBe('2');
    expect(grid().hasAttribute('data-span-last')).toBe(true);
  });

  it('does not count a card that is not shown', () => {
    width = 1100;
    render(
      <CardGrid data-testid="grid" style={GAP}>
        {cards(3)}
        <div hidden>Not shown</div>
      </CardGrid>
    );
    expect(columns()).toBe('3');
  });

  it('counts a card for the columns it spans', () => {
    width = 1100;
    render(
      <CardGrid data-testid="grid" style={GAP}>
        <div data-span="2">Wide</div>
        <div>One</div>
        <div>Two</div>
        <div>Three</div>
      </CardGrid>
    );
    // Five places in three columns, 3 + 2.
    expect(columns()).toBe('3');
  });

  it.each([
    [1, 3, 5],
    [2, 2, 5],
  ])('takes four columns for spans of %i, %i and %i', (a, b, c) => {
    width = 1400; // four fit
    render(
      <CardGrid data-testid="grid" style={GAP}>
        <div data-span={a}>One</div>
        <div data-span={b}>Two</div>
        <div data-span={c}>Three</div>
      </CardGrid>
    );
    // A span past four takes the row, so no card is left alone.
    expect(columns()).toBe('4');
  });

  it('counts a card that spans more than the grid for the grid’s columns', () => {
    width = 700; // two fit
    const wide = (rest: number) => (
      <CardGrid data-testid="grid" style={GAP}>
        <div data-span="3">Wide</div>
        {cards(rest)}
      </CardGrid>
    );
    // The row, then 1 + 1: no card is left over.
    const { rerender } = render(wide(2));
    expect(columns()).toBe('2');
    expect(grid().hasAttribute('data-span-last')).toBe(false);
    // The row, 1 + 1, then one, which takes the row.
    rerender(wide(3));
    expect(columns()).toBe('2');
    expect(grid().hasAttribute('data-span-last')).toBe(true);
  });

  it('is the CSS’s columns until there is a width to measure', () => {
    renderGrid(6);
    expect(grid().hasAttribute('data-columns')).toBe(false);
    expect(grid().style.getPropertyValue('--cds-card-grid-columns')).toBe('');
    // A length it cannot read as px is the same.
    cleanup();
    width = 1100;
    renderGrid(6, { minColumn: '30vw' });
    expect(grid().hasAttribute('data-columns')).toBe(false);
    expect(grid().style.getPropertyValue('--cds-card-grid-min')).toBe('30vw');
  });

  it('goes back to the CSS’s columns for a length it cannot read', () => {
    width = 1100;
    const { rerender } = renderGrid(6);
    expect(columns()).toBe('3');
    rerender(
      <CardGrid data-testid="grid" style={GAP} minColumn="30vw">
        {cards(6)}
      </CardGrid>
    );
    expect(grid().hasAttribute('data-columns')).toBe(false);
    expect(grid().style.getPropertyValue('--cds-card-grid-columns')).toBe('');
  });

  it('writes a bare number in a string as px, which the CSS can read', () => {
    const html = renderToString(
      <CardGrid style={GAP} minColumn="320">
        {cards(2)}
      </CardGrid>
    );
    expect(html).toContain('--cds-card-grid-min:320px');
  });

  it('renders with no columns on a server', () => {
    const html = renderToString(<CardGrid style={GAP}>{cards(4)}</CardGrid>);
    expect(html).toContain('class="cds-card-grid"');
    expect(html).not.toContain('data-columns');
    expect(html).toContain('--cds-card-grid-min:20rem');
  });
});

describe('CardGrid: as its width changes', () => {
  it('follows its own width, not the window’s', () => {
    width = 1100;
    renderGrid(12);
    expect(columns()).toBe('3');
    resize(700);
    expect(columns()).toBe('2');
    resize(1400);
    expect(columns()).toBe('4');
  });

  it('changes once for a change of width in steps, never a column count it did not settle on', () => {
    width = 1400;
    renderGrid(12);
    const seen: string[] = [columns()!];
    const changes = vi.fn();
    for (const px of [
      1400, 1390, 1330, 1328, 1327, 1100, 1010, 992, 991, 700, 664, 663, 500,
      330, 320, 319, 300,
    ]) {
      resize(px);
      const now = columns()!;
      if (now !== seen[seen.length - 1]) {
        changes(now);
        seen.push(now);
      }
    }
    // 4 to 3 at 1328, 3 to 2 at 992, 2 to 1 at 664: each once, in order.
    expect(seen).toEqual(['4', '3', '2', '1']);
    expect(changes).toHaveBeenCalledTimes(3);
  });

  it('goes from the layout it had to the one it settles at, with no count between', () => {
    width = 1400;
    renderGrid(12);
    // A panel pushes the page: the held layout is the narrow one from its
    // first frame, so the observer reports one width.
    resize(600);
    expect(columns()).toBe('1');
  });

  it('renders nothing for a width that stays within one count', () => {
    width = 1100;
    let renders = 0;
    function Card() {
      renders++;
      return <div>Card</div>;
    }
    const element = (
      <CardGrid data-testid="grid" style={GAP}>
        <Card />
        <Card />
        <Card />
      </CardGrid>
    );
    render(element);
    const after = renders;
    for (const px of [1090, 1060, 1010, 1000, 995]) {
      resize(px);
    }
    expect(renders).toBe(after);
    expect(columns()).toBe('3');
  });

  it('sets a new count in the next frame, not in the observer’s callback', () => {
    width = 1100;
    renderGrid(6);
    width = 700;
    act(() => {
      for (const notify of observers) {
        notify();
      }
    });
    expect(columns()).toBe('3');
    nextFrame();
    expect(columns()).toBe('2');
  });

  it('measures again when the cards change', () => {
    width = 1100;
    const { rerender } = renderGrid(6);
    expect(columns()).toBe('3');
    rerender(
      <CardGrid data-testid="grid" style={GAP}>
        {cards(4)}
      </CardGrid>
    );
    expect(columns()).toBe('2');
  });

  it('measures again when a card’s span or visibility changes', async () => {
    width = 1100;
    render(
      <CardGrid data-testid="grid" style={GAP}>
        {cards(4)}
      </CardGrid>
    );
    expect(columns()).toBe('2');
    const last = screen.getAllByTestId('card')[3];
    last.setAttribute('hidden', '');
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(columns()).toBe('3');
  });

  it('stops watching when it unmounts', () => {
    width = 1100;
    const { unmount } = renderGrid(6);
    expect(observers.length).toBeGreaterThan(0);
    unmount();
    expect(observers.length).toBe(0);
  });
});

/** Lets the grid's MutationObserver report. */
const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

/** An element with no box of its own, as a theme zone and a skeleton are. */
const Contents = ({ children }: { children: React.ReactNode }) => (
  <div style={{ display: 'contents' }}>{children}</div>
);

const marked = () =>
  Array.from(grid().querySelectorAll('[data-card-grid-last]'));

describe('CardGrid: children with no box of their own', () => {
  it('counts the span of the card inside them', () => {
    width = 700; // two fit
    render(
      <CardGrid data-testid="grid" style={GAP}>
        <Contents>
          <Contents>
            <div data-span="2">Wide</div>
          </Contents>
        </Contents>
        <div>One</div>
        <div>Two</div>
        <div>Three</div>
      </CardGrid>
    );
    // Five places in two columns: one card is left, and takes the row.
    expect(grid().hasAttribute('data-span-last')).toBe(true);
  });

  it('counts what is inside one as the cards, and marks it when it is last', () => {
    width = 700;
    render(
      <CardGrid data-testid="grid" style={GAP}>
        {cards(2)}
        <Contents>
          <div>Three</div>
        </Contents>
      </CardGrid>
    );
    expect(grid().hasAttribute('data-span-last')).toBe(true);
    // The card, which can take the row, not the element round it.
    expect(marked()).toEqual([screen.getByText('Three')]);
  });

  it('measures again when the card inside one is hidden or replaced', async () => {
    width = 1100;
    render(
      <CardGrid data-testid="grid" style={GAP}>
        {cards(2)}
        <Contents>
          <div>Three</div>
        </Contents>
      </CardGrid>
    );
    expect(columns()).toBe('3');
    const wrapper = grid().lastElementChild!;
    // No attribute moves and the grid's own children stay: only the wrapper's.
    wrapper.replaceChildren();
    await settle();
    expect(columns()).toBe('2');
    wrapper.appendChild(document.createElement('div'));
    await settle();
    expect(columns()).toBe('3');
  });
});

describe('CardGrid: the card that takes the row', () => {
  it('is the last one shown, when a hidden one follows it', () => {
    width = 700;
    render(
      <CardGrid data-testid="grid" style={GAP}>
        {cards(3)}
        <div hidden>Not shown</div>
      </CardGrid>
    );
    expect(marked()).toEqual([screen.getAllByTestId('card')[2]]);
  });

  it('moves with the cards, without the grid rendering again', async () => {
    width = 700;
    renderGrid(5);
    const all = () => screen.getAllByTestId('card');
    expect(marked()).toEqual([all()[4]]);
    // A card added by a child's own render, and then another: the grid hears
    // of them from its observer only.
    const added = document.createElement('div');
    grid().appendChild(added);
    await settle();
    expect(marked()).toEqual([]);
    grid().appendChild(document.createElement('div'));
    await settle();
    expect(marked()).toEqual([grid().lastElementChild]);
  });
});

describe('CardGrid: its markup', () => {
  it('is a div with the cards as its children, and passes its props and ref', () => {
    const ref = createRef<HTMLDivElement>();
    render(
      <CardGrid
        ref={ref}
        data-testid="grid"
        id="cards"
        className="mine"
        style={{ color: 'red' }}>
        {cards(2)}
      </CardGrid>
    );
    expect(ref.current).toBe(grid());
    expect(grid().tagName).toBe('DIV');
    expect(grid().id).toBe('cards');
    expect(grid().classList.contains('cds-card-grid')).toBe(true);
    expect(grid().classList.contains('mine')).toBe(true);
    expect(grid().style.color).toBe('red');
    expect(screen.getAllByTestId('card')).toHaveLength(2);
  });

  it('takes the default gap, and another spacing step as a class', () => {
    renderGrid(2);
    expect(grid().className).toBe('cds-card-grid');
    cleanup();
    renderGrid(2, { gap: '03' });
    expect(grid().classList.contains('cds-card-grid--gap-03')).toBe(true);
  });

  it('calls a callback ref', () => {
    const ref = vi.fn();
    renderGrid(2, { ref });
    expect(ref).toHaveBeenCalledWith(grid());
  });
});
