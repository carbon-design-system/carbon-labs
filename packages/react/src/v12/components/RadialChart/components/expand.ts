/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The card growing into its larger self and back: one layout switch, played
// as a glide. The content is laid out once at the new size, inside a host
// that clips it, so nothing reflows while the card's box opens.
//
//   box        the host's box runs from the old card's size to the new
//   pieces     the number, its unit and delta, the status line and each
//              legend row ride from where they were to where they are, glyph
//              on glyph; the headline, which re-wraps, rides and cross-fades
//              with a copy of its old self
//   one size   the description, which only the larger card has, rides the
//              headline's glide and fades up from the 40% mark; on the way
//              back it is a copy that fades out
//   rings      the stack (centers, radii, gap) runs as one, so the gaps hold
//              on every frame; each ring's arc opens on a stagger, the outer
//              ring first. They are drawn each frame from `rings.draw`
//   clocks     one curve for the move: the box and the pieces on the
//              user-initiated change's duration, the rings on the longer
//              one; closing is a step quicker. All from the motion seam
//   pointer    none until it settles
//   reduced    no glide: the new card fades in place on the family's reduced
//              fade. None: it lands at once
//
// A card in the middle of a move that is asked to move again settles the
// first at once and starts the second from where it stands.

import {
  clamp01,
  motionTokens,
  staggerSteps,
  type MotionLevel,
} from '@carbon-labs/v12-motion';
import { createFrameDriver } from '@carbon-labs/v12-motion/charts';
import { chartCurve, resolveChartMotion } from '@carbon-labs/react-charts';
import type { PlotChart } from '@carbon-labs/react-charts/plot';
import { morphLayout, type RadialLayout } from './geometry';
import {
  arriveFrames,
  copyGlideFrames,
  flipFrom,
  glideBox,
  glideFrames,
  rideFrom,
  type Flip,
  type GlideAnchor,
  type GlideBox,
} from './shared/glide';

/** How far through its fade the description's copy is gone on the way back (0 to 1 of the eased fade). */
export const EXIT_BY = 0.4;

/** The clocks of a move, as the seam has them. */
export function expandClocks(expanding: boolean) {
  const standard = chartCurve({ name: 'standard', mode: 'expressive' });
  const exit = chartCurve({ name: 'exit', mode: 'productive' });
  return {
    /** The box, the number, the headline and the status: a user-initiated change of scale. */
    moveMs: motionTokens.duration['moderate-02'],
    /** The rings and the legend rows: opening takes a step longer, closing the move's own. */
    ringsMs: expanding
      ? motionTokens.duration['slow-01']
      : motionTokens.duration['moderate-02'],
    /** Ring `i`'s arc starts this much after the ring outside it. */
    staggerMs: expanding ? staggerSteps['04'] : staggerSteps['02'],
    /** Content that only the larger card has, leaving. */
    exitMs: motionTokens.duration['fast-02'],
    standard,
    exit,
  };
}

/** One piece that glides between the sizes: where to find it, and how to anchor it. */
interface Piece {
  id: string;
  selector: string;
  anchor?: GlideAnchor;
  /** On the rings' clock rather than the card's. */
  rings?: boolean;
}

/** The pieces a card has at both sizes. */
const PIECES: readonly Piece[] = [
  { id: 'number', selector: '.cds-chart-card__number', anchor: 'baseline' },
  { id: 'unit', selector: '.cds-chart-card__unit', anchor: 'baseline' },
  { id: 'delta', selector: '.cds-chart-card__delta', anchor: 'baseline' },
  { id: 'status', selector: '.cds-chart-card__status', anchor: 'baseline' },
  // The card's own controls, at its end, and its buttons.
  { id: 'controls', selector: '.cds-kit-card__header-actions' },
  { id: 'buttons', selector: '.cds-kit-card__buttons' },
];
const HEADLINE = '.cds-chart-card__headline';
const DESCRIPTION = '.cds-chart-card__description';
const ROWS = '.cds-chart-legend__row';

/** A card measured, to glide from. Taken before the new size is drawn. */
export interface ExpandSnapshot {
  /** The host's box. */
  card: DOMRect;
  /** The plot slot's box. */
  plot: DOMRect;
  /** The rings where they were, in the old plot slot's coordinates. */
  layout: RadialLayout | null;
  boxes: Map<string, GlideBox>;
  /** A still copy of the headline, in the type and ink it had, and where it sat in the card. */
  headline: { copy: HTMLElement; left: number; top: number } | null;
  /** The description's, when the old card had one. */
  description: { copy: HTMLElement; left: number; top: number } | null;
}

