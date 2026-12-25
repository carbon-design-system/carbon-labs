/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a hovered bar shows besides the tooltip and the column's wash:
//
//   lift   the slot's bars step toward their hover color: the kit's
//          matched-lightness step (`lightnessColors`, the rollover's own: the
//          fill a step darker, or a step lighter where it is already dark),
//          and a projected bar's dots step the same way. Nothing else
//          dims and nothing grows. Several series told apart by their grays
//          do not lift: a step would move a bar toward another's gray
//   pip    the far end of each hovered bar carries the series' pip: a disc in
//          the series color, a ring for a projected bar; the hover layer
//          draws it (`ChartHoverTarget.pips`). A pill (a measured value
//          beside a range) and a range are thin, so their pip fits them:
//          the family's 8px where there is room, about half the pill where
//          there is not, never under 4px (`fitPip`); a bar keeps the 8px
//
// Pure: the hover layer, the plot's paint and the tests read the same.

import { parseCssColor } from '@carbon-labs/react-util';
import {
  lightnessColors,
  lightnessStep,
  type RGBA,
} from '@carbon-labs/v12-motion';
import type { ChartFill } from '@carbon-labs/react-charts';
import { fitPip, type ChartHoverPip } from '@carbon-labs/react-charts/plot';
import type { BarFrame } from '../option';
import { markPlace, PILL, slotAxis } from '../option';
import { valueShare, type BarMark, type BarModel } from '../model';

/** `#rrggbb` of a color's channels. */
function hex([r, g, b]: RGBA): string {
  const channel = (v: number) =>
    Math.max(0, Math.min(255, Math.round(v)))
      .toString(16)
      .padStart(2, '0');
  return `#${channel(r)}${channel(g)}${channel(b)}`;
}

/**
 * A color's hover step: the kit's matched lightness, as the rollover takes
 * it against the surface the mark sits on. A color the parser can't read is
 * returned as it is.
 *
 * @param color The mark's color, `#rrggbb`.
 * @param surface The surface under it, `#rrggbb`.
 * @param size The mark's size, px: a large surface steps less.
 * @returns The hover color.
 */
export function liftColor(color: string, surface: string, size = 0): string {
  const rest = parseCssColor(color);
  const under = parseCssColor(surface);
  if (!rest || !under) {
    return color;
  }
  return hex(lightnessColors(rest, under, lightnessStep(under, size)).hover);
}

/**
 * A color part of the way from one to another, in sRGB.
 *
 * @param from The color it starts at, `#rrggbb`.
 * @param to The color it ends at, `#rrggbb`.
 * @param share How far, 0 to 1.
 * @returns The color.
 */
export function mixColor(from: string, to: string, share: number): string {
  const a = parseCssColor(from);
  const b = parseCssColor(to);
  if (!a || !b || share <= 0) {
    return from;
  }
  if (share >= 1) {
    return to;
  }
  return hex([
    a[0] + (b[0] - a[0]) * share,
    a[1] + (b[1] - a[1]) * share,
    a[2] + (b[2] - a[2]) * share,
    1,
  ]);
}

/** Where a plot's bars are, for the pips. */
export interface PipGeometry {
  horizontal: boolean;
  /** The plot's size, px. */
  width: number;
  height: number;
  frame: BarFrame;
  /** The fill the marks' places snap to. */
  fill: ChartFill;
  /** A mark's color: its series', measured or projected. */
  color: (mark: BarMark) => string;
}

/**
 * The marks that carry a pip in a slot, one value each: every bar of a
 * group or a range's pill, and for a stack its far segment (a pip on each
 * segment would be ten on a tall stack), one per basis and side of the
 * baseline.
 *
 * @param model The model.
 * @param slot The slot.
 * @returns The marks.
 */
export function pipMarks(model: BarModel, slot: number): BarMark[] {
  const at = model.marks.filter((m) => m.slot === slot);
  if (model.layout !== 'stacked') {
    return at;
  }
  const far = new Map<string, BarMark>();
  for (const m of at) {
    const side = `${m.projected}:${m.fromHigh}`;
    const best = far.get(side);
    if (!best || (m.fromHigh ? m.lo < best.lo : m.hi > best.hi)) {
      far.set(side, m);
    }
  }
  return [...far.values()];
}

/**
 * The value a mark's pip sits at: a bar's far end (its low end for a bar
 * below the baseline), a pill's place, a range's own value.
 *
 * @param mark The mark.
 * @returns The value.
 */
export function pipValue(mark: BarMark): number {
  if (mark.shape === 'bar') {
    return mark.fromHigh ? mark.lo : mark.hi;
  }
  return mark.point.y;
}

/**
 * How long a pill or a range is along the value axis, which is what its pip
 * has to fit in: a pill's own height, a range's span. A bar is not a pill:
 * it has none.
 *
 * @param model The model.
 * @param mark The mark.
 * @param inner The value axis' length, px.
 * @returns The length, px, or null for a bar.
 */
export function pillExtent(
  model: BarModel,
  mark: BarMark,
  inner: number
): number | null {
  if (mark.shape === 'pill') {
    return PILL.height;
  }
  if (mark.shape === 'range') {
    return (
      Math.abs(valueShare(model, mark.hi) - valueShare(model, mark.lo)) * inner
    );
  }
  return null;
}

/**
 * The pips of a hovered slot, in plot px: on the far end of each value, in
 * its series' color, a ring where it is projected.
 *
 * @param model The model.
 * @param slot The slot.
 * @param g Where the plot's bars are.
 * @returns The pips.
 */
export function hoverPips(
  model: BarModel,
  slot: number,
  g: PipGeometry
): ChartHoverPip[] {
  const { horizontal, width, height, frame } = g;
  const axis = slotAxis(model, width, height, frame);
  const inner = horizontal
    ? Math.max(0, width - frame.left - frame.right)
    : Math.max(0, height - frame.top - frame.bottom);
  if (width <= 0 || height <= 0) {
    return [];
  }
  return pipMarks(model, slot).map((mark) => {
    const place = markPlace(model, axis.length, g.fill, mark);
    const across = axis.start + place.left + place.width / 2;
    const along = valueShare(model, pipValue(mark)) * inner;
    const extent = pillExtent(model, mark, inner);
    return {
      x: horizontal ? frame.left + along : across,
      y: horizontal ? across : frame.top + inner - along,
      color: g.color(mark),
      projected: mark.projected ? true : undefined,
      ...(extent === null ? {} : { size: fitPip(extent) }),
    };
  });
}
