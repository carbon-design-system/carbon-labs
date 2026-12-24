/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// What a radial chart takes: its rings, and the limit drawn across them.

/** One ring: a value against its maximum, and where it is heading. */
export interface RadialRing {
  /** What the ring measures; it names the ring in the legend and the tooltip. */
  label: string;
  /** The value now, from 0 to `max`. */
  value: number;
  /** The projected value, drawn after the measured arc when it is higher. */
  projected?: number;
  /** The value that fills the ring. */
  max: number;
}

/** The words a radial chart writes beside its data. */
export interface RadialLabels {
  /** A ring's measured value, in the tooltip. Default "Now". */
  now: string;
  /** A ring's projected value, in the tooltip. Default "Projected". */
  projected: string;
  /** A projected value in the plot's name. Default "projected". */
  basisProjected: string;
  /** The limit's value, in its tooltip. Default "Limit". */
  limit: string;
  /** How far a ring is from the limit, in the limit's tooltip. Default "Headroom now". */
  headroom: string;
  /** A ring's row in the tooltip once it has reached the limit. Default "Reached". */
  reached: string;
  /** The legend's name. Default "Rings". */
  rings: string;
  /** The expand button's name. Default "Expand". */
  expand: string;
  /** The collapse button's name. Default "Collapse". */
  collapse: string;
  /** The mark of a ring near the limit, in the key. Default "Warning". */
  warning?: string;
  /** The mark of a ring at or past the limit. Default "Critical". */
  danger?: string;
}
