/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// How a multiple arrives, frame by frame. Each multiple runs on one eased
// progress `p`, from 0 to 1, a front sweeping left to right across it:
//
//   line   draws over the first part of `p`, up to the now point: a soft
//          leading edge, each point rising into place behind the tip
//   cone   past the now point the range opens out of it to the front, and the
//          now rule draws down, both landing with the line at `p` of 1
//
// The reveal gives `p` (its clock, one slot for each multiple, a stagger
// apart); this module turns it into geometry and sets that on the live
// elements each frame, so nothing is set with the chart library's own
// animation. Once a multiple has landed its settled geometry is put back and
// its elements are left alone: a data change's tween owns them from there.

import type { PlotChart, Reveal } from '@carbon-labs/react-charts/plot';
import { insetBand } from './edges';
import { CONE_MARKS } from './geometry';

/** A point, px. */
export type Pt = readonly [number, number];

/** A multiple's settled geometry, px: the point the range opens from and the rest. */
export interface Settled {
  p0: Pt;
  high: Pt;
  low: Pt;
  ruleTop: number;
  ruleBottom: number;
  /** How far the dotted edges sit inside the range, px. */
  inset: number;
  /** Where the now point sits along the window, 0 to 1. */
  pNow: number;
}

/** A multiple's settled line, with the arc lengths the draw runs on. */
export interface Chain {
  line: Pt[];
  /** The first vertex inside the window; earlier ones have slid out. */
  first: number;
  /** The arc length at each vertex, 0 before `first`. */
  arc: number[];
  /** The line's whole length. */
  length: number;
  /** How far behind the tip a point is still rising, px of arc. */
  reach: number;
  ink: string;
  /** The color of the edge under the line, where it takes one. */
  rim?: string;
  settled: Settled;
}

/**
 * A line's chain.
 *
 * @param line The line's settled points, px.
 * @param first The first vertex inside the window.
 * @param ink The line's color.
 * @param settled The rest of the multiple, settled.
 * @param growShare The rise's reach along the front, 0 to 1.
 * @returns The chain.
 */
export function chainOf(
  line: Pt[],
  first: number,
  ink: string,
  settled: Settled,
  growShare: number
): Chain {
  const arc = line.map(() => 0);
  let length = 0;
  for (let j = first + 1; j < line.length; j++) {
    length += Math.hypot(
      line[j][0] - line[j - 1][0],
      line[j][1] - line[j - 1][1]
    );
    arc[j] = length;
  }
  return {
    line,
    first,
    arc,
    length,
    reach: (length + CONE_MARKS.soften) * growShare,
    ink,
    settled,
  };
}

/**
 * Where the front is: the tip's place along the line, and how much of the
 * stroke is drawn. The tip runs past the end by the soft edge or the rise's
 * reach, whichever is longer, so the whole line is opaque and landed as the
 * front lands.
 *
 * @param chain The chain.
 * @param front The line's progress, 0 to 1.
 * @returns The tip's arc position, and the stroke's share.
 */
export function chainDraw(
  chain: Chain,
  front: number
): { tip: number; line: number } {
  const end = chain.length + Math.max(CONE_MARKS.soften, chain.reach);
  const tip = front >= 1 ? Infinity : front * end;
  const line =
    chain.length <= 0
      ? tip >= 0
        ? 1
        : 0
      : Math.min(1, Math.max(0, tip / chain.length));
  return { tip, line };
}

/**
 * The x on the chain at an arc position; past the end it goes straight on,
 * so the soft edge clears the last vertex instead of bunching on it.
 *
 * @param chain The chain.
 * @param s The arc position.
 * @returns The x.
 */
function chainX(chain: Chain, s: number): number {
  const pts = chain.line.slice(chain.first);
  const arc = chain.arc.slice(chain.first);
  if (s <= 0) {
    return pts[0][0];
  }
  for (let j = 1; j < pts.length; j++) {
    if (s <= arc[j]) {
      const span = arc[j] - arc[j - 1];
      const u = span > 0 ? (s - arc[j - 1]) / span : 1;
      return pts[j - 1][0] + (pts[j][0] - pts[j - 1][0]) * u;
    }
  }
  return pts[pts.length - 1][0] + (s - arc[arc.length - 1]);
}

