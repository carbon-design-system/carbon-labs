/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * The `weight` prop: every icon draws its lines at the weight asked for,
 * animated or still, hover icons, status icons and toggles alike. The prop
 * never reaches the svg.
 */
import React from 'react';
import { cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  Analytics,
  Copy,
  Folder,
  MicrophoneToggle,
  Rocket,
  Settings,
} from '../index';

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The icon's drawing: every shape's geometry and stroke width. */
function drawing(el: React.ReactElement): string {
  const { container, unmount } = render(el);
  const svg = container.querySelector('svg')!;
  const out = [...svg.querySelectorAll('path, rect, circle, line, polyline')]
    .map((n) =>
      ['d', 'x', 'y', 'width', 'height', 'r', 'points', 'stroke-width']
        .map((a) => n.getAttribute(a))
        .join(',')
    )
    .join('|');
  unmount();
  return out;
}

describe.each([
  ['Folder', Folder],
  ['Settings', Settings],
  ['Rocket', Rocket],
  ['Analytics', Analytics],
  ['Copy', Copy],
  ['MicrophoneToggle', MicrophoneToggle],
])('%s', (_, Icon) => {
  it('draws thinner at the pictogram weight', () => {
    const icon = drawing(<Icon />);
    const art = drawing(<Icon weight="pictogram" />);
    expect(art).not.toBe(icon);
    expect(drawing(<Icon weight="icon" />)).toBe(icon);
    expect(drawing(<Icon weight={0.72} />)).toBe(art);
  });

  it('draws its rest geometry at the weight when still', () => {
    const still = drawing(<Icon animated={false} />);
    const art = drawing(<Icon animated={false} weight="pictogram" />);
    expect(art).not.toBe(still);
    expect(art).not.toBe('');
  });

  it('keeps the prop off the svg', () => {
    const { container } = render(<Icon weight="pictogram" />);
    expect(container.querySelector('svg')!.hasAttribute('weight')).toBe(false);
  });
});
