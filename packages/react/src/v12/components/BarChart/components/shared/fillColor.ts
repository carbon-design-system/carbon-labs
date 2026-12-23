/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// A mark's own texture color, for a fill shape's `color`: an sRGB hex as
// channels from 0 to 1, as the fill surface takes them.

/** Channels from 0 to 1. */
export type FillChannels = [number, number, number];

/**
 * An sRGB hex color as channels.
 *
 * @param hex `#rrggbb`.
 * @returns The channels.
 */
export function fillChannels(hex: string): FillChannels {
  const n = parseInt(hex.slice(1, 7), 16) || 0;
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
