/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The cast shadow is solved on the page at the modal's foot with the dim over
// it. Both are read by the seam's color parser, in whatever space the page's
// backgrounds and the overlay are computed in.

import { describe, expect, it } from 'vitest';
import { dimmedBackdrop } from '../components/ComposedModal';

describe('dimmedBackdrop', () => {
  it('composites sRGB as it did', () => {
    expect(
      dimmedBackdrop(['rgb(255, 255, 255)'], 'rgba(22, 22, 22, 0.5)')
    ).toBe('rgb(139 139 139)');
    expect(dimmedBackdrop(['rgb(22, 22, 22)'], 'rgba(0, 0, 0, 0.7)')).toBe(
      'rgb(7 7 7)'
    );
    expect(dimmedBackdrop(['#f4f5f8'], 'rgba(22, 22, 22, 0.5)')).toBe(
      'rgb(133 134 135)'
    );
    // No dim: the page itself.
    expect(dimmedBackdrop(['rgb(36, 161, 72)'], 'rgba(0, 0, 0, 0)')).toBe(
      'rgb(36 161 72)'
    );
  });

  it('passes over see-through backgrounds to the first opaque one', () => {
    expect(
      dimmedBackdrop(
        ['rgba(0, 0, 0, 0)', 'rgba(255, 0, 0, 0.5)', 'rgb(22, 22, 22)'],
        'rgba(0, 0, 0, 0)'
      )
    ).toBe('rgb(22 22 22)');
  });

  it('falls back to white when nothing behind it is opaque', () => {
    expect(dimmedBackdrop([], 'rgba(22, 22, 22, 0.5)')).toBe(
      'rgb(139 139 139)'
    );
    expect(dimmedBackdrop(['rgba(0, 0, 0, 0)'], '')).toBe('rgb(255 255 255)');
  });

  it('reads the page and the dim in any space as their sRGB colors', () => {
    const srgb = dimmedBackdrop(
      ['rgb(244, 245, 248)'],
      'rgba(22, 22, 22, 0.5)'
    );
    expect(
      dimmedBackdrop(['oklch(0.97 0.004 262)'], 'rgba(22, 22, 22, 0.5)')
    ).toBe(srgb);
    expect(
      dimmedBackdrop(
        ['oklch(0.97 0.004 262 / 0)', 'oklch(0.97 0.004 262)'],
        'oklch(0.200192 0.00000992829 none / 0.5)'
      )
    ).toBe(srgb);
    expect(
      dimmedBackdrop(
        ['color(display-p3 0.309119 0.62224 0.322902)'],
        'lab(7.2471 0 0 / 0)'
      )
    ).toBe('rgb(36 161 72)');
    expect(
      dimmedBackdrop(['lch(58.3533 60.7941 143.82)'], 'oklab(0 0 0 / 0)')
    ).toBe('rgb(36 161 72)');
  });

  it('reads color-mix() results and colors outside sRGB, mapped into it', () => {
    // A color-mix() in sRGB, as browsers compute it.
    expect(dimmedBackdrop(['color(srgb 0.3 0 0.7)'], 'rgba(0, 0, 0, 0)')).toBe(
      'rgb(77 0 179)'
    );
    for (const page of [
      'color(display-p3 0 1 0)',
      'oklch(0.539974 0.285457 326.643)',
      'color(rec2020 0.9 0.1 0.1)',
    ]) {
      const out = dimmedBackdrop([page], 'oklch(0.2 0 0 / 0.5)');
      expect(out, page).toMatch(/^rgb\(\d{1,3} \d{1,3} \d{1,3}\)$/);
      for (const v of out.slice(4, -1).split(' ').map(Number)) {
        expect(v, page).toBeLessThanOrEqual(255);
      }
    }
  });
});
