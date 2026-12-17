/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import {
  SKELETON_WAVE,
  motionTokens,
  type DurationToken,
  type EasingToken,
  easingCss,
} from '@carbon-labs/v12-motion';
import { clamp01 } from '@carbon-labs/v12-motion';

/* ============================================================================
 * The Processing engine: the framework-free choreography behind
 * <Processing>, on carbon-motion's tokens.
 *
 * It drives four dots; a view layer (the React component, or a web
 * component later) only renders the markup and forwards calls. Each dot
 * sits at 0,0 and is placed by its transform, in polar terms round the
 * drawing's center: `translate(center) rotate(angle) translate(radius)
 * scale(presence)`. A dot is a group of rings whose scale is the pulse
 * ("The pulse as a transform"), or one circle whose `r` is. A group's first
 * inner group, round its rings, is its wave (in the dot's own frame); its
 * rect, if it has one, is its tile (converge).
 *
 *   clock     one page clock for every mark: the loading period's phase on
 *             the document timeline (its grid, as the skeleton wave's), and
 *             a slow-motion change keeps the phase where it is. The pulse
 *             and the spin both read it, so marks on a page pulse and turn
 *             together whenever each one mounted
 *   pulse     each dot's pulse is one infinite animation on that clock, at
 *             its own phase: the dots pulse in sets, with time between
 *             them, one after another a quarter of a period apart in every
 *             formation (the square's four too, not compressed), each
 *             swelling into its ring over 225ms and settling over 600ms,
 *             then all at rest for the same quiet in every formation,
 *             175ms. So a set is 1.5 periods in the line and
 *             the triangle and 1.75 in the square (`processingSetPeriods`),
 *             on the page clock's grid for its formation. A pulse is never
 *             restarted: when a dot takes another place in the set its
 *             phase slides there, gently (a twelfth of a period a period);
 *             into or out of the square the set changes, so the dots finish
 *             the set they are in and the new set starts on the new grid
 *   presence  growing in (the load-in), shrinking out and the square's
 *             fourth dot are each dot's scale, so a dot joins the running
 *             pulse wherever it is: the load-in starts at once and never
 *             waits for, or stretches to, the grid
 *   swing     every formation change is one swing, the original's arcs:
 *             the formation turns clockwise round the center,
 *             PROCESSING_MOTION.swingDeg into a shape (150°) and at least
 *             PROCESSING_MOTION.unwindDeg into the line (90°), every dot on
 *             an arc (spiralling in or out as its radius changes, lifting
 *             out to the original's
 *             arc radius between two shapes), in a cascade, the longest arc
 *             first. Line → shape, shape → line and triangle ↔ square all
 *             swing; none passes through another formation. The clock is
 *             the longest arc's (PROCESSING_MOTION.travel). An unwind gives
 *             the line's places to whichever dots the shortest swing brings
 *             there, as the original does
 *   turns     a new request mid-swing starts from where the dots are and how
 *             fast they are going, and swings on clockwise at least as far
 *             as they are already going: it never reverses, never jumps
 *   wiggle    each dot in turn bobs and comes back: up from the line; out
 *             from the center (the shape's centroid) in a shape, half as far
 *   wave      in place of the pulse, in the line only: one continuous loop
 *             on the loading clock, each dot traveling up and down across
 *             its place, a third of the period behind the one before it,
 *             with no rest. A shape, the wiggle or converge holds it off: it
 *             grows out (a shape pulses; the wiggle waits for it), or stops
 *             where it is (converge sets off from there), and grows back in
 *             when the line is at rest again
 *   shape     what every pulse opens into, in every formation: a ring
 *             (`circle`, the default) or a square (each ring squarer as it
 *             opens, the resting dot still round); the same clocks and set.
 *             A dot takes a new shape at its next rest, so no pulse changes
 *             shape mid-way. Converge's square is its own, whatever the shape
 *   geometry  32px in whole pixels; 24 and 20px the 32px drawing scaled,
 *             so they keep its weight; 16px solid on its own whole-pixel
 *             grid (PROCESSING_GEOMETRY). Clocks read the drawing's units
 *             (32 across at every size), so a swing takes about the same
 *             time at every size
 *   converge  a one-off, on the reference's beats: every dot moves on a
 *             straight line to the center, settling to a resting dot
 *             (moderate-01, exit-expressive); there the dot becomes an
 *             outline of the same size, a square for the circle shape and
 *             a circle for the square shape, growing to its largest
 *             (moderate-02, entrance-productive) and turning evenly
 *             on the shapes' spin from upright; it holds (moderate-03),
 *             shrinks back to a dot (moderate-02, exit-expressive), and the
 *             dots move out to where the formation is by then (moderate-01,
 *             entrance-productive). It starts at once, each dot from where
 *             it is and how big. At 16px the square is solid. Options: no
 *             hold (the square shrinks as soon as it has grown), and `into`,
 *             a formation the way out goes to in place of the one the dots
 *             left, standing where it appears on its own
 *   idle      while nothing moves no script runs: the pulses, and in a shape
 *             one spin animation per dot, are Web Animations. Swings,
 *             presence, the wiggle and a phase sliding are drawn frame by
 *             frame
 *
 * Every clock is read when a move starts: the loading period
 * (`SKELETON_WAVE.periodMs`), the duration tokens, and the host's time scale
 * (slow motion), so a token draft reaches it too.
 * ========================================================================== */

export type ProcessingMode = 'loading' | 'triangle' | 'square' | 'out';
/** What every dot's pulse opens into, in every formation: a ring (`circle`), or a square. */
export type ProcessingShape = 'circle' | 'square';
/** How `out` leaves: each dot shrinking in place (`shrink`), or every dot on converge's way in, gone as it arrives (`converge`). */
export type ProcessingExit = 'shrink' | 'converge';
/** Converge's options: whether the square holds, and where the dots go from the center. */
export interface ProcessingConvergeOptions {
  /** The square holds, turning, before it shrinks (`convergeHold`). Default true. */
  hold?: boolean;
  /**
   * The mode the dots go out into from the center, on converge's way out, in place of the
   * formation they came from: the next state arriving from where the work came together.
   */
  into?: Exclude<ProcessingMode, 'out'>;
}

/** Every method resolves true once its state is reached, false if superseded. */
export interface ProcessingEngine {
  /** Restart from nothing: grow in, in `mode`. Static paints end states only. */
  run(
    mode: ProcessingMode,
    loop: boolean,
    staticOnly: boolean
  ): Promise<boolean>;
  /**
   * Go to `mode` from wherever the dots are. Restarts instead when nothing is
   * showing (before the first run, after out) or `loop` / `staticOnly` changed.
   */
  setMode(
    mode: ProcessingMode,
    loop: boolean,
    staticOnly: boolean
  ): Promise<boolean>;
  toLoading(): Promise<boolean>;
  toTriangle(): Promise<boolean>;
  toSquare(): Promise<boolean>;
  wiggle(): Promise<boolean>;
  /** Merge into one upright square at the center, and back (or out into `into`). */
  converge(options?: ProcessingConvergeOptions): Promise<boolean>;
  /** The wave in place of the pulse, or the pulse back: grows in or out from wherever it is. */
  setWave(on: boolean): Promise<boolean>;
  /** What the pulses open into, in every formation: each dot takes it at its next rest. */
  setShape(shape: ProcessingShape): void;
  /** How the next `out` leaves (`ProcessingExit`). Default `shrink`. */
  setExit(exit: ProcessingExit): void;
  out(): Promise<boolean>;
  /** The host's time scale changed: retime the pulse, the spin and any move in place, keeping their phase. */
  retime(): void;
  destroy(): void;
}

export interface ProcessingEngineOptions {
  /** Multiplies every duration (slow motion), read as each move starts. Default 1. */
  timeScale?: () => number;
  /**
   * The engine started or re-timed its infinite loops (the pulses, the spin):
   * the host re-applies its visibility to them (`useLoopVisibility`), so loops
   * started off screen hold there too.
   */
  onLoops?: () => void;
  /** The mark's size, px: its geometry (PROCESSING_GEOMETRY). Default 32. */
  size?: ProcessingGeometrySize;
}

/** A step of the travel table: swings whose longest arc is shorter than `under` drawing units take `token`. */
export interface ProcessingTravelStep {
  under: number;
  token: DurationToken;
}

/**
 * Processing's motion, on carbon-motion's tokens. The pulse and the spin are
 * the loading clock (read when used); every swing takes its clock from its
 * longest arc; presence and the wiggle are duration tokens.
 */
export const PROCESSING_MOTION = {
  /** One pulse, ms: the loading clock. */
  get periodMs(): number {
    return SKELETON_WAVE.periodMs;
  },
  /**
   * One steady revolution of a formation, in loading periods: 36°/s, the reference's turn for
   * converge's square (37°/s), so the shapes and the square turn on one clock.
   */
  revolutionPeriods: 10,
  /**
   * How far a change into a shape (from the line, or from the other shape)
   * turns the formation clockwise, degrees: a long, dramatic sweep (the
   * original swings up to 330° into a shape). A shape
   * can stand anywhere, so the swing is exactly this, give or take each
   * dot's fold (±30° from the line to a triangle). Not wider: the fastest
   * dot grows with the swing, on a clock that can't grow past slow-03 (a
   * swing turned back mid-move peaks at 1.77 units a frame at 90°, 2.07 at
   * 150°, 2.3 at 180°).
   */
  swingDeg: 150,
  /**
   * The least a change into the line turns the formation clockwise, degrees
   * (the original's unwind turned at least this far). The line's places are
   * fixed, so an unwind swings on to the first time they come round: this up
   * to one turn of the shape's symmetry more (90° to 210° from a triangle,
   * 90° to 180° from a square). Not wider: the longest unwind is already
   * the fastest dot on the slowest clock the mark has (slow-03).
   */
  unwindDeg: 90,
  /**
   * A swing's clock by the longest arc any dot travels, in units of the
   * 32-unit drawing (so a swing takes the same time at every size). Duration
   * follows travel, on the mark's own scale, as the selection kit's glides
   * have theirs: line → square swings the line's ends about 18 units,
   * triangle ↔ square about 20 and line → triangle about 22, so every swing
   * into a shape takes slow-03; an unwind 11 to 29. (slow-03 from 16 units,
   * so the wider swings take the longer clock and keep their speed; slow-02
   * and slow-03 are the mark's recorded exception.)
   */
  travel: [
    { under: 8, token: 'moderate-03' },
    { under: 12, token: 'slow-01' },
    { under: 16, token: 'slow-02' },
    { under: Infinity, token: 'slow-03' },
  ] as readonly ProcessingTravelStep[],
  /** The delay between dots setting off on a swing, the longest arc first. */
  swingStagger: 'fast-00' as DurationToken,
  /** Each dot growing in (the load-in, or a restart). */
  grow: 'slow-01' as DurationToken,
  /** The delay between dots growing in. */
  growStagger: 'fast-02' as DurationToken,
  /** Each dot shrinking to nothing. */
  out: 'fast-01' as DurationToken,
  /** The delay between dots shrinking. */
  outStagger: 'fast-00' as DurationToken,
  /** One dot's bob, in the line or in a shape. */
  wiggle: 'slow-01' as DurationToken,
  /** The delay between dots' bobs. */
  wiggleStagger: 'moderate-02' as DurationToken,
  /**
   * One dot's swell into its ring, in loading periods: 0.225, 225ms.
   */
  pulseSwell: 0.225,
  /** Its settle back to rest, in loading periods (0.6): the pulse is 825ms. */
  pulseSettle: 0.6,
  /**
   * The delay between one dot's pulse and the next in a set, in loading periods: a quarter (250ms), in
   * every formation.
   */
  pulseStagger: 0.25,
  /**
   * The quiet between sets, in loading periods: from the last dot's pulse back at rest to the first
   * dot's next pulse, the same in every formation, the square too: 175ms. A set is its pulses and
   * this quiet (`processingSetPeriods`):
   * the line's and the triangle's three pulses start 0, 250 and 500ms in, the last is back at rest by
   * 1325ms, and the next set starts at 1500ms; the square's fourth starts at 750ms, is at rest by 1575ms,
   * and its next set starts at 1750ms.
   */
  pulseRest: 0.175,
  /** The pulse's swell and a dot growing in. */
  entrance: 'entrance-expressive' as EasingToken,
  /** A dot shrinking. */
  exit: 'exit-expressive' as EasingToken,
  /** The pulse's fall back to rest: it leaves the peak at rest, so the peak is round, not a cusp. */
  settle: 'standard-productive' as EasingToken,
  /** The swings: their speed peaks under three times the average, never a whip. */
  move: 'standard-productive' as EasingToken,
  /** The wiggle. */
  standard: 'standard-expressive' as EasingToken,
  /** The wave's travel between its two ends: eased in and out, so it turns at each end smoothly. */
  wave: 'standard-productive' as EasingToken,
  /** The wave growing in (turned on) and out (turned off, one step faster). */
  waveIn: 'slow-01' as DurationToken,
  waveOut: 'moderate-03' as DurationToken,
  /**
   * Converge, the reference's beats on the nearest tokens: the dots in to the center
   * (moderate-01, exit-expressive), the dot there becoming the square and growing to the peak's
   * size (moderate-02, entrance-productive), holding (moderate-03), shrinking back to a dot
   * (moderate-02, exit-expressive), and the dots out to the formation (moderate-01,
   * entrance-productive, exit-expressive's mirror). The square turns throughout on the spin.
   */
  converging: 'exit-expressive' as EasingToken,
  convergeMove: 'moderate-01' as DurationToken,
  /** Converge: the dots going back out. */
  squaring: 'entrance-productive' as EasingToken,
  /** How long the converged square holds, turning, before it shrinks. */
  convergeHold: 'moderate-03' as DurationToken,
  /** The square growing from a dot to the peak's size, and shrinking back (on `converging`). */
  squareGrow: 'entrance-productive' as EasingToken,
  squareGrowDuration: 'moderate-02' as DurationToken,
  squareShrinkDuration: 'moderate-02' as DurationToken,
  /**
   * The converge exit: converge's way in (`convergeMove`, `converging`), every dot shrinking over
   * the last `out` of it, together, so each is gone as it arrives and nothing is left at the center.
   */
  convergeExitShrink: 'fast-01' as DurationToken,
};

