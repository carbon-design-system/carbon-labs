/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The hover seam on a chart that records its listeners: what it hears, and
// that it takes every listener down again.

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useMarkHover } from '../components/shared/useMarkHover';

/** A chart that records its listeners. */
function fakeChart() {
  const handlers = new Map<string, (p?: unknown) => void>();
  return {
    handlers,
    chart: {
      isDisposed: () => false,
      on: (type: string, fn: (p?: unknown) => void) => handlers.set(type, fn),
      off: (type: string) => handlers.delete(type),
    },
  };
}

describe('the hover seam', () => {
  it('hears the pointer, a tap and the leaving, and takes them all down', () => {
    const { chart, handlers } = fakeChart();
    const heard = vi.fn();
    const view = renderHook(() =>
      useMarkHover({
        chart: chart as never,
        series: 'hover',
        band: { current: null },
        columnAt: (i) => ({ start: i / 10, end: (i + 1) / 10 }),
        level: 'none',
        shown: null,
        onColumn: heard,
      })
    );
    expect([...handlers.keys()].sort()).toEqual([
      'click',
      'globalout',
      'mouseover',
    ]);
    handlers.get('mouseover')!({ seriesId: 'hover', dataIndex: 2 });
    handlers.get('click')!({ seriesId: 'hover', dataIndex: 3 });
    handlers.get('mouseover')!({ seriesId: 'bars', dataIndex: 1 });
    handlers.get('globalout')!();
    expect(heard.mock.calls).toEqual([
      [2, 'pointer'],
      [3, 'pointer'],
      [null, 'pointer'],
    ]);
    view.unmount();
    expect(handlers.size).toBe(0);
  });
});
