/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * The line weight an icon draws at, in its 32-unit grid. Icons draw at
 * Carbon's icon weight (2); as art they may draw at Carbon's pictogram
 * weight (0.72), as pictograms do. Any icon draws at any weight: its
 * geometry is built as always and every line is thinned about its
 * centerline (engine/thin), so the motion is the same at any weight.
 */
import type { Shapes } from './shapes';
import { thinShapes } from './thin';

/** Carbon's icon line: 2 units on the 32 grid. */
export const ICON_WEIGHT = 2;
/** Carbon's pictogram line: 0.72 units on the 32 grid. */
export const PICTOGRAM_WEIGHT = 0.72;

/** A line weight by name (`icon`, `pictogram`) or in units on the 32 grid. */
export type Weight = 'icon' | 'pictogram' | number;

/** A weight in units on the 32 grid (an unknown name or a non-positive number is the icon weight). */
export function weightUnits(w: Weight | undefined): number {
  if (w === 'pictogram') {
    return PICTOGRAM_WEIGHT;
  }
  if (typeof w === 'number' && Number.isFinite(w) && w > 0) {
    return w;
  }
  return ICON_WEIGHT;
}

type Fn = (...args: never[]) => unknown;

/** A geometry function drawing at line weight `w`: its drawing, every line thinned (or thickened) about its centerline. */
export function geoAtWeight<F extends Fn>(fn: F, w: number): F {
  const e = (ICON_WEIGHT - w) / 2;
  return ((...args: never[]) => thinShapes(fn(...args) as Shapes, e)) as F;
}

const cache = new WeakMap<object, Map<number, object>>();

/**
 * An icon's spec drawing at a line weight: its geometry (and its action's)
 * at `w`, with no Carbon static art (Carbon draws its icons at 2), so the
 * still drawing is the rest geometry at the same weight. A status icon's
 * plain icon goes with it. One object per spec and weight.
 */
export function weighted<T extends object>(spec: T, w: number): T {
  if (w === ICON_WEIGHT) {
    return spec;
  }
  let byWeight = cache.get(spec);
  if (!byWeight) {
    cache.set(spec, (byWeight = new Map()));
  }
  const hit = byWeight.get(w);
  if (hit) {
    return hit as T;
  }
  const s = spec as Record<string, unknown> & {
    geo?: Fn;
    action?: { geo?: Fn };
    base?: object;
  };
  const out: Record<string, unknown> = { ...s };
  if (typeof s.geo === 'function') {
    out.geo = geoAtWeight(s.geo, w);
  }
  if (s.action && typeof s.action.geo === 'function') {
    out.action = { ...s.action, geo: geoAtWeight(s.action.geo, w) };
  }
  if ('static' in s) {
    out.static = undefined;
  }
  if (s.base) {
    out.base = weighted(s.base, w);
  }
  byWeight.set(w, out);
  return out as T;
}