/** The duration token for a swing whose longest arc is `units` of the 32-unit drawing. */
export function processingTravelToken(units: number): DurationToken {
  const table = PROCESSING_MOTION.travel;
  for (const step of table) {
    if (units < step.under) {
      return step.token;
    }
  }
  return table[table.length - 1]!.token;
}

export type ProcessingKind = 'line' | 'triangle' | 'square';
type Kind = ProcessingKind;
/** A dot on the drawing for converge: its center, its presence, its outer radius and its hole's. */
interface TilePoint {
  x: number;
  y: number;
  p: number;
  R: number;
  h: number;
  /** How round its outline is, 1 a circle, 0 a square. Default 1. */
  round?: number;
  /** Its rings' angle on the drawing, degrees: a square tile keeps it. */
  deg?: number;
}
/** What keeps the dots working: the pulse, or the wave. */
type Beat = 'swell' | 'wave';

// ─── Geometry ─────────────────────────────────────────────────────────────────

/** The mark's sizes, px. */
export type ProcessingGeometrySize = 16 | 20 | 24 | 32;

/** A size's drawing in pixels at that size (PROCESSING_GEOMETRY). */
export interface ProcessingGeometryPx {
  dot: number;
  stroke: number;
  peak: number;
  converge: number;
  line: number;
  half: number;
  rise: number;
  push: number;
  offset: number;
}

/** The standard drawing, 32px: every edge on a whole pixel at 1x and 2x. */
const STANDARD: ProcessingGeometryPx = {
  dot: 4,
  stroke: 2,
  peak: 8,
  converge: 10,
  line: 10,
  half: 5,
  rise: 6,
  push: 3,
  offset: 0,
};

/** The standard drawing at `size`: every dimension scaled by size/32, whole pixels or not. */
const mapped = (size: number): ProcessingGeometryPx => {
  const px = { ...STANDARD };
  (Object.keys(px) as (keyof ProcessingGeometryPx)[]).forEach((k) => {
    px[k] = (STANDARD[k] * size) / 32;
  });
  return px;
};

/**
 * Each size's drawing in pixels at that size:
 *   dot     a resting dot's width, solid: twice the stroke, so the ring's hole starts at nothing;
 *           the pulse's peak is two dots
 *   stroke  the open ring's and converge's shape's line
 *   peak    the pulse's outer width at its peak
 *   converge  converge's shape at its largest, outside: a square (the circle shape) or a
 *           circle (the square shape), a pixel past the peak each side at 32px
 *   line    the line's spacing, center to center
 *   half    half the level square's side: the triangle and the square share the circle through
 *           its corners (radius half × √2)
 *   rise    the wiggle's bob up from the line; push, out from a shape's center
 *   offset  how far the drawing's center sits toward the box's inline end, px; never up or
 *           down, so the drawing centers in its row. None but at 20px: half a pixel, so the
 *           resting line's 15px of ink lands on whole pixels where the box does, and a host
 *           hanging the box back by the ink's inset (3px) keeps it there
 * 32px is the standard, every edge whole at 1x and 2x. 24px (compact) and 20px (small) are the
 * standard scaled, every dimension by size/32, so they keep its weight and proportions; their
 * edges land where the scale puts them, often between pixels, but for the 20px line's outer
 * edges (its offset). 16px is drawn on its own grid, solid, every edge whole.
 */
export const PROCESSING_GEOMETRY: Record<
  ProcessingGeometrySize,
  ProcessingGeometryPx
> = {
  32: STANDARD,
  24: mapped(24),
  20: { ...mapped(20), offset: 0.5 },
  16: {
    dot: 2,
    stroke: 1,
    peak: 4,
    converge: 6,
    line: 5,
    half: 3,
    rise: 3,
    push: 1,
    offset: 0,
  },
};

/** The drawing's center: every size draws in a 32-unit box. */
const C = 16;

/** A size's geometry in the drawing's units (32 across, whatever the size). */
interface Geometry {
  /** The line's outer dots, from the center. */
  line: number;
  /** The triangle's and the square's vertices: one circle. */
  vertex: number;
  /** A swing between two shapes lifts out to it: a pixel past the vertices. */
  arc: number;
  rise: number;
  push: number;
  /** The pulse's `r` (the ring's middle) at rest and at its peak; its stroke's half. */
  rest: number;
  peak: number;
  halfStroke: number;
  /** The peak's outer radius: every ring is drawn at it, and scaled down. */
  outer: number;
  /** The peak ring's hole, a share of its outer radius. */
  peakHole: number;
  /** A resting dot's width, edge to edge. */
  dot: number;
  /** The wave's reach either side of a dot's place: half its width. */
  waveReach: number;
  /** Converge's square: its line, and its outer width at its largest (the peak's). */
  squareStroke: number;
  squareOuter: number;
}
const geometries = new Map<ProcessingGeometrySize, Geometry>();
/** `size`'s geometry in drawing units. */
const geometryOf = (size: ProcessingGeometrySize = 32): Geometry => {
  let g = geometries.get(size);
  if (g) {
    return g;
  }
  const px = PROCESSING_GEOMETRY[size];
  const u = 32 / size;
  const halfStroke = (px.stroke * u) / 2;
  const outer = (px.peak * u) / 2;
  const peak = outer - halfStroke;
  const vertex = px.half * Math.SQRT2 * u;
  g = {
    line: px.line * u,
    vertex,
    arc: vertex + u,
    rise: px.rise * u,
    push: px.push * u,
    rest: (px.dot * u) / 2 - halfStroke,
    peak,
    halfStroke,
    outer,
    peakHole: (peak - halfStroke) / outer,
    dot: px.dot * u,
    waveReach: (px.dot * u) / 2,
    squareStroke: px.stroke * u,
    squareOuter: px.converge * u,
  };
  geometries.set(size, g);
  return g;
};
const EPS = 1e-3;
/** How fast a pulse's phase slides, in periods per period (steadily): a dot's interval changes by a twelfth while it slides. */
const SLIDE_RATE = 1 / 12;

/** One place in a formation: its angle (from the formation's base), radius, presence and its turn in the set of pulses. */
interface Slot {
  deg: number;
  r: number;
  p: number;
  /** Its pulse's turn in a set: 0 first, a stagger apart (`PROCESSING_MOTION.pulseStagger`). */
  order: number;
}

/*
 * The formations, place by place. In the line, 0 is left, 1 the center and 2
 * right (angles clockwise from 3 o'clock; the center's is nominal); the
 * fourth place is hidden at the center. The shapes are clockwise from their
 * base, which turns with the page's spin, so each pulse runs clockwise round
 * the shape with the spin. The triangle keeps its fourth place hidden in its
 * open side, where the square's fourth dot grows in, its turn in the set the
 * fourth's, so it joins the set where the square's fourth pulses (the line's
 * hidden place too). Each dot holds the same
 * place number from formation to formation (Formation.perm), except that an
 * unwind may hand the line's places round.
 */
const slotsOf = (g: Geometry): Record<Kind, readonly Slot[]> => ({
  line: [
    { deg: 180, r: g.line, p: 1, order: 0 },
    { deg: 270, r: 0, p: 1, order: 1 },
    { deg: 0, r: g.line, p: 1, order: 2 },
    { deg: 90, r: 0, p: 0, order: 3 },
  ],
  triangle: [
    { deg: 0, r: g.vertex, p: 1, order: 0 },
    { deg: 120, r: g.vertex, p: 1, order: 1 },
    { deg: 240, r: g.vertex, p: 1, order: 2 },
    { deg: 300, r: g.vertex, p: 0, order: 3 },
  ],
  square: [
    { deg: 0, r: g.vertex, p: 1, order: 0 },
    { deg: 90, r: g.vertex, p: 1, order: 1 },
    { deg: 180, r: g.vertex, p: 1, order: 2 },
    { deg: 270, r: g.vertex, p: 1, order: 3 },
  ],
});
/** How many places turn round in an unwind: the shape's visible ones (the triangle's hidden place stays put). */
const TURNING: Record<Kind, number> = { line: 3, triangle: 3, square: 4 };
/** A place's pulse phase, in loading periods into its set: its turn × the stagger. */
const phOf = (slot: Slot) => slot.order * PROCESSING_MOTION.pulseStagger;
/**
 * One set of pulses in a formation, in loading periods: every shown dot's pulse in turn, a stagger
 * apart, and then the quiet (`PROCESSING_MOTION.pulseRest`), so the quiet is the same in every
 * formation: 1.5 periods for the line and the triangle, 1.75 for the square.
 */
export function processingSetPeriods(kind: Kind): number {
  const { pulseStagger, pulseSwell, pulseSettle, pulseRest } =
    PROCESSING_MOTION;
  return (
    (TURNING[kind] - 1) * pulseStagger + pulseSwell + pulseSettle + pulseRest
  );
}
/**
 * How far the resting line's ink sits inside the mark's box, px, at `size`, at its inline start
 * (default) or end: half the box, the drawing's offset, less the outer dot's center and half a
 * dot. 32px 4 and 4, 24px 3 and 3, 20px 3 and 2, 16px 2 and 2. Mirrored right to left, the
 * start keeps its value. A host lines its spacing up with the dots, not the box.
 */
