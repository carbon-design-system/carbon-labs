/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// How a projected mark looks: the textured fill's lattice, the solid that
// replaces it on some charts, and the outline round either. Pure: a chart's
// resolved fill (`chartFill`) and its colors in, what the fill surface and
// the chart library draw out. Colors are sRGB hex, as the skin serves them.

import {
  REVEAL_GROW,
  latticePitch,
  type BandFillParams,
  type FillRgb,
} from '@carbon-labs/v12-motion/gpu';
import { hexToOklch, oklchToHex, type Oklch } from '../color-space';
import {
  CHART_DESIGN,
  FILL_MARK_PX,
  type ChartFill,
  type FillSize,
  type FillTexture,
} from '../design';

/* ── the lattice ──────────────────────────────────────────────────────── */

/** A whole-cell texture's lattice: its pitch, and the ink share at each end. */
export interface FillLattice {
  pitch: number;
  coverageNear: number;
  coverageFar: number;
}

/** A texture of whole marks on a lattice. */
type LatticeTexture = Exclude<FillTexture, 'dissolve'>;

/** The size steps under 2px: they sit on the lattice the surface draws. */
const FINE_SIZES: readonly FillSize[] = [0.1875, 0.125, 0.0625];
/** The pitch's step for the other sizes, px. */
const PITCH_STEP = 0.125;
/** The grain's frequency at full size, cycles per px. */
const GRAIN_FREQUENCY = 0.4;

/**
 * The texture a fill draws. The grain isn't drawn here: a fill that asks
 * for it takes the dots.
 *
 * @param texture The fill's texture.
 * @returns The lattice texture drawn.
 */
const drawn = (texture: FillTexture): LatticeTexture =>
  texture === 'dissolve' ? 'dots' : texture;

/**
 * A mark's width over its cell's at a coverage: a square's side or a dot's
 * diameter, by area.
 *
 * @param texture The texture.
 * @param coverage The ink share of a cell.
 * @returns The ratio.
 */
const markRatio = (texture: LatticeTexture, coverage: number): number =>
  texture === 'cells' ? Math.sqrt(coverage) : 2 * Math.sqrt(coverage / Math.PI);

/**
 * The lattice for a size step: the mark is the step's size exactly, the
 * pitch the one the near coverage asks for with at least 1px between marks,
 * and the coverages follow from the two. The far coverage keeps its ratio to
 * the near. A fine step's pitch snaps to the lattice the surface draws, so
 * the mark holds its size.
 *
 * @param texture The texture.
 * @param size The size step.
 * @param coverageNear The ink share asked for at the near end.
 * @param coverageFar The same at the far end.
 * @returns The lattice.
 */
export function fillLattice(
  texture: LatticeTexture,
  size: FillSize,
  coverageNear: number,
  coverageFar: number
): FillLattice {
  const mark = FILL_MARK_PX[size];
  const asked = mark / Math.max(markRatio(texture, coverageNear), 1e-3);
  let pitch: number;
  if (FINE_SIZES.includes(size)) {
    pitch = latticePitch(Math.max(mark + 1, asked));
    if (pitch < mark + 1) {
      pitch = latticePitch(pitch + (pitch < 3 ? 0.5 : 1));
    }
  } else {
    pitch = Math.max(mark + 1, Math.round(asked / PITCH_STEP) * PITCH_STEP);
  }
  const near =
    texture === 'cells'
      ? (mark / pitch) ** 2
      : (Math.PI * (mark / 2) ** 2) / pitch ** 2;
  return {
    pitch,
    coverageNear: near,
    coverageFar: coverageFar * (near / coverageNear),
  };
}

/**
 * A chart's lattice as it draws it: its size step's, moved to the chart's
 * own pitch when it has one (the mark holds its size; the ink thins).
 *
 * @param fill The chart's resolved fill.
 * @returns The lattice.
 */
export function chartLattice({ fill, pitch }: ChartFill): FillLattice {
  const far = fill.falloff === 'none' ? fill.coverageNear : fill.coverageFar;
  const lattice = fillLattice(
    drawn(fill.texture),
    fill.size,
    fill.coverageNear,
    far
  );
  if (!pitch) {
    return lattice;
  }
  const own = FINE_SIZES.includes(fill.size) ? latticePitch(pitch) : pitch;
  const k = (lattice.pitch / own) ** 2;
  return {
    pitch: own,
    coverageNear: lattice.coverageNear * k,
    coverageFar: lattice.coverageFar * k,
  };
}

