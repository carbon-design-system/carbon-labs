/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

/** @jsxRuntime automatic */

import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
} from 'react';
import { useFeedbackMotion } from '@carbon-labs/v12-motion';
import { LOADER_KIT, useKitProps } from '@carbon-labs/react-kit-defaults';
import { useLoopVisibility } from '@carbon-labs/react-util';
import {
  PROCESSING_RINGS,
  processingOffset,
  canAnimate,
  createProcessingEngine,
  processingRing,
  type ProcessingConvergeOptions,
  type ProcessingEngine,
  type ProcessingExit,
  type ProcessingMode,
  type ProcessingShape,
} from './processingEngine';
import './processing.scss';

/* ============================================================================
 * Processing — the working mark: three dots that load in and pulse on the
 * loading clock until the host moves them to another state. The markup and
 * the props only; the
 * choreography is in processingEngine.ts, which has no React in it.
 *
 *   mode     the state to be in. On mount the dots load in and go there; a
 *            later change animates from wherever they are, as the handle does:
 *              loading   three dots pulsing in a line
 *              triangle  the dots swing round on arcs into a turning triangle
 *              square    a fourth dot grows in; all four swing into a square
 *              out       they shrink to nothing; any later mode loads in again
 *            Every change is one swing from wherever the dots are, clockwise
 *            on arcs, with the pulse carrying on; a change mid-swing swings
 *            on from there. The wiggle and converge are one-offs, so they
 *            are the handle's only: the wiggle (`triggerWiggle`) up from the
 *            line, out from the center in a shape; converge
 *            (`triggerConverge`) every dot on a straight line to the
 *            center, where they become one outlined square, and back
 *   exit     how `out` leaves: `shrink` (default), each dot in place, a
 *            stagger apart; `converge`, every dot on converge's way in, on a
 *            straight line to the center, all shrinking over its end, so the
 *            work ends in one place and nothing is left there. A later mode
 *            turns them round. Reduced motion: `out` hides them at once
 *   shape    what every pulse opens into, in every mode: `circle` (default),
 *            a ring; `square`, each ring squarer as it opens, the resting
 *            dot still round. A change shows at each dot's next rest.
 *            Converge's square is its own, whatever the shape
 *   wave     the wave in place of the pulse, in the line only: one
 *            continuous loop on the loading clock, each dot traveling half
 *            its width above and below its place, a third of the period
 *            behind the one before it. Turning it on or off grows it in or
 *            out. A shape, the wiggle or converge holds it off; it comes
 *            back when the line is at rest again
 *   color    `currentColor`: the mark takes the text color where it sits
 *   variant  `neutral` (default): that color. `hero`: the dots in the
 *            kit's brand as a small mark, `--cds-hero-ink` (styles/_brand.scss):
 *            the loaders' grade in light themes, a lighter one in dark,
 *            where the loaders' reads too dark for dots this small. Not
 *            given: `KitDefaults variant`, else neutral
 *   size     32px, the standard; 24px, the compact one, a 24px row's own
 *            height; 20px, the small one, a 16px icon's place in a text
 *            row, both still in open rings; or 16px, the smallest fallback
 *            (a 16px box with nothing around it). PROCESSING_GEOMETRY:
 *            32px dots 4 across, 10 apart, opening to 8 in a 2px line,
 *            every edge whole; 24 and 20px the 32px drawing scaled (24px 3
 *            across, 7.5 apart, to 6 in 1.5px; 20px 2.5 across, 6.25
 *            apart, to 5 in 1.25px), so they keep its weight; 16px 2
 *            across, 5 apart, to 4, solid (a ring that small reads as a
 *            smudge at the pulse's peak), every edge whole. Every size
 *            centers in its box. A change of size starts the mark again
 *   motion   the feedback family's: slow motion multiplies every clock (a
 *            change retimes the mark in place, the pulse, the spin and any
 *            move keeping their phase); reduced motion paints each state's
 *            still picture — the line's three dots, the triangle's or the
 *            square's vertices, the wave held at one moment — and `out`
 *            hides them at once. The wiggle does nothing then; converge
 *            shows the square at once and the still picture again after as
 *            long as the whole would take
 *   rtl      the drawing mirrors: the stagger runs right to left and the
 *            spin turns counter-clockwise
 * ========================================================================== */

export type {
  ProcessingConvergeOptions,
  ProcessingExit,
  ProcessingMode,
  ProcessingShape,
};

/** 32px is the standard; 24px the compact size and 20px the small one, in open rings; 16px the smallest fallback, solid. */
export type ProcessingSize = 16 | 20 | 24 | 32;

/** The mark's treatment, the loaders' pair: `neutral` (the host's color) or `hero` (the kit's brand). */
export type ProcessingVariant = 'neutral' | 'hero';

