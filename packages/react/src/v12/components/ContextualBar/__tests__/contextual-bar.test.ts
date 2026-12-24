/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import {
  SNAP,
  motionTokens,
  snapFadeFor,
  snapFades,
  snapSliverTimes,
  withAxial,
} from '@carbon-labs/v12-motion';
import { barProfile } from '../components/ContextualBar';

describe('the contextual bar enters and exits on its own snap', () => {
  const p = barProfile(null, undefined, 0.5);

  it('starts at 20% of its width and no height, and collapses its far edge to no height', () => {
    expect(p.fromX).toBe(0.2);
    expect(p.fromY).toBe(0);
    expect(p.toOut).toBe(0);
    expect(p.exitMode).toBe('collapse');
    expect(p.collapseAxis).toBe('y');
  });

  it('takes no sliver guard and no fade of its own: the fade standard picks it', () => {
    expect(p.sliver).toBeUndefined();
    expect(p.fadeIn).toBeUndefined();
    expect(p.fadeOut).toBeUndefined();
    // On the clocks a bar of the usual size plays (300ms in, 220ms out): 80ms in, 40ms out.
    const usual = { ...p, in: 'moderate-03', out: 'moderate-02' } as const;
    expect(motionTokens.duration['moderate-03']).toBe(300);
    expect(motionTokens.duration['moderate-02']).toBe(220);
    expect(snapFades(usual)).toEqual({ in: 'fast-01', out: 'fast-00' });
    expect(snapFadeFor(300)).toBe('fast-01');
    expect(snapFadeFor(220)).toBe('fast-00');
    expect(motionTokens.duration['fast-01']).toBe(80);
    expect(motionTokens.duration['fast-00']).toBe(40);
  });

  it('has no sliver window, at any size: it fades instead', () => {
    for (const size of [
      { w: 766, h: 48 },
      { w: 400, h: 16 },
    ]) {
      expect(snapSliverTimes(p, size, { x: size.w / 2, y: size.h })).toEqual({
        in: null,
        out: null,
      });
    }
  });

  it('takes the fade standard on the reduced path: 40ms on its clocks', () => {
    expect(snapFades(p, null, undefined, { level: 'reduced' })).toEqual({
      in: 'fast-00',
      out: 'fast-00',
    });
    expect(motionTokens.duration['fast-00']).toBe(40);
  });

  it('takes the snap’s reduced path', () => {
    expect(p.blinkOff).toBe(SNAP.surface.blinkOff);
  });

  it('is timed on Axial: grown from its bottom edge, the width done at 50% of the height’s clock, both on one curve', () => {
    expect(p.timing).toBe('axial');
    // A 766 × 48 bar, as the Default story lays it out, pressed near its start, below it.
    const played = withAxial(
      p,
      {
        w: 766,
        h: 48,
        origin: { x: 40, y: 48 },
        fromX: p.fromX,
        fromY: p.fromY,
      },
      { mode: 'collapse', axis: 'y' }
    );
    expect(Number(played.inX) / Number(played.inY)).toBeCloseTo(0.5, 3);
    // Both axes take the one curve (the motion library's Axial rule).
    expect(played.easeY).toBe('standard-productive');
    expect(played.easeX).toBe(played.easeY);
  });
});
