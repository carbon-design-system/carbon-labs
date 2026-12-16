/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Where the rings sit in the plot: their radii, the angles a value sweeps,
// the limit's tick and its label, and the ring stack at the start of its
// entrance. Pure: px and radians in, px and radians out.

import type { ChartSize } from '@carbon-labs/react-charts';

/** A ring that fills half the circle (a gauge) or all of it. */
export type RadialSpan = 'half' | 'full';

/** One ring's band: its center and its inner and outer radius. */
export interface Ring {
  cx: number;
  cy: number;
  r0: number;
  r1: number;
}

/** The rings on a plot. */
export interface RadialLayout {
  cx: number;
  cy: number;
  /** The outer radius. */
  R: number;
  /** Between one ring and the next. */
  gap: number;
  /** Each ring at rest, outer first. */
  rings: Ring[];
  /** Where the legend's column starts, and its vertical middle. */
  legendX: number;
  legendY: number;
  /** Where the domain's 0 sits, radians clockwise from 3 o'clock, and the angle it spans. */
  a0: number;
  sweep: number;
  /**
   * Each ring's own arc, outer first, while the span changes: a ring's track
   * and values are drawn on it. Unset, every ring is on `a0` and `sweep`.
   */
  arcs?: readonly Arc[];
}

/** An arc: where the domain's 0 sits and the angle it spans. */
export interface Arc {
  a0: number;
  sweep: number;
}

/**
 * The rings' proportions, px. A full ring's are the design's own (rings 14
 * thick and 6 apart on a 70 outer radius); thickness and gap scale with the
 * radius, and a stack with more rings than fit thins to keep the hole.
 */
export const RADIAL_GEOMETRY = {
  /** A full ring's outer radius by card size. */
  fullRadius: { sm: 70, md: 70, lg: 84 } satisfies Record<ChartSize, number>,
  /** A full ring's clearance from the plot's top and bottom. */
  fullMargin: 9,
  /** A half ring's outer radius by card size. */
  halfRadius: { sm: 132, md: 132, lg: 132 } satisfies Record<ChartSize, number>,
  /** A compact half ring's outer radius: the collapsed card's gauge. */
  compactRadius: 70,
  /** A half ring's baseline, from the plot's top. */
  halfBaselineY: 150,
  /** Room under a half ring's baseline for its end labels and caption. */
  halfFoot: 24,
  /** A half ring's clearance above its top. */
  halfTop: 6,
  thicknessK: 14 / 70,
  gapK: 6 / 70,
  holeK: 16 / 70,
  tickOverhang: 6,
  tickWidth: 1.5,
  /** The tick's pointer target, px wide: a 1.5px line is too thin to find. */
  tickHitWidth: 10,
  capLabelGap: 2.6,
  /** The mono type's advance, em, to place the limit's label. */
  monoAdvance: 0.6,
  endLabelDrop: 6,
  /** Room left of a full ring for its limit's label. */
  capRoom: 40,
  /** Ring to legend, by card size. */
  legendGap: { sm: 24, md: 24, lg: 32 } satisfies Record<ChartSize, number>,
  /** A half ring's limit label sits right of the ring: the legend clears it. */
  legendGapHalf: 64,
  /** The legend's label column. */
  labelColumn: { sm: 72, md: 72, lg: 104 } satisfies Record<ChartSize, number>,
  /** The legend row's key, and its value. */
  legendKey: 20,
  legendValue: 26,
  /** The half gauge sits a little left of center. */
  offsetX: -3.5,
  /** Room left of a half ring for its end label, which is centered on the ring's edge. */
  endLabelRoom: 16,
  /** The least room between the rings, or their label, and the plot's edge. */
  edgeMargin: 8,
  /** The most rings a plot draws; a stack with more is cut to this. */
  maxRings: 6,
  /** The thinnest a ring gets when a stack is crowded, px. */
  minThickness: 2,
  /** The limit's label keeps this far from the plot's top and bottom, px. */
  labelEdge: 2,
  /** A legend row's height, to tell whether the limit's label meets one, px. */
  legendRow: 16,
  /** The legend's gap between rows, px. */
  legendRowGap: 8,
  /** Clear space between the limit's label and the legend, px. */
  legendClear: 12,
  /** Where the entrance's stack starts: its inner radius' share, and its stroke width, px. */
  startScale: 0.32,
  startThick: 4,
} as const;

