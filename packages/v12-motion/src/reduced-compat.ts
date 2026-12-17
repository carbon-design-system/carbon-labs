/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import * as React from 'react';
import {
  animateLayout as coreAnimateLayout,
  attachRollover as coreAttachRollover,
  beginLayout as coreBeginLayout,
  levelAt,
  type MotionLevel,
} from '@carbon-labs/motion-core';
import {
  FeedbackMotion as CoreFeedbackMotion,
  useFeedbackMotion as coreUseFeedbackMotion,
  type FeedbackMotionSettings,
} from '@carbon-labs/motion-react/motion/FeedbackMotion';
import {
  TooltipMotion as CoreTooltipMotion,
  type TooltipMotionValue,
} from '@carbon-labs/motion-react/motion/useTooltipTrigger';

/* ============================================================================
 * The boolean `reduced`, kept for callers written before `level`.
 *
 * carbon-motion takes a `level` ('full' | 'reduced' | 'none') where it used to
 * take a boolean `reduced`. A component written against the boolean keeps
 * working through the names below, which the seam exports under their
 * carbon-motion names: they read a `reduced` where it was given, and hand
 * carbon-motion a `level`. New code passes `level` and reads `level`; none of
 * this is for it.
 *
 *   false      'full', whatever the page says (as `reduced: false` always did)
 *   true       'none' where the page is at `none`, else 'reduced'
 *   undefined  the page's level
 *   `level`    wins over `reduced` when both are given
 * ========================================================================== */

/**
 * The level a boolean `reduced` stands for at `el`.
 *
 * @deprecated Pass a `level`.
 */
export function levelFromReduced(
  reduced: boolean,
  el?: Element | null
): MotionLevel {
  if (!reduced) {
    return 'full';
  }
  return levelAt(el) === 'none' ? 'none' : 'reduced';
}

/**
 * `options` with a `level` in place of a `reduced`: its own `level` if it has
 * one, else the level the boolean stands for, else neither (the page's).
 *
 * @deprecated Pass a `level`.
 */
export function withLevel<T extends { reduced?: boolean; level?: MotionLevel }>(
  options: T,
  el?: Element | null
): Omit<T, 'reduced'> {
  const { reduced, level, ...rest } = options;
  const next = rest as Omit<T, 'reduced'> & { level?: MotionLevel };
  if (level !== undefined) {
    next.level = level;
  } else if (reduced !== undefined) {
    next.level = levelFromReduced(reduced, el);
  }
  return next;
}

/** The settings `useFeedbackMotion` gave before `level`: with a `reduced`. */
export interface FeedbackMotionCompat extends FeedbackMotionSettings {
  /** @deprecated Read `level`: `reduced` is `level !== 'full'`. */
  reduced: boolean;
}

/**
 * carbon-motion's `useFeedbackMotion`, with the `reduced` it used to give
 * (`level !== 'full'`).
 *
 * @deprecated Read `level`.
 */
export function useFeedbackMotion(): FeedbackMotionCompat {
  const { timeScale, level } = coreUseFeedbackMotion();
  return React.useMemo(
    () => ({ timeScale, level, reduced: level !== 'full' }),
    [timeScale, level]
  );
}

/**
 * carbon-motion's `FeedbackMotion`, taking the `reduced` it used to take:
 * `true` is `level="reduced"`, `false` is `level="full"`, and neither follows
 * the page.
 *
 * @deprecated Pass `level`.
 */
export function FeedbackMotion({
  reduced,
  level,
  ...rest
}: Partial<FeedbackMotionSettings> & {
  /** @deprecated Pass `level`. */
  reduced?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const outer = coreUseFeedbackMotion().level;
  const given =
    level ??
    (reduced === undefined
      ? undefined
      : reduced
        ? outer === 'none'
          ? 'none'
          : 'reduced'
        : 'full');
  return React.createElement(CoreFeedbackMotion, { ...rest, level: given });
}

/**
 * carbon-motion's `TooltipMotion`, taking the `reduced` it used to take:
 * `true` is `level="reduced"`, `false` is `level="full"`, and neither follows
 * the page.
 *
 * @deprecated Pass `level`.
 */
export function TooltipMotion({
  reduced,
  level,
  ...rest
}: Partial<TooltipMotionValue> & {
  /** @deprecated Pass `level`. */
  reduced?: boolean;
  children?: React.ReactNode;
}): React.JSX.Element {
  const given =
    level ?? (reduced === undefined ? undefined : reduced ? 'reduced' : 'full');
  return React.createElement(CoreTooltipMotion, { ...rest, level: given });
}

type BeginLayoutOptions = Parameters<typeof coreBeginLayout>[1];

/**
 * carbon-motion's `beginLayout`, taking the `reduced` it used to take.
 *
 * @deprecated Pass `level`.
 */
export function beginLayout(
  root: HTMLElement,
  options: BeginLayoutOptions & { reduced?: boolean }
): ReturnType<typeof coreBeginLayout> {
  return coreBeginLayout(root, withLevel(options, root));
}

type AnimateLayoutOptions = Parameters<typeof coreAnimateLayout>[3];

/**
 * carbon-motion's `animateLayout`, taking the `reduced` it used to take.
 *
 * @deprecated Pass `level`.
 */
export function animateLayout(
  root: HTMLElement,
  el: HTMLElement,
  keyframes: Keyframe[] | PropertyIndexedKeyframes,
  options: AnimateLayoutOptions & { reduced?: boolean }
): ReturnType<typeof coreAnimateLayout> {
  return coreAnimateLayout(root, el, keyframes, withLevel(options, root));
}

type RolloverOptions = NonNullable<Parameters<typeof coreAttachRollover>[1]>;

/**
 * carbon-motion's `attachRollover`, taking the `reduced` getter it used to
 * take.
 *
 * @deprecated Pass a `level` getter.
 */
export function attachRollover(
  root: HTMLElement,
  options: RolloverOptions & { reduced?: () => boolean } = {}
): ReturnType<typeof coreAttachRollover> {
  const { reduced, ...rest } = options;
  if (rest.level === undefined && reduced !== undefined) {
    return coreAttachRollover(root, {
      ...rest,
      level: () => levelFromReduced(reduced(), root),
    });
  }
  return coreAttachRollover(root, rest);
}
