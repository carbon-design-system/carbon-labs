/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { alongSweep, canWeigh } from '../components/weightBand';
import { SHIMMER_TEXT } from '../components/ShimmerText';

describe('the weight band', () => {
  it('takes plain left-to-right words, and leaves shaped text to the highlight', () => {
    expect(canWeigh('Reading the attached files')).toBe(true);
    expect(canWeigh('Thinking…')).toBe(true);
    expect(canWeigh('   ')).toBe(false);
    expect(canWeigh('جاري القراءة')).toBe(false);
    expect(canWeigh('קורא')).toBe(false);
    expect(canWeigh('café')).toBe(true);
    expect(canWeigh('cafe\u0301')).toBe(false);
    expect(canWeigh('Done 👍🏽')).toBe(false);
  });

  it('places a letter along the sweep as the band’s gradient measures it', () => {
    const angle = 90 + SHIMMER_TEXT.angleDeg;
    // A 200 × 20 box at 135deg: the line runs from its top start corner to its bottom end corner.
    const line = (200 + 20) * Math.SQRT1_2;
    expect(alongSweep(0, 0, 200, 20, angle)).toBeCloseTo(0, 6);
    expect(alongSweep(200, 20, 200, 20, angle)).toBeCloseTo(line, 6);
    expect(alongSweep(100, 10, 200, 20, angle)).toBeCloseTo(line / 2, 6);
  });

  it('weighs a letter at most one step up, never past the heaviest', () => {
    expect(SHIMMER_TEXT.weightStep).toBe(100);
    expect(SHIMMER_TEXT.weightMax).toBe(700);
  });
});
