/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/**
 * Any icon's drawing at another line weight, from its geometry as drawn.
 *
 * Icons draw their lines two ways: as strokes (`stroke-width` 2) and as
 * filled outlines whose 2-unit weight is part of the shape (rings, Carbon's
 * own outlines). `thinShapes` moves every line's two edges toward its
 * centerline by the same distance `e` (half the weight given up), so a line
 * keeps its centerline and every line loses the same weight, as a thinner
 * stroke along the same centerline would draw it:
 *  - a stroke's width drops by 2e;
 *  - a filled shape keeps every point at least e inside it (eroded by e).
 *    Corners stay sharp, inside ones as a miter join keeps them (past the
 *    miter limit they round). A square line end that ends in the open keeps
 *    its place. Shapes that overlap or abut (one line drawn in two keyed
 *    parts) thin as one, so no seam opens where they meet; each keeps its
 *    own part. Hairline gaps between parts (drawn a hair short of one
 *    another) are closed first, not opened up.
 * A negative e grows the lines instead.
 *
 * The method: flatten the outline (curves to within FLAT, far below a pixel
 * at any size), weld what meets, and take the union's outline. Each edge
 * moved e inward and an arc about each inside corner are the only places
 * the new outline can run; split where they cross, the parts exactly e from
 * the outline are kept and chained into loops. Results are cached by the
 * drawing, so a still frame costs a lookup.
 */
import type { ShapeAttrs, Shapes } from './shapes';

type P = { x: number; y: number };
/** A segment a → b, or an arc about c of radius r from angle t0 through dt (|dt| < π). */
type Piece =
  | { arc: false; a: P; b: P }
  | {
      arc: true;
      a: P;
      b: P;
      c: P;
      r: number;
      t0: number;
      dt: number;
      /** A whole inside-corner arc's miter point: drawn as two edges meeting there. */
      m?: P;
    };

/** Curves are flattened to within this distance (grid units). */
const FLAT = 0.005;
/** Points closer than this are one point. */
const SNAP = 1e-7;
const TAU = 2 * Math.PI;

// ── Parsing ──────────────────────────────────────────────────────────────────

type Mat = [number, number, number, number, number, number];
const ID: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Mat, x: number, y: number): P => ({
  x: m[0] * x + m[2] * y + m[4],
  y: m[1] * x + m[3] * y + m[5],
});

/** An SVG transform list as a matrix. */
function parseTransform(t: string): Mat {
  let m = ID;
  for (const [, fn, args] of t.matchAll(/(\w+)\s*\(([^)]*)\)/g)) {
    const v = (args.match(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? []).map(
      Number
    );
    let n: Mat = ID;
    if (fn === 'translate') {
      n = [1, 0, 0, 1, v[0] ?? 0, v[1] ?? 0];
    } else if (fn === 'scale') {
      n = [v[0], 0, 0, v[1] ?? v[0], 0, 0];
    } else if (fn === 'rotate') {
      const a = ((v[0] ?? 0) * Math.PI) / 180;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const [cx, cy] = [v[1] ?? 0, v[2] ?? 0];
      n = [c, s, -s, c, cx - c * cx + s * cy, cy - s * cx - c * cy];
    } else if (fn === 'matrix') {
      n = v.slice(0, 6) as Mat;
    } else if (fn === 'skewX') {
      n = [1, 0, Math.tan((v[0] * Math.PI) / 180), 1, 0, 0];
    } else if (fn === 'skewY') {
      n = [1, Math.tan((v[0] * Math.PI) / 180), 0, 1, 0, 0];
    }
    m = mul(m, n);
  }
  return m;
}

/** Steps for a curve whose points stray at most `dev` from its chord per unit², to within FLAT. */
const steps = (n: number) => Math.max(1, Math.min(256, Math.ceil(n)));

/** An arc's flattening: points after the start along an ellipse arc (SVG endpoint form). */
function arcPoints(
  x0: number,
  y0: number,
  rx: number,
  ry: number,
  rot: number,
  large: boolean,
  sweep: boolean,
  x: number,
  y: number,
  out: [number, number][]
): void {
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  if (rx < 1e-12 || ry < 1e-12 || (x0 === x && y0 === y)) {
    out.push([x, y]);
    return;
  }
  const phi = (rot * Math.PI) / 180;
  const [c, s] = [Math.cos(phi), Math.sin(phi)];
  const dx = (x0 - x) / 2;
  const dy = (y0 - y) / 2;
  const x1 = c * dx + s * dy;
  const y1 = -s * dx + c * dy;
  const lam = (x1 * x1) / (rx * rx) + (y1 * y1) / (ry * ry);
  if (lam > 1) {
    rx *= Math.sqrt(lam);
    ry *= Math.sqrt(lam);
  }
  const num = rx * rx * ry * ry - rx * rx * y1 * y1 - ry * ry * x1 * x1;
  const den = rx * rx * y1 * y1 + ry * ry * x1 * x1;
  let k = Math.sqrt(Math.max(0, num / den));
  if (large === sweep) {
    k = -k;
  }
  const cx1 = (k * rx * y1) / ry;
  const cy1 = (-k * ry * x1) / rx;
  const cx = c * cx1 - s * cy1 + (x0 + x) / 2;
  const cy = s * cx1 + c * cy1 + (y0 + y) / 2;
  const ang = (ux: number, uy: number) => Math.atan2(uy, ux);
  const t0 = ang((x1 - cx1) / rx, (y1 - cy1) / ry);
  let dt = ang((-x1 - cx1) / rx, (-y1 - cy1) / ry) - t0;
  if (sweep && dt < 0) {
    dt += TAU;
  } else if (!sweep && dt > 0) {
    dt -= TAU;
  }
  const r = Math.max(rx, ry);
  const n = steps(Math.abs(dt) / (2 * Math.acos(Math.max(-1, 1 - FLAT / r))));
  for (let i = 1; i < n; i++) {
    const t = t0 + (dt * i) / n;
    const [ex, ey] = [rx * Math.cos(t), ry * Math.sin(t)];
    out.push([c * ex - s * ey + cx, s * ex + c * ey + cy]);
  }
  out.push([x, y]);
}

/** A path's subpaths as closed point rings (any SVG path data). */
export function pathRings(d: string): [number, number][][] {
  const tk = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  const rings: [number, number][][] = [];
  let ring: [number, number][] = [];
  let i = 0;
  let cmd = '';
  let [x, y, sx, sy] = [0, 0, 0, 0];
  // The last control point, for S and T.
  let [qx, qy] = [0, 0];
  let prev = '';
  const n = () => Number(tk[i++]);
  const close = () => {
    if (ring.length > 2) {
      rings.push(ring);
    }
    ring = [];
  };
  while (i < tk.length) {
    if (/[a-zA-Z]/.test(tk[i])) {
      cmd = tk[i++];
    } else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    const C = cmd.toUpperCase();
    if (C === 'Z') {
      close();
      [x, y] = [sx, sy];
      prev = 'Z';
      cmd = '';
      continue;
    }
    if (i >= tk.length) {
      break;
    }
    // A drawing command straight after Z starts its subpath at the last start.
    if (C !== 'M' && !ring.length) {
      ring.push([x, y]);
    }
    switch (C) {
      case 'M':
        close();
        [x, y] = [ox + n(), oy + n()];
        [sx, sy] = [x, y];
        ring.push([x, y]);
        cmd = rel ? 'l' : 'L';
        break;
      case 'L':
        [x, y] = [ox + n(), oy + n()];
        ring.push([x, y]);
        break;
      case 'H':
        x = ox + n();
        ring.push([x, y]);
        break;
      case 'V':
        y = oy + n();
        ring.push([x, y]);
        break;
      case 'C':
      case 'S': {
        let [ax, ay] = [x, y];
        if (C === 'C') {
          [ax, ay] = [ox + n(), oy + n()];
        } else if (prev === 'C' || prev === 'S') {
          [ax, ay] = [2 * x - qx, 2 * y - qy];
        }
        const [bx, by] = [ox + n(), oy + n()];
        const [ex, ey] = [ox + n(), oy + n()];
        const dd = Math.max(
          Math.hypot(x - 2 * ax + bx, y - 2 * ay + by),
          Math.hypot(ax - 2 * bx + ex, ay - 2 * by + ey)
        );
        const k = steps(Math.sqrt((0.75 * dd) / FLAT));
        for (let j = 1; j <= k; j++) {
          const t = j / k;
          const u = 1 - t;
          ring.push([
            u * u * u * x +
              3 * u * u * t * ax +
              3 * u * t * t * bx +
              t * t * t * ex,
            u * u * u * y +
              3 * u * u * t * ay +
              3 * u * t * t * by +
              t * t * t * ey,
          ]);
        }
        [qx, qy] = [bx, by];
        [x, y] = [ex, ey];
        break;
      }
      case 'Q':
      case 'T': {
        let [ax, ay] = [x, y];
        if (C === 'Q') {
          [ax, ay] = [ox + n(), oy + n()];
        } else if (prev === 'Q' || prev === 'T') {
          [ax, ay] = [2 * x - qx, 2 * y - qy];
        }
        const [ex, ey] = [ox + n(), oy + n()];
        const dd = Math.hypot(x - 2 * ax + ex, y - 2 * ay + ey);
        const k = steps(Math.sqrt((0.25 * dd) / FLAT));
        for (let j = 1; j <= k; j++) {
          const t = j / k;
          const u = 1 - t;
          ring.push([
            u * u * x + 2 * u * t * ax + t * t * ex,
            u * u * y + 2 * u * t * ay + t * t * ey,
          ]);
        }
        [qx, qy] = [ax, ay];
        [x, y] = [ex, ey];
        break;
      }
      case 'A': {
        const [rx, ry, rot, large, sweep] = [n(), n(), n(), n(), n()];
        const [ex, ey] = [ox + n(), oy + n()];
        arcPoints(x, y, rx, ry, rot, !!large, !!sweep, ex, ey, ring);
        [x, y] = [ex, ey];
        break;
      }
      default:
        i = tk.length;
    }
    prev = C;
  }
  close();
  return rings;
}