const TAU = 2 * Math.PI;

/**
 * The legend column's width at a card size.
 *
 * @param size The card's size.
 * @returns The width, px.
 */
export const legendWidth = (size: ChartSize): number =>
  RADIAL_GEOMETRY.legendKey +
  RADIAL_GEOMETRY.labelColumn[size] +
  RADIAL_GEOMETRY.legendValue;

/** The angle a span covers. */
export const spanAngle = (span: RadialSpan): number =>
  span === 'full' ? TAU : Math.PI;

/**
 * Where a span's 0 sits: 12 o'clock for a full ring, 9 o'clock for a half.
 * 12 o'clock is 270 degrees, not minus 90, so a half ring opening into a full
 * one turns its start a quarter turn clockwise, the short way round.
 */
export const startAngle = (span: RadialSpan): number =>
  span === 'full' ? (3 * Math.PI) / 2 : Math.PI;

/**
 * A half ring's baseline on a plot: the design's own, or higher on a plot
 * too short for the end labels under it.
 *
 * @param height The plot's height, px.
 * @returns The baseline, px from the plot's top.
 */
const baseline = (height: number): number =>
  Math.min(RADIAL_GEOMETRY.halfBaselineY, height - RADIAL_GEOMETRY.halfFoot);

/**
 * The plot height a compact half ring takes: its radius, its clearance
 * above and its end labels below.
 *
 * @returns The height, px.
 */
export const compactPlotHeight = (): number =>
  RADIAL_GEOMETRY.halfTop +
  RADIAL_GEOMETRY.compactRadius +
  RADIAL_GEOMETRY.halfFoot;

/** What a layout depends on. */
export interface LayoutOptions {
  span: RadialSpan;
  /** How many rings. */
  count: number;
  size: ChartSize;
  /** Whether a legend column sits beside the rings. */
  legend: boolean;
  /** The card's padding where the plot runs to its edges, px. */
  inset?: number;
  /** A half ring at the compact radius. */
  compact?: boolean;
  /** The limit label's text width, px; 0 with no limit. It needs room beside the ring. */
  limitWidth?: number;
  /**
   * Where the limit sits on the outer ring, 0 to 1 of its domain. With it
   * the label is placed where the tick puts it, and the rings make room: the
   * label stays inside the plot and clear of the legend.
   */
  limitAt?: number;
  /** The label's font size and line height, px; read with `limitAt`. */
  limitFont?: number;
  limitLine?: number;
}

/** A box, px from a center. */
interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/**
 * The rings, and the legend's column, on a plot. The rings and the legend
 * are one group, centered on the plot and never closer to its edge than
 * `inset`.
 *
 * @param width The plot's width, px.
 * @param height The plot's height, px.
 * @param options The span, the ring count, the card size and the legend.
 * @returns The layout.
 */
