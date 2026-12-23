/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The time axis' labels and the slots the pointer reaches, for a range in
// view: labels a whole number of steps apart and far enough apart to read,
// and slots on the data's own times. Pure.

import type { AreaModel } from './model';
import type { PlotBox } from './entrance';

/** The least room between two time labels' starts, px. */
export const LABEL_GAP = 58;
/** How far in from the plot's ends a time label may sit, px. */
export const LABEL_INSET = 14;
/** A label's step, as a whole number of the data's steps. */
const STEPS = [1, 2, 3, 6, 12, 24, 48, 96];

/**
 * The data's own step: the least time between two neighboring points.
 *
 * @param model The model.
 * @returns The step, or 0 with fewer than two times.
 */
export function dataStep(model: AreaModel): number {
  let step = Infinity;
  for (let i = 1; i < model.slots.length; i++) {
    step = Math.min(step, model.slots[i] - model.slots[i - 1]);
  }
  return Number.isFinite(step) ? step : 0;
}

/**
 * The times to label across a range in view.
 *
 * @param model The model.
 * @param view The range in view.
 * @param box The plot.
 * @param bucket The finest step to label on; the data's own by default.
 * @returns The times, in order.
 */
export function timeTicks(
  model: AreaModel,
  view: readonly [number, number],
  box: PlotBox,
  bucket = dataStep(model)
): number[] {
  const span = view[1] - view[0];
  if (!(bucket > 0) || !(span > 0)) {
    return [];
  }
  const px = (bucket / span) * box.w;
  const every =
    STEPS.find((k) => k * px >= LABEL_GAP) ?? STEPS[STEPS.length - 1];
  const step = bucket * every;
  const origin = model.extent[0];
  const out: number[] = [];
  const x = (t: number) => box.x + ((t - view[0]) / span) * box.w;
  for (
    let t = origin + Math.ceil((view[0] - origin) / step) * step;
    t <= view[1];
    t += step
  ) {
    const at = x(t);
    if (at >= box.x + LABEL_INSET && at <= box.x + box.w - LABEL_INSET) {
      out.push(t);
    }
  }
  return out;
}

/**
 * The slots the pointer and the keyboard reach in a range in view: the
 * bucket's times inside it, from the data's first time; the data's own
 * times when no bucket is given.
 *
 * @param model The model.
 * @param view The range in view.
 * @param bucket The bucket.
 * @returns The times.
 */
export function slotsInView(
  model: AreaModel,
  view: readonly [number, number],
  bucket?: number
): number[] {
  if (!bucket || !(bucket > 0)) {
    return model.slots.filter((x) => x >= view[0] && x <= view[1]);
  }
  const origin = model.extent[0];
  const out: number[] = [];
  for (
    let t = origin + Math.ceil((view[0] - origin) / bucket - 1e-9) * bucket;
    t <= view[1] + 1e-6 && t <= model.extent[1] + 1e-6;
    t += bucket
  ) {
    out.push(t);
  }
  return out;
}