/** A shape's outline as rings in the icon's grid (its transform applied), or null when it isn't a filled shape this reads. */
export function shapeRings(s: ShapeAttrs): [number, number][][] | null {
  const tag = String(s.tag ?? 'path');
  const num = (k: string) => Number(s[k] ?? 0);
  let d: string;
  if (tag === 'path') {
    d = String(s.d ?? '');
  } else if (tag === 'circle' || tag === 'ellipse') {
    const [cx, cy] = [num('cx'), num('cy')];
    const rx = tag === 'circle' ? num('r') : num('rx');
    const ry = tag === 'circle' ? num('r') : num('ry');
    d =
      rx > 0 && ry > 0
        ? `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}Z`
        : '';
  } else if (tag === 'rect') {
    const [x, y, w, h] = [num('x'), num('y'), num('width'), num('height')];
    let rx = s.rx === undefined ? num('ry') : num('rx');
    let ry = s.ry === undefined ? rx : num('ry');
    rx = Math.min(Math.max(rx, 0), w / 2);
    ry = Math.min(Math.max(ry, 0), h / 2);
    d =
      w > 0 && h > 0
        ? `M${x + rx} ${y}H${x + w - rx}A${rx} ${ry} 0 0 1 ${x + w} ${y + ry}V${y + h - ry}A${rx} ${ry} 0 0 1 ${x + w - rx} ${y + h}H${x + rx}A${rx} ${ry} 0 0 1 ${x} ${y + h - ry}V${y + ry}A${rx} ${ry} 0 0 1 ${x + rx} ${y}Z`
        : '';
  } else if (tag === 'polygon') {
    d = `M${String(s.points ?? '')}Z`;
  } else {
    return null;
  }
  const rings = pathRings(d);
  if (s.transform) {
    const m = parseTransform(String(s.transform));
    for (const r of rings) {
      for (const p of r) {
        const q = apply(m, p[0], p[1]);
        [p[0], p[1]] = [q.x, q.y];
      }
    }
  }
  return rings;
}

/** Ring points within this of the simplified ring are dropped (outlines drawn as many short steps). */
const SIMPLIFY = 0.005;

/** A closed ring with the points that hardly bend it dropped (Douglas–Peucker, to within SIMPLIFY). */
function simplify(ring: P[]): P[] {
  const n = ring.length;
  if (n < 5) {
    return ring;
  }
  const keep = new Uint8Array(n);
  // Split the closed ring at its first point and the point farthest from it.
  let far = 0;
  let best = -1;
  for (let i = 1; i < n; i++) {
    const d = (ring[i].x - ring[0].x) ** 2 + (ring[i].y - ring[0].y) ** 2;
    if (d > best) {
      best = d;
      far = i;
    }
  }
  keep[0] = keep[far] = 1;
  const stack: [number, number][] = [
    [0, far],
    [far, n],
  ];
  const lim = SIMPLIFY * SIMPLIFY;
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const pa = ring[a];
    const pb = ring[b % n];
    let at = -1;
    let worst = lim;
    for (let i = a + 1; i < b; i++) {
      const d = segDist2(ring[i], pa, pb);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at >= 0) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return ring.filter((_, i) => keep[i]);
}

/**
 * A square line end stays where it is: a line drawn as a filled outline ends
 * in a short edge as wide as the icon's line (2) between two long sides that
 * run opposite ways. That edge moves out by e, so the thinning brings it back
 * to the line's end, as a stroke's butt cap ends with its centerline. (A dot,
 * whose sides are as short as its end, thins all round.)
 */
