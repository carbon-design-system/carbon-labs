/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import {
  snapFades,
  snapSidePanel,
  snapSliverTimes,
} from '@carbon-labs/v12-motion';
import {
  SIDE_PANEL_MOTION,
  SIDE_PANEL_ORIGIN_BIAS,
  sidePanelProfile,
  sidePanelScalesIn,
  sidePanelSnapProfile,
} from '../components/SidePanel';

describe('the side panel’s fades: the sliver guard docked, the presence fade floating', () => {
  it('flush and inset: opaque but for the guard, both exits', () => {
    for (const exit of ['collapse', 'reversed'] as const) {
      const p = sidePanelProfile('flush', exit);
      expect(p.sliver).toBe(true);
      expect(p.fadeIn).toBeUndefined();
      expect(p.exitFade).toBeUndefined();
      // No timed fade: its opacity follows its width under 4px (no box here to measure).
      expect(snapFades(p)).toEqual({ in: null, out: null, sliver: null });
      // On a 320 × 600 panel from its edge: a ramp up to 1 entering, from 1 down leaving.
      const t = snapSliverTimes(p, { w: 320, h: 600 }, { x: 320, y: 300 });
      expect(t.in!.keys[0]!.opacity).toBe(0);
      expect(t.in!.keys.at(-1)!.opacity).toBe(1);
      expect(t.out!.keys[0]!.opacity).toBe(1);
    }
  });

  it('by its edge, starts with no width and its full height', () => {
    expect(SIDE_PANEL_MOTION.fromX).toBe(0);
    expect(SIDE_PANEL_MOTION.fromY).toBe(1);
  });

  for (const frame of ['flush', 'inset'] as const) {
    it(`${frame}, opens from its edge with its full height: only its width grows`, () => {
      for (const exit of ['collapse', 'reversed'] as const) {
        const p = sidePanelProfile(frame, exit);
        expect(p.fromX).toBe(0);
        expect(p.fromY).toBe(1);
        // Both exits: the collapse on x, the height held (reversed, the width-only entrance played back, is the same).
        expect([p.exitMode, p.collapseAxis]).toEqual(['collapse', 'x']);
      }
      // By default, the collapse.
      expect(sidePanelProfile(frame).exitMode).toBe('collapse');
    });
  }

  it('floating: no guard, the presence fade; reversed still scales back toward its cause', () => {
    const p = sidePanelProfile('floating');
    expect(sidePanelProfile('floating', 'reversed').exitMode).toBe('scale');
    expect(p.sliver).toBeUndefined();
  });
});

describe('a contained panel opens on Axial’s floating rule', () => {
  it('scales in on both axes: an inset panel, or one with an overlay, with nothing pushed', () => {
    expect(sidePanelScalesIn({ frame: 'inset' })).toBe(true);
    expect(sidePanelScalesIn({ frame: 'flush', includeOverlay: true })).toBe(
      true
    );
    expect(sidePanelScalesIn({ frame: 'inset', includeOverlay: true })).toBe(
      true
    );
  });

  it('a flush panel with no overlay is the edge itself; a pushing one is revealed by the page; floating is its own', () => {
    expect(sidePanelScalesIn({})).toBe(false);
    expect(sidePanelScalesIn({ frame: 'flush' })).toBe(false);
    expect(sidePanelScalesIn({ frame: 'inset', slideIn: true })).toBe(false);
    expect(
      sidePanelScalesIn({ frame: 'flush', includeOverlay: true, slideIn: true })
    ).toBe(false);
    expect(sidePanelScalesIn({ frame: 'floating' })).toBe(false);
  });

  it('plays its own profile: the width and the height both from 0, a collapse out of the whole width', () => {
    for (const frame of ['inset', 'flush'] as const) {
      const scaled = sidePanelProfile(frame, 'collapse', null, true);
      expect(scaled).toEqual(snapSidePanel());
      expect(scaled.fromY).toBe(0);
      expect(scaled.fromX).toBe(0);
      expect(scaled.sliver).toBeUndefined();
      // Whatever the exit asked for: the panel's own profile collapses.
      expect(sidePanelProfile(frame, 'reversed', null, true)).toEqual(
        snapSidePanel()
      );
      // The edge-only panel keeps its full height, on the edge profile as before.
      expect(sidePanelProfile(frame, 'collapse').fromY).toBe(1);
      expect(sidePanelProfile(frame, 'collapse')).toEqual(
        sidePanelSnapProfile('collapse')
      );
    }
  });

  it('keeps the floating panel on the floating profile, scaled or not', () => {
    const floating = sidePanelProfile('floating', 'collapse');
    expect(sidePanelProfile('floating', 'collapse', null, true)).toEqual(
      floating
    );
    expect(floating).not.toEqual(snapSidePanel());
    expect(floating.fromY).toBeLessThan(1);
    expect(floating.fromX).toBeLessThan(1);
  });

  it('pulls its origin only part of the way toward the press', () => {
    expect(SIDE_PANEL_ORIGIN_BIAS).toBeGreaterThan(0);
    expect(SIDE_PANEL_ORIGIN_BIAS).toBeLessThan(1);
  });
});
