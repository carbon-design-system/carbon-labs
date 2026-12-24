/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// An inline bar in a column that spaces its items with `gap` adds that gap to
// the layout whatever its margins are. Its room counts it, so the content
// below moves by the whole of what the bar adds on the bar's clock, never by
// the gap in one frame on mount and unmount.

import { afterEach, describe, expect, it } from 'vitest';
import { canTakeUp, columnGapRoom } from '../components/ContextualBar';

function column(style: Partial<CSSStyleDeclaration>, before = 1, after = 1) {
  const root = document.createElement('div');
  Object.assign(root.style, style);
  const dock = document.createElement('div');
  for (let i = 0; i < before; i++) {
    root.append(document.createElement('div'));
  }
  root.append(dock);
  for (let i = 0; i < after; i++) {
    root.append(document.createElement('div'));
  }
  document.body.append(root);
  return { root, dock };
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('the gap an inline bar adds in a column', () => {
  it('is the column’s gap in a flex column', () => {
    const { dock } = column({
      display: 'flex',
      flexDirection: 'column',
      rowGap: '24px',
    });
    expect(columnGapRoom(dock)).toBe(24);
  });

  it('is nothing in a grid, whose tracks cannot be smaller than nothing', () => {
    const { dock } = column({ display: 'grid', rowGap: '16px' });
    expect(columnGapRoom(dock)).toBe(0);
  });

  it('is one gap with a neighbor on one side only', () => {
    expect(
      columnGapRoom(
        column(
          { display: 'flex', flexDirection: 'column', rowGap: '16px' },
          0,
          2
        ).dock
      )
    ).toBe(16);
    expect(
      columnGapRoom(
        column(
          { display: 'flex', flexDirection: 'column', rowGap: '16px' },
          2,
          0
        ).dock
      )
    ).toBe(16);
  });

  it('is nothing in a row, a block container, or with no gap', () => {
    expect(
      columnGapRoom(column({ display: 'flex', rowGap: '24px' }).dock)
    ).toBe(0);
    expect(columnGapRoom(column({ rowGap: '24px' }).dock)).toBe(0);
    expect(
      columnGapRoom(column({ display: 'flex', flexDirection: 'column' }).dock)
    ).toBe(0);
  });

  it('is nothing when the bar is alone in its container', () => {
    const { dock } = column(
      { display: 'flex', flexDirection: 'column', rowGap: '16px' },
      0,
      0
    );
    expect(columnGapRoom(dock)).toBe(0);
  });

  it('does not count a neighbor that is out of the flow or not shown', () => {
    const { root, dock } = column(
      { display: 'flex', flexDirection: 'column', rowGap: '16px' },
      0,
      0
    );
    const out = document.createElement('div');
    out.style.position = 'absolute';
    const hidden = document.createElement('div');
    hidden.style.display = 'none';
    root.append(out, hidden);
    expect(columnGapRoom(dock)).toBe(0);
    const shown = document.createElement('div');
    root.append(shown);
    expect(columnGapRoom(dock)).toBe(16);
  });

  it('is nothing with no bar, or a bar not in a container', () => {
    expect(columnGapRoom(null)).toBe(0);
    expect(columnGapRoom(document.createElement('div'))).toBe(0);
  });
});

describe('the scroll taking up the room', () => {
  // A scroller with 125px left to move, and a bar whose box is 120px.
  function scroller(rowGap: string) {
    const scroll = document.createElement('div');
    scroll.style.overflowY = 'auto';
    Object.defineProperty(scroll, 'scrollHeight', { value: 725 });
    Object.defineProperty(scroll, 'clientHeight', { value: 600 });
    Object.defineProperty(scroll, 'scrollTop', { value: 0 });
    const root = document.createElement('div');
    root.style.display = 'flex';
    root.style.flexDirection = 'column';
    root.style.rowGap = rowGap;
    root.style.overflowY = 'visible';
    const dock = document.createElement('div');
    Object.defineProperty(dock, 'offsetHeight', { value: 120 });
    root.append(dock, document.createElement('div'));
    scroll.append(root);
    document.body.append(scroll);
    return dock;
  }

  it('counts the gap in the room it must move by', () => {
    expect(canTakeUp(scroller('0px'))).toBe(true);
    expect(canTakeUp(scroller('16px'))).toBe(false);
  });
});
