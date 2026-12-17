/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { HUE_THRESHOLD, judgeColors } from '../src/hue-check.js';

const row = (value, prop = 'background-color', sel = 'div.cds-card') => ({
  sel,
  prop,
  value,
});

describe('judgeColors', () => {
  it('passes cool near-grays and counts what it judged and skipped', () => {
    const result = judgeColors([
      row('rgb(249, 250, 253)'),
      row('oklch(0.24 0.004 262)', 'color'),
      row('rgb(255, 255, 255)'), // a neutral
      row('rgb(15, 98, 254)'), // an accent
      row('rgba(0, 0, 0, 0)'),
    ]);
    expect(result.failures).toEqual([]);
    expect(result.judged).toBe(2);
    expect(result.skipped).toBe(3);
  });

  it('reports the pink cast with the selector, the value and the threshold', () => {
    const { failures } = judgeColors([
      row('oklch(0.935183 0.00409931 none)', 'background-color', 'div.mx-bad'),
    ]);
    expect(failures).toHaveLength(1);
    expect(failures[0].probe).toBe('hue/pink-cast');
    expect(failures[0].selector).toBe('div.mx-bad background-color');
    expect(failures[0].measured).toContain('hue none');
    expect(failures[0].measured).toContain('chroma 0.0041');
    expect(failures[0].threshold).toBe(HUE_THRESHOLD);
  });

  it('reports a near-gray of another hue as off the family', () => {
    const { failures } = judgeColors([row('oklch(0.9 0.006 120)')]);
    expect(failures[0].probe).toBe('hue/off-family');
  });
});