export function processingInkInset(
  size: ProcessingGeometrySize,
  side: 'start' | 'end' = 'start'
): number {
  const px = PROCESSING_GEOMETRY[size];
  const shift = side === 'start' ? px.offset : -px.offset;
  return size / 2 + shift - (px.line + px.dot / 2);
}
/** The drawing's group transform at `size`: its offset in drawing units, inline only, or none. */
export function processingOffset(
  size: ProcessingGeometrySize
): string | undefined {
  const px = PROCESSING_GEOMETRY[size];
  if (!px.offset) {
    return undefined;
  }
  const units = fmt((px.offset * 32) / size);
  return `translate(${units} 0)`;
}
/** Where a shape stands when it appears on its own, and its still picture: the triangle point up, the square level. */
const HOME: Record<Kind, number> = { line: 0, triangle: 150, square: 135 };
const IDENTITY = [0, 1, 2, 3] as const;
/**
 * How far each dot's rings turn in its own frame, degrees: only a square pulse shows it. In the
 * line, none: each square is level. In a shape, an eighth of a turn, so a square's corner points
 * out from the center and its sides face its neighbors (level in the level square, 15° off in the
 * triangle), never a corner toward a corner; it turns as the dots swing between line and shape.
 */
const TILT: Record<Kind, number> = { line: 0, triangle: 45, square: 45 };
/** A wave group's transform: its shift, then its rings' tilt (about the dot's center). */
const tilted = (shift: string, tilt: number) =>
  Math.abs(tilt) < EPS ? shift : `${shift} rotate(${fmt(tilt)}deg)`.trim();

type Curve = (x: number) => number;
const curves = new Map<EasingToken, Curve>();
/** A token's cubic-bezier as a function, for the moves drawn frame by frame. */
const curve = (token: EasingToken): Curve => {
  let fn = curves.get(token);
  if (fn) {
    return fn;
  }
  const [x1, y1, x2, y2] = motionTokens.easing[token] as [
    number,
    number,
    number,
    number,
  ];
  const at = (s: number, a: number, b: number) =>
    3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
  fn = (x: number) => {
    if (x <= 0) {
      return 0;
    }
    if (x >= 1) {
      return 1;
    }
    let lo = 0;
    let hi = 1;
    let s = x;
    for (let k = 0; k < 30; k++) {
      const v = at(s, x1, x2);
      if (Math.abs(v - x) < 1e-7) {
        break;
      }
      if (v < x) {
        lo = s;
      } else {
        hi = s;
      }
      s = (lo + hi) / 2;
    }
    return at(s, y1, y2);
  };
  curves.set(token, fn);
  return fn;
};
const bezier = (token: EasingToken) => easingCss(token);

/** One pulse over a set's clock (`setPeriods` loading periods): swell to the peak, round over it, settle to rest, hold to the next set. */
const pulseFrames = (g: Geometry, setPeriods: number): Keyframe[] => {
  const { pulseSwell, pulseSettle } = PROCESSING_MOTION;
  const rest = `${fmt(g.rest)}px`;
  return [
    { r: rest, easing: bezier(PROCESSING_MOTION.entrance) },
    {
      r: `${fmt(g.peak)}px`,
      offset: pulseSwell / setPeriods,
      easing: bezier(PROCESSING_MOTION.settle),
    },
    { r: rest, offset: Math.min(1, (pulseSwell + pulseSettle) / setPeriods) },
    { r: rest },
  ];
};

/** The wave `u` periods into its loop, 1 to -1: from one end to the other and back, on the wave's curve. */
const waveAt = (u: number) => {
  const x = mod(u, 1);
  const ease = curve(PROCESSING_MOTION.wave);
  return x < 0.5 ? 1 - 2 * ease(x * 2) : -1 + 2 * ease(x * 2 - 1);
};
/** The wave's loop on a dot's wave group over one period, along `v` (in the dot's own frame): `waveAt`, as keyframes. */
const waveFrames = (g: Geometry, v: readonly [number, number]): Keyframe[] => {
  const ease = bezier(PROCESSING_MOTION.wave);
  return [
    { transform: waveShift(g, v, 1), easing: ease },
    { transform: waveShift(g, v, -1), offset: 0.5, easing: ease },
    { transform: waveShift(g, v, 1) },
  ];
};
/** A wave group's transform: `w` of the wave's reach along `v`. */
const waveShift = (g: Geometry, v: readonly [number, number], w: number) =>
  `translate(${fmt(v[0] * g.waveReach * w)}px, ${fmt(v[1] * g.waveReach * w)}px)`;
/** A dot's first child of `tag` (its wave group, its tile), if it has one. */
const childOf = (d: SVGElement, tag: string): SVGElement | null =>
  (Array.from(d.children).find((c) => c.tagName.toLowerCase() === tag) as
    | SVGElement
    | undefined) ?? null;
// ─── Math ─────────────────────────────────────────────────────────────────────

const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;
const mod = (x: number, m: number) => ((x % m) + m) % m;
/** Into (−180, 180]. */
const wrap180 = (deg: number) => 180 - mod(180 - deg, 360);
const fmt = (n: number) => Math.round(n * 1e4) / 1e4;
/** The weighted circular mean of `degs`, or null when nothing weighs. */
const meanDeg = (degs: number[], weights: number[]) => {
  let x = 0;
  let y = 0;
  degs.forEach((d, k) => {
    x += weights[k]! * Math.cos(toRad(d));
    y += weights[k]! * Math.sin(toRad(d));
  });
  return Math.hypot(x, y) < 1e-6 ? null : toDeg(Math.atan2(y, x));
};

/** Whether this environment implements the Web Animations API (jsdom does not). */
export const canAnimate = () =>
  typeof Element !== 'undefined' &&
  typeof Element.prototype.animate === 'function';

// ─── The pulse as a transform ─────────────────────────────────────────────────

/*
 * A ring keeps its stroke as it swells, and a scale would swell the stroke
 * too. So a dot drawn as a group holds PROCESSING_RINGS fixed rings, each at
 * the peak's outer size: from a solid dot (the rest) to the peak's ring. One
 * scale moves them all, on the `r` pulse's keyframes and curves, so the
 * outer edge is exactly the `r` pulse's (`r` and half the stroke); the ring
 * that shows is the one whose hole is nearest the pulse's at that moment (a
 * step of opacity), within 0.2 units. Transform and opacity animate off the
 * main thread: at rest the pulse costs no layout, no style and no script. A
 * dot drawn as one circle pulses its `r`, as before.
 */
/** How many rings a dot drawn as a group holds. */
export const PROCESSING_RINGS = 5;
const holeOf = (g: Geometry, k: number) =>
  (g.peakHole * k) / (PROCESSING_RINGS - 1);
/** Ring `k`'s circle at `size`: its radius and stroke, its outer edge the peak's. */
export function processingRing(
  k: number,
  size: ProcessingGeometrySize = 32
): { r: number; stroke: number } {
  const g = geometryOf(size);
  const stroke = g.outer * (1 - holeOf(g, k));
  return { r: fmt(g.outer - stroke / 2), stroke: fmt(stroke) };
}
/** The scale that puts the rings' outer edge where a circle of radius `r` has its own. */
const scaleOf = (g: Geometry, r: number) =>
  `scale(${fmt((r + g.halfStroke) / g.outer)})`;
/** The `r` at which the pulse's hole is `hole` of its outer radius. */
const rOfHole = (g: Geometry, hole: number) =>
  (g.halfStroke * (1 + hole)) / (1 - hole);
/** The first progress at which `ease` reaches `y`. */
const inverse = (ease: Curve, y: number) => {
  const N = 200;
  for (let i = 1; i <= N; i++) {
    if (ease(i / N) < y) {
      continue;
    }
    let lo = (i - 1) / N;
    let hi = i / N;
    for (let k = 0; k < 24; k++) {
      const mid = (lo + hi) / 2;
      if (ease(mid) >= y) {
        hi = mid;
      } else {
        lo = mid;
      }
    }
    return hi;
  }
  return 1;
};
/** Ring `k`'s keyframes over a set: the scale every ring shares, and its own opacity's steps. */
const ringFrames = (g: Geometry, setPeriods: number, k: number) => {
  const { pulseSwell, pulseSettle } = PROCESSING_MOTION;
  const swell = pulseSwell / setPeriods;
  const settle = Math.min(1, (pulseSwell + pulseSettle) / setPeriods);
  const span = g.peak - g.rest;
  // Where the swell, then the settle, passes a hole of `h`.
  const up = (h: number) =>
    swell *
    inverse(curve(PROCESSING_MOTION.entrance), (rOfHole(g, h) - g.rest) / span);
  const down = (h: number) =>
    swell +
    (settle - swell) *
      inverse(curve(PROCESSING_MOTION.settle), (g.peak - rOfHole(g, h)) / span);
  const last = PROCESSING_RINGS - 1;
  const lo = k > 0 ? (holeOf(g, k - 1) + holeOf(g, k)) / 2 : null;
  const hi = k < last ? (holeOf(g, k) + holeOf(g, k + 1)) / 2 : null;
  // Shown while the hole is between `lo` and `hi`: on the swell, then on the settle.
  const steps: [number, number][] = [];
  if (lo !== null) {
    steps.push([up(lo), 1]);
  }
  if (hi !== null) {
    steps.push([up(hi), 0], [down(hi), 1]);
  }
  if (lo !== null) {
    steps.push([down(lo), 0]);
  }
  const first = lo === null ? 1 : 0;
  const scale: Keyframe[] = [
    {
      transform: scaleOf(g, g.rest),
      easing: bezier(PROCESSING_MOTION.entrance),
    },
    {
      transform: scaleOf(g, g.peak),
      offset: swell,
      easing: bezier(PROCESSING_MOTION.settle),
    },
    { transform: scaleOf(g, g.rest), offset: settle },
    { transform: scaleOf(g, g.rest) },
  ];
  const opacity: Keyframe[] = [
    { opacity: first, offset: 0, easing: 'step-end' },
    ...steps.map(([offset, value]) => ({
      opacity: value,
      offset,
      easing: 'step-end',
    })),
    { opacity: first, offset: 1 },
  ];
  return { scale, opacity };
};

/** What the engine does with a dot's pulse: one animation, or a ring group's together. */
interface Pulse {
  startTime: CSSNumberish | null;
  readonly effect: { updateTiming(timing: OptionalEffectTiming): void } | null;
  onfinish: Animation['onfinish'];
  cancel(): void;
}
/** A dot's rings (in its wave group, when it has one), or none (a dot drawn as one circle). */
const ringsOf = (d: SVGElement): SVGElement[] =>
  // A DOM without SVG element classes (a test's) has no circle dots either.
  typeof SVGCircleElement !== 'undefined' && d instanceof SVGCircleElement
    ? []
    : [...(childOf(d, 'g') ?? d).querySelectorAll<SVGElement>('circle, rect')];
/**
 * Give a dot's rings the shape its pulse opens into: round, or (the `square` shape) squaring
 * as they open, the resting dot still round and the peak's ring a square. Rings drawn as circles
 * stay round.
 */
