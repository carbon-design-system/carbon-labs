/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { version } from 'react';

/** React 19 takes a boolean `inert`; React 18 drops a boolean (with a warning) and takes a string. */
const BOOLEAN_INERT = Number.parseInt(version, 10) >= 19;

/** Inert or not, on React 18 and 19: `<div {...inertProps(!open)}>`. Off, no attribute. */
export function inertProps(on: boolean | undefined): { inert?: boolean } {
  if (!on) {
    return {};
  }
  return { inert: (BOOLEAN_INERT ? true : '') as boolean };
}

/**
 * Content leaving under the pointer (made inert or `pointer-events: none` as
 * it fades) loses its `:hover`, so a control's hover there would go out on
 * its own clock, ahead of the content it sits in: the pressed or hovered
 * control's hover would vanish under the pointer while its content still
 * shows. Call this as the content starts leaving: the controls in it that
 * show a hover or a press keep their hover (`data-rollover-keep`, the
 * rollover's), so it leaves with the content, on the content's clock.
 * Returns a cleanup for content that stays mounted.
 */
export function keepRollover(content: Element | null | undefined): () => void {
  const kept = content
    ? [...content.querySelectorAll<HTMLElement>(':hover, [data-rollover-held]')]
    : [];
  kept.forEach((el) => el.setAttribute('data-rollover-keep', ''));
  return () => kept.forEach((el) => el.removeAttribute('data-rollover-keep'));
}
