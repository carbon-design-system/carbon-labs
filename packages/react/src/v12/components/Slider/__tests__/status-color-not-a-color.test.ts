/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// @vitest-environment jsdom

// Text that isn't a color: a contrast with it is NaN and a solve gives it
// back, as before the color parser, even where a canvas reads it (a canvas
// keeps its last fill for text it refuses, so it would read as transparent
// black). A named color still reads, through the canvas.

import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  cssHex,
  solveStatusColor,
} from '../components/statusColor';

/** A canvas as a browser's: a fill it can read is serialized, one it can't is ignored. */
const NAMED: Record<string, string> = {
  red: '#ff0000',
  white: '#ffffff',
  '#0000': 'rgba(0, 0, 0, 0)',
  '#fff': '#ffffff',
};
HTMLCanvasElement.prototype.getContext = (() => {
  let fill = '#000000';
  return {
    get fillStyle() {
      return fill;
    },
    set fillStyle(v: string) {
      if (v in NAMED) {
        fill = NAMED[v]!;
      }
    },
  };
}) as unknown as HTMLCanvasElement['getContext'];

describe('text that isn’t a color', () => {
  it('gives a contrast of NaN', () => {
    expect(contrastRatio('bogus', '#ffffff')).toBeNaN();
    expect(contrastRatio('#ffffff', 'not-a-color')).toBeNaN();
    expect(contrastRatio('var(--unset)', 'oklch(1 0 0)')).toBeNaN();
  });

  it('comes back as it is from a solve', () => {
    expect(solveStatusColor('bogus', '#ffffff')).toBe('bogus');
  });

  it('is still no color to cssHex (transparent, as the canvas reader read it)', () => {
    expect(cssHex('bogus')).toBeNull();
  });

  it('leaves named colors read through the canvas', () => {
    expect(cssHex('red')).toBe('#ff0000');
    expect(contrastRatio('white', '#000000')).toBeCloseTo(21, 10);
    expect(solveStatusColor('white', '#ffffff')).toBe('#939393');
  });
});