const shapeRings = (d: SVGElement, shape: ProcessingShape) => {
  const rings = ringsOf(d);
  const last = rings.length - 1;
  rings.forEach((c, k) => {
    if (c.tagName.toLowerCase() !== 'rect') {
      return;
    }
    const r = Number(c.getAttribute('width')) / 2;
    const round = shape === 'circle' || last <= 0 ? 1 : 1 - k / last;
    c.setAttribute('rx', `${fmt(r * round)}`);
  });
};
/** A dot at rest with no pulse: the rest's radius, or the solid ring at the rest's scale. */
const restDot = (g: Geometry, d: SVGElement) => {
  const rings = ringsOf(d);
  if (!rings.length) {
    d.setAttribute('r', `${fmt(g.rest)}px`);
    d.setAttribute('stroke-width', `${fmt(2 * g.halfStroke)}`);
    return;
  }
  rings.forEach((c, k) => {
    c.style.transform = scaleOf(g, g.rest);
    c.style.opacity = k ? '0' : '1';
  });
};
/** Start a dot's pulse over a set of `setPeriods`, `duration` ms, repeating. */
const pulseOn = (
  g: Geometry,
  d: SVGElement,
  setPeriods: number,
  duration: number
): Pulse => {
  const timing = { duration, iterations: Infinity };
  const rings = ringsOf(d);
  if (!rings.length) {
    return d.animate(pulseFrames(g, setPeriods), timing);
  }
  const all = rings.flatMap((c, k) => {
    const f = ringFrames(g, setPeriods, k);
    return [c.animate(f.scale, timing), c.animate(f.opacity, timing)];
  });
  return {
    get startTime() {
      return all[0]!.startTime;
    },
    set startTime(t) {
      all.forEach((a) => (a.startTime = t));
    },
    effect: {
      updateTiming: (t) => all.forEach((a) => a.effect?.updateTiming(t)),
    },
    get onfinish() {
      return all[0]!.onfinish;
    },
    set onfinish(f) {
      all[0]!.onfinish = f;
    },
    cancel: () => all.forEach((a) => a.cancel()),
  };
};

// ─── The page's clock ─────────────────────────────────────────────────────────

/*
 * The loading phase, in periods, shared by every mark on the page. It starts
 * on the document timeline's grid (phase 0 at time 0, as the skeleton wave);
 * a change of period (slow motion) re-anchors it so the phase carries on.
 * One time scale per page: marks under different scales would re-anchor it
 * in turn.
 */
const clock = { period: 0, t: 0, phase: 0 };
const tune = (period: number, t: number) => {
  if (clock.period === period) {
    return;
  }
  if (clock.period > 0) {
    clock.phase += (t - clock.t) / clock.period;
    clock.t = t;
  }
  clock.period = period;
};
const phaseAt = (t: number) => clock.phase + (t - clock.t) / clock.period;
/** The time the page's clock reaches `phase` (periods). */
const timeAt = (phase: number) =>
  clock.t + (phase - clock.phase) * clock.period;

// ─── Tracks: where each dot is at a time ──────────────────────────────────────

/** A dot's place: angle (unwrapped), radius, presence in the formation, and its rings' tilt (TILT). */
interface Dot {
  deg: number;
  r: number;
  p: number;
  tilt: number;
}
/**
 * A formation at rest (turning, for a shape). `perm` is the place each dot
 * holds; `turn` carries the whole turns a swing added to a dot.
 */
interface Formation {
  kind: Kind;
  base: number;
  perm: readonly number[];
  turn: number[];
}
/** A swing from wherever `from` is to `to`: each dot sets off after its `delay` and takes `dur`. */
interface Move {
  from: Track;
  to: Formation;
  t0: number;
  dur: number;
  delay: number[];
  /** The formation's common clockwise turn, degrees: a dot leaving the center spirals out through it. */
  swing: number;
  /** Per dot: whether it spirals out of the center (where it has no angle to start from). */
  fromCenter: boolean[];
  grows: boolean[];
}
type Track = Formation | Move;
const isMove = (k: Track): k is Move => 'from' in k;
const endOf = (m: Move) => m.t0 + Math.max(...m.delay) + m.dur;

/** A dot's presence fade (growing in, shrinking out), apart from the formation's. */
interface Fade {
  from: number;
  to: number;
  start: number;
  dur: number;
  ease: Curve;
}
const fadeAt = (f: Fade, t: number) =>
  t <= f.start
    ? f.from
    : t >= f.start + f.dur
      ? f.to
      : f.from + (f.to - f.from) * f.ease((t - f.start) / f.dur);

/** A dot's pulse phase (periods, unwrapped), sliding from one place in the wave to another. */
interface Slide {
  from: number;
  to: number;
  start: number;
  dur: number;
}

// ─── Engine ───────────────────────────────────────────────────────────────────

