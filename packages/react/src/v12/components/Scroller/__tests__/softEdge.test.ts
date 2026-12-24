/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it, vi } from 'vitest';
import { lengthPx, scrolledPast } from '../components/softEdge';

const box = (o: Partial<Parameters<typeof scrolledPast>[0]>) => ({
  scrollTop: 0,
  scrollLeft: 0,
  scrollHeight: 400,
  scrollWidth: 200,
  clientHeight: 200,
  clientWidth: 200,
  ...o,
});
const y = { x: false, y: true };

describe('scrolledPast (the scroll soft edge)', () => {
  it('at the top: no top edge, a bottom edge while more remains', () => {
    expect(scrolledPast(box({}), y, 16)).toEqual({
      top: 0,
      right: 0,
      bottom: 16,
      left: 0,
    });
  });

  it('grows over the first 16px scrolled and closes over the last', () => {
    expect(scrolledPast(box({ scrollTop: 6 }), y, 16).top).toBe(6);
    expect(scrolledPast(box({ scrollTop: 100 }), y, 16)).toMatchObject({
      top: 16,
      bottom: 16,
    });
    expect(scrolledPast(box({ scrollTop: 190 }), y, 16).bottom).toBe(10);
    expect(scrolledPast(box({ scrollTop: 200 }), y, 16)).toMatchObject({
      top: 16,
      bottom: 0,
    });
  });

  it('runs the block sides on by an edge inset, the inline sides not', () => {
    const both = { x: true, y: true };
    const wide = box({ scrollWidth: 500, scrollLeft: 100 });
    expect(scrolledPast(box({ scrollTop: 10 }), y, 16, false, 16).top).toBe(10);
    expect(scrolledPast(box({ scrollTop: 24 }), y, 16, false, 16).top).toBe(24);
    expect(
      scrolledPast(box({ scrollTop: 100 }), y, 16, false, 16)
    ).toMatchObject({ top: 32, bottom: 32 });
    expect(scrolledPast(wide, both, 16, false, 16)).toMatchObject({
      left: 16,
      right: 16,
    });
  });

  it('nothing when nothing overflows, or only by rounding', () => {
    expect(scrolledPast(box({ scrollHeight: 200 }), y, 16)).toEqual({
      top: 0,
      right: 0,
      bottom: 0,
      left: 0,
    });
    expect(scrolledPast(box({ scrollHeight: 200.5 }), y, 16).bottom).toBe(0);
  });

  it('only the axes that scroll', () => {
    const wide = box({ scrollWidth: 500, scrollLeft: 40 });
    expect(scrolledPast(wide, y, 16)).toMatchObject({ left: 0, right: 0 });
    expect(scrolledPast(wide, { x: true, y: false }, 16)).toEqual({
      top: 0,
      bottom: 0,
      left: 16,
      right: 16,
    });
  });

  it('RTL: scrollLeft runs negative from the right', () => {
    const atStart = box({ scrollWidth: 500, scrollLeft: 0 });
    expect(
      scrolledPast(atStart, { x: true, y: false }, 16, true)
    ).toMatchObject({ right: 0, left: 16 });
    const atEnd = box({ scrollWidth: 500, scrollLeft: -300 });
    expect(scrolledPast(atEnd, { x: true, y: false }, 16, true)).toMatchObject({
      right: 16,
      left: 0,
    });
  });

  it('reads a length token written in rem or em as px', () => {
    vi.stubGlobal('getComputedStyle', (e: { fs: string }) => ({
      fontSize: e.fs,
    }));
    try {
      const el = {
        fs: '20px',
        ownerDocument: { documentElement: { fs: '16px' } },
      } as unknown as Element;
      expect(lengthPx('1rem', el)).toBe(16);
      expect(lengthPx(' 0.5em', el)).toBe(10);
      expect(lengthPx('1.5REM', el)).toBe(24);
      expect(lengthPx('24px', el)).toBe(24);
      expect(lengthPx('24', el)).toBe(24);
      expect(lengthPx('', el)).toBe(0);
      // Units it can't resolve are unset, never misread as px.
      for (const v of ['12pt', '50%', '2vw', 'calc(1rem + 2px)', 'var(--x)']) {
        expect(lengthPx(v, el)).toBe(0);
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