export function layoutOf(
  width: number,
  height: number,
  {
    span,
    count,
    size,
    legend,
    inset = 0,
    compact = false,
    limitWidth = 0,
    limitAt,
    limitFont = 0,
    limitLine = 0,
  }: LayoutOptions
): RadialLayout {
  const o = RADIAL_GEOMETRY;
  const full = span === 'full';
  const legendW = legend ? legendWidth(size) : 0;
  const gapBase = !legend ? 0 : full ? o.legendGap[size] : o.legendGapHalf;
  // A stack never has more rings than fit.
  const n = Math.min(count, o.maxRings);
  // The limit's label sits right of a half ring and left of a full one, as
  // far as the limit is not elsewhere on the ring.
  const labelRoom = limitWidth
    ? limitWidth + o.tickOverhang + o.capLabelGap
    : 0;
  const leftBase = full
    ? Math.max(labelRoom, o.capRoom + o.tickOverhang)
    : o.endLabelRoom;
  const rightBase = full || legend ? 0 : labelRoom;
  const half = compact ? o.compactRadius : o.halfRadius[size];
  const cy = full ? height / 2 : baseline(height);
  const placed = limitWidth > 0 && limitAt !== undefined && limitFont > 0;
  const a0 = startAngle(span);
  const sweep = spanAngle(span);
  const chars = placed ? limitWidth / (o.monoAdvance * limitFont) : 0;

  // The label's box where the tick puts it, from the ring's center.
  const labelBox = (r: number): Box | null => {
    if (!placed) {
      return null;
    }
    const a = a0 + Math.min(1, Math.max(0, limitAt)) * sweep;
    const reach = r + o.tickOverhang;
    const { lx, ly } = limitLabelAt(
      a,
      Math.cos(a) * reach,
      Math.sin(a) * reach,
      chars,
      limitFont,
      limitLine
    );
    return {
      left: lx - limitWidth / 2,
      right: lx + limitWidth / 2,
      top: ly - limitLine / 2,
      bottom: ly + limitLine / 2,
    };
  };

  // What a radius takes beside the rings, and whether it fits the plot.
  const roomAt = (r: number) => {
    const box = labelBox(r);
    let leftRoom = leftBase;
    let rightRoom = rightBase;
    let gapL = gapBase;
    if (box) {
      leftRoom = Math.max(leftRoom, -box.left - r);
      if (legend) {
        // Past the ring's edge on the legend's side: clear of the rows it
        // meets, else only of the plot.
        const rows = Math.max(1, n);
        const h = rows * o.legendRow + (rows - 1) * o.legendRowGap;
        const middle = full ? 0 : -r / 2;
        const meets =
          box.bottom > middle - h / 2 - o.legendClear / 2 &&
          box.top < middle + h / 2 + o.legendClear / 2;
        if (meets && box.right > r) {
          gapL = Math.max(gapL, box.right - r + o.legendClear);
        }
        rightRoom = Math.max(rightRoom, box.right - r - gapL - legendW);
      } else {
        rightRoom = Math.max(rightRoom, box.right - r);
      }
    }
    return { box, leftRoom, rightRoom: Math.max(0, rightRoom), gapL };
  };
  const fits = (r: number): boolean => {
    const { box, leftRoom, rightRoom, gapL } = roomAt(r);
    const wide =
      inset +
        o.edgeMargin +
        leftRoom +
        2 * r +
        gapL +
        legendW +
        rightRoom -
        width <=
      1e-6;
    if (!box) {
      return wide;
    }
    return (
      wide &&
      cy + box.top >= o.labelEdge &&
      cy + box.bottom <= height - o.labelEdge
    );
  };
  // The radius the plot's width allows, for the rooms a radius takes.
  const widest = (r: number): number => {
    const room = roomAt(r);
    return (
      (width -
        inset -
        o.edgeMargin -
        room.leftRoom -
        room.rightRoom -
        room.gapL -
        legendW) /
      2
    );
  };
  const cap = full
    ? Math.min(o.fullRadius[size], height / 2 - o.fullMargin)
    : Math.min(half, baseline(height) - o.halfTop);
  // The widest ring the plot's height and width allow; with the limit
  // placed, its label's box takes room too, so the radius steps down to
  // where the label fits the plot.
  let R = Math.max(24, Math.min(Math.max(24, cap), widest(Math.max(24, cap))));
  while (placed && R > 24 && !fits(R)) {
    R = Math.max(24, R - 1);
  }
  const { leftRoom, rightRoom, gapL } = roomAt(R);
  const gap = R * o.gapK;
  const thick = Math.max(
    o.minThickness,
    Math.min(
      R * o.thicknessK,
      (R * (1 - o.holeK) - (n - 1) * gap) / Math.max(1, n)
    )
  );
  const body = 2 * R + gapL + legendW;
  // Centered on the plot, as far as the limit's label and the plot's edge
  // allow.
  const centered = (width - body) / 2 + (legend || full ? 0 : o.offsetX);
  const x0 = Math.max(
    inset + leftRoom,
    Math.min(centered, width - o.edgeMargin - rightRoom - body)
  );
  const cx = x0 + R;
  const rings = Array.from({ length: n }, (_, i) => {
    const r1 = R - i * (thick + gap);
    return { cx, cy, r0: Math.max(0, r1 - thick), r1 };
  });
  return {
    cx,
    cy,
    R,
    gap,
    rings,
    legendX: cx + R + gapL,
    legendY: full ? cy : cy - R / 2,
    a0,
    sweep,
  };
}

