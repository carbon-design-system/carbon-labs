/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The status card's motion: the motion level its parts play at, and the
// clocks they share. Durations are the seam's tokens, chosen by the distance
// a part travels; the reduced fade is the chart family's.

import {
  resolveChartMotion,
  type ChartMotion,
} from '@carbon-labs/react-charts';
import { useStableCallback } from '@carbon-labs/react-util';
import {
  durationStepForDistance,
  motionTokens,
  stepDown,
  useFeedbackMotion,
  useMotionLevelAt,
  useMotionLevel,
  type MotionLevel,
} from '@carbon-labs/v12-motion';

/** What a part reads as it starts a move. */
export interface StatusMotion {
  level: MotionLevel;
  /** The chart family's motion at that level: its reduced fade, its traveling curve, its reveal. */
  chart: ChartMotion;
  /** Slow motion: multiplies every duration. */
  timeScale: number;
}

/**
 * The motion level at an element: `full`, or under reduced motion the
 * nearest `data-motion-level` (`none` lands at once; anything else fades on
 * the reduced clock).
 *
 * @param el The element.
 * @param reduced Whether motion is reduced there.
 * @returns The level.
 */
export function motionLevelAt(
  el: Element | null,
  reduced: boolean
): MotionLevel {
  if (!reduced) {
    return 'full';
  }
  const level = el
    ?.closest('[data-motion-level]')
    ?.getAttribute('data-motion-level');
  return level === 'none' ? 'none' : 'reduced';
}

/**
 * A getter for the motion at an element, read when a move starts so a level
 * changed since the last render is the one it plays at.
 *
 * @returns The getter.
 */
export function useStatusMotion(): (el: Element | null) => StatusMotion {
  const { level: page, timeScale } = useFeedbackMotion();
  const base = useMotionLevel();
  const levelAt = useMotionLevelAt();
  return useStableCallback((el: Element | null) => {
    // A wrapper's `data-motion-level` lowers it too. Only where the element's
    // level differs from the page's: `page` already answers for the family.
    const at = el ? levelAt(el) : base;
    const level = motionLevelAt(
      el,
      page !== 'full' || (at !== base && at !== 'full')
    );
    return { level, chart: resolveChartMotion(level), timeScale };
  });
}

/**
 * How long a part takes to travel a distance: the duration step for that
 * distance, or one step faster when it is leaving.
 *
 * @param px The distance its leading edge travels.
 * @param exit Whether it is leaving.
 * @returns The time, ms.
 */
export function travelMs(px: number, exit = false): number {
  const step = durationStepForDistance(Math.abs(px));
  return motionTokens.duration[exit ? stepDown(step) : step];
}

/**
 * `Element.animate`, or nothing where there is no Web Animations.
 *
 * @param el The element.
 * @param frames The keyframes.
 * @param options The timing.
 * @returns The animation, or null.
 */
export function play(
  el: Element | null,
  frames: Keyframe[],
  options: KeyframeAnimationOptions
): Animation | null {
  if (!el || typeof el.animate !== 'function') {
    return null;
  }
  return el.animate(frames, options);
}