function keepEnds(
  ring: P[],
  e: number,
  covered: (p: P) => boolean,
  reach?: (m: P, d: { x: number; y: number }) => number
): P[] {
  const n = ring.length;
  if (n < 4) {
    return ring;
  }
  let out = ring;
  const dir = (a: P, b: P) => {
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    return { x: (b.x - a.x) / l, y: (b.y - a.y) / l, l };
  };
  for (let i = 0; i < n; i++) {
    const [p0, p1, p2, p3] = [0, 1, 2, 3].map((k) => ring[(i + k) % n]);
    const before = dir(p0, p1);
    const end = dir(p1, p2);
    const after = dir(p2, p3);
    // A line's end: an edge between two long sides that run opposite ways.
    if (
      before.l >= 2.5 &&
      after.l >= 2.5 &&
      before.x * after.x + before.y * after.y < -0.995 &&
      end.l < 2 * ICON_LINE
    ) {
      // A square end in the open moves out by e (and thins back to where it was). An end, square or
      // cut at an angle, that runs into another line runs on to that line's middle (`reach`), so
      // thinned it ends on the other's centerline.
      const square =
        Math.abs(end.l - 2) < 0.1 &&
        Math.abs(before.x * end.x + before.y * end.y) < 0.1;
      const move =
        square && open(p1, p2, before, e, covered)
          ? e
          : (reach?.({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, before) ??
            0);
      if (!move) {
        continue;
      }
      // Out along the line, past its end, unless that would cross the outline's own edges.
      const q1 = { x: p1.x + before.x * move, y: p1.y + before.y * move };
      const q2 = { x: p2.x + before.x * move, y: p2.y + before.y * move };
      const moved: [P, P][] = [
        [p0, q1],
        [q1, q2],
        [q2, p3],
      ];
      let crosses = false;
      for (let k = 0; k < n && !crosses; k++) {
        const j = (k - i + n) % n;
        if (j <= 2 || j === n - 1) {
          continue;
        }
        const a = out[k];
        const b = out[(k + 1) % n];
        crosses = moved.some(([c, d]) => properCross(a, b, c, d));
      }
      if (!crosses) {
        out = out === ring ? ring.slice() : out;
        out[(i + 1) % n] = q1;
        out[(i + 2) % n] = q2;
      }
    }
  }
  return out;
}

/**
 * Whether nothing is drawn past the end p1–p2 (running along `d`) within
 * twice e: room for the end to move out by e and still thin back alone, not
 * joined to what lies beyond.
 */
function open(
  p1: P,
  p2: P,
  d: { x: number; y: number },
  e: number,
  covered: (p: P) => boolean
): boolean {
  for (const t of [0.05, 0.5, 0.95]) {
    for (const k of [0.1, e, 2 * e + WELD]) {
      if (
        covered({
          x: p1.x + (p2.x - p1.x) * t + d.x * k,
          y: p1.y + (p2.y - p1.y) * t + d.y * k,
        })
      ) {
        return false;
      }
    }
  }
  return true;
}

/** Whether p lies inside triangle abc. */
function inTriangle(p: P, a: P, b: P, c: P): boolean {
  const o = (u: P, v: P) =>
    (v.x - u.x) * (p.y - u.y) - (v.y - u.y) * (p.x - u.x);
  const [d1, d2, d3] = [o(a, b), o(b, c), o(c, a)];
  return (d1 >= 0 && d2 >= 0 && d3 >= 0) || (d1 <= 0 && d2 <= 0 && d3 <= 0);
}

/** Whether segments ab and cd cross (not just touch). */
function properCross(a: P, b: P, c: P, d: P): boolean {
  const o = (p: P, q: P, r: P) =>
    (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const [d1, d2, d3, d4] = [o(a, b, c), o(a, b, d), o(c, d, a), o(c, d, b)];
  return d1 * d2 < 0 && d3 * d4 < 0;
}

// ── Geometry ────────────────────────────────────────────────────────────────

const angleOf = (pc: Piece & { arc: true }, p: P) =>
  Math.atan2(p.y - pc.c.y, p.x - pc.c.x);

/** Where angle `t` falls along an arc, 0 to 1 (outside: < 0 or > 1). */
function arcParam(pc: Piece & { arc: true }, t: number): number {
  let u = (t - pc.t0) * Math.sign(pc.dt);
  u = ((u % TAU) + TAU) % TAU;
  // Just short of the start: a hair before 0, not a full turn on.
  if (u > TAU - 1e-9) {
    u -= TAU;
  }
  return u / Math.abs(pc.dt);
}

function pointAt(pc: Piece, u: number): P {
  if (!pc.arc) {
    return {
      x: pc.a.x + (pc.b.x - pc.a.x) * u,
      y: pc.a.y + (pc.b.y - pc.a.y) * u,
    };
  }
  const t = pc.t0 + pc.dt * u;
  return { x: pc.c.x + pc.r * Math.cos(t), y: pc.c.y + pc.r * Math.sin(t) };
}

function box(pc: Piece): [number, number, number, number] {
  if (!pc.arc) {
    return [
      Math.min(pc.a.x, pc.b.x),
      Math.min(pc.a.y, pc.b.y),
      Math.max(pc.a.x, pc.b.x),
      Math.max(pc.a.y, pc.b.y),
    ];
  }
  // Arcs here are short: their chord box grown by the sagitta is enough.
  const sag = pc.r * (1 - Math.cos(Math.abs(pc.dt) / 2)) + 1e-9;
  return [
    Math.min(pc.a.x, pc.b.x) - sag,
    Math.min(pc.a.y, pc.b.y) - sag,
    Math.max(pc.a.x, pc.b.x) + sag,
    Math.max(pc.a.y, pc.b.y) + sag,
  ];
}

const EPS = 1e-10;

/** Where two pieces meet: [u along p, u along q, the point]. */
function meet(p: Piece, q: Piece): [number, number, P][] {
  if (!p.arc && !q.arc) {
    return meetSegs(p, q);
  }
  if (p.arc && q.arc) {
    return meetArcs(p, q);
  }
  const [s, a] = (p.arc ? [q, p] : [p, q]) as [
    Piece & { arc: false },
    Piece & { arc: true },
  ];
  const hits = meetSegArc(s, a);
  return p.arc ? hits.map(([u, v, pt]) => [v, u, pt]) : hits;
}

function meetSegs(
  p: Piece & { arc: false },
  q: Piece & { arc: false }
): [number, number, P][] {
  const rx = p.b.x - p.a.x;
  const ry = p.b.y - p.a.y;
  const sx = q.b.x - q.a.x;
  const sy = q.b.y - q.a.y;
  const den = rx * sy - ry * sx;
  const qpx = q.a.x - p.a.x;
  const qpy = q.a.y - p.a.y;
  const lr = Math.hypot(rx, ry);
  const ls = Math.hypot(sx, sy);
  if (lr < EPS || ls < EPS) {
    return [];
  }
  if (Math.abs(den) <= 1e-12 * lr * ls) {
    // Parallel: only collinear overlap matters (its ends split both).
    if (Math.abs(qpx * ry - qpy * rx) / lr > SNAP) {
      return [];
    }
    const out: [number, number, P][] = [];
    const along = (pt: P, o: P, dx: number, dy: number, l2: number) =>
      ((pt.x - o.x) * dx + (pt.y - o.y) * dy) / l2;
    for (const pt of [q.a, q.b]) {
      const u = along(pt, p.a, rx, ry, lr * lr);
      if (u > EPS && u < 1 - EPS) {
        out.push([u, pt === q.a ? 0 : 1, pt]);
      }
    }
    for (const pt of [p.a, p.b]) {
      const v = along(pt, q.a, sx, sy, ls * ls);
      if (v > EPS && v < 1 - EPS) {
        out.push([pt === p.a ? 0 : 1, v, pt]);
      }
    }
    return out;
  }
  const u = (qpx * sy - qpy * sx) / den;
  const v = (qpx * ry - qpy * rx) / den;
  const tu = SNAP / lr;
  const tv = SNAP / ls;
  if (u < -tu || u > 1 + tu || v < -tv || v > 1 + tv) {
    return [];
  }
  const uc = Math.min(1, Math.max(0, u));
  const vc = Math.min(1, Math.max(0, v));
  // An end on the other: the end itself is the point (so loops share it).
  const pt =
    uc === 0
      ? p.a
      : uc === 1
        ? p.b
        : vc === 0
          ? q.a
          : vc === 1
            ? q.b
            : pointAt(p, uc);
  return [[uc, vc, pt]];
}

function meetSegArc(
  s: Piece & { arc: false },
  a: Piece & { arc: true }
): [number, number, P][] {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const fx = s.a.x - a.c.x;
  const fy = s.a.y - a.c.y;
  const A = dx * dx + dy * dy;
  if (A < EPS * EPS) {
    return [];
  }
  const B = 2 * (fx * dx + fy * dy);
  const Cc = fx * fx + fy * fy - a.r * a.r;
  let disc = B * B - 4 * A * Cc;
  if (disc < 0) {
    if (disc < -1e-12 * A) {
      return [];
    }
    disc = 0;
  }
  const sq = Math.sqrt(disc);
  const out: [number, number, P][] = [];
  const tol = SNAP / Math.sqrt(A);
  for (const u of disc === 0
    ? [-B / (2 * A)]
    : [(-B - sq) / (2 * A), (-B + sq) / (2 * A)]) {
    if (u < -tol || u > 1 + tol) {
      continue;
    }
    const uc = Math.min(1, Math.max(0, u));
    const pt = uc === 0 ? s.a : uc === 1 ? s.b : pointAt(s, uc);
    const v = arcParam(a, angleOf(a, pt));
    const vt = SNAP / (a.r * Math.abs(a.dt));
    if (v < -vt || v > 1 + vt) {
      continue;
    }
    const vc = Math.min(1, Math.max(0, v));
    out.push([uc, vc, vc === 0 ? a.a : vc === 1 ? a.b : pt]);
  }
  return out;
}

function meetArcs(
  p: Piece & { arc: true },
  q: Piece & { arc: true }
): [number, number, P][] {
  const dx = q.c.x - p.c.x;
  const dy = q.c.y - p.c.y;
  const d = Math.hypot(dx, dy);
  if (d < EPS || d > p.r + q.r + SNAP || d < Math.abs(p.r - q.r) - SNAP) {
    return [];
  }
  const a = (d * d + p.r * p.r - q.r * q.r) / (2 * d);
  const h = Math.sqrt(Math.max(0, p.r * p.r - a * a));
  const mx = p.c.x + (a * dx) / d;
  const my = p.c.y + (a * dy) / d;
  const pts: P[] =
    h < SNAP
      ? [{ x: mx, y: my }]
      : [
          { x: mx + (h * dy) / d, y: my - (h * dx) / d },
          { x: mx - (h * dy) / d, y: my + (h * dx) / d },
        ];
  const out: [number, number, P][] = [];
  for (const pt of pts) {
    const u = arcParam(p, angleOf(p, pt));
    const v = arcParam(q, angleOf(q, pt));
    const ut = SNAP / (p.r * Math.abs(p.dt));
    const vt = SNAP / (q.r * Math.abs(q.dt));
    if (u < -ut || u > 1 + ut || v < -vt || v > 1 + vt) {
      continue;
    }
    const uc = Math.min(1, Math.max(0, u));
    const vc = Math.min(1, Math.max(0, v));
    out.push([
      uc,
      vc,
      uc === 0 ? p.a : uc === 1 ? p.b : vc === 0 ? q.a : vc === 1 ? q.b : pt,
    ]);
  }
  return out;
}

/** A uniform grid over boxes, for finding what is near what. */
class Grid {
  private cells = new Map<number, number[]>();
  constructor(
    private x0: number,
    private y0: number,
    private size: number
  ) {}
  private key(i: number, j: number) {
    return i * 65536 + j;
  }
  private range(b: readonly number[]): [number, number, number, number] {
    const s = this.size;
    return [
      Math.floor((b[0] - this.x0) / s),
      Math.floor((b[1] - this.y0) / s),
      Math.floor((b[2] - this.x0) / s),
      Math.floor((b[3] - this.y0) / s),
    ];
  }
  add(id: number, b: readonly number[]): void {
    const [i0, j0, i1, j1] = this.range(b);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const k = this.key(i, j);
        const c = this.cells.get(k);
        if (c) {
          c.push(id);
        } else {
          this.cells.set(k, [id]);
        }
      }
    }
  }
  /** Ids whose cells touch box `b` (each once; `seen` is scratch, cleared by the caller's stamp). */
  near(
    b: readonly number[],
    seen: Int32Array,
    stamp: number,
    out: number[]
  ): void {
    out.length = 0;
    const [i0, j0, i1, j1] = this.range(b);
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const c = this.cells.get(this.key(i, j));
        if (!c) {
          continue;
        }
        for (const id of c) {
          if (seen[id] !== stamp) {
            seen[id] = stamp;
            out.push(id);
          }
        }
      }
    }
  }
}

/**
 * Every piece split wherever it meets another (shared points at the splits);
 * `src` gets each part's source index, `touched` every point where two meet.
 */
