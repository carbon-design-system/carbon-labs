/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// The hover seam: the plot tells one handler which mark the pointer is on.

import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useMarkHover, type MarkHover } from '../components/mark-hover';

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

describe('useMarkHover', () => {
  it('names the ring and the kind of mark under the pointer', () => {
    const { chart, handlers } = fakeChart();
    const heard: (MarkHover | null)[] = [];
    renderHook(() =>
      useMarkHover(chart as never, ['Compute', 'Memory'], (h) => heard.push(h))
    );
    handlers.get('mouseover')!({ seriesId: 'rings', dataIndex: 1 });
    handlers.get('mouseover')!({ seriesId: 'limit', dataIndex: 0 });
    expect(heard).toEqual([
      { kind: 'ring', index: 1, key: 'Memory' },
      { kind: 'limit', index: 0, key: 'Compute' },
    ]);
  });

  it('hears null when the pointer leaves the marks, or the chart', () => {
    const { chart, handlers } = fakeChart();
    const onHover = vi.fn();
    renderHook(() => useMarkHover(chart as never, ['Compute'], onHover));
    handlers.get('mouseover')!({ seriesId: 'track', dataIndex: 0 });
    handlers.get('mouseout')!();
    handlers.get('globalout')!();
    expect(onHover.mock.calls).toEqual([[null], [null], [null]]);
  });

  it('names the mark a tap clicks, so a let-go tooltip shows again', () => {
    const { chart, handlers } = fakeChart();
    const heard: (MarkHover | null)[] = [];
    renderHook(() =>
      useMarkHover(chart as never, ['Compute'], (h) => heard.push(h))
    );
    handlers.get('click')!({ seriesId: 'rings', dataIndex: 0 });
    expect(heard).toEqual([{ kind: 'ring', index: 0, key: 'Compute' }]);
  });

  it('lets go of the chart when it unmounts', () => {
    const { chart, handlers } = fakeChart();
    const view = renderHook(() =>
      useMarkHover(chart as never, ['Compute'], () => {})
    );
    expect([...handlers.keys()].sort()).toEqual([
      'click',
      'globalout',
      'mouseout',
      'mouseover',
    ]);
    view.unmount();
    expect(handlers.size).toBe(0);
  });
});
