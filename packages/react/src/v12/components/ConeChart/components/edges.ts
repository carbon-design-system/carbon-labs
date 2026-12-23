/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The cone's edges: a dotted line laid along an open run so its dots are
// whole and even, and the band's two edges moved in so the dots lie flush
// inside the band while the solid fills to their centers. The base fits a
// dotted outline round a closed mark (`fitOutline`); a cone's edge is an open
// run, and the dots must also stay put while the cone opens, so they are laid
// on the settled edge and the opening edge shows the ones it has reached.

import type { FillOutline } from '@carbon-labs/react-charts/plot';

/** A flat polyline: `[x0, y0, x1, y1, ...]`. */
export type Flat = readonly number[];

/** A dotted line's dash on an open run. */
export interface DotRun {
  dash: number[];
  offset: number;
}

/**
 * A flat polyline's length.
 *
 * @param p The polyline.
 * @returns Its length, px.
 */
export function flatLength(p: Flat): number {
  let length = 0;
  for (let i = 2; i + 1 < p.length; i += 2) {
    length += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
  }
  return length;
}

/**
 * A dotted outline's dots on an open run: a whole number of periods between a
 * dot a radius in from each end, as a finite dash, so every end is a whole
 * dot and the gaps are even along any run.
 *
 * @param run The run, flat, in px.
 * @param outline The dotted outline: round caps on a dash of no length.
 * @returns The dash and its offset, or null where the outline isn't round dots.
 */
export function openPathDash(run: Flat, outline: FillOutline): DotRun | null {
  const dash = outline.lineDash;
  if (
    outline.lineCap !== 'round' ||
    !dash ||
    dash.length !== 2 ||
    dash[0] !== 0 ||
    !(dash[1] > 0)
  ) {
    return null;
  }
  const length = flatLength(run);
  const radius = outline.lineWidth / 2;
  const usable = length - 2 * radius;
  const period = dash[1];
  let first = radius;
  let step = period;
  let count = 0;
  if (usable >= 0) {
    const k = Math.round(usable / period);
    if (k < 1) {
      first = radius + usable / 2;
      count = 1;
    } else {
      step = usable / k;
      count = k + 1;
    }
  }
  if (count < 1) {
    return {
      dash: [0, 2 * (length + period + 1)],
      offset: length + period + 1,
    };
  }
  // A finite dash: the dots, then one gap longer than the run.
  const long = length + step + 1;
  const out: number[] = [];
  for (let k = 0; k < count - 1; k++) {
    out.push(0, step);
  }
  out.push(0, long);
  const total = out.reduce((sum, v) => sum + v, 0);
  return { dash: out, offset: total - first };
}

/**
 * A flat polyline moved along its normal at every vertex (the chord through
 * its neighbors'). Side 1 is down on screen for a run going right: into a
 * band from its upper edge; -1 is up, from its lower.
 *
 * @param p The polyline.
 * @param d The distance: one for every vertex, or one each.
 * @param side The side.
 * @returns The moved polyline.
 */
function offsetPolyline(p: Flat, d: number | readonly number[], side: 1 | -1) {
  const n = p.length >> 1;
  const out = new Array<number>(n * 2);
  let nx = 0;
  let ny = side;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const tx = p[2 * b] - p[2 * a];
    const ty = p[2 * b + 1] - p[2 * a + 1];
    const l = Math.hypot(tx, ty);
    if (l > 1e-9) {
      nx = (-ty / l) * side;
      ny = (tx / l) * side;
    }
    const di = typeof d === 'number' ? d : (d[i] ?? 0);
    out[2 * i] = p[2 * i] + nx * di;
    out[2 * i + 1] = p[2 * i + 1] + ny * di;
  }
  return out;
}

/**
 * The y of a flat polyline whose x never decreases, at an x; past either end
 * on its end segment extended. NaN for a run with no width.
 *
 * @param p The polyline.
 * @param x The x.
 * @returns The y.
 */
function yAtX(p: Flat, x: number): number {
  const n = p.length >> 1;
  if (n < 2) {
    return NaN;
  }
  let lo = 0;
  let hi = n - 1;
  if (x <= p[0]) {
    hi = 1;
  } else if (x >= p[2 * n - 2]) {
    lo = n - 2;
  } else {
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (p[2 * mid] <= x) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
  }
  const x0 = p[2 * lo];
  const x1 = p[2 * hi];
  if (!(x1 > x0)) {
    return NaN;
  }
  return (
    p[2 * lo + 1] + ((p[2 * hi + 1] - p[2 * lo + 1]) * (x - x0)) / (x1 - x0)
  );
}

/**
 * A flat polyline ending on x: cut there, or, one that stops short of it,
 * its last segment extended to it.
 *
 * @param p The polyline.
 * @param xEnd The x it ends on.
 * @returns The polyline.
 */
function clipRight(p: number[], xEnd: number): number[] {
  const n = p.length >> 1;
  for (let i = 1; i < n; i++) {
    if (p[2 * i] <= xEnd) {
      continue;
    }
    const x0 = p[2 * i - 2];
    const x1 = p[2 * i];
    const u = x1 > x0 ? Math.max(0, Math.min(1, (xEnd - x0) / (x1 - x0))) : 0;
    return [
      ...p.slice(0, 2 * i),
      xEnd,
      p[2 * i - 1] + (p[2 * i + 1] - p[2 * i - 1]) * u,
    ];
  }
  const x0 = p[2 * n - 4];
  const x1 = p[2 * n - 2];
  if (n >= 2 && x1 < xEnd && x1 > x0) {
    const out = p.slice(0, 2 * n - 2);
    out.push(
      xEnd,
      p[2 * n - 3] + ((p[2 * n - 1] - p[2 * n - 3]) * (xEnd - x0)) / (x1 - x0)
    );
    return out;
  }
  return p;
}