function splitAll(
  pieces: Piece[],
  src: number[] = [],
  touched?: Set<P>
): Piece[] {
  const n = pieces.length;
  src.length = 0;
  if (!n) {
    return [];
  }
  const boxes = pieces.map(box);
  let [x0, y0] = [Infinity, Infinity];
  let ext = 0;
  for (const b of boxes) {
    x0 = Math.min(x0, b[0]);
    y0 = Math.min(y0, b[1]);
    ext += Math.max(b[2] - b[0], b[3] - b[1]);
  }
  // Cells about twice a typical piece: few pieces share one.
  const grid = new Grid(
    x0 - 1,
    y0 - 1,
    Math.max(0.1, Math.min(4, (2 * ext) / n))
  );
  boxes.forEach((b, i) => grid.add(i, grow(b, SNAP)));
  const cuts: [number, P][][] = pieces.map(() => []);
  const seen = new Int32Array(n).fill(-1);
  const near: number[] = [];
  for (let i = 0; i < n; i++) {
    grid.near(grow(boxes[i], SNAP), seen, i, near);
    for (const j of near) {
      if (j <= i || !overlaps(boxes[i], boxes[j])) {
        continue;
      }
      for (const [u, v, pt] of meet(pieces[i], pieces[j])) {
        cuts[i].push([u, pt]);
        cuts[j].push([v, pt]);
        touched?.add(pt);
      }
    }
  }
  const out: Piece[] = [];
  pieces.forEach((pc, i) => {
    const cs = cuts[i]
      .filter(([u]) => u > 1e-12 && u < 1 - 1e-12)
      .sort((a, b) => a[0] - b[0]);
    let [u0, p0] = [0, pc.a];
    for (const [u, pt] of [...cs, [1, pc.b] as [number, P]]) {
      if (u - u0 < 1e-12 || (pt === p0 && u < 1)) {
        continue;
      }
      out.push(sub(pc, u0, u, p0, pt));
      src.push(i);
      [u0, p0] = [u, pt];
    }
  });
  return out;
}

const grow = (b: readonly number[], m: number) => [
  b[0] - m,
  b[1] - m,
  b[2] + m,
  b[3] + m,
];
const overlaps = (a: readonly number[], b: readonly number[]) =>
  a[0] <= b[2] + SNAP &&
  b[0] <= a[2] + SNAP &&
  a[1] <= b[3] + SNAP &&
  b[1] <= a[3] + SNAP;

function sub(pc: Piece, u0: number, u1: number, a: P, b: P): Piece {
  if (!pc.arc) {
    return { arc: false, a, b };
  }
  if (u0 === 0 && u1 === 1) {
    // Whole: it keeps its miter point.
    return { ...pc, a, b };
  }
  return {
    arc: true,
    a,
    b,
    c: pc.c,
    r: pc.r,
    t0: pc.t0 + pc.dt * u0,
    dt: pc.dt * (u1 - u0),
  };
}

/** Distance from p to segment ab, squared. */
function segDist2(p: P, a: P, b: P): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  let t = l2 > 0 ? ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2 : 0;
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = a.x + dx * t - p.x;
  const ey = a.y + dy * t - p.y;
  return ex * ex + ey * ey;
}

/** A filled region: rings and their fill rule, answering "is p inside?". */
class Region {
  readonly box: [number, number, number, number];
  /** Edges by horizontal band ([ax, ay, cx, cy] runs), so a test reads only the edges at its height. */
  private bands: number[][] = [];
  private y0 = 0;
  private bandH = 1;
  constructor(
    readonly rings: P[][],
    readonly evenodd: boolean
  ) {
    let b: [number, number, number, number] = [
      Infinity,
      Infinity,
      -Infinity,
      -Infinity,
    ];
    let edges = 0;
    for (const r of rings) {
      edges += r.length;
      for (const p of r) {
        b = [
          Math.min(b[0], p.x),
          Math.min(b[1], p.y),
          Math.max(b[2], p.x),
          Math.max(b[3], p.y),
        ];
      }
    }
    this.box = b;
    const n = Math.max(1, Math.min(256, Math.ceil(edges / 8)));
    this.y0 = b[1];
    this.bandH = (b[3] - b[1]) / n || 1;
    this.bands = Array.from({ length: n }, () => []);
    for (const r of rings) {
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const a = r[j];
        const c = r[i];
        if (a.y === c.y) {
          continue;
        }
        const lo = this.band(Math.min(a.y, c.y));
        const hi = this.band(Math.max(a.y, c.y));
        for (let k = lo; k <= hi; k++) {
          this.bands[k].push(a.x, a.y, c.x, c.y);
        }
      }
    }
  }
  private band(y: number): number {
    return Math.max(
      0,
      Math.min(this.bands.length - 1, Math.floor((y - this.y0) / this.bandH))
    );
  }
  has(p: P): boolean {
    const b = this.box;
    if (p.x < b[0] || p.x > b[2] || p.y < b[1] || p.y > b[3]) {
      return false;
    }
    const e = this.bands[this.band(p.y)];
    if (!e) {
      return false;
    }
    let w = 0;
    for (let i = 0; i < e.length; i += 4) {
      const [ax, ay, cx, cy] = [e[i], e[i + 1], e[i + 2], e[i + 3]];
      if (ay <= p.y) {
        if (cy > p.y && (cx - ax) * (p.y - ay) - (p.x - ax) * (cy - ay) > 0) {
          w++;
        }
      } else if (
        cy <= p.y &&
        (cx - ax) * (p.y - ay) - (p.x - ax) * (cy - ay) < 0
      ) {
        w--;
      }
    }
    return this.evenodd ? (w & 1) === 1 : w !== 0;
  }
}

/** Merges points that are within SNAP into one object. */
class Points {
  private map = new Map<number, P[]>();
  constructor(private tol = SNAP) {}
  get(p: P): P {
    // Cells `tol` wide (at least 1e-6), keyed as one number.
    const c = Math.max(this.tol, 1e-6);
    const i = Math.floor(p.x / c) + 1e8;
    const j = Math.floor(p.y / c) + 1e8;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const q of this.map.get((i + di) * 4e8 + j + dj) ?? []) {
          if (
            q === p ||
            (Math.abs(q.x - p.x) <= this.tol && Math.abs(q.y - p.y) <= this.tol)
          ) {
            return q;
          }
        }
      }
    }
    const k = i * 4e8 + j;
    const l = this.map.get(k);
    if (l) {
      l.push(p);
    } else {
      this.map.set(k, [p]);
    }
    return p;
  }
}

/** A loop steps over a gap this small (a tenth of a pixel at 80px) rather than drop the loop. */
const BRIDGE = 0.05;
/** Loop ends this close meet (far below a pixel; above the rounding where offsets cross). */
const JOIN = 1e-4;

/** Ends within JOIN of one another, through any chain of such ends, as one point each. */
function joinEnds(pts: P[]): Map<P, P> {
  const parent = pts.map((_, i) => i);
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]));
  const cells = new Map<number, number[]>();
  const key = (i: number, j: number) => (i + 1e6) * 4e6 + j + 1e6;
  pts.forEach((p, k) => {
    const i = Math.floor(p.x / JOIN);
    const j = Math.floor(p.y / JOIN);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const m of cells.get(key(i + di, j + dj)) ?? []) {
          const q = pts[m];
          if (Math.abs(q.x - p.x) <= JOIN && Math.abs(q.y - p.y) <= JOIN) {
            parent[root(k)] = root(m);
          }
        }
      }
    }
    const c = cells.get(key(i, j));
    if (c) {
      c.push(k);
    } else {
      cells.set(key(i, j), [k]);
    }
  });
  const out = new Map<P, P>();
  pts.forEach((p, k) => out.set(p, pts[root(k)]));
  return out;
}

/** Pieces chained into closed loops by their shared ends (open chains are dropped). */
function loops(pieces: Piece[]): string {
  const one = joinEnds(pieces.flatMap((pc) => [pc.a, pc.b]));
  const ends = pieces.map((pc) => [one.get(pc.a)!, one.get(pc.b)!] as const);
  // Pieces by where they start; and a grid of starts, for stepping over a gap.
  const from = new Map<P, number[]>();
  const grid = new Map<number, number[]>();
  const cellOf = (p: P) => [Math.floor(p.x / BRIDGE), Math.floor(p.y / BRIDGE)];
  const key = (i: number, j: number) => (i + 1e5) * 2e5 + j + 1e5;
  ends.forEach(([a, b], i) => {
    // A piece shorter than JOIN is a point: the loop runs on past it.
    if (a === b) {
      return;
    }
    from.set(a, [...(from.get(a) ?? []), i]);
    const [ci, cj] = cellOf(a);
    grid.set(key(ci, cj), [...(grid.get(key(ci, cj)) ?? []), i]);
  });
  const used = new Uint8Array(pieces.length);
  /** The nearest unused piece starting within BRIDGE of p. */
  const nearest = (p: P): number | undefined => {
    const [ci, cj] = cellOf(p);
    let best: number | undefined;
    let bd = BRIDGE * BRIDGE;
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const k of grid.get(key(ci + di, cj + dj)) ?? []) {
          const q = ends[k][0];
          const d2 = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
          if (!used[k] && d2 <= bd) {
            bd = d2;
            best = k;
          }
        }
      }
    }
    return best;
  };
  let d = '';
  for (let s = 0; s < pieces.length; s++) {
    if (used[s] || ends[s][0] === ends[s][1]) {
      continue;
    }
    used[s] = 1;
    const start = ends[s][0];
    let cur = ends[s][1];
    let path = `M${f(start.x)} ${f(start.y)}${step(pieces[s], cur)}`;
    let closed = cur === start;
    while (!closed) {
      // Onward: every piece runs with the inside on its left, so a loop follows their direction.
      let next = (from.get(cur) ?? []).find((k) => !used[k]);
      if (next === undefined) {
        // A hair short of the start, or of another piece (rounding where many edges meet): step over.
        if (
          (cur.x - start.x) ** 2 + (cur.y - start.y) ** 2 <=
          BRIDGE * BRIDGE
        ) {
          closed = true;
          break;
        }
        next = nearest(cur);
        if (next === undefined) {
          break;
        }
        path += `L${f(ends[next][0].x)} ${f(ends[next][0].y)}`;
      }
      used[next] = 1;
      cur = ends[next][1];
      path += step(pieces[next], cur);
      closed = cur === start;
    }
    if (closed) {
      d += `${path}Z`;
    }
  }
  return d;
}