export interface ProcessingProps {
  /** The state to be in; a change animates from the current state. Default `loading`. */
  mode?: ProcessingMode;
  /** What every pulse opens into, in every mode: `circle` (a ring) or `square`. Converge's square is its own. Default `circle`. */
  shape?: ProcessingShape;
  /** How `out` leaves: `shrink`, each dot in place, or `converge`, every dot to the center, gone as it arrives. Default `shrink`. */
  exit?: ProcessingExit;
  /** The wave in place of the pulse, in the line only: each dot travels up and down across its place, one after another, with no rest. Default false. */
  wave?: boolean;
  /** Whether the loading loop repeats. `false` runs one cycle, then shrinks out. A change restarts it. Default true. */
  loop?: boolean;
  /** Status text for assistive technology; a change is announced. Default "Processing". */
  label?: string;
  /** The mark's size, px: 32 (default, the standard), 24 (compact) and 20 (small), in open rings, or 16 (the smallest fallback, solid dots). */
  size?: ProcessingSize;
  // @carbon-proposal api: variant-prop — The color treatment is one `variant` prop (inverse, tonal, outlined, hero, neutral or filled), so color is never said by a role or a structure. TBD
  /** `neutral` (default): the dots in the host's color. `hero`: in the kit's brand (IBM blue by default; `KitDefaults brand`). Not given: `KitDefaults variant`, else neutral. */
  variant?: ProcessingVariant;
  /** Additional class names, on the root. */
  className?: string;
  style?: CSSProperties;
  /**
   * Called when the state set by `mode` is reached. Not called for a mode
   * superseded before it lands, or for handle calls (those return
   * promises). (Not `onTransitionEnd`: that is the DOM's transitionend event's name.)
   */
  onModeEnd?: (mode: ProcessingMode) => void;
}

/**
 * Every method resolves `true` once its state is reached, or `false` if it
 * is superseded (another request, `triggerOut()`, unmount). A request made
 * during a move takes over at once, from wherever the dots are; the wiggle
 * alone waits for the move to land. `triggerOut()` interrupts at once.
 */
export interface ProcessingHandle {
  /** Shrink every visible dot to nothing, from wherever it is. */
  triggerOut: () => Promise<boolean>;
  /** Form a turning triangle, from the line or the square. */
  triggerTriangle: () => Promise<boolean>;
  /** Form a turning square, from the line or the triangle: a fourth dot grows in. */
  triggerSquare: () => Promise<boolean>;
  /**
   * Every dot on a straight line to the exact center, settling to a resting dot's size, all
   * arriving together; there the dot becomes an outlined square of its size (solid at 16px) that
   * grows to the pulse's peak, turning slowly as the shapes do; then it all reverses, back to the
   * formation at rest. It starts
   * at once, each dot from where it is; asked for mid-move, it runs once the move lands.
   * `hold: false` shrinks the square as soon as it has grown; `into` sends the dots out from the
   * center into that mode's formation instead (the host sets `mode` to it once this resolves).
   */
  triggerConverge: (options?: ProcessingConvergeOptions) => Promise<boolean>;
  /**
   * Move each dot out and back, one after another: up from the line, out from the center in a
   * triangle or a square (half as far). Asked for mid-move, it bobs once the move lands.
   */
  triggerWiggle: () => Promise<boolean>;
  /** Unwind a triangle or a square back into the pulsing line. */
  triggerLoading: () => Promise<boolean>;
}

const DOTS = [0, 1, 2, 3];
/** Each dot's rings at each size: the pulse is their scale (processingEngine.ts). */
const RINGS = Object.fromEntries(
  ([16, 20, 24, 32] as const).map((size) => [
    size,
    Array.from({ length: PROCESSING_RINGS }, (_, k) => processingRing(k, size)),
  ])
) as Record<ProcessingSize, { r: number; stroke: number }[]>;