/**
 * A color fading to clear between two x: the line's soft leading edge.
 *
 * @param color The color, `#rrggbb`.
 * @param x0 Where it starts to fade.
 * @param x1 Where it is clear.
 * @returns A canvas gradient the chart library takes as a stroke.
 */
function softStroke(color: string, x0: number, x1: number): unknown {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
  return {
    type: 'linear',
    global: true,
    x: Math.min(x0, x1 - 0.5),
    y: 0,
    x2: x1,
    y2: 0,
    colorStops: [
      { offset: 0, color },
      { offset: 1, color: `rgba(${r}, ${g}, ${b}, 0)` },
    ],
  };
}

/** A point `u` of the way from `a` to `b`. */
const lerp = (a: Pt, b: Pt, u: number): Pt => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
];

/** A flat run as points. */
function pairs(flat: readonly number[]): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i + 1 < flat.length; i += 2) {
    out.push([flat[i], flat[i + 1]]);
  }
  return out;
}

/** A cone's three shapes' points. */
export interface ConePoints {
  upper: Pt[];
  lower: Pt[];
  /** The polygon the two bound. */
  solid: Pt[];
}

/**
 * The cone opened `u` of the way from the now point to the horizon: the
 * settled cone scaled about the now point, its edges inset by `inset` (the
 * dotted edge's dots flush inside, the solid to their centers). Nothing while
 * the cone is nowhere wider than a dot. With no inset, the straight edges.
 *
 * @param s The settled geometry.
 * @param u How far open, 0 to 1.
 * @returns The shapes' points.
 */
export function conePoints(s: Settled, u: number): ConePoints {
  const high = lerp(s.p0, s.high, u);
  const low = lerp(s.p0, s.low, u);
  let upper: Pt[];
  let lower: Pt[];
  if (!(s.inset > 0)) {
    upper = [s.p0, high];
    lower = [s.p0, low];
  } else {
    const band = insetBand([...s.p0, ...high], [...s.p0, ...low], s.inset);
    if (!band) {
      return { upper: [], lower: [], solid: [] };
    }
    upper = pairs(band.upper);
    lower = pairs(band.lower);
  }
  return { upper, lower, solid: [...upper, ...lower.slice().reverse()] };
}

/** One multiple's state on the reveal's clock. */
export interface MultipleState {
  /** The eased progress, 0 to 1. */
  p: number;
  /** How much of the line is drawn, 0 to 1. */
  line: number;
  /** How far the cone is open and the rule drawn, 0 to 1. */
  proj: number;
  done: boolean;
}

/**
 * A multiple's state at the reveal's clock. Off the full level, or once the
 * entrance is over, it is landed.
 *
 * @param reveal The reveal.
 * @param key The multiple's key.
 * @param pNow Where the now point sits along the window.
 * @returns The state.
 */
export function multipleState(
  reveal: Reveal,
  key: string,
  pNow: number
): MultipleState {
  const settled = reveal.timing.level !== 'full' || !Number.isFinite(reveal.t);
  const p = settled ? 1 : reveal.progress('measured', key);
  const line = pNow > 0 ? Math.min(1, p / pNow) : 1;
  const proj =
    p >= 1
      ? 1
      : pNow < 1
        ? Math.min(1, Math.max(0, (p - pNow) / (1 - pNow)))
        : 1;
  return { p, line, proj, done: p >= 1 };
}

/** A live element, as the chart library exposes it. */
interface LiveEl {
  setShape(shape: { points?: readonly Pt[]; y2?: number }): void;
  setStyle(style: {
    strokePercent?: number;
    stroke?: unknown;
    opacity?: number;
  }): void;
}

/** What a frame needs of one multiple. */
export interface DriveTarget {
  key: string;
  chain: Chain | undefined;
  /** The multiple's group in the chart, once drawn. */
  group: { childOfName?: (name: string) => LiveEl | null } | null;
}