/**
 * A still copy of an element, kept out of the document until it is pinned:
 * in the type and ink it has now, since a card's type is its size's and the
 * copy outlives the switch.
 *
 * @param host The positioned box the copy will sit in.
 * @param el The element.
 * @returns The copy and where it sits in the host.
 */
function copyOf(host: HTMLElement, el: HTMLElement) {
  const c = host.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  const copy = el.cloneNode(true) as HTMLElement;
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    fontFamily: cs.fontFamily,
    fontSize: cs.fontSize,
    fontWeight: cs.fontWeight,
    lineHeight: cs.lineHeight,
    letterSpacing: cs.letterSpacing,
    color: cs.color,
    position: 'absolute',
    left: `${r.left - c.left}px`,
    top: `${r.top - c.top}px`,
    // A hair wider than measured, so a sub-pixel width never re-wraps it.
    width: `${Math.ceil(r.width) + 1}px`,
    margin: '0',
    pointerEvents: 'none',
  });
  return { copy, left: r.left - c.left, top: r.top - c.top };
}

/**
 * Measures a card before it changes size.
 *
 * @param host The host round the card.
 * @param layout The rings' layout now, in the plot slot's coordinates.
 * @returns The snapshot.
 */
export function snapshotCard(
  host: HTMLElement,
  layout: RadialLayout | null
): ExpandSnapshot {
  const boxes = new Map<string, GlideBox>();
  const measure = (
    id: string,
    el: HTMLElement | null,
    anchor?: GlideAnchor
  ) => {
    if (el) {
      boxes.set(id, glideBox(el, anchor));
    }
  };
  for (const piece of PIECES) {
    measure(piece.id, host.querySelector(piece.selector), piece.anchor);
  }
  const headline = host.querySelector<HTMLElement>(HEADLINE);
  measure('headline', headline, 'baseline');
  host
    .querySelectorAll<HTMLElement>(ROWS)
    .forEach((row, i) => measure(`row-${i}`, row, 'baseline'));
  const description = host.querySelector<HTMLElement>(DESCRIPTION);
  const plot = host.querySelector<HTMLElement>('.cds-chart-card__plot');
  return {
    card: host.getBoundingClientRect(),
    plot: (plot ?? host).getBoundingClientRect(),
    layout,
    boxes,
    headline: headline ? copyOf(host, headline) : null,
    description: description ? copyOf(host, description) : null,
  };
}

/** What a move needs to draw the rings: both layouts and how to paint a moment. */
export interface RingsMove {
  /** Where the rings start, in the new plot slot's coordinates. */
  from: RadialLayout;
  /** Where they end. */
  to: RadialLayout;
  /** Paints a moment, or null once it has settled: the plot's own. */
  draw: (frame: { layout: RadialLayout } | null) => void;
  chart: PlotChart | null;
}

export interface ExpandMove {
  host: HTMLElement;
  from: ExpandSnapshot;
  expanding: boolean;
  level: MotionLevel;
  rings: RingsMove | null;
}

/** A move in progress. */
export interface Moving {
  /** Settles it at once. */
  cancel(): void;
}

/**
 * Plays a card's change of size. Call it once the new size is in the
 * document and measured.
 *
 * @param move The card, where it was, and the rings.
 * @returns The move, to cancel.
 */
