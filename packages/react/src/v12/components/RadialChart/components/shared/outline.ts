/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A dotted outline as paths, for marks the chart library has no outline
// for: an annular sector's outline drawn inside its own edge, so a dotted
// stroke's dots lie flush with the solid they outline. Pure: no DOM and no
// chart library; `outline-shape.ts` registers the shape that draws it.

/** A straight run of a closed path, px. */
export interface OutlineLine {
  kind: 'line';
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** A circular arc of a closed path, px: its center, radius and angles (clockwise when `a1 > a0`). */
export interface OutlineArc {
  kind: 'arc';
  cx: number;
  cy: number;
  r: number;
  a0: number;
  a1: number;
}

export type OutlineSegment = OutlineLine | OutlineArc;

/** What `traceOutline` draws into: a canvas context, a `Path2D`, the chart library's path. */
export interface OutlinePathSink {
  moveTo(x: number, y: number): unknown;
  lineTo(x: number, y: number): unknown;
  arc(
    cx: number,
    cy: number,
    r: number,
    startAngle: number,
    endAngle: number,
    anticlockwise?: boolean
  ): unknown;
  closePath(): unknown;
}

/**
 * A segment's length.
 *
 * @param s The segment.
 * @returns Its length, px.
 */
export function segmentLength(s: OutlineSegment): number {
  return s.kind === 'line'
    ? Math.hypot(s.x1 - s.x0, s.y1 - s.y0)
    : Math.abs(s.a1 - s.a0) * s.r;
}

/**
 * A closed path's length.
 *
 * @param segments Its segments.
 * @returns Its length, px.
 */
export function outlineLength(segments: readonly OutlineSegment[]): number {
  return segments.reduce((sum, s) => sum + segmentLength(s), 0);
}

/**
 * An annular sector's outline moved inward by `inset` on every side: its two
 * arcs `inset` in from the band's edges and its two radial cuts replaced by
 * lines parallel to them, `inset` inside. Stroked with round dots `2 * inset`
 * across, the dots' outer edge lies on the sector's own edge all round. The
 * order is the one the chart library strokes a sector in (the outer arc, the
 * end cut, the inner arc back, the start cut), so a dash starts where the
 * sector's did. A sweep too narrow for the inner arc closes on the cuts'
 * meeting point; one too narrow for a dot, or a band thinner than one, has no
 * outline.
 *
 * @param cx The center's x.
 * @param cy The center's y.
 * @param r0 The inner radius.
 * @param r1 The outer radius.
 * @param a0 The start angle.
 * @param a1 The end angle.
 * @param inset How far in, px.
 * @returns The segments; none when there is no room.
 */
export function insetSectorOutline(
  cx: number,
  cy: number,
  r0: number,
  r1: number,
  a0: number,
  a1: number,
  inset: number
): OutlineSegment[] {
  const d = Math.max(0, inset);
  const outer = r1 - d;
  const inner = r0 + d;
  const span = Math.abs(a1 - a0);
  if (!(outer > 0) || outer < inner || !(span > 0)) {
    return [];
  }
  const s = a1 >= a0 ? 1 : -1;
  const half = span / 2;
  const bOuter = Math.asin(Math.min(1, d / outer));
  if (half <= bOuter) {
    return [];
  }
  const at = (r: number, a: number): [number, number] => [
    cx + r * Math.cos(a),
    cy + r * Math.sin(a),
  ];
  const oa0 = a0 + s * bOuter;
  const oa1 = a1 - s * bOuter;
  const [ox0, oy0] = at(outer, oa0);
  const [ox1, oy1] = at(outer, oa1);
  const out: OutlineSegment[] = [
    { kind: 'arc', cx, cy, r: outer, a0: oa0, a1: oa1 },
  ];
  const bInner = inner > d ? Math.asin(d / inner) : Math.PI / 2;
  if (half > bInner) {
    const ia0 = a0 + s * bInner;
    const ia1 = a1 - s * bInner;
    const [ix1, iy1] = at(inner, ia1);
    const [ix0, iy0] = at(inner, ia0);
    out.push({ kind: 'line', x0: ox1, y0: oy1, x1: ix1, y1: iy1 });
    out.push({ kind: 'arc', cx, cy, r: inner, a0: ia1, a1: ia0 });
    out.push({ kind: 'line', x0: ix0, y0: iy0, x1: ox0, y1: oy0 });
  } else {
    // The cuts meet before the inner arc: out along the bisector.
    const [px, py] = at(d / Math.sin(half), a0 + s * half);
    out.push({ kind: 'line', x0: ox1, y0: oy1, x1: px, y1: py });
    out.push({ kind: 'line', x0: px, y0: py, x1: ox0, y1: oy0 });
  }
  return out;
}

/**
 * A closed path of segments as one subpath, to be stroked.
 *
 * @param sink What to draw into.
 * @param segments The segments.
 */
export function traceOutline(
  sink: OutlinePathSink,
  segments: readonly OutlineSegment[]
): void {
  const first = segments[0];
  if (!first) {
    return;
  }
  if (first.kind === 'line') {
    sink.moveTo(first.x0, first.y0);
  } else {
    sink.moveTo(
      first.cx + first.r * Math.cos(first.a0),
      first.cy + first.r * Math.sin(first.a0)
    );
  }
  for (const s of segments) {
    if (s.kind === 'line') {
      sink.lineTo(s.x1, s.y1);
    } else {
      sink.arc(s.cx, s.cy, s.r, s.a0, s.a1, s.a1 < s.a0);
    }
  }
  sink.closePath();
}

/** The shape an inset sector takes: a sector's, and how far its outline sits in. */
export interface InsetSectorShape {
  cx: number;
  cy: number;
  r0: number;
  r: number;
  startAngle: number;
  endAngle: number;
  inset: number;
}

/**
 * The outline's length for a sector's shape.
 *
 * @param shape The sector's shape.
 * @returns The outline's length, px.
 */
export function insetSectorLength(shape: InsetSectorShape): number {
  return outlineLength(
    insetSectorOutline(
      0,
      0,
      shape.r0,
      shape.r,
      shape.startAngle,
      shape.endAngle,
      shape.inset
    )
  );
}