export function createProcessingEngine(
  group: SVGGElement,
  dots: readonly SVGElement[],
  options: ProcessingEngineOptions = {}
): ProcessingEngine {
  const scale = options.timeScale ?? (() => 1);
  /** The size's geometry, in drawing units, and its formations' places. */
  const geo = geometryOf(options.size);
  const SLOTS = slotsOf(geo);
  let timeScale = scale();
  const tok = (t: DurationToken) => motionTokens.duration[t] * timeScale;
  const period = () => PROCESSING_MOTION.periodMs * timeScale;
  /** The set the pulses run on, in loading periods: the formation's (`processingSetPeriods`). */
  let setPeriods = processingSetPeriods('line');
  /** One set of pulses, ms: the pulses' own clock. */
  const cycle = () => period() * setPeriods;
  const spinAt = (t: number) =>
    (360 * phaseAt(t)) / PROCESSING_MOTION.revolutionPeriods;
  const now = () => (document.timeline?.currentTime as number | null) ?? 0;
  const noop = () => {};
  const loopsChanged = () => options.onLoops?.();

  const moveEase = () => curve(PROCESSING_MOTION.move);
  const growEase = () => curve(PROCESSING_MOTION.entrance);
  const shrinkEase = () => curve(PROCESSING_MOTION.exit);

  const waveGroups = dots.map((d) => childOf(d, 'g'));
  const tiles = dots.map((d) => childOf(d, 'rect'));
  const square = childOf(group, 'rect');
  const lastWave = dots.map(() => '');
  /** The wave is asked for; the pulses are a swell or none (`beat`), the wave's reach grows to match. */
  let waveOn = false;
  let beat: Beat = 'swell';
  let reach: Fade = { from: 0, to: 0, start: 0, dur: 0, ease: growEase() };
  let waveGoal: ((landed: boolean) => void) | null = null;
  const waveLoops: (Animation | null)[] = dots.map(() => null);
  /** Converge under way: going in, holding, coming back. */
  let conv: {
    /** In to the center, the square growing, held, shrinking, back out. */
    stage: 'in' | 'grow' | 'hold' | 'shrink' | 'out';
    /** When this stage started. */
    at: number;
    /** The dots' clock, in and out. */
    move: number;
    /** The square's clocks: growing, and shrinking. */
    grow: number;
    size: number;
    /** How long it holds. */
    hold: number;
    /** When the square appeared: its turn counts from there, upright. */
    squareAt: number;
    /** Where each dot set off from, and how big it was then. */
    from: TilePoint[];
    /** The converge exit: the way in only, the dots gone as they arrive. */
    exit?: boolean;
    /** Where the way out goes: this formation, from the center, in place of the one they left. */
    into?: Kind;
    resolve: (landed: boolean) => void;
  } | null = null;
  /** A request made during a converge: it comes back first. */
  let afterConverge: {
    run: () => void;
    resolve: (landed: boolean) => void;
  } | null = null;
  let queuedConverge: ((landed: boolean) => void) | null = null;
  /** The queued converge's options. */
  let queuedConvergeOptions: ProcessingConvergeOptions = {};
  /** Reduced motion's converge: the square, then the still picture again. */
  let stillTimer = 0;

  /** What the pulses open into (`setShape`), in every formation; each dot takes it at rest. */
  let ringShape: ProcessingShape = 'circle';
  /** How `out` leaves (`setExit`). */
  let exitKind: ProcessingExit = 'shrink';
  const dotShapes: ProcessingShape[] = dots.map(() => 'circle');
  /** Each dot takes the shape when it is at rest (its resting ring on show), so no pulse changes mid-way. */
  const syncShapes = (all = false) =>
    dots.forEach((d, i) => {
      if (dotShapes[i] === ringShape) {
        return;
      }
      const rest = ringsOf(d)[0];
      if (
        !all &&
        rest &&
        typeof getComputedStyle === 'function' &&
        getComputedStyle(rest).opacity === '0'
      ) {
        return;
      }
      shapeRings(d, ringShape);
      dotShapes[i] = ringShape;
    });
  const shaping = () => dotShapes.some((s) => s !== ringShape);

  let visible = false;
  let staticOnly = false;
  let loopForever = true;
  let track: Track = {
    kind: 'line',
    base: 0,
    perm: IDENTITY,
    turn: [0, 0, 0, 0],
  };
  const fades: Fade[] = dots.map(() => ({
    from: 0,
    to: 0,
    start: 0,
    dur: 0,
    ease: growEase(),
  }));
  const slides: Slide[] = dots.map((_, i) => {
    const ph = phOf(SLOTS.line[i]!);
    return { from: ph, to: ph, start: 0, dur: 0 };
  });
  let goal: { kind: Kind | 'out'; resolve: (landed: boolean) => void } | null =
    null;
  let wig: {
    t0: number;
    dur: number;
    stagger: number;
    /** The formation it bobs in: up from the line, out from a shape's center. */
    kind: Kind;
    /** Each dot's turn in the run: its place, left to right in the line, clockwise round a shape. */
    order: readonly number[];
    fade: { t0: number; dur: number } | null;
    resolve: (landed: boolean) => void;
  } | null = null;
  let queuedWiggle: ((landed: boolean) => void) | null = null;
  /** For loop = false: once grown in, each dot shrinks after one pulse. */
  let once: 'growing' | 'pulsing' | null = null;

  const pulses: (Pulse | null)[] = dots.map(() => null);
  /**
   * A change of set (into or out of the square): the old pulses run out their set (`retiring`), and the
   * new ones wait for the first set on the new formation's grid at or after its end, `at` (ms). `rest`
   * is the old set's end (periods): where a second change before `at` starts from.
   */
  let handover: { at: number; rest: number } | null = null;
  const retiring: Pulse[] = [];
  const pulsePh = dots.map(() => 0);
  const spins: (Animation | null)[] = dots.map(() => null);
  const lastTf = dots.map(() => '');
  let raf = 0;
  /** Places are drawn frame by frame (a swing, presence or the wiggle), not by the spin's animations. */
  let drawing = false;

  const slotOf = (f: Formation, i: number) => SLOTS[f.kind][f.perm[i]!]!;
  const formAt = (f: Formation, i: number, t: number): Dot => {
    const s = slotOf(f, i);
    return {
      deg: s.deg + (f.kind === 'line' ? 0 : f.base + spinAt(t)) + f.turn[i]!,
      r: s.r,
      p: s.p,
      tilt: TILT[f.kind],
    };
  };
  const at = (k: Track, i: number, t: number): Dot => {
    if (!isMove(k)) {
      return formAt(k, i, t);
    }
    if (t >= endOf(k)) {
      return formAt(k.to, i, t);
    }
    // A finished inner swing is its target from now on, so retargets never pile up.
    if (isMove(k.from) && t >= endOf(k.from)) {
      k.from = k.from.to;
    }
    const F = at(k.from, i, t);
    const T = formAt(k.to, i, t);
    const s = clamp01((t - k.t0 - k.delay[i]!) / k.dur);
    const e = moveEase()(s);
    // Between two shapes the arc lifts out to the original's arc radius and
    // settles back; the bump is in the eased progress, so it starts and lands
    // at rest. Nothing lifts past the arc, and a spiral to or from the center
    // stays monotonic (6e + 4e(1 − e) only grows).
    const lift = Math.max(0, geo.arc - Math.max(F.r, T.r));
    return {
      deg: k.fromCenter[i]
        ? T.deg - k.swing * (1 - e)
        : F.deg + (T.deg - F.deg) * e,
      r: F.r + (T.r - F.r) * e + lift * 4 * e * (1 - e),
      p: F.p + (T.p - F.p) * (k.grows[i] ? growEase()(s) : shrinkEase()(s)),
      tilt: F.tilt + (T.tilt - F.tilt) * e,
    };
  };
  const headingOf = (k: Track): Formation => (isMove(k) ? k.to : k);
  const kindOf = (k: Track): Kind => headingOf(k).kind;
  /** A mode's formation, if it names one. */
  const kindOfMode = (mode?: ProcessingMode): Kind | undefined =>
    mode === 'triangle' || mode === 'square'
      ? mode
      : mode === 'loading'
        ? 'line'
        : undefined;

  /** A dot's pulse phase at `t`, in loading periods into its set. */
  const phaseOf = (i: number, t: number) => {
    const s = slides[i]!;
    if (s.dur <= 0 || t >= s.start + s.dur) {
      return s.to;
    }
    if (t <= s.start) {
      return s.from;
    }
    // At a steady rate, so no beat stretches or shrinks by more than the rate.
    return s.from + ((s.to - s.from) * (t - s.start)) / s.dur;
  };
  const sliding = (t: number) => slides.some((s) => t < s.start + s.dur);
  /**
   * Slide every dot's phase to its place in `perm`'s formation, each the
   * shorter way round the set; steadily, at SLIDE_RATE (at least over one
   * period). Line, triangle and square share their turns, so only an unwind
   * that hands the line's places round slides anything.
   */
  const slideTo = (kind: Kind, perm: readonly number[], t: number) => {
    const cur = dots.map((_, i) => phaseOf(i, t));
    const half = setPeriods / 2;
    const by = dots.map(
      (_, i) =>
        mod(phOf(SLOTS[kind][perm[i]!]!) - cur[i]! + half, setPeriods) - half
    );
    const longest = Math.max(...by.map(Math.abs));
    // It moves at SLIDE_RATE periods a period.
    const dur = period() * Math.max(1, longest / SLIDE_RATE);
    by.forEach((d, i) => {
      slides[i] =
        Math.abs(d) < 1e-6
          ? { from: cur[i]!, to: cur[i]!, start: t, dur: 0 }
          : { from: cur[i]!, to: cur[i]! + d, start: t, dur };
    });
  };

  // ── drawing ─────────────────────────────────────────────────────────────────

  const transform = (deg: number, r: number, p: number, dy = 0) =>
    `translate(${C}px, ${fmt(C + dy)}px) rotate(${fmt(deg)}deg) translate(${fmt(r)}px) scale(${fmt(p)})`;
  const write = (i: number, value: string) => {
    if (value === lastTf[i]) {
      return;
    }
    dots[i]!.style.transform = value;
    lastTf[i] = value;
  };
  const cancel = (a: Pulse | null) => {
    try {
      a?.cancel();
    } catch {
      // already gone
    }
  };
  /** The start time that puts a pulse at phase `ph` (periods into its set) of the page's clock at `t`: sets start on the clock's grid, one every `setPeriods`. */
  const pulseStart = (ph: number, t: number) =>
    t - mod(phaseAt(t) - ph, setPeriods) * period();
  const startPulses = (t: number) => {
    dots.forEach((d, i) => {
      cancel(pulses[i]!);
      pulses[i] = null;
      // Under the wave, no pulse: the rings rest.
      if (beat !== 'swell') {
        return;
      }
      const ph = phaseOf(i, t);
      const a = pulseOn(geo, d, setPeriods, cycle());
      a.startTime = pulseStart(ph, t);
      pulses[i] = a;
      pulsePh[i] = ph;
    });
    loopsChanged();
  };
  /** Keep each pulse at its dot's phase while the phase slides. */
  const syncPulses = (t: number) =>
    pulses.forEach((pulse, i) => {
      const ph = phaseOf(i, t);
      if (
        pulse &&
        Math.abs(
          mod(ph - pulsePh[i]! + setPeriods / 2, setPeriods) - setPeriods / 2
        ) > 1e-6
      ) {
        pulse.startTime = pulseStart(ph, t);
        pulsePh[i] = ph;
      }
    });
  const stopPulses = () => {
    pulses.forEach((a, i) => (cancel(a), (pulses[i] = null)));
    retiring.splice(0).forEach(cancel);
    handover = null;
  };
  /** Whether the pulses are waiting, at `t`, for a new formation's first set. */
  const waiting = (t: number) => handover != null && t < handover.at;
  /**
   * Into a formation with another set (the square's is a stagger longer than the line's and the
   * triangle's), or the pulse giving way to the wave or back (`next`; under the wave there are no
   * pulses): the dots finish the set they are in, and the new set starts on the new formation's
   * grid at or after its end, every dot at its new place in it (nothing slides: no pulse is under way
   * in between). Each old pulse runs on to its next start at or after the old set's end, when its dot
   * is at rest (a dot still settling past that end, the line's hidden fourth, finishes first).
   */
  const changeSet = (
    kind: Kind,
    perm: readonly number[],
    t: number,
    next: Beat
  ) => {
    let rest: number;
    if (handover && waiting(t)) {
      // The new set hasn't started, and now never will; the old pulses are still running out.
      pulses.forEach(cancel);
      rest = handover.rest;
    } else {
      rest = Math.ceil(phaseAt(t) / setPeriods - 1e-9) * setPeriods;
      const end = timeAt(rest);
      const C = cycle();
      pulses.forEach((a) => {
        if (!a) {
          return;
        }
        const iterations = Math.ceil(
          (end - Number(a.startTime ?? end)) / C - 1e-6
        );
        if (iterations <= 0) {
          return cancel(a);
        }
        a.effect?.updateTiming({ iterations });
        a.onfinish = () => {
          const idx = retiring.indexOf(a);
          if (idx >= 0) {
            retiring.splice(idx, 1);
          }
        };
        retiring.push(a);
      });
    }
    setPeriods = processingSetPeriods(kind);
    beat = next;
    const at = timeAt(Math.ceil(rest / setPeriods - 1e-9) * setPeriods);
    handover = { at, rest };
    dots.forEach((d, i) => {
      const ph = phOf(SLOTS[kind][perm[i]!]!);
      slides[i] = { from: ph, to: ph, start: t, dur: 0 };
      pulses[i] = null;
      if (beat !== 'swell') {
        return;
      }
      const a = pulseOn(geo, d, setPeriods, cycle());
      a.startTime = at + ph * period();
      pulses[i] = a;
      pulsePh[i] = ph;
    });
    loopsChanged();
  };
  /** Every dot's pulse to its place in `perm`'s formation: slid there within the set, or from the next set of another formation's. */
  const placePulses = (
    kind: Kind,
    perm: readonly number[],
    t: number,
    next: Beat = beat
  ) => {
    if (
      processingSetPeriods(kind) !== setPeriods ||
      next !== beat ||
      waiting(t)
    ) {
      changeSet(kind, perm, t, next);
    } else {
      slideTo(kind, perm, t);
    }
  };
  const stopSpins = () =>
    spins.forEach((a, i) => (cancel(a), (spins[i] = null)));
  /** Hand a resting shape's turning to one Web Animation per dot, from where each is now. */
  const startSpins = (t: number) => {
    stopSpins();
    if (kindOf(track) === 'line') {
      return;
    }
    const rev = PROCESSING_MOTION.revolutionPeriods * period();
    dots.forEach((d, i) => {
      const { deg, r, p } = at(track, i, t);
      const shown = p * fadeAt(fades[i]!, t);
      if (shown < EPS) {
        return;
      }
      const from = mod(deg, 360);
      const a = d.animate(
        [
          { transform: transform(from, r, shown) },
          { transform: transform(from + 360, r, shown) },
        ],
        {
          duration: rev,
          iterations: Infinity,
        }
      );
      a.startTime = t;
      spins[i] = a;
    });
    loopsChanged();
  };

  // ── the wave ────────────────────────────────────────────────────────────────

  /**
   * Dot `i`'s wave in formation `f`, its angle `deg`: its share of the loop behind the page's clock
   * (its turn in the set over the formation's count, so the wave runs on round a shape), and its
   * direction in its own frame: up on the page in the line, out from the center in a shape.
   */
  const waveOf = (f: Formation, i: number, deg: number) => {
    const s = slotOf(f, i);
    const ph = s.order / TURNING[f.kind];
    const a = toRad(deg);
    const v: [number, number] =
      f.kind === 'line' ? [-Math.sin(a), -Math.cos(a)] : [1, 0];
    return { ph, v };
  };
  /** Where dot `i` is in its wave at `t`, 1 to -1. */
  const waveValue = (ph: number, t: number) => waveAt(phaseAt(t) - ph);
  /**
   * Dot `i`'s wave at `t`, at angle `deg`: its direction and how far along it. Across a swing it
   * eases out to nothing at the swing's middle and back in, so the dot can change its turn and its
   * direction there unseen.
   */
  const waveNow = (i: number, t: number, deg: number) => {
    const k = fadeAt(reach, t);
    if (k < EPS) {
      return null;
    }
    let f = headingOf(track);
    let taper = 1;
    if (isMove(track) && t < endOf(track)) {
      const s = clamp01((t - track.t0 - track.delay[i]!) / track.dur);
      const e = moveEase()(s);
      taper = Math.abs(1 - 2 * e);
      f = e < 0.5 ? headingOf(track.from) : track.to;
    }
    const { ph, v } = waveOf(f, i, deg);
    return { v, w: k * taper * waveValue(ph, t) };
  };
  const writeWave = (i: number, value: string) => {
    const g = waveGroups[i];
    if (!g || value === lastWave[i]) {
      return;
    }
    g.style.transform = value;
    lastWave[i] = value;
  };
  const stopWaves = () =>
    waveLoops.forEach((a, i) => (cancel(a), (waveLoops[i] = null)));
  /** The start time that puts a dot's loop at its place in the wave at `t`. */
  const waveStart = (ph: number, t: number) =>
    t - mod(phaseAt(t) - ph, 1) * period();
  /** Hand a resting formation's wave to one Web Animation per dot, at its place in the loop. */
  const startWaves = (t: number) => {
    stopWaves();
    if (reach.to < 1 || fadeAt(reach, t) < 1 || conv) {
      return;
    }
    const f = headingOf(track);
    dots.forEach((_, i) => {
      const g = waveGroups[i];
      if (!g) {
        return;
      }
      const { ph, v } = waveOf(f, i, formAt(f, i, t).deg);
      const a = g.animate(waveFrames(geo, v), {
        duration: period(),
        iterations: Infinity,
      });
      a.startTime = waveStart(ph, t);
      waveLoops[i] = a;
    });
    loopsChanged();
  };
  /** Dot `i`'s bob at `t`, 0 to 1 and back: in the line by its place left to right, in a shape clockwise round it. */
  const bobAt = (i: number, t: number) => {
    if (!wig) {
      return 0;
    }
    const s = (t - wig.t0 - wig.stagger * wig.order[i]!) / wig.dur;
    if (s <= 0 || s >= 1) {
      return 0;
    }
    const ef = curve(PROCESSING_MOTION.standard);
    const bump = s <= 0.5 ? ef(s * 2) : 1 - ef(s * 2 - 1);
    const fade = wig.fade
      ? 1 - moveEase()(clamp01((t - wig.fade.t0) / wig.fade.dur))
      : 1;
    return bump * fade;
  };
  const wiggleEnd = () =>
    wig ? wig.t0 + wig.stagger * (TURNING[wig.kind] - 1) + wig.dur : 0;

  /** Draw every dot at `t`: its place and presence, the wiggle's bob and the wave; or converge. */
  const render = (t: number) => {
    if (conv) {
      drawConverge(t);
      return;
    }
    dots.forEach((_, i) => {
      const d = at(track, i, t);
      const bob = bobAt(i, t);
      const line = wig?.kind === 'line';
      write(
        i,
        transform(
          mod(d.deg, 360),
          d.r + (line ? 0 : geo.push * bob),
          d.p * fadeAt(fades[i]!, t),
          line ? -geo.rise * bob : 0
        )
      );
      const wave = waveNow(i, t, d.deg);
      writeWave(i, tilted(wave ? waveShift(geo, wave.v, wave.w) : '', d.tilt));
    });
  };
  /** Every dot has shrunk to nothing (out under way or done). */
  const gone = (t: number) =>
    fades.every((f) => f.to === 0 && t >= f.start + f.dur);
  const moving = (t: number) =>
    // The converge exit: nothing but the way in, until every dot has gone.
    conv?.exit
      ? !gone(t)
      : (isMove(track) && t < endOf(track)) ||
        fades.some((f) => t < f.start + f.dur) ||
        t < reach.start + reach.dur ||
        (conv != null && !gone(t)) ||
        shaping() ||
        (wig != null && t < wiggleEnd());

  const frame = () => {
    raf = 0;
    const t = now();
    if (drawing) {
      stepConverge(t);
      syncShapes();
      render(t);
      if (!moving(t)) {
        drawing = false;
        land(t);
      }
    }
    syncPulses(t);
    if ((drawing || sliding(t)) && !raf) {
      raf = requestAnimationFrame(frame);
    }
    // At rest: the pulses' last re-timing is this frame's.
    else if (!raf) {
      loopsChanged();
    }
  };
  /** Something started moving at `t`: draw it from now and keep drawing until it lands. */
  const kick = (t: number) => {
    drawing = true;
    render(t);
    syncPulses(t);
    // After drawing, so the hand-off from the spin and the wave's loops is seamless.
    stopSpins();
    stopWaves();
    if (!raf) {
      raf = requestAnimationFrame(frame);
    }
  };

  const resolveGoal = (landed: boolean) => {
    const g = goal;
    goal = null;
    g?.resolve(landed);
  };
  /** Nothing is moving any more (a phase may still be sliding: the frames carry on for it alone). */
  const land = (t: number) => {
    if (isMove(track)) {
      track = track.to;
    }
    // The turns only mattered while moving (what is left is whole turns, or a
    // dot at the center, where its angle shows nothing).
    if (!isMove(track)) {
      track = { ...track, turn: [0, 0, 0, 0] };
    }
    render(t);
    if (wig) {
      const w = wig;
      wig = null;
      w.resolve(!w.fade);
    }
    const out = fades.every((f) => f.to === 0);
    if (out) {
      visible = false;
      once = null;
      dropConverge();
      stopPulses();
      stopSpins();
      stopWaves();
      if (goal?.kind === 'out') {
        resolveGoal(true);
      }
      return;
    }
    if (goal && goal.kind === kindOf(track)) {
      resolveGoal(true);
    }
    if (waveGoal) {
      const w = waveGoal;
      waveGoal = null;
      w(true);
    }
    if (once === 'growing') {
      once = 'pulsing';
      shrinkAfterOnePulse(t);
      return;
    }
    if (queuedConverge) {
      const resolve = queuedConverge;
      queuedConverge = null;
      startConverge(t, resolve, queuedConvergeOptions);
      return;
    }
    if (queuedWiggle) {
      const resolve = queuedWiggle;
      queuedWiggle = null;
      startWiggle(t, resolve);
      return;
    }
    // At rest in the line again: the wave grows back in, if asked for.
    if (retargetWave(t)) {
      kick(t);
      return;
    }
    startSpins(t);
    startWaves(t);
  };

  // ── presence ────────────────────────────────────────────────────────────────

  const growIn = (t: number) =>
    fades.forEach((f, i) => {
      const from = fadeAt(f, t);
      fades[i] = {
        from,
        to: 1,
        start: t + tok(PROCESSING_MOTION.growStagger) * i,
        dur: tok(PROCESSING_MOTION.grow),
        ease: growEase(),
      };
    });
  const shrinkOut = (
    t: number,
    starts?: number[],
    dur = tok(PROCESSING_MOTION.out)
  ) =>
    fades.forEach((f, i) => {
      const from = fadeAt(f, t);
      fades[i] = {
        from,
        to: 0,
        start: starts?.[i] ?? t + tok(PROCESSING_MOTION.outStagger) * i,
        dur,
        ease: shrinkEase(),
      };
    });
  /** loop = false: each dot shrinks as its first full pulse after growing in ends. */
  const shrinkAfterOnePulse = (t: number) => {
    // Under the wave: a loading period after each dot has grown in.
    if (beat !== 'swell') {
      shrinkOut(
        t,
        fades.map((f) => f.start + f.dur + period())
      );
      kick(t);
      return;
    }
    const C = cycle();
    const swell = PROCESSING_MOTION.pulseSwell * period();
    const settle = PROCESSING_MOTION.pulseSettle * period();
    const starts = fades.map((f, i) => {
      const st = pulseStart(phaseOf(i, t), t); // its pulse's start in a set, at or before t
      let peak = st + swell;
      while (peak < f.start + f.dur / 2) {
        peak += C;
      }
      while (peak - C >= f.start + f.dur / 2) {
        peak -= C;
      }
      return peak + settle;
    });
    shrinkOut(t, starts);
    kick(t);
  };

  // ── static end states (reduced motion, no WAAPI) ────────────────────────────

  const snap = (target: Kind | 'out') => {
    cancelAnimationFrame(raf);
    raf = 0;
    drawing = false;
    dropConverge();
    stopPulses();
    stopSpins();
    stopWaves();
    wig = null;
    queuedWiggle?.(false);
    queuedWiggle = null;
    once = null;
    const kind = target === 'out' ? 'line' : target;
    const shown = target === 'out' ? 0 : 1;
    // The wave is the line's only.
    const waving = waveOn && kind === 'line';
    beat = waving ? 'wave' : 'swell';
    reach = { ...reach, from: +waving, to: +waving, start: 0, dur: 0 };
    showSquare(false);
    waveGoal?.(true);
    waveGoal = null;
    setPeriods = processingSetPeriods(kind);
    track = { kind, base: HOME[kind], perm: IDENTITY, turn: [0, 0, 0, 0] };
    fades.forEach(
      (_, i) =>
        (fades[i] = {
          from: shown,
          to: shown,
          start: 0,
          dur: 0,
          ease: growEase(),
        })
    );
    slides.forEach((_, i) => {
      const ph = phOf(SLOTS[kind][i]!);
      slides[i] = { from: ph, to: ph, start: 0, dur: 0 };
    });
    dots.forEach((d, i) => {
      const s = SLOTS[kind][i]!;
      const deg = s.deg + HOME[kind];
      restDot(geo, d);
      tiles[i]?.setAttribute('opacity', '0');
      write(i, transform(mod(deg, 360), s.r, s.p * shown));
      // The wave's still picture: each dot where the wave is at the page clock's start.
      const { ph, v } = waveOf(
        { kind, base: HOME[kind], perm: IDENTITY, turn: [0, 0, 0, 0] },
        i,
        deg
      );
      writeWave(
        i,
        tilted(waving ? waveShift(geo, v, waveAt(-ph)) : '', TILT[kind])
      );
    });
    visible = target !== 'out';
  };

  // ── converge ────────────────────────────────────────────────────────────────

  /** Dot `i` on the drawing at `t`: its center, wave included, and its presence in the formation. */
  const pointOf = (i: number, t: number) => {
    const d = at(track, i, t);
    const a = toRad(d.deg);
    let x = C + d.r * Math.cos(a);
    let y = C + d.r * Math.sin(a);
    const wave = waveNow(i, t, d.deg);
    if (wave) {
      // The wave's direction is in the dot's frame: turned by its angle onto the page.
      const [vx, vy] = wave.v;
      const w = geo.waveReach * wave.w * d.p;
      x += w * (vx * Math.cos(a) - vy * Math.sin(a));
      y += w * (vx * Math.sin(a) + vy * Math.cos(a));
    }
    // The rings' angle on the drawing, so a square tile sets off as the square it was.
    return { x, y, p: d.p, deg: d.deg + d.tilt };
  };
  /** Converge's clocks: the dots' move in and out, the square's grow and shrink, its hold. */
  const convergeClocks = () => ({
    move: tok(PROCESSING_MOTION.convergeMove),
    grow: tok(PROCESSING_MOTION.squareGrowDuration),
    size: tok(PROCESSING_MOTION.squareShrinkDuration),
    hold: tok(PROCESSING_MOTION.convergeHold),
  });
  const ease = (token: EasingToken, s: number) => curve(token)(clamp01(s));
  /** The dots' way to the center at `t`, 0 to 1, and the square's size, 0 (a dot) to 1. */
  const convergeAt = (t: number) => {
    if (!conv) {
      return { move: 0, size: 0 };
    }
    const { converging, squaring } = PROCESSING_MOTION;
    const c = conv;
    const s =
      (t - c.at) /
      (c.stage === 'in' || c.stage === 'out'
        ? c.move
        : c.stage === 'grow'
          ? c.grow
          : c.size);
    switch (c.stage) {
      case 'in':
        return { move: ease(converging, s), size: 0 };
      case 'grow':
        return { move: 1, size: ease(PROCESSING_MOTION.squareGrow, s) };
      case 'hold':
        return { move: 1, size: 1 };
      case 'shrink':
        return { move: 1, size: 1 - ease(converging, s) };
      default:
        return { move: 1 - ease(squaring, s), size: 0 };
    }
  };
  /** Show the tiles in place of the rings, or the rings back. */
  const showTiles = (on: boolean) =>
    dots.forEach((d, i) => {
      const tile = tiles[i];
      if (!tile) {
        return;
      }
      tile.setAttribute('opacity', on ? '1' : '0');
      if (on) {
        ringsOf(d).forEach((c) => (c.style.opacity = '0'));
      } else {
        restDot(geo, d);
      }
    });
  /**
   * Dot `i` as it is drawn now: its ring's outer radius and its hole's (the pulse's ring on show, at
   * its scale), or a resting dot's.
   */
  const ringNow = (i: number) => {
    const rest = { R: geo.dot / 2, h: 0, round: 1 };
    if (typeof getComputedStyle !== 'function') {
      return rest;
    }
    const rings = ringsOf(dots[i]!);
    const k = rings.findIndex((c) => getComputedStyle(c).opacity !== '0');
    if (k < 0) {
      return rest;
    }
    const ring = rings[k]!;
    const m = /matrix\(([\d.e-]+)/.exec(getComputedStyle(ring).transform);
    const R = geo.outer * (m ? Number(m[1]) : geo.dot / 2 / geo.outer);
    // A square ring's roundness, so the tile starts as square as it is.
    const half = Number(ring.getAttribute('width')) / 2;
    const round =
      ring.tagName.toLowerCase() === 'rect' && half > 0
        ? Number(ring.getAttribute('rx')) / half
        : 1;
    return { R, h: holeOf(geo, k) * R, round };
  };
  /**
   * Draw dot `i` `e` of the way from `from` to the center, on its straight line, its size and its
   * hole settling to a resting dot's. Its tile is a stroked rect, round: a ring at the start.
   */
  const drawTile = (i: number, from: TilePoint, e: number, fade: number) => {
    const x = from.x + (C - from.x) * e;
    const y = from.y + (C - from.y) * e;
    // A square tile keeps the angle its ring had; a round one needs none.
    const turn =
      (from.round ?? 1) < 1
        ? ` rotate(${fmt(mod(from.deg ?? 0, 360))}deg)`
        : '';
    write(
      i,
      `translate(${fmt(x)}px, ${fmt(y)}px)${turn} scale(${fmt(from.p * fade)})`
    );
    writeWave(i, '');
    const tile = tiles[i];
    if (tile) {
      const R = from.R + (geo.dot / 2 - from.R) * e;
      const h = from.h * (1 - e);
      const side = R + h;
      tile.setAttribute('x', `${fmt(-side / 2)}`);
      tile.setAttribute('y', `${fmt(-side / 2)}`);
      tile.setAttribute('width', `${fmt(side)}`);
      tile.setAttribute('height', `${fmt(side)}`);
      tile.setAttribute('stroke-width', `${fmt(R - h)}`);
      // Round by the time it is a resting dot, however square the ring it set off as.
      const round = from.round ?? 1;
      tile.setAttribute('rx', `${fmt((side / 2) * (round + (1 - round) * e))}`);
    }
  };
  /**
   * Converge's shape: the other of the pulses' shapes, chosen as it starts. The circle shape's
   * pulses meet in a square, the square shape's in a circle.
   */
  let convergeRound = false;
  /**
   * Converge's shape `g` of the way from a resting dot's size (the dot become the shape in place,
   * its hole nothing) to its largest, outlined in the open ring's stroke, turned `deg` (the
   * shapes' turn, from upright as it appears): square-cornered throughout, or a circle.
   */
  const drawSquare = (g: number, fade: number, deg = 0) => {
    if (!square) {
      return;
    }
    const outer = geo.dot + (geo.squareOuter - geo.dot) * g;
    const side = outer - geo.squareStroke;
    square.style.transform = `translate(${C}px, ${C}px) rotate(${fmt(deg)}deg) scale(${fmt(fade)})`;
    square.setAttribute('x', `${fmt(-side / 2)}`);
    square.setAttribute('y', `${fmt(-side / 2)}`);
    square.setAttribute('width', `${fmt(side)}`);
    square.setAttribute('height', `${fmt(side)}`);
    square.setAttribute('stroke-width', `${fmt(geo.squareStroke)}`);
    square.setAttribute('rx', convergeRound ? `${fmt(side / 2)}` : '0');
  };
  const showSquare = (on: boolean) =>
    square?.setAttribute('opacity', on ? '1' : '0');
  /** Each dot where the formation is at `t`, at rest: where the way back ends. */
  const restPoints = (t: number): TilePoint[] =>
    dots.map((_, i) => ({ ...pointOf(i, t), R: geo.dot / 2, h: 0 }));
  const drawConverge = (t: number) => {
    if (!conv) {
      return;
    }
    const c = conv;
    const { move, size } = convergeAt(t);
    const fade = Math.max(...fades.map((f) => fadeAt(f, t)));
    if (c.stage === 'in' || c.stage === 'out') {
      // Back: to where the formation has come round to by now, each dot at rest.
      const from = c.stage === 'out' ? restPoints(t) : c.from;
      dots.forEach((_, i) => drawTile(i, from[i]!, move, fadeAt(fades[i]!, t)));
      return;
    }
    // The dots are one, at the center: the square in their place.
    dots.forEach((_, i) => write(i, `translate(${C}px, ${C}px) scale(0)`));
    // Turning as the triangle does, from upright as it appeared: round then, and round again by
    // the time it is gone, so its angle shows only while it is a square.
    drawSquare(size, fade, spinAt(t) - spinAt(c.squareAt));
  };
  /** Move converge on to its next stage when its time comes; at the end, the formation picks up. */
  const stepConverge = (t: number) => {
    const c = conv;
    if (!c) {
      return;
    }
    // The converge exit stays on the way in: the dots are gone as they arrive.
    if (c.exit) {
      return;
    }
    const next = (dur: number, stage: typeof c.stage) => {
      if (t >= c.at + dur) {
        c.at += dur;
        c.stage = stage;
        return true;
      }
      return false;
    };
    if (c.stage === 'in' && next(c.move, 'grow')) {
      c.squareAt = c.at;
      showSquare(true);
    }
    if (c.stage === 'grow') {
      next(c.grow, 'hold');
    }
    if (c.stage === 'hold') {
      next(c.hold, 'shrink');
    }
    if (c.stage === 'shrink' && next(c.size, 'out')) {
      showSquare(false);
      // Out into another formation: it stands where it appears on its own, and the way out goes there.
      if (c.into) {
        intoFormation(c.into, c.at);
      }
    }
    if (c.stage === 'out' && t >= c.at + c.move) {
      endConverge(t);
    }
  };
  /** The formation is `kind` from `t`, at once: where converge's way out goes from the center. */
  const intoFormation = (kind: Kind, t: number) => {
    track = {
      kind,
      base: kind === 'line' ? 0 : HOME[kind] - spinAt(t),
      perm: IDENTITY,
      turn: [0, 0, 0, 0],
    };
  };
  /** Back in the formation, at rest: the rings again, the pulses from the next set (or the wave on). */
  const endConverge = (t: number) => {
    const c = conv;
    if (!c) {
      return;
    }
    conv = null;
    showTiles(false);
    showSquare(false);
    const f = headingOf(track);
    changeSet(f.kind, f.perm, t, waveWanted() ? 'wave' : 'swell');
    c.resolve(true);
    const next = afterConverge;
    afterConverge = null;
    next?.run();
  };
  /** Converge stops where it is, unseen (a restart, out landing, teardown). */
  const dropConverge = () => {
    clearTimeout(stillTimer);
    stillTimer = 0;
    queuedConverge?.(false);
    queuedConverge = null;
    afterConverge?.resolve(false);
    afterConverge = null;
    if (conv) {
      const c = conv;
      conv = null;
      showTiles(false);
      showSquare(false);
      c.resolve(false);
    }
  };
  /** A request during converge: it comes back from where it is, on the same curve, and then the request runs. */
  const reverseConverge = (t: number) => {
    if (!conv) {
      return;
    }
    const { converging, squaring } = PROCESSING_MOTION;
    const { move, size } = convergeAt(t);
    if (conv.stage === 'in') {
      // Back out from where they are: the way out's curve, at the same place on it.
      conv.at = t - inverse(curve(squaring), 1 - move) * conv.move;
      conv.stage = 'out';
    } else if (conv.stage === 'grow' || conv.stage === 'hold') {
      conv.at = t - inverse(curve(converging), 1 - size) * conv.size;
      conv.stage = 'shrink';
    }
  };
  /** After a converge under way comes back: run `fn`, its promise for the caller's. */
  const afterIt = (fn: () => Promise<boolean>) =>
    new Promise<boolean>((resolve) => {
      afterConverge?.resolve(false);
      afterConverge = {
        run: () => void fn().then(resolve),
        resolve,
      };
    });
  /** At once: each dot from where it is and how big (mid-pulse too), on one clock, to the center. */
  const startConverge = (
    t: number,
    resolve: (landed: boolean) => void,
    options: ProcessingConvergeOptions = {}
  ) => {
    convergeRound = ringShape === 'square';
    kick(t); // draws the formation now, and hands the spin and the wave's loops to the frames
    // Read before the pulses stop: each dot's ring as it is drawn this frame.
    const from = dots.map((_, i) => ({ ...pointOf(i, t), ...ringNow(i) }));
    stopPulses();
    showTiles(true);
    const { move, grow, size, hold } = convergeClocks();
    conv = {
      stage: 'in',
      at: t,
      move,
      grow,
      size,
      hold: options.hold === false ? 0 : hold,
      squareAt: t,
      from,
      into: kindOfMode(options.into),
      resolve,
    };
    // The wave stops where it is: the dots set off from there.
    reach = { ...reach, from: 0, to: 0, start: 0, dur: 0 };
    render(t);
  };
  /** Reduced motion: the square at once, held for as long as the whole would take, then the still picture. */
  const stillConverge = (
    resolve: (landed: boolean) => void,
    options: ProcessingConvergeOptions = {}
  ) => {
    convergeRound = ringShape === 'square';
    const kind = kindOfMode(options.into) ?? kindOf(track);
    const { move, grow, size, hold } = convergeClocks();
    dots.forEach((_, i) => write(i, `translate(${C}px, ${C}px) scale(0)`));
    dots.forEach((_, i) => writeWave(i, ''));
    showSquare(true);
    drawSquare(1, 1);
    clearTimeout(stillTimer);
    stillTimer = window.setTimeout(
      () => {
        stillTimer = 0;
        snap(kind);
        resolve(true);
      },
      2 * move + grow + (options.hold === false ? 0 : hold) + size
    );
  };
  const converge = (
    options: ProcessingConvergeOptions = {}
  ): Promise<boolean> => {
    if (!visible || fades.some((f) => f.to === 0)) {
      return Promise.resolve(false);
    }
    if (conv || stillTimer) {
      return Promise.resolve(false);
    }
    if (staticOnly) {
      return new Promise((resolve) => stillConverge(resolve, options));
    }
    const t = now();
    // Still on its way somewhere (or growing in, or mid-wiggle): converge once it lands.
    if (moving(t)) {
      queuedConverge?.(false);
      queuedConvergeOptions = options;
      return new Promise((resolve) => (queuedConverge = resolve));
    }
    return new Promise((resolve) => startConverge(t, resolve, options));
  };

  /**
   * The wave runs in the line only, and not with a one-off: a shape, the wiggle or converge holds it
   * off, and it comes back when the line is at rest again (the prop still asks for it).
   */
  const waveWanted = () =>
    waveOn &&
    kindOf(track) === 'line' &&
    !wig &&
    !conv &&
    !queuedWiggle &&
    !queuedConverge;
  /** Grow the wave in or out to what is wanted, from wherever it is; the pulse gives way, or comes back on the next set. */
  const retargetWave = (t: number) => {
    const want = waveWanted();
    if (+want === reach.to) {
      return false;
    }
    reach = {
      from: fadeAt(reach, t),
      to: +want,
      start: t,
      dur: tok(want ? PROCESSING_MOTION.waveIn : PROCESSING_MOTION.waveOut),
      ease: want ? growEase() : shrinkEase(),
    };
    const f = headingOf(track);
    placePulses(f.kind, f.perm, t, want ? 'wave' : 'swell');
    return true;
  };
  /** The wave asked for, or not: in the line it grows in or out; elsewhere it waits for the line. */
  const setWave = (on: boolean): Promise<boolean> => {
    if (on === waveOn) {
      return Promise.resolve(true);
    }
    waveOn = on;
    if (!visible || staticOnly) {
      const waving = waveWanted();
      reach = { ...reach, from: +waving, to: +waving, start: 0, dur: 0 };
      beat = waving ? 'wave' : 'swell';
      if (visible) {
        snap(kindOf(track));
      }
      return Promise.resolve(true);
    }
    const t = now();
    tune(period(), t);
    if (conv || !retargetWave(t)) {
      // Converge, or a shape: the wave comes in, if asked for, when the line is at rest.
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      waveGoal?.(false);
      waveGoal = resolve;
      kick(t);
    });
  };

  // ── swings ──────────────────────────────────────────────────────────────────

  /** One way to swing into `kind`: the places, where the formation stands, each dot's turn and arc. */
  const plan = (
    kind: Kind,
    perm: readonly number[],
    F: Dot[],
    floor: number,
    t: number
  ) => {
    const slots = perm.map((j) => SLOTS[kind][j]!);
    // A shape stands where the dots already are (the circular mean of each
    // shown dot's angle less its place's), then swings `floor` on from there.
    // The line has no choice: it swings on to the first time its places come
    // round, at least `floor`.
    let base = 0;
    if (kind !== 'line') {
      const spin = spinAt(t);
      const m = meanDeg(
        F.map((d, i) => d.deg - slots[i]!.deg - spin),
        F.map((d, i) => d.r * Math.min(d.p, slots[i]!.p))
      );
      base = m ?? HOME[kind] - spin;
    }
    const to: Formation = { kind, base, perm, turn: [0, 0, 0, 0] };
    let T = dots.map((_, i) => formAt(to, i, t));
    // A dot at the center spirals out, one bound for it spirals in: neither
    // has an angle to keep at the center, so each simply turns the swing.
    const fromCenter = F.map((d) => d.r < EPS);
    const free = F.map((d, i) => fromCenter[i] || T[i]!.r < EPS);
    const raw = T.map((d, i) => d.deg - F[i]!.deg);
    const weights = F.map((d, i) =>
      free[i] ? 0 : Math.min(d.p, T[i]!.p) * (d.r + T[i]!.r)
    );
    const mean = meanDeg(raw, weights) ?? 0;
    let swing: number;
    if (kind === 'line') {
      swing = mean + 360 * Math.ceil((floor - mean) / 360 - 1e-9);
    } else {
      swing = floor;
      to.base += floor - mean;
      T = dots.map((_, i) => formAt(to, i, t));
    }
    // Each traveling dot: the common swing, give or take its own fold. The
    // place's turn takes it there exactly (a dot spiralling into the center
    // lands at its start's angle plus the swing, so nothing jumps there).
    const arcs = T.map((d, i) =>
      free[i] ? swing : swing + wrap180(d.deg - F[i]!.deg - swing)
    );
    T.forEach((d, i) => {
      if (!fromCenter[i]) {
        to.turn[i] = arcs[i]! - (d.deg - F[i]!.deg);
      }
    });
    const travel = T.map((d, i) => {
      const src = F[i]!;
      if (Math.max(src.p, d.p) < EPS) {
        return 0;
      }
      const lift = Math.max(0, geo.arc - Math.max(src.r, d.r));
      return Math.hypot(
        d.r - src.r,
        ((src.r + d.r) / 2 + lift / 2) * toRad(Math.abs(arcs[i]!))
      );
    });
    return { to, swing, fromCenter, arcs, travel, T };
  };

  /** Start one swing to `kind` from wherever the dots are at `t`, at the speed they are going. */
  const moveTo = (kind: Kind, t: number) => {
    const F = dots.map((_, i) => at(track, i, t));
    const heading = headingOf(track);
    // Mid-swing, the dots swing on at least as far as they were going.
    let floor =
      kind === 'line'
        ? PROCESSING_MOTION.unwindDeg
        : PROCESSING_MOTION.swingDeg;
    if (isMove(track)) {
      let sum = 0;
      let weight = 0;
      F.forEach((d, i) => {
        // Only dots bound for a place on the circle: one spiralling into the
        // center has no angle to reach.
        const H = formAt(heading, i, t);
        const w = Math.min(d.p, H.p) * H.r;
        sum += w * (H.deg - d.deg);
        weight += w;
      });
      if (weight > 0) {
        floor = Math.max(floor, sum / weight);
      }
    }
    // Into the line from a shape, the line's places go to whichever dots the
    // shortest swing brings there (each turn of the shape's symmetry is a
    // candidate); otherwise every dot keeps its place number.
    const n = TURNING[heading.kind];
    const perms =
      kind === 'line' && heading.kind !== 'line'
        ? Array.from({ length: n }, (_, k) =>
            heading.perm.map((j) => (j < n ? (j + k) % n : j))
          )
        : [heading.perm];
    const best = perms
      .map((perm) => plan(kind, perm, F, floor, t))
      .reduce((a, b) => (b.swing < a.swing - 1e-6 ? b : a));
    // The cascade: the longest arc sets off first, the rest one stagger apart.
    const stagger = tok(PROCESSING_MOTION.swingStagger);
    const order = dots
      .map((_, i) => i)
      .filter((i) => best.travel[i]! > 0)
      .sort(
        (a, b) => Math.abs(best.arcs[b]!) - Math.abs(best.arcs[a]!) || a - b
      );
    const delay = dots.map(() => 0);
    order.forEach((i, k) => (delay[i] = stagger * k));
    track = {
      from: track,
      to: best.to,
      t0: t,
      dur: tok(processingTravelToken(Math.max(0, ...best.travel))),
      delay,
      swing: best.swing,
      fromCenter: best.fromCenter,
      grows: best.T.map((d, i) => d.p >= F[i]!.p),
    };
    // Into a shape the wave grows out; into the line it grows back in, if asked for.
    if (!retargetWave(t)) {
      placePulses(kind, best.to.perm, t);
    }
    // A wiggle under way bows out over the swing.
    if (wig && !wig.fade) {
      wig.resolve(false);
      wig.resolve = noop;
      wig.fade = { t0: t, dur: endOf(track) - t };
    }
  };

  const startWiggle = (t: number, resolve: (landed: boolean) => void) => {
    wig = {
      t0: t,
      dur: tok(PROCESSING_MOTION.wiggle),
      stagger: tok(PROCESSING_MOTION.wiggleStagger),
      kind: kindOf(track),
      order: headingOf(track).perm,
      fade: null,
      resolve,
    };
    kick(t);
  };

  const request = (target: Kind | 'wiggle'): Promise<boolean> => {
    if (target === 'wiggle') {
      return wiggle();
    }
    // Nothing showing (after out): grow in again, in the target.
    if (!visible) {
      return run(
        target === 'line' ? 'loading' : target,
        loopForever,
        staticOnly
      );
    }
    if (staticOnly) {
      snap(target);
      return Promise.resolve(true);
    }
    const t = now();
    // Mid-way through the converge exit: the dots turn round, growing back as they go out.
    if (conv?.exit) {
      conv.exit = false;
      growIn(t);
    }
    // Mid-converge: it comes back first, then this.
    if (conv) {
      reverseConverge(t);
      if (conv) {
        return afterIt(() => request(target));
      }
    }
    tune(period(), t);
    resolveGoal(false);
    queuedWiggle?.(false);
    queuedWiggle = null;
    once = null;
    // An out under way turns round and grows back.
    if (fades.some((f) => f.to === 0)) {
      growIn(t);
    }
    if (kindOf(track) !== target) {
      moveTo(target, t);
    }
    return new Promise((resolve) => {
      goal = { kind: target, resolve };
      kick(t);
    });
  };

  const wiggle = (): Promise<boolean> => {
    if (!visible || fades.some((f) => f.to === 0)) {
      return Promise.resolve(false);
    }
    // Reduced motion: the still picture stays still.
    if (staticOnly) {
      return Promise.resolve(true);
    }
    const t = now();
    // Still on its way somewhere (or growing in, or mid-wiggle), or the wave still out: the wave
    // grows out first, and the bob comes once everything lands.
    if (moving(t) || fadeAt(reach, t) > 0) {
      queuedWiggle?.(false);
      const queued = new Promise<boolean>(
        (resolve) => (queuedWiggle = resolve)
      );
      if (retargetWave(t)) {
        kick(t);
      }
      return queued;
    }
    return new Promise((resolve) => startWiggle(t, resolve));
  };

  const out = (): Promise<boolean> => {
    if (!visible) {
      return Promise.resolve(false);
    }
    resolveGoal(false);
    queuedWiggle?.(false);
    queuedWiggle = null;
    once = null;
    if (staticOnly) {
      snap('out');
      return Promise.resolve(true);
    }
    const t = now();
    if (exitKind === 'converge' && !conv) {
      // The converge exit: every dot from where it is on a straight line to the center, all
      // shrinking together over the way's end. Anything under way (a swing, a wiggle) gives way.
      queuedConverge?.(false);
      queuedConverge = null;
      wig?.resolve(false);
      wig = null;
      startConverge(t, noop);
      conv!.exit = true;
      const end = t + conv!.move;
      const shrink = Math.min(
        conv!.move,
        tok(PROCESSING_MOTION.convergeExitShrink)
      );
      shrinkOut(
        t,
        dots.map(() => end - shrink),
        shrink
      );
    } else {
      // Every dot shrinks from wherever it is; a swing, the spin or a converge carries on under it.
      shrinkOut(t);
    }
    return new Promise((resolve) => {
      goal = { kind: 'out', resolve };
      kick(t);
    });
  };

  const run = (
    mode: ProcessingMode,
    loop: boolean,
    isStatic: boolean
  ): Promise<boolean> => {
    resolveGoal(false);
    queuedWiggle?.(false);
    queuedWiggle = null;
    staticOnly = isStatic;
    loopForever = loop;
    syncShapes(true);
    const kind: Kind = mode === 'triangle' || mode === 'square' ? mode : 'line';
    if (staticOnly) {
      snap(mode === 'out' ? 'out' : kind);
      return Promise.resolve(true);
    }
    snap('out');
    if (mode === 'out') {
      return Promise.resolve(true);
    }
    const t = now();
    timeScale = scale();
    tune(period(), t);
    track = {
      kind,
      base: kind === 'line' ? 0 : HOME[kind] - spinAt(t),
      perm: IDENTITY,
      turn: [0, 0, 0, 0],
    };
    setPeriods = processingSetPeriods(kind);
    slides.forEach((_, i) => {
      const ph = phOf(SLOTS[kind][i]!);
      slides[i] = { from: ph, to: ph, start: t, dur: 0 };
    });
    visible = true;
    once = loop ? null : 'growing';
    startPulses(t);
    growIn(t);
    return new Promise((resolve) => {
      goal = { kind, resolve };
      kick(t);
    });
  };

  const setMode = (mode: ProcessingMode, loop: boolean, isStatic: boolean) => {
    if (!visible || loop !== loopForever || isStatic !== staticOnly) {
      return run(mode, loop, isStatic);
    }
    if (mode === 'out') {
      return out();
    }
    return request(mode === 'loading' ? 'line' : mode);
  };

  const setShape = (shape: ProcessingShape) => {
    if (shape === ringShape) {
      return;
    }
    ringShape = shape;
    // Nothing pulsing (not shown, a still picture): at once. Else each dot at its next rest.
    if (!visible || staticOnly) {
      syncShapes(true);
    } else if (!drawing) {
      kick(now());
    }
  };

  const retime = () => {
    const next = scale();
    if (next === timeScale) {
      return;
    }
    const k = next / timeScale;
    const t = now();
    timeScale = next;
    tune(period(), t);
    if (staticOnly || !visible) {
      return;
    }
    const at0 = (from: number) => t - (t - from) * k;
    const stretch = (m: Track) => {
      if (!isMove(m)) {
        return;
      }
      m.t0 = at0(m.t0);
      m.dur *= k;
      m.delay = m.delay.map((d) => d * k);
      stretch(m.from);
    };
    stretch(track);
    fades.forEach((f) => {
      f.start = at0(f.start);
      f.dur *= k;
    });
    slides.forEach((s) => {
      s.start = at0(s.start);
      s.dur *= k;
    });
    reach.start = at0(reach.start);
    reach.dur *= k;
    if (conv) {
      conv.at = at0(conv.at);
      conv.move *= k;
      conv.size *= k;
      conv.grow *= k;
      conv.hold *= k;
    }
    if (wig) {
      wig.t0 = at0(wig.t0);
      wig.dur *= k;
      wig.stagger *= k;
      if (wig.fade) {
        wig.fade.t0 = at0(wig.fade.t0);
        wig.fade.dur *= k;
      }
    }
    // A change of set under way lands at once: the new set's pulses take their places now.
    retiring.splice(0).forEach(cancel);
    handover = null;
    pulses.forEach((a, i) => {
      if (!a) {
        return;
      }
      a.effect?.updateTiming({ duration: cycle() });
      a.startTime = pulseStart(pulsePh[i]!, t);
    });
    if (drawing) {
      return loopsChanged();
    }
    if (waveLoops.some(Boolean)) {
      startWaves(t);
    }
    if (spins.some(Boolean)) {
      startSpins(t);
    } else {
      loopsChanged();
    }
  };

  // Nothing shows until the first run.
  dots.forEach((d, i) => {
    restDot(geo, d);
    write(i, transform(SLOTS.line[i]!.deg, SLOTS.line[i]!.r, 0));
  });

  return {
    run,
    setMode,
    toLoading: () => request('line'),
    toTriangle: () => request('triangle'),
    toSquare: () => request('square'),
    wiggle: () => request('wiggle'),
    converge,
    setWave,
    setShape,
    setExit: (exit: ProcessingExit) => {
      exitKind = exit;
    },
    out,
    retime,
    destroy: () => {
      cancelAnimationFrame(raf);
      raf = 0;
      drawing = false;
      dropConverge();
      stopWaves();
      waveGoal?.(false);
      waveGoal = null;
      resolveGoal(false);
      queuedWiggle?.(false);
      queuedWiggle = null;
      wig?.resolve(false);
      wig = null;
      stopPulses();
      stopSpins();
      visible = false;
    },
  };
}
