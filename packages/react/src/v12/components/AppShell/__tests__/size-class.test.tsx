/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import React, { useRef } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useSizeClass } from '../components/useSizeClass';

let report: (width: number) => void = () => {};

class Observer {
  constructor(callback: ResizeObserverCallback) {
    report = (width) =>
      callback(
        [
          { borderBoxSize: [{ inlineSize: width, blockSize: 0 }] },
        ] as unknown as ResizeObserverEntry[],
        this as unknown as ResizeObserver
      );
  }
  observe() {}
  unobserve() {}
  disconnect() {}
}

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  const sizeClass = useSizeClass(ref);
  return <div ref={ref}>{sizeClass}</div>;
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useSizeClass', () => {
  it('keeps its class while the element is hidden', () => {
    vi.stubGlobal('ResizeObserver', Observer);
    const { container } = render(<Probe />);

    act(() => report(800));
    expect(container.textContent).toBe('medium');

    // A hidden element is observed as 0 wide.
    act(() => report(0));
    expect(container.textContent).toBe('medium');

    act(() => report(1400));
    expect(container.textContent).toBe('large');
  });
});