/**
 * The pitch the surface draws a chart's texture on, px. With no outline a
 * cell is drawn only where it fits whole, so a mark whose edges sit on this
 * pitch fills evenly, edge to edge.
 *
 * @param fill The chart's resolved fill.
 * @returns The pitch.
 */
export function fillPitch(fill: ChartFill): number {
  return latticePitch(chartLattice(fill).pitch);
}

/* ── color ────────────────────────────────────────────────────────────── */

/**
 * An sRGB hex color as channels from 0 to 1, as the fill surface takes it.
 *
 * @param hex `#rrggbb`.
 * @returns The channels.
 */
export function fillRgb(hex: string): FillRgb {
  const n = parseInt(hex.slice(1, 7), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/**
 * An sRGB channel in linear light, and back.
 *
 * @param v The channel, 0 to 1.
 * @returns It, in linear light.
 */
const toLinear = (v: number): number =>
  v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
const toGamma = (v: number): number =>
  v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;

/**
 * Channels from 0 to 1 as hex.
 *
 * @param rgb The channels.
 * @returns `#rrggbb`.
 */
const rgbHex = (rgb: readonly number[]): string =>
  `#${rgb
    .map((v) =>
      Math.round(Math.min(1, Math.max(0, v)) * 255)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`;

/**
 * One color laid over another at an alpha, as the canvas composites.
 *
 * @param over The color on top.
 * @param under The color under it.
 * @param alpha The top color's share.
 * @returns The result.
 */
const blend = (over: FillRgb, under: FillRgb, alpha: number): FillRgb =>
  under.map((u, i) => u + (over[i] - u) * alpha) as FillRgb;

/**
 * A color as OKLab's a and b.
 *
 * @param color The color.
 * @returns Its a and b.
 */
const ab = ({ c, h }: Oklch): [number, number] => [
  c * Math.cos((h * Math.PI) / 180),
  c * Math.sin((h * Math.PI) / 180),
];

/**
 * The solid a projected mark takes in place of its texture: the mark color's
 * tone on the card, opaque. By the family's tone rule: a share of the way
 * from the card to the ink in lightness and in chroma, the hue held (the
 * default), or the average of the texture's marks and gaps in linear light.
 *
 * @param fill The chart's resolved fill.
 * @param ink The mark color.
 * @param surface The card's color under the plot.
 * @returns The solid's color.
 */
export function solidFillColor(
  fill: ChartFill,
  ink: string,
  surface: string
): string {
  const tone = CHART_DESIGN.solidTone;
  const card = fillRgb(surface);
  // The wash and the marks as the chart composites them.
  const base = blend(fillRgb(ink), card, fill.fill.tint);
  const mark = blend(fillRgb(ink), base, fill.fill.opacity);
  if (tone.rule === 'grid') {
    const k = Math.min(1, chartLattice(fill).coverageNear * tone.scale);
    return rgbHex(
      base.map((b, i) => toGamma(k * toLinear(mark[i]) + (1 - k) * toLinear(b)))
    );
  }
  const from = hexToOklch(rgbHex(base));
  const to = hexToOklch(rgbHex(mark));
  if (!from || !to) {
    return ink;
  }
  const lightness = Math.min(1, Math.max(0, tone.strength));
  const chroma =
    tone.rule === 'mix' ? lightness : Math.min(1, Math.max(0, tone.chroma));
  const [a0, b0] = ab(from);
  const [a1, b1] = ab(to);
  const a = a0 + (a1 - a0) * chroma;
  const b = b0 + (b1 - b0) * chroma;
  return oklchToHex({
    l: from.l + (to.l - from.l) * lightness,
    c: Math.hypot(a, b),
    h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  });
}

/* ── the outline ──────────────────────────────────────────────────────── */

/** A projected mark's outline, as a canvas stroke. */
export interface FillOutline {
  stroke: string;
  lineWidth: number;
  /** Null for a solid line. */
  lineDash: number[] | null;
  lineCap: 'round' | 'butt';
}

/** The fewest dots round a small outline, and the least space between them, px. */
const OUTLINE = { minDots: 6, minClear: 1 } as const;

/**
 * A projected mark's outline, or null when its chart draws none. A dotted
 * outline is the fill's own dot on its pitch: round caps on a dash of no
 * length. Fit the dash to the mark's outline with `fitOutline`.
 *
 * @param fill The chart's resolved fill.
 * @param color The outline's color.
 * @returns The stroke.
 */
export function fillOutline(
  fill: ChartFill,
  color: string
): FillOutline | null {
  const { boundary } = fill;
  if (!boundary.projected) {
    return null;
  }
  if (boundary.style === 'dotted') {
    const { pitch, coverageNear } = chartLattice(fill);
    return {
      stroke: color,
      lineWidth: markRatio('dots', coverageNear) * pitch,
      lineDash: [0, pitch],
      lineCap: 'round',
    };
  }
  return {
    stroke: color,
    lineWidth: boundary.width,
    lineDash: boundary.style === 'solid' ? null : [...boundary.dash],
    lineCap: 'butt',
  };
}

/**
 * A rounded rect's perimeter, its corner radius capped at half its short
 * side.
 *
 * @param width Its width.
 * @param height Its height.
 * @param radius Its corner radius.
 * @returns The length.
 */
export function roundRectPerimeter(
  width: number,
  height: number,
  radius = 0
): number {
  const w = Math.max(0, width);
  const h = Math.max(0, height);
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  return 2 * (w + h) - (8 - 2 * Math.PI) * r;
}

/**
 * An outline's dash stretched so a whole number of periods runs round a
 * closed path: every gap the same, the seam's included. A dotted outline
 * round a small mark keeps at least six dots, with 1px clear between them.
 *
 * @param outline The outline.
 * @param length The path's length, px.
 * @returns The fitted dash, or null for a solid line.
 */
export function fitOutline(
  outline: FillOutline,
  length: number
): number[] | null {
  const dash = outline.lineDash;
  const period = dash ? dash.reduce((sum, v) => sum + v, 0) : 0;
  if (!dash || !(period > 0) || !(length > 0)) {
    return dash;
  }
  let count = Math.max(1, Math.round(length / period));
  if (dash[0] === 0) {
    const most = Math.max(
      1,
      Math.floor(length / (outline.lineWidth + OUTLINE.minClear))
    );
    count = Math.max(1, Math.min(Math.max(count, OUTLINE.minDots), most));
  }
  const k = length / (count * period);
  return dash.map((v) => v * k);
}

/* ── the surface's parameters ─────────────────────────────────────────── */

/** Where the near-to-far falloff runs, chart px, for marks that take one. */
export interface FillFalloff {
  axis: 'x' | 'y';
  from: number;
  to: number;
}

/**
 * What the fill surface takes to draw a chart's texture, the clip aside.
 * With no falloff the near coverage holds everywhere: the texture never
 * encodes a value.
 *
 * @param fill The chart's resolved fill.
 * @param color The texture's color.
 * @param falloff Where the falloff runs, for a fill that has one.
 * @returns The parameters.
 */
export function fillSurfaceParams(
  fill: ChartFill,
  color: string,
  falloff?: FillFalloff
): Omit<BandFillParams, 'clip'> {
  const f = fill.fill;
  const lattice = chartLattice(fill);
  const fades = !!falloff && f.falloff !== 'none';
  const far = fades ? lattice.coverageFar : lattice.coverageNear;
  const spread = f.revealSpread > 0 ? f.revealSpread : 1;
  return {
    texture: drawn(f.texture),
    edge: f.edge,
    pitch: lattice.pitch,
    edgeSoftness: f.edgeSoftness,
    coverageNear: lattice.coverageNear,
    coverageFar: far,
    axis: falloff?.axis ?? 'x',
    fadeFrom: falloff?.from ?? 0,
    fadeTo: falloff?.to ?? 0,
    color: fillRgb(color),
    opacity: f.opacity,
    seed: f.seed,
    grainFreq: GRAIN_FREQUENCY / f.size,
    randomness: f.randomness,
    // A drawn outline: whole cells run flush to it instead of stopping short.
    stroke: fill.boundary.projected ? fill.boundary.style : 'none',
    ...(f.falloffStyle === 'scatter' && far !== lattice.coverageNear
      ? { falloffStyle: 'scatter' as const }
      : null),
    ...(spread !== 1 ? { revealGrow: REVEAL_GROW * spread } : null),
  };
}
