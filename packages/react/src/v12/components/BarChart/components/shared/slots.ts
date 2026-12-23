/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Even slots along a plot's axis, on a fill's pitch: every slot is a whole
// number of pitches wide, and so is every mark inside one, so a texture of
// that pitch fills each mark evenly and the marks sit evenly spaced. The
// slots are centered in the length; what doesn't divide is split at the
// ends.

/** The slots along one axis. */
export interface SlotGeometry {
  /** Each slot's length, px. */
  span: number;
  /** Where the first slot starts, px. */
  offset: number;
  /** How many slots. */
  count: number;
}

/** One mark's place in its slot. */
export interface SlotPlace {
  /** Its start along the axis, px. */
  start: number;
  /** Its length along the axis, px. */
  size: number;
}

/**
 * Slots along a length.
 *
 * @param length The axis' length, px.
 * @param count How many slots.
 * @param pitch The pitch every length snaps to, px.
 * @returns The geometry.
 */
export function slotGeometry(
  length: number,
  count: number,
  pitch: number
): SlotGeometry {
  const n = Math.max(1, count);
  const step = Math.max(1, pitch);
  const span = Math.max(step, Math.floor(length / n / step) * step);
  const offset = Math.max(0, Math.floor((length - span * n) / 2));
  return { span, offset, count: n };
}

/**
 * A mark's place inside its slot: a share of the slot, on the pitch,
 * centered.
 *
 * @param g The slots.
 * @param slot The slot.
 * @param share The mark's share of its slot, 0 to 1.
 * @param pitch The pitch, px.
 * @returns Its start and length.
 */
export function slotPlace(
  g: SlotGeometry,
  slot: number,
  share: number,
  pitch: number
): SlotPlace {
  const step = Math.max(1, pitch);
  const size = Math.max(step, Math.round((g.span * share) / step) * step);
  const inset = Math.round((g.span - size) / 2 / step) * step;
  return { start: g.offset + slot * g.span + inset, size };
}

/**
 * Where a rule between two neighboring slots goes: half-way across the gap
 * between the marks either side of it, on the pixel grid for its width.
 *
 * @param before The mark before the rule.
 * @param after The mark after it.
 * @param width The rule's width, px.
 * @returns Its center, px.
 */
export function ruleBetween(
  before: SlotPlace,
  after: SlotPlace,
  width: number
): number {
  const middle = (before.start + before.size + after.start) / 2;
  return Math.round(middle) + (width % 2) / 2;
}

/**
 * A slot's span as shares of the whole length: for a layer laid over the
 * plot in percentages, as the keyboard cursor is.
 *
 * @param g The slots.
 * @param slot The slot.
 * @param length The axis' length, px.
 * @returns Its start and end, 0 to 1.
 */
export function slotShare(
  g: SlotGeometry,
  slot: number,
  length: number
): { start: number; end: number } {
  if (length <= 0) {
    return { start: slot / g.count, end: (slot + 1) / g.count };
  }
  const start = g.offset + slot * g.span;
  return { start: start / length, end: (start + g.span) / length };
}
