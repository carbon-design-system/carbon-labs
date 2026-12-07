/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A projected mark's look: the lattice at each size step, the surface's
// parameters for a chart's fill, the solid that replaces the texture and
// the outline round it.

import { REVEAL_GROW } from '@carbon-labs/v12-motion/gpu';
import { describe, expect, it } from 'vitest';
import {
  chartLattice,
  fillLattice,
  fillOutline,
  fillRgb,
  fillSurfaceParams,
  fitOutline,
  roundRectPerimeter,
  solidFillColor,
} from '../components/plot/look';
import { CHART_DESIGN, FILL_MARK_PX, chartFill, contrastRatio } from '../index';

const near = CHART_DESIGN.fill.coverageNear;

describe('the lattice', () => {
  it('keeps the mark at its step’s size, with at least 1px between marks', () => {
    for (const texture of ['cells', 'dots'] as const) {
      for (const size of [1, 0.75, 0.5, 0.25, 0.1875, 0.125, 0.0625] as const) {
        const { pitch, coverageNear } = fillLattice(texture, size, near, near);
        const mark = FILL_MARK_PX[size];
        const drawn =
          texture === 'cells'
            ? Math.sqrt(coverageNear) * pitch
            : 2 * Math.sqrt(coverageNear / Math.PI) * pitch;
        expect(drawn).toBeCloseTo(mark, 6);
        expect(pitch).toBeGreaterThanOrEqual(mark + 1);
      }
    }
  });

  it('gives the family’s 2px dot a pitch near 3px', () => {
    expect(fillLattice('dots', 0.25, near, near).pitch).toBe(3.125);
    expect(fillLattice('cells', 0.25, near, near).pitch).toBe(3.5);
  });

  it('puts a fine step on half px', () => {
    expect(fillLattice('dots', 0.1875, near, near).pitch).toBe(3);
    expect(fillLattice('dots', 0.125, near, near).pitch).toBe(2.5);
  });

  it('keeps the far coverage’s ratio to the near', () => {
    const l = fillLattice('dots', 0.25, 0.32, 0.04);
    expect(l.coverageFar / l.coverageNear).toBeCloseTo(0.04 / 0.32, 6);
  });

  it('thins the ink when a chart sets its own pitch', () => {
    const own = chartLattice({ ...chartFill('C2'), pitch: 6.25 });
    const family = chartLattice(chartFill('C2'));
    expect(own.pitch).toBe(6.25);
    expect(own.coverageNear).toBeCloseTo(family.coverageNear / 4, 6);
  });
});

describe('the surface’s parameters', () => {
  it('draws a discrete chart’s fill evenly, in the mark color', () => {
    const p = fillSurfaceParams(chartFill('C2'), '#0f62fe');
    expect(p.texture).toBe('dots');
    expect(p.stroke).toBe('none');
    expect(p.coverageFar).toBe(p.coverageNear);
    expect(p.color).toEqual(fillRgb('#0f62fe'));
    expect(p.color[2]).toBeCloseTo(254 / 255, 6);
    expect(p.revealGrow).toBe(REVEAL_GROW * CHART_DESIGN.fill.revealSpread);
  });

  it('tells the surface an outline is drawn, so cells run flush to it', () => {
    expect(fillSurfaceParams(chartFill('C4'), '#000000').stroke).toBe('dotted');
  });

  it('runs a falloff only for a fill that has one', () => {
    const along = { axis: 'x' as const, from: 100, to: 300 };
    const even = fillSurfaceParams(chartFill('C2'), '#000000', along);
    expect(even.coverageFar).toBe(even.coverageNear);
    const fading = fillSurfaceParams(
      {
        ...chartFill('C1'),
        fill: { ...chartFill('C1').fill, falloff: 'dissolve' },
      },
      '#000000',
      along
    );
    expect(fading.coverageFar).toBeLessThan(fading.coverageNear);
    expect([fading.fadeFrom, fading.fadeTo]).toEqual([100, 300]);
  });
});

describe('the solid fill', () => {
  it('sits between the card and the ink, on each theme', () => {
    for (const [ink, surface] of [
      ['#0f62fe', '#f4f5f8'],
      ['#4589ff', '#1c1d1f'],
    ]) {
      const solid = solidFillColor(chartFill('C4'), ink, surface);
      expect(solid).toMatch(/^#[0-9a-f]{6}$/);
      const toCard = contrastRatio(solid, surface);
      expect(toCard).toBeGreaterThan(1.3);
      expect(toCard).toBeLessThan(contrastRatio(ink, surface));
      // The ink outline still reads against it.
      expect(contrastRatio(ink, solid)).toBeGreaterThan(1.5);
    }
  });
});

describe('the outline', () => {
  it('is none for a chart that draws no outline', () => {
    expect(fillOutline(chartFill('C2'), '#000000')).toBeNull();
  });

  it('is the fill’s own dot on its pitch when dotted', () => {
    const fill = chartFill('C4');
    const outline = fillOutline(fill, '#0f62fe')!;
    const { pitch, coverageNear } = chartLattice(fill);
    expect(outline.lineCap).toBe('round');
    expect(outline.lineDash).toEqual([0, pitch]);
    expect(outline.lineWidth).toBeCloseTo(
      2 * Math.sqrt(coverageNear / Math.PI) * pitch,
      6
    );
  });

  it('fits a whole number of dots round a path', () => {
    const outline = fillOutline(chartFill('C4'), '#000000')!;
    const length = roundRectPerimeter(28, 120, 0);
    const [, period] = fitOutline(outline, length)!;
    expect(length / period).toBeCloseTo(Math.round(length / period), 6);
    expect(Math.abs(period - outline.lineDash![1])).toBeLessThan(0.2);
  });

  it('keeps six dots round a small mark, 1px apart at least', () => {
    const outline = fillOutline(chartFill('C4'), '#000000')!;
    const [, period] = fitOutline(outline, 14)!;
    expect(14 / period).toBeGreaterThanOrEqual(4);
    expect(period - outline.lineWidth).toBeGreaterThanOrEqual(1 - 1e-6);
  });

  it('measures a rounded rect with its radius capped', () => {
    expect(roundRectPerimeter(10, 20)).toBe(60);
    expect(roundRectPerimeter(10, 20, 100)).toBeCloseTo(
      2 * 30 - (8 - 2 * Math.PI) * 5,
      6
    );
  });
});
