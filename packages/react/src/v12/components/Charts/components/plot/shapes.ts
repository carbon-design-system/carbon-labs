/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The shapes a fill paints, read off the chart as it draws them: each data
// item's own graphic element and its transform, this frame. Whatever is
// moving a mark (its entrance, a data change, nothing) the fill follows it
// paint by paint, so the texture is clipped to what the chart just drew.
//
// A custom series names the element its fill paints `fill`; without one,
// the item's first rect, circle or sector is used. All output is chart px.

import type { FillRgb, FillShape } from '@carbon-labs/v12-motion/gpu';
import type { PlotChart } from './runtime';

/** The chart library's graphic elements and models, which it doesn't type. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped elements
type Loose = any;

const TAU = Math.PI * 2;

/** What each item's shape takes beside its geometry. */
export interface ShapeExtras {
  /** The items the fill paints; every item by default. */
  filter?: (dataIndex: number, key: string) => boolean;
  /** Each item's reveal, 0 to 1: usually its dissolve. 1 by default. */
  reveal?: (dataIndex: number, key: string) => number;
  /** Each item's own color; the fill's by default. */
  color?: (dataIndex: number, key: string) => FillRgb | undefined;
  /** Px to shrink each shape by on every side: half an outline's width. */
  inset?: number;
}

/**
 * A series' data, by index or id.
 *
 * @param chart The chart.
 * @param series The series' index or id.
 * @returns Its data, or null.
 */
function seriesData(chart: PlotChart, series: number | string): Loose | null {
  const model: Loose = (chart as Loose).getModel?.();
  const found: Loose =
    typeof series === 'number'
      ? model?.getSeriesByIndex?.(series)
      : model?.getSeries?.().find((s: Loose) => s.id === series);
  return found?.getData?.() ?? null;
}

/**
 * The element to paint in an item: itself, a child named `fill`, or its
 * first rect, circle or sector.
 *
 * @param el The item's element.
 * @returns The element, or null.
 */
function shapeElement(el: Loose): Loose | null {
  if (!el) {
    return null;
  }
  const paints = (e: Loose): boolean =>
    e &&
    !e.invisible &&
    (e.type === 'rect' || e.type === 'circle' || e.type === 'sector');
  if (!el.isGroup) {
    return paints(el) ? el : null;
  }
  let named: Loose = null;
  let first: Loose = null;
  el.traverse?.((child: Loose) => {
    if (child === el || !paints(child)) {
      return;
    }
    named ??= child.name === 'fill' ? child : null;
    first ??= child;
  });
  return named ?? first;
}

/**
 * A point through an element's transform.
 *
 * @param m The transform, `[a, b, c, d, e, f]`, or null.
 * @param x The point's x.
 * @param y The point's y.
 * @returns The point in chart px.
 */
const through = (m: number[] | null, x: number, y: number): [number, number] =>
  m ? [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]] : [x, y];

/**
 * One element as a fill shape, through its transform (a move and an even
 * scale): a rect with its corner radii, a circle, or a sector of either
 * winding. Null for anything else, a hidden element or an empty shape.
 *
 * @param el The item's element.
 * @param extra Its reveal, color and inset.
 * @returns The shape, or null.
 */
export function elementShape(
  el: Loose,
  extra: { reveal?: number; color?: FillRgb; inset?: number } = {}
): FillShape | null {
  const e = shapeElement(el);
  if (!e) {
    return null;
  }
  const m: number[] | null = e.getComputedTransform?.() ?? null;
  const scale = m ? Math.sqrt(Math.abs(m[0] * m[3] - m[1] * m[2])) : 1;
  const s = e.shape ?? {};
  const inset = extra.inset ?? 0;
  const base = { reveal: extra.reveal, color: extra.color };
  if (e.type === 'rect') {
    const [ax, ay] = through(m, s.x, s.y);
    const [bx, by] = through(m, s.x + s.width, s.y + s.height);
    const x0 = Math.min(ax, bx) + inset;
    const x1 = Math.max(ax, bx) - inset;
    const y0 = Math.min(ay, by) + inset;
    const y1 = Math.max(ay, by) - inset;
    if (!(x1 > x0 && y1 > y0)) {
      return null;
    }
    const corner = (r: number) => Math.max(0, r * scale - inset);
    const r = s.r;
    const radius =
      r == null
        ? undefined
        : Array.isArray(r)
          ? ([
              r[0] ?? 0,
              r[1] ?? r[0] ?? 0,
              r[2] ?? r[0] ?? 0,
              r[3] ?? r[1] ?? r[0] ?? 0,
            ].map(corner) as [number, number, number, number])
          : corner(r);
    return { kind: 'rect', x0, y0, x1, y1, radius, ...base };
  }
  if (e.type === 'circle') {
    const [cx, cy] = through(m, s.cx, s.cy);
    const r = s.r * scale - inset;
    return r > 0 ? { kind: 'circle', cx, cy, r, ...base } : null;
  }
  const [cx, cy] = through(m, s.cx, s.cy);
  const r0 = Math.max(0, (s.r0 ?? 0) * scale + inset);
  const r1 = s.r * scale - inset;
  // The renderer sweeps clockwise from start to end unless told otherwise;
  // the other way round covers the same angles from end to start.
  const clockwise = s.clockwise !== false;
  const from = clockwise ? s.startAngle : s.endAngle;
  const to = clockwise ? s.endAngle : s.startAngle;
  let span = (((to - from) % TAU) + TAU) % TAU;
  if (span === 0 && to !== from) {
    span = TAU;
  }
  return r1 > r0 && span > 0
    ? { kind: 'sector', cx, cy, r0, r1, a0: from, a1: from + span, ...base }
    : null;
}

/**
 * Every item of a series as fill shapes, in data order, as the chart is
 * drawing them now. Items with no element yet, or an empty shape, are left
 * out.
 *
 * @param chart The chart.
 * @param series The series' index or id.
 * @param extras Which items, and each one's reveal, color and inset.
 * @returns The shapes.
 */
export function seriesShapes(
  chart: PlotChart,
  series: number | string,
  extras: ShapeExtras = {}
): FillShape[] {
  const out: FillShape[] = [];
  const data = chart.isDisposed() ? null : seriesData(chart, series);
  const count: number = data?.count?.() ?? 0;
  for (let i = 0; i < count; i++) {
    const key = String(data.getId?.(i) ?? i);
    if (extras.filter && !extras.filter(i, key)) {
      continue;
    }
    const shape = elementShape(data.getItemGraphicEl?.(i), {
      reveal: extras.reveal?.(i, key),
      color: extras.color?.(i, key),
      inset: extras.inset,
    });
    if (shape) {
      out.push(shape);
    }
  }
  return out;
}

/** A reveal front's soft band, as a share of the way across its shape. */
const FRONT_SOFT = 0.3;

/**
 * Shapes whose reveal is a front crossing each one, the texture filling in
 * behind it: from a rect's bottom, along a sector's sweep, from a side. At a
 * reveal of 1 the texture is its settled self. A shape that has a front
 * keeps it.
 *
 * @param shapes The shapes.
 * @param from Where the front starts.
 * @param spread The fill's reveal spread: how many times wider than its
 *   narrowest the soft band is.
 * @returns The shapes, each with its front.
 */
export function withRevealFront<T extends FillShape>(
  shapes: readonly T[],
  from: 'bottom' | 'top' | 'left' | 'right' | 'start',
  spread = 1
): T[] {
  const soft = FRONT_SOFT * (spread > 0 ? spread : 1);
  return shapes.map((shape) =>
    shape.revealFront ? shape : { ...shape, revealFront: { from, soft } }
  );
}