/**
 * Sets every multiple's live elements for the reveal's clock: the line's
 * draw, soft edge and rise; the rule's draw; the cone's opening. A multiple
 * that has landed gets its settled geometry back, once, and is left alone.
 *
 * @param targets Each multiple's chain and group.
 * @param reveal The reveal.
 * @param driven The keys this has set and not yet restored; kept between calls.
 * @param labels Each multiple's label element, whose opacity follows `p`.
 */
export function driveMultiples(
  targets: readonly DriveTarget[],
  reveal: Reveal,
  driven: Set<string>,
  labels: (key: string) => HTMLElement | null
): void {
  const ease = reveal.timing.measured.ease;
  for (const { key, chain, group } of targets) {
    const set = chain?.settled;
    const el = (name: string) => group?.childOfName?.(name) ?? null;
    const line = el('line');
    const rule = el('rule');
    const upper = el('upper');
    const lower = el('lower');
    const solid = el('solid');
    const rim = el('rim');
    if (!chain || !set || !line || !rule || !upper || !lower) {
      continue;
    }
    const cone = (u: number) => {
      const k = conePoints(set, u);
      upper.setShape({ points: k.upper });
      lower.setShape({ points: k.lower });
      solid?.setShape({ points: k.solid });
    };
    const st = multipleState(reveal, key, set.pNow);
    const label = labels(key);
    /** The line, and its edge where it has one, as one. */
    const stroke = (
      points: Pt[],
      strokePercent: number,
      paint: (color: string) => unknown = (color) => color
    ) => {
      line.setShape({ points });
      line.setStyle({ strokePercent, stroke: paint(chain.ink) });
      if (rim && chain.rim) {
        rim.setShape({ points });
        rim.setStyle({ strokePercent, stroke: paint(chain.rim) });
      }
    };
    if (st.done) {
      if (label) {
        label.style.opacity = '';
      }
      if (!driven.has(key)) {
        continue;
      }
      driven.delete(key);
      stroke(chain.line, 1);
      rule.setShape({ y2: set.ruleBottom });
      cone(1);
      continue;
    }
    driven.add(key);
    if (label) {
      label.style.opacity = String(st.p);
    }
    if (st.line >= 1) {
      stroke(chain.line, 1);
    } else {
      const d = chainDraw(chain, st.line);
      const lift = (s: number) =>
        CONE_MARKS.rise *
        (1 -
          ease(
            Math.min(1, Math.max(0, (d.tip - s) / Math.max(1e-6, chain.reach)))
          ));
      stroke(
        chain.line.map((p, j) =>
          j < chain.first ? p : [p[0], p[1] + lift(chain.arc[j])]
        ),
        d.line,
        (color) =>
          softStroke(
            color,
            chainX(chain, d.tip - CONE_MARKS.soften),
            chainX(chain, d.tip)
          )
      );
    }
    rule.setShape({
      y2: set.ruleTop + (set.ruleBottom - set.ruleTop) * st.proj,
    });
    cone(st.proj);
  }
}

/**
 * A multiple's group in the chart, by its series id.
 *
 * @param chart The chart.
 * @param id The series id.
 * @returns The group, or null before it is drawn.
 */
export function liveGroup(chart: PlotChart, id: string): DriveTarget['group'] {
  if (chart.isDisposed()) {
    return null;
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library's untyped model
  const model: any = (chart as any).getModel?.();
  const series = model?.getSeries?.().find((s: { id: string }) => s.id === id);
  return series?.getData?.()?.getItemGraphicEl?.(0) ?? null;
}

/**
 * Takes the first points off a multiple's drawn line, before a data change
 * moves it: they are the readings that left the window before the last
 * change, all clipped away, and the line the change moves to no longer has
 * them. Nothing shows; each point that stays keeps its place in the list.
 *
 * @param chart The chart.
 * @param id The series id.
 * @param count How many points to take off.
 */
export function trimLine(chart: PlotChart, id: string, count: number): void {
  if (count <= 0) {
    return;
  }
  for (const name of ['line', 'rim']) {
    const line = liveGroup(chart, id)?.childOfName?.(name) as
      | { shape?: { points?: unknown[] }; dirtyShape?: () => void }
      | null
      | undefined;
    const points = line?.shape?.points;
    if (line?.shape && points && points.length > count) {
      line.shape.points = points.slice(count);
      line.dirtyShape?.();
    }
  }
}