const f = (n: number) => String(Math.round(n * 1e4) / 1e4);

function step(pc: Piece, to: P, back = false): string {
  if (!pc.arc) {
    return `L${f(to.x)} ${f(to.y)}`;
  }
  if (pc.m) {
    return `L${f(pc.m.x)} ${f(pc.m.y)}L${f(to.x)} ${f(to.y)}`;
  }
  const sweep = pc.dt > 0 !== back ? 1 : 0;
  return `A${f(pc.r)} ${f(pc.r)} 0 0 ${sweep} ${f(to.x)} ${f(to.y)}`;
}

// ── Erosion ─────────────────────────────────────────────────────────────────

interface Part {
  key: string;
  region: Region;
}

/**
 * Parts that overlap or touch, eroded by e as one region: each part's piece
 * of the eroded whole, as path data.
 */
/** Vertices this close are one; a vertex this close to an edge lies on it. */
const WELD = 0.05;

/**
 * Parts' outlines welded: vertices within WELD become one point, and a
 * vertex within WELD of another edge is put on it. Geometry written to a few
 * decimals draws lines meant to meet a hair apart; welded, edges meant to
 * coincide share their ends exactly, so the union below is exact.
 */
function weld(parts: Part[]): Part[] {
  const cell = WELD * 4;
  const grid = new Map<number, P[]>();
  const keyOf = (x: number, y: number) =>
    (Math.floor(x / cell) + 1e5) * 2e5 + Math.floor(y / cell) + 1e5;
  const one = (p: P): P => {
    const i = Math.floor(p.x / cell);
    const j = Math.floor(p.y / cell);
    for (let di = -1; di <= 1; di++) {
      for (let dj = -1; dj <= 1; dj++) {
        for (const q of grid.get((i + di + 1e5) * 2e5 + j + dj + 1e5) ?? []) {
          if (Math.abs(q.x - p.x) <= WELD && Math.abs(q.y - p.y) <= WELD) {
            return q;
          }
        }
      }
    }
    const k = keyOf(p.x, p.y);
    const c = grid.get(k);
    if (c) {
      c.push(p);
    } else {
      grid.set(k, [p]);
    }
    return p;
  };
  // 1. One point for points that meet; repeats in a row dropped.
  const merged = parts.map((pt) =>
    pt.region.rings.map((ring) => {
      const out: P[] = [];
      for (const p of ring) {
        const q = one(p);
        if (out[out.length - 1] !== q) {
          out.push(q);
        }
      }
      while (out.length > 1 && out[0] === out[out.length - 1]) {
        out.pop();
      }
      return out;
    })
  );
  // 2. Each vertex that lies on an edge (within WELD) goes into it.
  const all: P[] = [];
  for (const c of grid.values()) {
    all.push(...c);
  }
  const vg = new Grid(-64, -64, 0.5);
  all.forEach((p, i) => vg.add(i, [p.x, p.y, p.x, p.y]));
  const seen = new Int32Array(all.length).fill(-1);
  let stamp = 0;
  const near: number[] = [];
  const welded = merged.map((rings) =>
    rings
      .map((ring) => {
        const out: P[] = [];
        for (let i = 0; i < ring.length; i++) {
          const a = ring[i];
          const b = ring[(i + 1) % ring.length];
          out.push(a);
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const l2 = dx * dx + dy * dy;
          if (l2 === 0) {
            continue;
          }
          vg.near(
            [
              Math.min(a.x, b.x) - WELD,
              Math.min(a.y, b.y) - WELD,
              Math.max(a.x, b.x) + WELD,
              Math.max(a.y, b.y) + WELD,
            ],
            seen,
            stamp++,
            near
          );
          const on: [number, P][] = [];
          for (const k of near) {
            const v = all[k];
            if (v === a || v === b) {
              continue;
            }
            const t = ((v.x - a.x) * dx + (v.y - a.y) * dy) / l2;
            if (t <= 0 || t >= 1) {
              continue;
            }
            const ex = a.x + dx * t - v.x;
            const ey = a.y + dy * t - v.y;
            if (ex * ex + ey * ey <= WELD * WELD) {
              on.push([t, v]);
            }
          }
          on.sort((u, v) => u[0] - v[0]);
          for (const [, v] of on) {
            if (out[out.length - 1] !== v) {
              out.push(v);
            }
          }
        }
        return out;
      })
      .filter((r) => r.length > 2)
  );
  return parts.map((pt, k) => ({
    key: pt.key,
    region: new Region(welded[k], pt.region.evenodd),
  }));
}

/** An icon's line weight, in grid units: the line whose outside corner a sharp inside corner faces. */
const ICON_LINE = 2;

/** Inside corners meet sharp up to this miter ratio (SVG's default limit), and round past it. */
const MITER = 4;

/** A hole narrower than about twice this (its area over its length) is a hairline. */
const THIN = 0.1;

/**
 * The outline's hairline holes: loops that run the other way round from an
 * outside edge (a hole), so narrow that their area over their length is
 * under THIN. Loops through a point where outline edges cross are left be.
 */
function hairlines(
  outline: (Piece & { arc: false })[],
  grow_: boolean
): { ring: P[]; pieces: Piece[] }[] {
  const from = new Map<P, number>();
  const degree = new Map<P, number>();
  outline.forEach((pc, i) => {
    from.set(pc.a, i);
    degree.set(pc.a, (degree.get(pc.a) ?? 0) + 1);
  });
  const seen = new Uint8Array(outline.length);
  const out: { ring: P[]; pieces: Piece[] }[] = [];
  for (let s = 0; s < outline.length; s++) {
    if (seen[s]) {
      continue;
    }
    const pieces: Piece[] = [];
    const ring: P[] = [];
    let i: number | undefined = s;
    let simple = true;
    while (i !== undefined && !seen[i]) {
      seen[i] = 1;
      pieces.push(outline[i]);
      ring.push(outline[i].a);
      if (degree.get(outline[i].b) !== 1) {
        simple = false;
      }
      i = from.get(outline[i].b);
    }
    if (!simple || i !== s) {
      continue;
    }
    let area = 0;
    let len = 0;
    for (const pc of pieces) {
      area += pc.a.x * pc.b.y - pc.b.x * pc.a.y;
      len += Math.hypot(pc.b.x - pc.a.x, pc.b.y - pc.a.y);
    }
    area /= 2;
    // Inside on the left: an outside loop has positive area, a hole negative (growing: the other way).
    const hole = grow_ ? area > 0 : area < 0;
    if (hole && Math.abs(area) / len < THIN) {
      out.push({ ring, pieces });
    }
  }
  return out;
}

