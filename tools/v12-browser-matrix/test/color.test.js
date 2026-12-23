/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { judgeHue, parseColor } from '../src/color.js';

describe('parseColor', () => {
  it('reads the v12 page base the way the grounds notes do', () => {
    const c = parseColor('rgb(249, 250, 253)');
    expect(c.C).toBeCloseTo(0.0041, 4);
    expect(c.h).toBeCloseTo(271.4, 1);
    // The dark page, #0a0b0d: hue about 264.5.
    expect(parseColor('rgb(10, 11, 13)').h).toBeCloseTo(264.5, 1);
  });

  it('reads oklch, oklab and color(srgb) as the same color', () => {
    const a = parseColor('oklch(0.24 0.004 262)');
    const b = parseColor(`oklab(${a.L} ${a.a} ${a.b})`);
    expect(b.h).toBeCloseTo(262, 6);
    const c = parseColor('color(srgb 0.854971 0.858795 0.870311)');
    expect(c.h).toBeCloseTo(271.4, 1);
  });

  it('reads display-p3, alpha and transparent', () => {
    expect(parseColor('color(display-p3 1 1 1)').L).toBeCloseTo(1, 3);
    expect(parseColor('rgb(0 0 0 / 50%)').alpha).toBe(0.5);
    expect(parseColor('rgba(0, 0, 0, 0.25)').alpha).toBe(0.25);
    expect(parseColor('transparent').alpha).toBe(0);
  });

  it('keeps a missing hue visible', () => {
    const c = parseColor('oklch(0.94 0.004 none)');
    expect(c.hueMissing).toBe(true);
    expect(c.h).toBeNull();
  });

  it('returns null for a form it does not read', () => {
    expect(parseColor('lab(50 10 10)')).toBeNull();
    expect(parseColor('not a color')).toBeNull();
  });
});

describe('judgeHue', () => {
  it('passes cool-family near-grays, light and dark', () => {
    expect(judgeHue('rgb(249, 250, 253)').ok).toBe(true);
    expect(judgeHue('rgb(10, 11, 13)').ok).toBe(true);
    expect(judgeHue('oklch(0.24 0.004 262)').ok).toBe(true);
  });

  it('fails the Chrome 158 cast: #eaebee stepped to #eeeaeb, a hue of 0', () => {
    const v = judgeHue('rgb(238, 234, 235)');
    expect(v.ok).toBe(false);
    expect(v.kind).toBe('pink');
    expect(judgeHue('oklch(0.94 0.004 none)').kind).toBe('pink');
    expect(judgeHue('oklch(0.94 0.004 0)').kind).toBe('pink');
    expect(judgeHue('oklch(0.94 0.004 355)').kind).toBe('pink');
  });

  it('fails another hue as off-family', () => {
    const v = judgeHue('oklch(0.9 0.006 120)');
    expect(v.ok).toBe(false);
    expect(v.kind).toBe('off-family');
  });

  it('does not judge neutrals, 8-bit near-neutrals below 0.003 chroma, accents or transparent colors', () => {
    expect(judgeHue('rgb(244, 244, 244)').skipped).toBe('neutral');
    // 8-bit quantization noise: chroma ~0.0011..0.0012 would read spurious hues (197, 17).
    expect(judgeHue('rgb(200, 201, 201)').skipped).toBe('neutral');
    expect(judgeHue('rgb(129, 128, 128)').skipped).toBe('neutral');
    expect(judgeHue('rgb(128, 128, 129)').skipped).toBe('neutral');
    // Higher-precision oklch() at chroma 0.0015 is still judged.
    expect(judgeHue('oklch(0.8 0.0015 10)').ok).toBe(false);
    expect(judgeHue('rgb(15, 98, 254)').skipped).toBe('accent');
    expect(judgeHue('rgba(238, 234, 235, 0)').skipped).toBe('transparent');
  });
});
