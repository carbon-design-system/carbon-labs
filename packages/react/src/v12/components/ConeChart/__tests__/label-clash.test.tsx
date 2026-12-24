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
    const cancel = vi.fn();
    const animate = vi.fn(() => ({ cancel }) as unknown as Animation);
    HTMLElement.prototype.animate = animate as never;
    const view = render(<Labels data={[1]} at={[0, 100]} />);
    view.rerender(<Labels data={[2]} at={[10, 110]} />);
    expect(animate).toHaveBeenCalledTimes(2);
    expect(cancel).not.toHaveBeenCalled();
    view.rerender(<Labels data={[3]} at={[110, 10]} />);
    expect(cancel).toHaveBeenCalledTimes(2);
  });
});