function erodeCluster(input: Part[], e: number, whole = false): string[] {
  const parts = weld(input);
  const grow_ = e < 0;
  const r = Math.abs(e);
  const inUnion = (p: P) => parts.some((pt) => pt.region.has(p));
  // 1. The union's outline: every edge split where it meets another, kept where one side is in and the other out.
  const edges: Piece[] = [];
  const ringOf: number[] = [];
  let rings = 0;
  for (const pt of parts) {
    // A part's edges that run both ways between the same two points are inside it (their windings cancel).
    const back = new Map<P, Map<P, number>>();
    for (const ring of pt.region.rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const m = back.get(a) ?? new Map<P, number>();
        back.set(a, m.set(b, (m.get(b) ?? 0) + 1));
      }
    }
    const runs = (a: P, b: P) => back.get(a)?.get(b) ?? 0;
    for (const ring of pt.region.rings) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        if ((a.x !== b.x || a.y !== b.y) && runs(a, b) !== runs(b, a)) {
          edges.push({ arc: false, a, b });
          ringOf.push(rings);
        }
      }
      rings++;
    }
  }
  const src: number[] = [];
  const touched = new Set<P>();
  const split = splitAll(edges, src, touched) as (Piece & { arc: false })[];
  const outline: (Piece & { arc: false })[] = [];
  const pts = new Points();
  const dup = new Map<P, P[]>();
  // Along a run of a ring's edges, which side is in changes only where it touches another edge: test there,
  // and wherever the run breaks (a new ring, or edges left out above).
  let ring = -1;
  let last: P | undefined;
  let left = false;
  let right = false;
  for (let i = 0; i < split.length; i++) {
    const pc = split[i];
    const dx = pc.b.x - pc.a.x;
    const dy = pc.b.y - pc.a.y;
    const l = Math.hypot(dx, dy);
    if (l < SNAP) {
      ring = -1;
      continue;
    }
    if (ringOf[src[i]] !== ring || pc.a !== last || touched.has(pc.a)) {
      ring = ringOf[src[i]];
      const m = pointAt(pc, 0.5);
      const off = Math.min(1e-5, l / 4);
      left = inUnion({ x: m.x - (dy / l) * off, y: m.y + (dx / l) * off });
      right = inUnion({ x: m.x + (dy / l) * off, y: m.y - (dx / l) * off });
    }
    last = pc.b;
    if (left === right) {
      continue;
    }
    // The side the new edge moves to on the left: the inside to erode, the outside to grow.
    let a = pts.get(pc.a);
    let b = pts.get(pc.b);
    if (left === grow_) {
      [a, b] = [b, a];
    }
    // Edges that coincide (parts drawn over one another) are one edge.
    if (!(dup.get(a) ?? []).includes(b)) {
      dup.set(a, [...(dup.get(a) ?? []), b]);
      outline.push({ arc: false, a, b });
    }
  }
  if (!outline.length) {
    return parts.map(() => '');
  }
  // Hairline holes (narrower than THIN: parts drawn a hair short of one another) are filled, not opened up.
  const holes = hairlines(outline, grow_);
  if (holes.length) {
    const gone = new Set(holes.flatMap((h) => h.pieces));
    for (let i = outline.length - 1; i >= 0; i--) {
      if (gone.has(outline[i])) {
        outline.splice(i, 1);
      }
    }
    if (!outline.length) {
      return parts.map(() => '');
    }
  }
  const filled = holes.map((h) => new Region([h.ring], false));
  const inAll = (p: P) => inUnion(p) || filled.some((h) => h.has(p));
  // 2. The candidates: each outline edge moved r to its left, and an arc about each corner that turns right.
  //    Where more than one edge leaves a point (outlines that touch), a whole circle about it: what of it
  //    lies r from the outline is kept below, whichever edges meet there.
  const from = new Map<P, number>();
  const outs = new Map<P, number>();
  const ins = new Map<P, number>();
  outline.forEach((pc, i) => {
    from.set(pc.a, i);
    outs.set(pc.a, (outs.get(pc.a) ?? 0) + 1);
    ins.set(pc.b, (ins.get(pc.b) ?? 0) + 1);
  });
  const off = outline.map((pc) => {
    const dx = pc.b.x - pc.a.x;
    const dy = pc.b.y - pc.a.y;
    const l = Math.hypot(dx, dy);
    const [nx, ny] = [(-dy / l) * r, (dx / l) * r];
    return {
      dir: [dx / l, dy / l] as const,
      a: { x: pc.a.x + nx, y: pc.a.y + ny },
      b: { x: pc.b.x + nx, y: pc.b.y + ny },
    };
  });
  const cand: Piece[] = [];
  // The outline's points, by unit cell, for finding a rounded outside corner.
  const outlinePts = new Map<number, P[]>();
  const cellKey = (x: number, y: number) =>
    (Math.floor(x) + 512) * 1024 + Math.floor(y) + 512;
  for (const pc of outline) {
    const k = cellKey(pc.a.x, pc.a.y);
    outlinePts.set(k, [...(outlinePts.get(k) ?? []), pc.a]);
  }
  /**
   * Whether a line's outside corner across from inside corner v is sharp. An icon line (ICON_LINE wide)
   * rounded at the corner is rounded about v: a run of its outline lies a line's width from v, all the
   * way round the corner. A sharp corner, or a line meeting another, touches that circle at a point at
   * most; then the inside corner stays sharp too.
   */
  const sharpOutside = (v: P, ax: number, ay: number, turn: number) => {
    // The corner's span of directions: from the incoming edge's inward normal round to the outgoing's.
    const from = Math.atan2(ax, -ay);
    const span = -turn;
    let lo = Infinity;
    let hi = -Infinity;
    const cx = Math.floor(v.x);
    const cy = Math.floor(v.y);
    const R = ICON_LINE;
    for (let i = cx - 3; i <= cx + 3; i++) {
      for (let j = cy - 3; j <= cy + 3; j++) {
        for (const p of outlinePts.get(cellKey(i, j)) ?? []) {
          const d = Math.hypot(p.x - v.x, p.y - v.y);
          if (Math.abs(d - R) > 0.06) {
            continue;
          }
          // Its direction from v, as a share of the corner's span (0 at the incoming normal).
          let a = (Math.atan2(p.y - v.y, p.x - v.x) - from) * Math.sign(-span);
          a = ((a % TAU) + TAU) % TAU;
          const u = a / Math.abs(span);
          if (u <= 1) {
            lo = Math.min(lo, u);
            hi = Math.max(hi, u);
          }
        }
      }
    }
    return !(hi - lo > 0.6);
  };
  const circled = new Set<P>();
  const circle = (c: P) => {
    if (circled.has(c)) {
      return;
    }
    circled.add(c);
    // Four quarter arcs (each under a half turn), ends shared. Like every corner arc they turn
    // clockwise in angle: what is kept lies outside the circle, so it stays on their left.
    const q = [0, 1, 2, 3].map((k) => ({
      x: c.x + r * Math.cos((k * Math.PI) / 2),
      y: c.y + r * Math.sin((k * Math.PI) / 2),
    }));
    for (let k = 0; k < 4; k++) {
      cand.push({
        arc: true,
        a: q[(k + 1) % 4],
        b: q[k],
        c,
        r,
        t0: ((k + 1) * Math.PI) / 2,
        dt: -Math.PI / 2,
      });
    }
  };
  outline.forEach((pc, i) => {
    cand.push({ arc: false, a: off[i].a, b: off[i].b });
    if ((outs.get(pc.b) ?? 0) !== 1 || (ins.get(pc.b) ?? 0) !== 1) {
      circle(pc.b);
      return;
    }
    const j = from.get(pc.b)!;
    const [ax, ay] = off[i].dir;
    const [bx, by] = off[j].dir;
    const turn = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
    if (turn < -1e-9) {
      // The arc about an inside corner. If it comes through whole and the line's outside corner is sharp
      // too, it is drawn sharp, as a stroke's miter join keeps it: its two edges run on to where they meet
      // (`m`), up to the miter limit. Where the outside is rounded, the arc keeps the weight even round it.
      const t0 = Math.atan2(off[i].b.y - pc.b.y, off[i].b.x - pc.b.x);
      const k = Math.tan(-turn / 2);
      const cos = Math.cos(turn / 2);
      cand.push({
        arc: true,
        a: off[i].b,
        b: off[j].a,
        c: pc.b,
        r,
        t0,
        dt: turn,
        m:
          1 / cos <= MITER && (grow_ || sharpOutside(pc.b, ax, ay, turn))
            ? { x: off[i].b.x + ax * r * k, y: off[i].b.y + ay * r * k }
            : undefined,
      });
    }
  });
  outline.forEach((pc) => {
    if (!ins.has(pc.a)) {
      circle(pc.a);
    }
  });
  // 3. Split, and keep what is exactly r from the outline.
  let [x0, y0] = [Infinity, Infinity];
  for (const pc of outline) {
    x0 = Math.min(x0, pc.a.x);
    y0 = Math.min(y0, pc.a.y);
  }
  const cell = Math.max(r, 0.25);
  const og = new Grid(x0 - 2 * cell, y0 - 2 * cell, cell);
  outline.forEach((pc, i) => og.add(i, box(pc)));
  const seen = new Int32Array(outline.length).fill(-1);
  let stamp = 0;
  const near: number[] = [];
  const limit = (r * (1 - 1e-9)) ** 2;
  /** p's distance to the outline is at least r (within rounding). */
  const clear = (p: P) => {
    og.near([p.x - r, p.y - r, p.x + r, p.y + r], seen, stamp++, near);
    for (const k of near) {
      if (segDist2(p, outline[k].a, outline[k].b) < limit) {
        return false;
      }
    }
    return true;
  };
  // Whole inside-corner arcs that keep their corner sharp become their two edges (the miter). What lies
  // between such an arc and its edges is no longer inside: `cut` says so.
  // (An arc split by candidates that cross it, all of whose parts are kept, came through whole too.)
  const wedges: [P, P, P][] = [];
  const srcC: number[] = [];
  const all = splitAll(cand, srcC);
  const keep = all.map((pc) => clear(pointAt(pc, 0.5)));
  const covered = new Map<number, number>();
  all.forEach((pc, i) => {
    if (keep[i] && pc.arc) {
      covered.set(srcC[i], (covered.get(srcC[i]) ?? 0) + Math.abs(pc.dt));
    }
  });
  const sharp = (k: number) => {
    const c = cand[k];
    return (
      c.arc && !!c.m && (covered.get(k) ?? 0) >= Math.abs(c.dt) * (1 - 1e-6)
    );
  };
  const done = new Set<number>();
  const kept: Piece[] = [];
  all.forEach((pc, i) => {
    if (!keep[i]) {
      return;
    }
    const k = srcC[i];
    if (!pc.arc || !sharp(k)) {
      kept.push(pc);
      return;
    }
    if (done.has(k)) {
      return;
    }
    done.add(k);
    const c = cand[k] as Piece & { arc: true; m: P };
    wedges.push([c.a, c.m, c.b]);
    kept.push({ arc: false, a: c.a, b: c.m }, { arc: false, a: c.m, b: c.b });
  });
  if (parts.length === 1 || whole) {
    return [loops(kept)];
  }
  const cut = (p: P) => wedges.some(([a, m, b]) => inTriangle(p, a, m, b));
  // 4. Each part's own piece: the eroded outline inside the part, and the part's outline inside the eroded whole.
  const deep = (p: P) => clear(p) && inAll(p) && !cut(p);
  // Each filled hole goes to the first part beside it.
  const holesOf = parts.map(() => [] as Region[]);
  for (const h of filled) {
    const k = parts.findIndex((pt) =>
      overlaps(grow(pt.region.box, WELD), h.box)
    );
    if (k >= 0) {
      holesOf[k].push(h);
    }
  }
  return parts.map((pt, k) => {
    const mineHoles = holesOf[k];
    const has = (p: P) => pt.region.has(p) || mineHoles.some((h) => h.has(p));
    const b = pt.region.box;
    const mine = kept.filter((pc) => overlaps(box(pc), b));
    const own: Piece[] = [];
    for (const ring of [
      ...pt.region.rings,
      ...mineHoles.flatMap((h) => h.rings),
    ]) {
      for (let i = 0; i < ring.length; i++) {
        const a = ring[i];
        const c = ring[(i + 1) % ring.length];
        if (a.x !== c.x || a.y !== c.y) {
          own.push({ arc: false, a, b: c });
        }
      }
    }
    const src: number[] = [];
    const all = splitAll([...mine, ...own], src);
    const out: Piece[] = [];
    all.forEach((pc, i) => {
      const m = pointAt(pc, 0.5);
      if (src[i] < mine.length) {
        if (has(m)) {
          out.push(pc);
        }
        return;
      }
      if (!deep(m)) {
        return;
      }
      // The part's own edge, with the part on its left (as every eroded edge has the inside on its left).
      const dx = pc.b.x - pc.a.x;
      const dy = pc.b.y - pc.a.y;
      const l = Math.hypot(dx, dy);
      const off = Math.min(1e-5, l / 4);
      const inLeft = has({
        x: m.x - (dy / l) * off,
        y: m.y + (dx / l) * off,
      });
      const inRight = has({
        x: m.x + (dy / l) * off,
        y: m.y - (dx / l) * off,
      });
      // An edge with the part on both sides (subpaths that meet) is not its outline.
      if (inLeft !== inRight) {
        out.push(inLeft ? pc : { arc: false, a: pc.b, b: pc.a });
      }
    });
    return loops(out);
  });
}

