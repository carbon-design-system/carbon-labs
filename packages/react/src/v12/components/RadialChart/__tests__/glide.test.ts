/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The glide's geometry: where a piece starts, and what it rides.

import { describe, expect, it } from 'vitest';
import {
  ARRIVE_AT,
  arriveFrames,
  copyGlideFrames,
  flipFrom,
  glideFrames,
  rideFrom,
  type GlideBox,
} from '../components/shared/glide';

const rect = (left: number, top: number, width = 100, height = 20) =>
  ({
    left,
    top,
    width,
    height,
    right: left + width,
    bottom: top + height,
  }) as DOMRect;

const box = (
  left: number,
  top: number,
  font: number,
  extra: Partial<GlideBox> = {}
): GlideBox => ({
  rect: rect(left, top),
  padLeft: 0,
  padTop: 0,
  font,
  color: 'a',
  ...extra,
});

describe('the first frame', () => {
  it('puts a piece back where it was, scaled by its font', () => {
    const was = box(10, 20, 30);
    const now = box(50, 100, 34);
    const f = flipFrom(was, now);
    expect(f.s).toBeCloseTo(30 / 34, 12);
    // The corner, through the scale about it, lands on the old corner.
    expect(now.rect.left + f.dx).toBeCloseTo(was.rect.left, 9);
    expect(now.rect.top + f.dy).toBeCloseTo(was.rect.top, 9);
  });

  it('goes glyph on glyph when both are anchored', () => {
    const was = box(10, 20, 30, { anchor: { x: 12, y: 24 } });
    const now = box(50, 100, 34, { anchor: { x: 54, y: 106 } });
    const f = flipFrom(was, now);
    // The new first glyph, carried by the glide, lands on the old.
    const x = now.rect.left + f.dx + f.s * (now.anchor!.x - now.rect.left);
    const y = now.rect.top + f.dy + f.s * (now.anchor!.y - now.rect.top);
    expect(x).toBeCloseTo(was.anchor!.x, 9);
    expect(y).toBeCloseTo(was.anchor!.y, 9);
  });

  it('is no move for a piece that did not move', () => {
    const f = flipFrom(box(10, 20, 14), box(10, 20, 14));
    expect(f).toEqual({ dx: 0, dy: 0, s: 1 });
  });
});

describe('the keyframes', () => {
  const f = { dx: 4, dy: -6, s: 0.5 };

  it('run from the first frame to rest, about the top left', () => {
    const frames = glideFrames(f, box(0, 0, 10), box(0, 0, 20));
    expect(frames).toHaveLength(2);
    expect(frames[0]).toMatchObject({
      transformOrigin: '0 0',
      transform: 'translate(4px, -6px) scale(0.5)',
    });
    expect(frames[1].transform).toBe('none');
  });

  it('run an ink that differs by size with the glide', () => {
    const frames = glideFrames(
      f,
      box(0, 0, 10, { color: 'a' }),
      box(0, 0, 20, { color: 'b' })
    );
    expect(frames[0].color).toBe('a');
    expect(frames[1].color).toBe('b');
  });

  it('show a re-wrapped piece from the arrival mark', () => {
    const frames = glideFrames(f, box(0, 0, 10), box(0, 0, 20), {
      fade: true,
    });
    expect(frames.map((k) => k.opacity)).toEqual([0, 0, 1]);
    expect(frames[1].offset).toBe(ARRIVE_AT);
  });

  it('ride a piece of one size only on its anchor’s glide', () => {
    const flip = { ...f, at: rect(0, 0) };
    const d = rideFrom(flip, rect(10, 30));
    expect(d.x).toBeCloseTo(4 + (0.5 - 1) * 10, 12);
    expect(d.y).toBeCloseTo(-6 + (0.5 - 1) * 30, 12);
    expect(rideFrom(undefined, rect(10, 30))).toEqual({ x: 0, y: 0 });
    const arrive = arriveFrames(d);
    expect(arrive.map((k) => k.opacity)).toEqual([0, 0, 1]);
    expect(arrive[1].offset).toBe(ARRIVE_AT);
  });

  it('carry an old copy onto the new text, out by halfway', () => {
    const was = box(0, 0, 20, { anchor: { x: 0, y: 0 } });
    const now = box(0, 0, 10, { anchor: { x: 0, y: 0 } });
    const frames = copyGlideFrames(was, now, rect(0, 0))!;
    expect(frames.map((k) => k.opacity)).toEqual([1, 0, 0]);
    expect(frames[1].offset).toBe(0.5);
    expect(frames[2].transform).toContain('scale(0.5)');
    expect(copyGlideFrames(box(0, 0, 20), now, rect(0, 0))).toBeNull();
  });
});