/**
 * A value's angle on the layout's arc.
 *
 * @param value The value.
 * @param max The domain's end; it starts at 0.
 * @param layout The layout.
 * @returns The angle, radians.
 */
export function angleOf(
  value: number,
  max: number,
  layout: Pick<RadialLayout, 'a0' | 'sweep'>
): number {
  const u = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return layout.a0 + u * layout.sweep;
}

/**
 * A ring's arc: its own while the span changes, else the layout's.
 *
 * @param layout The layout.
 * @param i The ring's index.
 * @returns The arc.
 */
export const arcOf = (layout: RadialLayout, i: number): Arc =>
  layout.arcs?.[i] ?? layout;

/**
 * A half ring's end labels as an opacity factor: whole on a half ring, gone
 * once the arc has opened a quarter of the way to a full ring. They ride the
 * arc's ends while they fade.
 *
 * @param sweep The arc's span, radians.
 * @returns 0 to 1.
 */
export const endsShown = (sweep: number): number => {
  const halfness = Math.min(1, Math.max(0, (TAU - sweep) / Math.PI));
  return Math.min(1, Math.max(0, 1 - 4 * (1 - halfness)));
};

/**
 * A layout moved, from one box's coordinates to another's.
 *
 * @param layout The layout.
 * @param dx The move in x, px.
 * @param dy The move in y, px.
 * @returns The moved layout.
 */
export function shiftLayout(
  layout: RadialLayout,
  dx: number,
  dy: number
): RadialLayout {
  return {
    ...layout,
    cx: layout.cx + dx,
    cy: layout.cy + dy,
    rings: layout.rings.map((r) => ({ ...r, cx: r.cx + dx, cy: r.cy + dy })),
    legendX: layout.legendX + dx,
    legendY: layout.legendY + dy,
  };
}

/**
 * One layout on its way to another. The stack (centers, radii, gap) runs on
 * `stack`, as one, so the gaps hold on every frame and no ring reaches into
 * its neighbor; each ring's arc runs on its own progress, so the arcs can
 * open on a stagger. A ring's start turns the short way round.
 *
 * @param a Where it starts.
 * @param b Where it ends.
 * @param stack The stack's progress, 0 to 1, eased.
 * @param arcs Each ring's arc progress, 0 to 1, eased; the stack's when unset.
 * @returns The layout at that moment.
 */