/**
 * A stroked path's open ends moved to the middle of the ink they sit in. A
 * line drawn to start at another line's edge (covered at the icon's weight)
 * would stick out past it once both are thin: it starts on the other's
 * centerline instead, as Carbon's pictograms join lines. Only ends that run
 * straight (an L, H or V step) move, along their own line.
 */
function strokeEnds(d: string, ink: (p: P) => boolean): string {
  const tk = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  if (tk.some((t) => /[a-z]/.test(t) || /[SQTA]/.test(t))) {
    return d;
  }
  // Commands, each with its end point (H and V written as L).
  const cmds: { c: string; n: number[] }[] = [];
  let i = 0;
  let [x, y] = [0, 0];
  let c = '';
  while (i < tk.length) {
    if (/[A-Z]/.test(tk[i])) {
      c = tk[i++];
    }
    const num = () => Number(tk[i++]);
    if (c === 'Z') {
      cmds.push({ c: 'Z', n: [] });
      continue;
    }
    if (c === 'M' || c === 'L') {
      [x, y] = [num(), num()];
      cmds.push({ c, n: [x, y] });
      if (c === 'M') {
        c = 'L';
      }
    } else if (c === 'H') {
      x = num();
      cmds.push({ c: 'L', n: [x, y] });
    } else if (c === 'V') {
      y = num();
      cmds.push({ c: 'L', n: [x, y] });
    } else if (c === 'C') {
      const n = [num(), num(), num(), num(), num(), num()];
      [x, y] = [n[4], n[5]];
      cmds.push({ c, n });
    } else {
      return d;
    }
  }
  const end = (k: number): P => {
    const n = cmds[k].n;
    return { x: n[n.length - 2], y: n[n.length - 1] };
  };
  /** Where along direction t from p the ink p sits in starts and ends: its middle, as a step along t. */
  const middle = (p: P, t: P): number | undefined => {
    const at = (s: number) => ink({ x: p.x + t.x * s, y: p.y + t.y * s });
    if (!at(0.05) && !at(-0.05)) {
      return undefined;
    }
    let a = 0;
    while (a > -2 * ICON_LINE && at(a - 0.05)) {
      a -= 0.05;
    }
    let b = 0;
    while (b < 2 * ICON_LINE && at(b + 0.05)) {
      b += 0.05;
    }
    return b - a < 2 * ICON_LINE ? (a + b) / 2 : undefined;
  };
  const move = (k: number, from: P) => {
    const p = end(k);
    const l = Math.hypot(from.x - p.x, from.y - p.y);
    if (l < 1e-6) {
      return;
    }
    const t = { x: (from.x - p.x) / l, y: (from.y - p.y) / l };
    const m = middle(p, t);
    if (m === undefined || m >= l) {
      return;
    }
    const n = cmds[k].n;
    n[n.length - 2] = p.x + t.x * m;
    n[n.length - 1] = p.y + t.y * m;
  };
  for (let k = 0; k < cmds.length; k++) {
    if (cmds[k].c !== 'M') {
      continue;
    }
    let last = k;
    while (
      last + 1 < cmds.length &&
      cmds[last + 1].c !== 'M' &&
      cmds[last + 1].c !== 'Z'
    ) {
      last++;
    }
    const closed = cmds[last + 1]?.c === 'Z';
    if (!closed && last > k) {
      if (cmds[k + 1].c === 'L') {
        move(k, end(k + 1));
      }
      if (cmds[last].c === 'L') {
        move(last, end(last - 1));
      }
    }
  }
  return cmds.map(({ c, n }) => c + n.map((v) => f(v)).join(' ')).join('');
}

// ── Lines drawn apart ────────────────────────────────────────────────────────

/**
 * A region's separate pieces of ink: each ring with the rings inside it
 * (its holes, and what lies in them). Rings that cross or lie apart are
 * separate pieces, each thinned on its own.
 */
function pieces(region: Region): P[][][] {
  const rings = region.rings;
  const solo = rings.map((r) => new Region([r], false));
  const area = rings.map((r) => {
    let a = 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      a += r[j].x * r[i].y - r[i].x * r[j].y;
    }
    return Math.abs(a / 2);
  });
  const parent = rings.map((_, i) => i);
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]));
  const join = (i: number, j: number) => {
    parent[root(i)] = root(j);
  };
  // A ring inside another goes with it (a hole, or what lies in one). Only a ring whose box holds this
  // one's can hold it.
  const boxes = solo.map((r) => r.box);
  const within = (i: number, j: number) =>
    boxes[i][0] >= boxes[j][0] &&
    boxes[i][1] >= boxes[j][1] &&
    boxes[i][2] <= boxes[j][2] &&
    boxes[i][3] <= boxes[j][3];
  rings.forEach((r, i) => {
    rings.forEach((_, j) => {
      if (
        j !== i &&
        area[j] > area[i] &&
        within(i, j) &&
        solo[j].has(r[0]) &&
        solo[j].has(r[Math.floor(r.length / 2)])
      ) {
        join(i, j);
      }
    });
  });
  // Under even-odd, rings that overlap cut each other (that is their drawing): they stay one piece.
  if (region.evenodd) {
    for (let i = 0; i < rings.length; i++) {
      for (let j = i + 1; j < rings.length; j++) {
        if (root(i) !== root(j) && overlaps(boxes[i], boxes[j])) {
          join(i, j);
        }
      }
    }
  }
  const groups = new Map<number, P[][]>();
  rings.forEach((r, i) => {
    groups.set(root(i), [...(groups.get(root(i)) ?? []), r]);
  });
  return [...groups.values()];
}

/** Whether two rings' edges cross. */
function cross(a: P[], b: P[]): boolean {
  for (let i = 0; i < a.length; i++) {
    const [p, q] = [a[i], a[(i + 1) % a.length]];
    for (let j = 0; j < b.length; j++) {
      if (properCross(p, q, b[j], b[(j + 1) % b.length])) {
        return true;
      }
    }
  }
  return false;
}

/**
 * A cluster at a thinner weight, line by line, as Carbon's pictograms draw
 * it: each separate piece of ink is thinned on its own and the thin pieces
 * drawn together, so lines that cross or meet stay thin strokes crossing,
 * not the wedge two thick lines leave between them. Pieces that abut (one
 * line drawn in parts) thin as one. A square end that runs into another
 * line runs on to that line's middle, so thinned it meets it there.
 */