/**
 * Where the inset eases in: the share of a band's half width an edge moves in
 * at the apex, so the two edges leave it together and never cross.
 */
const APEX_SHARE = 0.5;
/** The ease's knee: a soft minimum of the distance and 1. */
const KNEE = 8;
/** Where the ease is done, in units of the inset. */
const KNEE_END = 1.5;
/**
 * How many points the eased part of a segment is split into: a fixed number,
 * so a straight cone's edge always has the same count and a data change moves
 * it point by point without folding it.
 */
const RAMP_STEPS = 24;
/** A segment this short, px, needs no extra points. */
const RAMP_MIN_SPLIT = 2;

/** The eased inset at `t` as a share of the full inset. */
const ramp = (t: number): number =>
  t > 0 ? t / (1 + t ** KNEE) ** (1 / KNEE) : 0;

/**
 * One edge, its narrow part split fine, with its inset at every vertex.
 *
 * @param p The edge.
 * @param partner The other edge.
 * @param d The full inset.
 * @param side The side the inset moves toward.
 * @returns The points, their insets and the widest the band gets.
 */
function rampedEdge(p: Flat, partner: Flat, d: number, side: 1 | -1) {
  const n = p.length >> 1;
  const halfWidth = (x: number, y: number, cos: number) => {
    const gap = side * (yAtX(partner, x) - y);
    return Number.isFinite(gap) && gap > 0 ? (gap / 2) * cos : 0;
  };
  const cosAt = (i: number) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    const tx = p[2 * b] - p[2 * a];
    const l = Math.hypot(tx, p[2 * b + 1] - p[2 * a + 1]);
    return l > 1e-9 ? Math.abs(tx) / l : 1;
  };
  const tAt = (x: number, y: number, cos: number) =>
    (APEX_SHARE * halfWidth(x, y, cos)) / d;
  const points: number[] = [p[0], p[1]];
  for (let i = 1; i < n; i++) {
    const ax = p[2 * i - 2];
    const ay = p[2 * i - 1];
    const bx = p[2 * i];
    const by = p[2 * i + 1];
    const len = Math.hypot(bx - ax, by - ay);
    const ta = tAt(ax, ay, cosAt(i - 1));
    const tb = tAt(bx, by, cosAt(i));
    if (len > RAMP_MIN_SPLIT && Math.min(ta, tb) < KNEE_END) {
      // The share of the segment the ease runs over; the points spread short
      // of its end, so the count is the same either way.
      const reach =
        tb > ta && tb > KNEE_END
          ? Math.max(0, Math.min(1, (KNEE_END - ta) / (tb - ta)))
          : 1;
      const over = reach < 1 ? RAMP_STEPS : RAMP_STEPS + 1;
      for (let k = 1; k <= RAMP_STEPS; k++) {
        const u = (reach * k) / over;
        points.push(ax + (bx - ax) * u, ay + (by - ay) * u);
      }
    }
    points.push(bx, by);
  }
  const m = points.length >> 1;
  const inset = new Array<number>(m);
  let widest = 0;
  for (let i = 0; i < m; i++) {
    const a = Math.max(0, i - 1);
    const b = Math.min(m - 1, i + 1);
    const tx = points[2 * b] - points[2 * a];
    const l = Math.hypot(tx, points[2 * b + 1] - points[2 * a + 1]);
    const w = halfWidth(
      points[2 * i],
      points[2 * i + 1],
      l > 1e-9 ? Math.abs(tx) / l : 1
    );
    widest = Math.max(widest, w);
    inset[i] = d * ramp((APEX_SHARE * w) / d);
  }
  return { points, inset, widest };
}

/**
 * A band's two edges (flat, x ascending, the upper above the lower on screen)
 * each moved into the band by `d`: the edges of a dotted outline whose round
 * dots, `2d` across, lie flush inside the band. Where the band is too narrow
 * for that (a cone's apex) the edges reach back to the apex, each moving in by
 * a ramp that eases onto `d`, so dots are laid whole from the apex and are
 * flush a few dots out. The same two runs bound the inset band's fill. Each is
 * cut at the band's own right end.
 *
 * @param upper The upper edge.
 * @param lower The lower edge.
 * @param d The inset: half the dot's width.
 * @returns The edges, or null where the band is nowhere wider than `2d`.
 */
export function insetBand(
  upper: Flat,
  lower: Flat,
  d: number
): { upper: number[]; lower: number[] } | null {
  if (upper.length < 4 || lower.length < 4) {
    return null;
  }
  if (!(d > 0)) {
    return { upper: [...upper], lower: [...lower] };
  }
  const xEnd = Math.min(upper[upper.length - 2], lower[lower.length - 2]);
  const up = rampedEdge(upper, lower, d, 1);
  const down = rampedEdge(lower, upper, d, -1);
  if (!(Math.max(up.widest, down.widest) > d)) {
    return null;
  }
  return {
    upper: clipRight(offsetPolyline(up.points, up.inset, 1), xEnd),
    lower: clipRight(offsetPolyline(down.points, down.inset, -1), xEnd),
  };
}