export function morphLayout(
  a: RadialLayout,
  b: RadialLayout,
  stack: number,
  arcs?: readonly number[]
): RadialLayout {
  if (stack >= 1 && (!arcs || arcs.every((p) => p >= 1))) {
    return b;
  }
  const l = (x: number, y: number, e: number) => x + (y - x) * e;
  const arc = (from: Arc, to: Arc, e: number): Arc => {
    // The start the short way round: 9 to 12 o'clock is a quarter turn
    // clockwise, not three back.
    const turn = ((((to.a0 - from.a0 + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
    return {
      a0: from.a0 + turn * e,
      sweep: l(from.sweep, to.sweep, e),
    };
  };
  return {
    cx: l(a.cx, b.cx, stack),
    cy: l(a.cy, b.cy, stack),
    R: l(a.R, b.R, stack),
    gap: l(a.gap, b.gap, stack),
    rings: b.rings.map((rb, i) => {
      const ra = a.rings[i] ?? rb;
      return {
        cx: l(ra.cx, rb.cx, stack),
        cy: l(ra.cy, rb.cy, stack),
        r0: l(ra.r0, rb.r0, stack),
        r1: l(ra.r1, rb.r1, stack),
      };
    }),
    legendX: l(a.legendX, b.legendX, stack),
    legendY: l(a.legendY, b.legendY, stack),
    ...arc(a, b, stack),
    arcs: b.rings.map((_, i) =>
      arc(arcOf(a, i), arcOf(b, i), arcs?.[i] ?? stack)
    ),
  };
}

/**
 * The ring stack at a moment of the entrance, built from the center out:
 * the innermost ring's inner radius times `scale` and its stroke from the
 * start width to its own on `thick`; each ring outside it starts one gap past
 * the one inside. The gaps are the resting gaps on every frame, and every
 * edge only moves out. At `scale` and `thick` of 1 it is the rest.
 *
 * @param rest The rings at rest, outer first.
 * @param gap The resting gap.
 * @param scale The inner radius' share of its rest.
 * @param thick How far the stroke has grown, 0 to 1.
 * @returns The rings.
 */
export function ringStackAt(
  rest: readonly Ring[],
  gap: number,
  scale: number,
  thick: number
): Ring[] {
  if (scale === 1 && thick === 1) {
    return rest.slice();
  }
  const width = (base: Ring): number => {
    const full = base.r1 - base.r0;
    const from = Math.min(RADIAL_GEOMETRY.startThick, full);
    return from + (full - from) * thick;
  };
  const out = new Array<Ring>(rest.length);
  for (let i = rest.length - 1; i >= 0; i--) {
    const base = rest[i];
    const inside = out[i + 1];
    const r0 = inside ? inside.r1 + gap : base.r0 * scale;
    out[i] = { cx: base.cx, cy: base.cy, r0, r1: r0 + width(base) };
  }
  return out;
}

/**
 * A point at an angle and radius on a ring.
 *
 * @param ring The ring.
 * @param a The angle, radians.
 * @param r The radius, px.
 * @returns The point.
 */
export const polar = (ring: Ring, a: number, r: number): [number, number] => [
  ring.cx + Math.cos(a) * r,
  ring.cy + Math.sin(a) * r,
];

/**
 * A limit's tick on a ring at an angle: it runs from `tickOverhang` inside
 * the ring to the same outside it.
 *
 * @param ring The ring.
 * @param a The angle, radians.
 * @returns The tick's two ends.
 */
export function tickAt(
  ring: Ring,
  a: number
): { x1: number; y1: number; x2: number; y2: number } {
  const [x1, y1] = polar(ring, a, ring.r0 - RADIAL_GEOMETRY.tickOverhang);
  const [x2, y2] = polar(ring, a, ring.r1 + RADIAL_GEOMETRY.tickOverhang);
  return { x1, y1, x2, y2 };
}

/**
 * The band a stack of rings fills, for one tick across all of them: the
 * outer ring's center and outer edge, the innermost ring's inner edge.
 *
 * @param rings The rings, the outer first.
 * @returns The band; the outer ring's alone for one ring.
 */
export function stackBand(rings: readonly Ring[]): Ring {
  const outer = rings[0];
  const inner = rings[rings.length - 1];
  return { ...outer, r0: inner.r0 };
}

/**
 * The limit label's center with the tick at screen angle `a`, its outer end
 * at (`x2`, `y2`). The label keeps its spacing from the tick: its box's near
 * edge is held `gap` past the tick's outer end along the tick's direction, at
 * every angle. Toward the sides the text's near edge sits there, vertically
 * centered; toward 45 degrees the anchor slides to the box's corner, and past
 * it along its top or bottom edge.
 *
 * @param a The tick's screen angle, radians.
 * @param x2 The tick's outer end, x.
 * @param y2 The tick's outer end, y.
 * @param chars How many characters the label has.
 * @param fontPx The label's font size.
 * @param linePx The label's line height.
 * @returns The label's center.
 */
export function limitLabelAt(
  a: number,
  x2: number,
  y2: number,
  chars: number,
  fontPx: number,
  linePx: number
): { lx: number; ly: number } {
  const gap = RADIAL_GEOMETRY.capLabelGap;
  const hw = (chars * RADIAL_GEOMETRY.monoAdvance * fontPx) / 2;
  const hh = linePx / 2;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const m = Math.max(Math.abs(c), Math.abs(s), 1e-9);
  const sx = c / m;
  const unit = (Math.abs(s) / m - 1 / 3) / (2 / 3);
  const sy = Math.sign(s) * Math.min(1, Math.max(0, unit));
  return { lx: x2 + c * gap + hw * sx, ly: y2 + s * gap + hh * sy };
}