function thinLines(
  cluster: { key: string; base: Region }[],
  e: number
): Record<string, string> {
  // The pieces, welded together so pieces that abut share their edges.
  const comps: Part[] = [];
  for (const f of cluster) {
    for (const rings of pieces(f.base)) {
      comps.push({ key: f.key, region: new Region(rings, f.base.evenodd) });
    }
  }
  const welded = weld(comps);
  const parent = welded.map((_, i) => i);
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]));
  const ids = new Map<P, number>();
  const id = (p: P) => {
    let v = ids.get(p);
    if (v === undefined) {
      ids.set(p, (v = ids.size));
    }
    return v;
  };
  // A thick piece (a fill, not a line: its area over its length over a line's width, as a fill 4 wide) thins
  // with whatever it overlaps, as one: a fill under an outline stays one with it.
  const thick = welded.map((c) => {
    let area = 0;
    let len = 0;
    for (const r of c.region.rings) {
      let a = 0;
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        a += r[j].x * r[i].y - r[i].x * r[j].y;
        len += Math.hypot(r[i].x - r[j].x, r[i].y - r[j].y);
      }
      area += a / 2;
    }
    return Math.abs(area) / Math.max(len, 1e-9) > ICON_LINE;
  });
  const meets = (a: Part, b: Part) =>
    overlaps(a.region.box, b.region.box) &&
    (a.region.rings.some((r) => r.some((p) => b.region.has(p))) ||
      b.region.rings.some((r) => r.some((p) => a.region.has(p))) ||
      a.region.rings.some((r) => b.region.rings.some((q) => cross(r, q))));
  for (let i = 0; i < welded.length; i++) {
    for (let j = i + 1; j < welded.length; j++) {
      if (
        (thick[i] || thick[j]) &&
        root(i) !== root(j) &&
        meets(welded[i], welded[j])
      ) {
        parent[root(i)] = root(j);
      }
    }
  }
  const edgeOwner = new Map<string, number>();
  welded.forEach((c, k) => {
    for (const r of c.region.rings) {
      for (let i = 0; i < r.length; i++) {
        const [a, b] = [id(r[i]), id(r[(i + 1) % r.length])];
        const key = a < b ? `${a},${b}` : `${b},${a}`;
        const o = edgeOwner.get(key);
        if (o === undefined) {
          edgeOwner.set(key, k);
        } else if (root(o) !== root(k)) {
          parent[root(o)] = root(k);
        }
      }
    }
  });
  // Which pieces' boxes hold a point: by unit cell.
  const cells = new Map<number, number[]>();
  welded.forEach((c, k) => {
    const [x0, y0, x1, y1] = c.region.box;
    for (let i = Math.floor(x0); i <= Math.floor(x1); i++) {
      for (let j = Math.floor(y0); j <= Math.floor(y1); j++) {
        const key = (i + 512) * 1024 + j + 512;
        cells.set(key, [...(cells.get(key) ?? []), k]);
      }
    }
  });
  const near = (p: P) =>
    cells.get((Math.floor(p.x) + 512) * 1024 + Math.floor(p.y) + 512) ?? [];
  // Each piece's square ends: in the open, kept in place; run into another line, run on to its middle.
  const extended = welded.map((c, k) => {
    // Any ink past an end, the piece's own included (past a hole's end lies the piece itself).
    const covered = (p: P) => near(p).some((j) => welded[j].region.has(p));
    const other = (p: P) =>
      near(p).some((j) => root(j) !== root(k) && welded[j].region.has(p));
    const reach = (m: P, d: { x: number; y: number }) => {
      const at = (t: number) => other({ x: m.x + d.x * t, y: m.y + d.y * t });
      let enter = -1;
      for (let t = 0.02; t <= 0.4; t += 0.02) {
        if (at(t)) {
          enter = t;
          break;
        }
      }
      if (enter < 0) {
        return 0;
      }
      let exit = enter;
      while (exit < 2 * ICON_LINE && at(exit + 0.02)) {
        exit += 0.02;
      }
      return (enter + exit) / 2 + e;
    };
    return {
      key: c.key,
      region: new Region(
        c.region.rings.map((r) => keepEnds(r, e, covered, reach)),
        c.region.evenodd
      ),
    };
  });
  const groups = new Map<number, number[]>();
  extended.forEach((_, k) => {
    groups.set(root(k), [...(groups.get(root(k)) ?? []), k]);
  });
  const out: Record<string, string> = {};
  for (const f of cluster) {
    out[f.key] = '';
  }
  for (const ks of groups.values()) {
    // Each piece keeps its own share of its group's thin ink.
    erodeCluster(
      ks.map((k) => extended[k]),
      e
    ).forEach((d, i) => {
      out[extended[ks[i]].key] += d;
    });
  }
  return out;
}

// ── Shapes ──────────────────────────────────────────────────────────────────

const GEOMETRY = [
  'tag',
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'width',
  'height',
  'points',
  'transform',
  'fillRule',
  'clipRule',
];

const cache = new Map<string, Shapes>();
const CACHE = 600;

/** The scale a transform applies to lengths (its matrix's mean). */
function lengthScale(t: unknown): number {
  if (!t) {
    return 1;
  }
  const m = parseTransform(String(t));
  return Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) || 1;
}

/**
 * `shapes` with every line's weight changed by -2e (e > 0 thins, e < 0
 * thickens): strokes narrower, filled shapes eroded. Filled shapes come back
 * as paths in the icon's grid (their transform applied).
 */
export function thinShapes(shapes: Shapes, e: number): Shapes {
  if (!e) {
    return shapes;
  }
  const key = `${e}|${JSON.stringify(shapes)}`;
  const hit = cache.get(key);
  if (hit) {
    return hit;
  }
  const out: Shapes = {};
  const strokes: { key: string; d: string; w: number }[] = [];
  const filled: {
    key: string;
    region: Region;
    base: Region;
    group: string;
  }[] = [];
  for (const [k, s] of Object.entries(shapes)) {
    const stroked = s.stroke !== undefined && s.stroke !== 'none';
    const fill = s.fill === undefined || s.fill !== 'none';
    const o: ShapeAttrs = { ...s };
    if (stroked) {
      const w = s.strokeWidth === undefined ? 1 : Number(s.strokeWidth);
      o.strokeWidth = Math.max(0, w - (2 * e) / lengthScale(s.transform));
      if (e > 0 && !s.transform && (s.tag === undefined || s.tag === 'path')) {
        strokes.push({ key: k, d: String(s.d ?? ''), w });
      }
    }
    out[k] = o;
    if (!fill) {
      continue;
    }
    const rings = shapeRings(s);
    if (!rings) {
      continue;
    }
    for (const g of GEOMETRY) {
      delete o[g];
    }
    o.d = '';
    // Every loop runs with its ink on its left: thin lines drawn over one another add up.
    o.fillRule = e > 0 ? 'nonzero' : 'evenodd';
    const region = new Region(
      rings.map((r) => simplify(r.map(([x, y]) => ({ x, y })))),
      s.fillRule === 'evenodd'
    );
    if (!rings.length || !Number.isFinite(region.box[0])) {
      continue;
    }
    // Parts that fade, or wear their own paint, erode on their own.
    const group = `${s.opacity ?? 1}|${s.fillOpacity ?? 1}|${s.fill ?? ''}`;
    filled.push({ key: k, region, base: region, group });
  }
  // Square line ends that end in the open (nothing drawn just past them) keep their place.
  if (e > 0) {
    const covered = (p: P) => filled.some((f) => f.region.has(p));
    for (const f of filled) {
      const rings = f.region.rings.map((r) => keepEnds(r, e, covered));
      if (rings.some((r, i) => r !== f.region.rings[i])) {
        f.region = new Region(rings, f.region.evenodd);
      }
    }
  }
  // Stroked lines' ends sit on the lines they meet (the ink of every other shape, at the icon weight).
  if (strokes.length) {
    const lines = strokes.map((st) => ({
      key: st.key,
      w: st.w,
      // A closed path's last edge back to its start is drawn too.
      polys: pathRings(st.d).map((r) => {
        const pts = r.map(([x, y]) => ({ x, y }));
        return /z/i.test(st.d) ? [...pts, pts[0]] : pts;
      }),
    }));
    for (const st of strokes) {
      const ink = (p: P) =>
        filled.some((f) => f.key !== st.key && f.base.has(p)) ||
        lines.some(
          (l) =>
            l.key !== st.key &&
            l.polys.some((r) =>
              r.some(
                (a, i) => i > 0 && segDist2(p, r[i - 1], a) <= (l.w / 2) ** 2
              )
            )
        );
      out[st.key].d = strokeEnds(st.d, ink);
    }
  }
  // Clusters: parts in one group whose boxes touch (within WELD) erode as one.
  // Thickening needs no clusters: parts that abut overlap once grown.
  const m = WELD;
  const parent = filled.map((_, i) => i);
  const root = (i: number): number =>
    parent[i] === i ? i : (parent[i] = root(parent[i]));
  for (let i = 0; i < filled.length; i++) {
    for (let j = i + 1; j < filled.length; j++) {
      if (
        e > 0 &&
        filled[i].group === filled[j].group &&
        overlaps(grow(filled[i].region.box, m), filled[j].region.box)
      ) {
        parent[root(i)] = root(j);
      }
    }
  }
  const clusters = new Map<number, typeof filled>();
  filled.forEach((p, i) => {
    const r = root(i);
    const c = clusters.get(r);
    if (c) {
      c.push(p);
    } else {
      clusters.set(r, [p]);
    }
  });
  for (const c of clusters.values()) {
    if (e > 0) {
      for (const [k, d] of Object.entries(thinLines(c, e))) {
        out[k].d = d;
      }
      continue;
    }
    erodeCluster(c, e).forEach((d, i) => {
      out[c[i].key].d = d;
    });
  }
  if (cache.size >= CACHE) {
    cache.delete(cache.keys().next().value as string);
  }
  cache.set(key, out);
  return out;
}
