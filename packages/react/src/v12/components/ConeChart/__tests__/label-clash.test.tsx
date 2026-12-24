/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// A data change never draws one of the plot's labels over another: two that
// would swap places land at once.

import React, { useRef } from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RevealClock } from '@carbon-labs/react-charts/plot';
import { useLabelTravel } from '../components/shared/labelTravel';

const CLOCK = { duration: 240, delay: 0 } as RevealClock;

/** Two keyed labels, each laid out at its place. */
function Labels({ data, at }: { data: unknown; at: number[] }) {
  const ref = useRef<HTMLDivElement>(null);
  useLabelTravel(ref, data, 'full', () => CLOCK);
  return (
    <div ref={ref}>
      {at.map((left, i) => (
        <span
          key={i}
          data-label={`tick:${i}`}
          ref={(el) => {
            if (el) {
              for (const [name, value] of Object.entries({
                offsetLeft: left,
                offsetTop: 0,
                offsetWidth: 40,
                offsetHeight: 16,
              })) {
                Object.defineProperty(el, name, { configurable: true, value });
              }
            }
          }}>
          Mon
        </span>
      ))}
    </div>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('the labels on a data change', () => {
  it('land at once where they would cross, and travel where they are clear', () => {
    const cancels: ReturnType<typeof vi.fn>[] = [];
    HTMLElement.prototype.animate = (() => {
      const cancel = vi.fn();
      cancels.push(cancel);
      return { cancel } as unknown as Animation;
    }) as never;
    const stopped = (from: number) =>
      cancels.slice(from).filter((c) => c.mock.calls.length);
    const view = render(<Labels data={[1]} at={[0, 100]} />);
    view.rerender(<Labels data={[2]} at={[10, 110]} />);
    expect(cancels).toHaveLength(2);
    expect(stopped(0)).toHaveLength(0);
    view.rerender(<Labels data={[3]} at={[110, 10]} />);
    expect(cancels).toHaveLength(4);
    expect(stopped(2)).toHaveLength(2);
  });
});