export const Processing = forwardRef<ProcessingHandle, ProcessingProps>(
  function Processing(
    {
      mode = 'loading',
      shape = 'circle',
      exit = 'shrink',
      wave = false,
      loop = true,
      label = 'Processing',
      size = 32,
      variant: variantProp,
      className,
      style,
      onModeEnd,
    },
    ref
  ) {
    // KitDefaults: the provider's variant when none is given; every loader is neutral by default.
    const { variant = 'neutral' } = useKitProps(
      { variant: variantProp },
      LOADER_KIT
    );
    const { level, timeScale } = useFeedbackMotion();
    const reduced = level !== 'full';
    const rootRef = useRef<HTMLDivElement>(null);
    const group = useRef<SVGGElement>(null);
    const dots = useRef<SVGGElement[]>([]);
    const engine = useRef<ProcessingEngine | null>(null);
    const scale = useRef(timeScale);
    const onEnd = useRef(onModeEnd);
    useLayoutEffect(() => {
      onEnd.current = onModeEnd;
      scale.current = timeScale;
    });

    // Off screen, closed or the page hidden: the pulses and the spin hold, and come back on the page's phase.
    const loopVis = useLoopVisibility(rootRef);
    // Before the first paint (layout effects): the engine draws the dots at nothing, so no frame shows
    // them whole before it starts (a passive effect would run after the first paint when nothing else
    // forces a sync re-render on mount).
    useLayoutEffect(() => {
      const e = createProcessingEngine(group.current!, dots.current, {
        timeScale: () => scale.current,
        onLoops: () => loopVis.refresh(),
        size,
      });
      engine.current = e;
      return () => {
        e.destroy();
        engine.current = null;
      };
      // A new size is a new drawing: a new engine, which loads in again.
    }, [loopVis, size]);

    // The pulses' shape: before the mode's effect, below, so a new engine's load-in starts in it.
    // A later change shows at each dot's next rest.
    useLayoutEffect(() => {
      engine.current?.setShape(shape);
    }, [shape, loopVis, size]);

    // How `out` leaves: before the mode's effect, below, so a change to out leaves this way.
    useLayoutEffect(() => {
      engine.current?.setExit(exit);
    }, [exit, loopVis, size]);

    // Slow motion retimes in place; a change of loop or reduced motion restarts;
    // a mode change moves. Each engine is set going once (StrictMode makes two).
    const was = useRef({ mode, loop, reduced, timeScale });
    const started = useRef<ProcessingEngine | null>(null);
    useLayoutEffect(() => {
      const e = engine.current;
      if (!e) return;
      const prev = was.current;
      was.current = { mode, loop, reduced, timeScale };
      if (prev.timeScale !== timeScale) e.retime();
      if (
        started.current === e &&
        prev.mode === mode &&
        prev.loop === loop &&
        prev.reduced === reduced
      )
        return;
      started.current = e;
      // The wave first: a restart grows in with it.
      void e.setWave(wave);
      void e
        .setMode(mode, loop, reduced || !canAnimate())
        .then((landed) => landed && onEnd.current?.(mode));
      // The wave has its own effect, below; a new size's engine starts here too.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, loop, reduced, timeScale, size]);

    // The wave on or off: grown in or out in place (a restart above has taken it already).
    useLayoutEffect(() => {
      void engine.current?.setWave(wave);
    }, [wave]);

    useImperativeHandle(ref, () => {
      const call = (fn: (e: ProcessingEngine) => Promise<boolean>) => () =>
        engine.current ? fn(engine.current) : Promise.resolve(false);
      return {
        triggerOut: call((e) => e.out()),
        triggerTriangle: call((e) => e.toTriangle()),
        triggerSquare: call((e) => e.toSquare()),
        triggerConverge: (options?: ProcessingConvergeOptions) =>
          call((e) => e.converge(options))(),
        triggerWiggle: call((e) => e.wiggle()),
        triggerLoading: call((e) => e.toLoading()),
      };
    }, []);

    return (
      <div
        ref={rootRef}
        className={[
          'cds-processing',
          size === 16 && 'cds-processing--solid',
          variant === 'hero' && 'cds-processing--hero',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        role="status"
        style={
          { '--cds-processing-size': `${size}px`, ...style } as CSSProperties
        }>
        <svg
          className="cds-processing__svg"
          viewBox="0 0 32 32"
          aria-hidden="true"
          focusable="false">
          {/* The drawing's offset at its size, if it has one (PROCESSING_GEOMETRY). */}
          <g ref={group} transform={processingOffset(size)}>
            {DOTS.map((i) => (
              <g
                key={i}
                ref={(el) => {
                  if (el) dots.current[i] = el;
                }}
                className="cds-processing__dot">
                {/* The dot's wave, in its own frame: across its place and back. */}
                <g className="cds-processing__wave">
                  {/* Rings as round rects: the `square` shape squares them as they open. */}
                  {RINGS[size].map(({ r, stroke }, k) => (
                    <rect
                      key={k}
                      className="cds-processing__ring"
                      x={-r}
                      y={-r}
                      width={2 * r}
                      height={2 * r}
                      rx={r}
                      strokeWidth={stroke}
                      opacity={0}
                    />
                  ))}
                </g>
                {/* Converge's tile: the dot on its way to the center, settling to a resting dot. */}
                <rect className="cds-processing__tile" opacity={0} />
              </g>
            ))}
            {/* Converge's square: one outline, where the dots meet. */}
            <rect className="cds-processing__square" opacity={0} />
          </g>
        </svg>
        {/* The live region's text: read out, and read again when it changes. */}
        <span className="cds-processing__label">{label}</span>
      </div>
    );
  }
);
Processing.displayName = 'Processing';
