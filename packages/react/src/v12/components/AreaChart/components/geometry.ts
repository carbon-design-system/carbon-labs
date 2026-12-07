/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Polyline geometry in chart px, for the areas: a line's y at an x, a line
// cut to a span, a line with a vertex every few px (so a rise can curve it),
// a line's highest point, and the soft edge's eased ramp. Pure; screen y
// grows down.

/** A point, chart px: `[x, y]`. */
export type Px = readonly [number, number];

/**
 * A polyline's y at an x: on the straight line between its neighbors,
 * held at its ends.
 *
 * @param pts The line, x ascending.
 * @param x The x.
 * @returns The y, or null for an empty line.
 */
export function yAt(pts: readonly Px[], x: number): number | null {
  if (!pts.length) {
    return null;
  }
  if (x <= pts[0][0]) {
    return pts[0][1];
  }
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (x <= b[0]) {
      return b[0] - a[0] > 0
        ? a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0])
        : b[1];
    }
  }
  return pts[pts.length - 1][1];
}

/**
 * A polyline cut to a span, its ends on the line.
 *
 * @param pts The line, x ascending.
 * @param x0 The span's start.
 * @param x1 The span's end.
 * @returns The cut, empty when the line misses the span.
 */
export function cutX(pts: readonly Px[], x0: number, x1: number): Px[] {
  if (pts.length < 2 || !(x1 > x0)) {
    return [];
  }
  const a = Math.max(x0, pts[0][0]);
  const b = Math.min(x1, pts[pts.length - 1][0]);
  if (!(b > a)) {
    return [];
  }
  const out: Px[] = [[a, yAt(pts, a)!]];
  for (const p of pts) {
    if (p[0] > a && p[0] < b) {
      out.push(p);
    }
  }
  out.push([b, yAt(pts, b)!]);
  return out;
}

/**
 * A polyline with a vertex at least every `step` px of x inside a span, so
 * a rise that lifts each vertex bends it smoothly.
 *
 * @param pts The line, x ascending.
 * @param x0 The span's start.
 * @param x1 The span's end.
 * @param step The most px between vertices.
 * @returns The line.
 */
export function densify(
  pts: readonly Px[],
  x0: number,
  x1: number,
  step: number
): Px[] {
  const out: Px[] = [];
  for (let i = 0; i < pts.length; i++) {
    const b = pts[i];
    if (i > 0) {
      const a = pts[i - 1];
      const lo = Math.max(a[0], x0);
      const hi = Math.min(b[0], x1);
      if (hi - lo > step) {
        const n = Math.ceil((hi - lo) / step);
        for (let k = 1; k < n; k++) {
          const x = lo + ((hi - lo) * k) / n;
          out.push([
            x,
            a[1] + ((b[1] - a[1]) * (x - a[0])) / Math.max(1e-9, b[0] - a[0]),
          ]);
        }
      }
    }
    out.push(b);
  }
  return out;
}

/**
 * A polyline's highest point (its smallest y) inside a span, never above a
 * floor.
 *
 * @param pts The line.
 * @param x0 The span's start.
 * @param x1 The span's end.
 * @param yMin The highest y allowed.
 * @returns The y, or null when the line misses the span.
 */
export function lineTop(
  pts: readonly Px[],
  x0: number,
  x1: number,
  yMin: number
): number | null {
  const cut = cutX(pts, x0, x1);
  if (!cut.length) {
    return null;
  }
  return Math.max(yMin, Math.min(...cut.map((p) => p[1])));
}

/**
 * An area closed down to its baseline.
 *
 * @param line The area's top, x ascending.
 * @param baseY The baseline.
 * @returns The polygon, empty for a line of fewer than two points.
 */
export function closeToBase(line: readonly Px[], baseY: number): Px[] {
  if (line.length < 2) {
    return [];
  }
  return [...line, [line[line.length - 1][0], baseY], [line[0][0], baseY]];
}

/**
 * The soft edge's ramp: its strength `k` of the way in from the front (0 on
 * it, 1 a soft edge behind it). Smoothstep: flat at both ends, so neither
 * end of the edge reads as a line.
 *
 * @param k The share, 0 to 1.
 * @returns The strength.
 */
export function edgeEase(k: number): number {
  const u = Math.min(1, Math.max(0, k));
  return u * u * (3 - 2 * u);
}

/**
 * A wash's alpha from the line's top down to the baseline: strongest under
 * the line, faint at the floor, held at full where it would pass it.
 *
 * @param alpha The wash's alpha.
 * @param gradient Multiples of it at the top and the bottom.
 * @returns Stops from the top (0) to the baseline (1).
 */
export function washStops(
  alpha: number,
  gradient: { top: number; bottom: number }
): { offset: number; alpha: number }[] {
  const a0 = alpha * gradient.top;
  const a1 = alpha * gradient.bottom;
  const unit = (a: number) => Math.min(1, Math.max(0, a));
  const out = [{ offset: 0, alpha: unit(a0) }];
  if ((a0 - 1) * (a1 - 1) < 0) {
    out.push({ offset: (a0 - 1) / (a0 - a1), alpha: 1 });
  }
  out.push({ offset: 1, alpha: unit(a1) });
  return out;
}

/** The inverse tables, one per curve: a rise reads them for every vertex, every frame. */
const INVERSE = new WeakMap<(k: number) => number, Float64Array>();
/** The tables' steps. */
const STEPS = 256;

/**
 * Where an eased curve reaches a value: the progress at which `ease` gives
 * `y`, for a monotonic curve on 0 to 1.
 *
 * @param ease The curve.
 * @param y The eased value, 0 to 1.
 * @returns The progress, 0 to 1.
 */
export function invertEase(ease: (k: number) => number, y: number): number {
  let table = INVERSE.get(ease);
  if (!table) {
    table = new Float64Array(STEPS + 1);
    for (let i = 0; i <= STEPS; i++) {
      const target = i / STEPS;
      let lo = 0;
      let hi = 1;
      for (let n = 0; n < 32; n++) {
        const mid = (lo + hi) / 2;
        if (ease(mid) < target) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      table[i] = (lo + hi) / 2;
    }
    INVERSE.set(ease, table);
  }
  const u = Math.min(1, Math.max(0, y)) * STEPS;
  const i = Math.min(STEPS - 1, Math.floor(u));
  return table[i] + (table[i + 1] - table[i]) * (u - i);
}
