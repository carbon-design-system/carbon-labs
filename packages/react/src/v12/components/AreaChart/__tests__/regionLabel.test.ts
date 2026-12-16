/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A region's label, fitted to the room its line leaves.

import { describe, expect, it } from 'vitest';
import { fitRegionLabel, LEAST_CHARS } from '../components/regionLabel';

/** A text's width at 6px a character. */
const six = (text: string) => text.length * 6;

describe('fitting a region label to its room', () => {
  it('keeps the label whole when it fits', () => {
    expect(fitRegionLabel('Maintenance', 66, six)).toBe('Maintenance');
    expect(fitRegionLabel('Maintenance', 200, six)).toBe('Maintenance');
  });

  it('cuts it to the most that fits, with an ellipsis', () => {
    // 36px holds six characters: five letters and the ellipsis.
    expect(fitRegionLabel('Maintenance', 36, six)).toBe('Maint…');
    expect(fitRegionLabel('Maintenance', 60, six)).toBe('Maintenan…');
  });

  it('drops a space the cut ends on', () => {
    expect(fitRegionLabel('Planned maintenance', 48, six)).toBe('Planned…');
  });

  it('leaves it out when fewer than a few letters fit', () => {
    expect(fitRegionLabel('Maintenance', 12, six)).toBeNull();
    expect(fitRegionLabel('Maintenance', 0, six)).toBeNull();
    // The least is the few letters and the ellipsis.
    expect(fitRegionLabel('Maintenance', (LEAST_CHARS + 1) * 6, six)).toBe(
      'Mai…'
    );
    expect(fitRegionLabel('Maintenance', (LEAST_CHARS + 1) * 6 - 1, six)).toBe(
      null
    );
  });

  it('keeps the label whole when nothing can be measured', () => {
    expect(fitRegionLabel('Maintenance', 10, () => 0)).toBe('Maintenance');
  });
});