export function playExpand({
  host,
  from,
  expanding,
  level,
  rings,
}: ExpandMove): Moving {
  const animations: Animation[] = [];
  const copies: HTMLElement[] = [];
  let driver: ReturnType<typeof createFrameDriver> | null = null;
  let done = false;

  const settle = () => {
    if (done) {
      return;
    }
    done = true;
    driver?.stop();
    for (const a of animations) {
      a.cancel();
    }
    for (const c of copies) {
      c.remove();
    }
    host.removeAttribute('data-moving');
    host.style.removeProperty('border-radius');
    host.style.removeProperty('background-color');
    rings?.draw(null);
  };

  if (level === 'none') {
    rings?.draw(null);
    return { cancel() {} };
  }

  if (level === 'reduced') {
    // No glide: the new card fades in place on the reduced fade.
    const fade = resolveChartMotion('reduced').fade;
    rings?.draw(null);
    if (typeof host.animate === 'function' && fade.durationMs > 0) {
      animations.push(
        host.animate([{ opacity: 0 }, { opacity: 1 }], {
          duration: fade.durationMs,
          easing: fade.css,
        })
      );
    }
    return { cancel: settle };
  }

  const clocks = expandClocks(expanding);
  const move = {
    duration: clocks.moveMs,
    easing: clocks.standard.css,
  };
  const run = (
    el: Element,
    frames: Keyframe[],
    options: KeyframeAnimationOptions = move,
    fill: FillMode = 'backwards'
  ) => {
    if (typeof el.animate === 'function') {
      animations.push(el.animate(frames, { ...options, fill }));
    }
  };

  host.setAttribute('data-moving', '');
  const card = host.querySelector<HTMLElement>('.cds-chart-card');
  if (card) {
    // The box carries the card's own surface: closing, it is larger than the
    // card laid out inside it.
    const surface = getComputedStyle(card);
    host.style.borderRadius = surface.borderRadius;
    host.style.backgroundColor = surface.backgroundColor;
  }
  const now = host.getBoundingClientRect();

  // The box opens from the old card's size to the new.
  run(host, [
    {
      inlineSize: `${from.card.width}px`,
      blockSize: `${from.card.height}px`,
    },
    { inlineSize: `${now.width}px`, blockSize: `${now.height}px` },
  ]);

  // The pieces at both sizes ride from where they were.
  const flips = new Map<string, Flip>();
  const glide = (
    id: string,
    el: HTMLElement | null,
    anchor: GlideAnchor | undefined,
    options: { fade?: boolean; ring?: boolean } = {}
  ) => {
    const was = from.boxes.get(id);
    if (!el || !was) {
      return;
    }
    const at = glideBox(el, anchor);
    const f = flipFrom(was, at);
    flips.set(id, { ...f, at: at.rect });
    if (
      Math.abs(f.dx) < 0.25 &&
      Math.abs(f.dy) < 0.25 &&
      Math.abs(f.s - 1) < 1e-3 &&
      !options.fade
    ) {
      return;
    }
    run(el, glideFrames(f, was, at, { fade: options.fade }), {
      duration: options.ring ? clocks.ringsMs : clocks.moveMs,
      easing: clocks.standard.css,
    });
  };
  for (const piece of PIECES) {
    glide(piece.id, host.querySelector(piece.selector), piece.anchor);
  }
  host
    .querySelectorAll<HTMLElement>(ROWS)
    .forEach((row, i) => glide(`row-${i}`, row, 'baseline', { ring: true }));

  // The headline re-wraps: it rides and fades up, its old copy rides and
  // fades out.
  const headline = host.querySelector<HTMLElement>(HEADLINE);
  glide('headline', headline, 'baseline', { fade: true });
  const was = from.boxes.get('headline');
  if (headline && was && from.headline) {
    const copy = from.headline.copy;
    host.appendChild(copy);
    copies.push(copy);
    const frames = copyGlideFrames(
      was,
      glideBox(headline, 'baseline'),
      copy.getBoundingClientRect()
    );
    if (frames) {
      // Out stays out until the whole move has settled and removes it.
      run(copy, frames, move, 'both');
    } else {
      copy.remove();
    }
  }

  // Content of one size only. The description rides the headline's glide
  // in; going the other way its copy fades out.
  const description = host.querySelector<HTMLElement>(DESCRIPTION);
  if (description) {
    run(
      description,
      arriveFrames(
        rideFrom(flips.get('headline'), description.getBoundingClientRect())
      )
    );
  } else if (from.description) {
    const copy = from.description.copy;
    host.appendChild(copy);
    copies.push(copy);
    // Gone by `EXIT_BY` of the fade: the status line and the buttons rise
    // through the place it held while the card closes.
    run(
      copy,
      [{ opacity: 1 }, { offset: EXIT_BY, opacity: 0 }, { opacity: 0 }],
      { duration: clocks.exitMs, easing: clocks.exit.css },
      'both'
    );
  }

  // The rings: the stack as one, each ring's arc on its stagger.
  let ringsDone: () => void = () => {};
  const ringsFinished = new Promise<void>((resolve) => {
    ringsDone = resolve;
  });
  if (rings?.chart && !rings.chart.isDisposed()) {
    const count = rings.to.rings.length;
    const total = clocks.ringsMs + Math.max(0, count - 1) * clocks.staggerMs;
    const ease = clocks.standard.ease;
    const frame = (t: number) => {
      const on = (start: number) =>
        ease(clamp01((t - start) / Math.max(1, clocks.ringsMs)));
      const layout = morphLayout(
        rings.from,
        rings.to,
        on(0),
        rings.to.rings.map((_, i) => on(i * clocks.staggerMs))
      );
      rings.draw({ layout });
    };
    frame(0);
    driver = createFrameDriver(rings.chart, (t) => {
      frame(Math.min(t, total));
      if (t >= total) {
        ringsDone();
      }
    });
    driver.start();
  } else {
    ringsDone();
  }

  // The move is over when the glides and the rings are.
  void Promise.allSettled([
    ...animations.map((a) => a.finished),
    ringsFinished,
  ]).then(settle);
  return { cancel: settle };
}
