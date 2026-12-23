/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The measured dots' shades. Every dot is one size; its value is a step on a
// few neutrals, not a continuous shade, so two dots that differ a little read
// as the same and the steps stay apart on screen. The steps come from the
// data: two for each doubling of the lowest value to the highest, from three
// steps to five. Each step is a palette neutral, never an interpolated color.

import {
  paletteColor,
  type ChartTheme,
  type PaletteNeutral,
} from '@carbon-labs/react-charts';

/**
 * The neutrals a theme's steps are drawn from, lightest to strongest. Every
 * one holds 3:1 on the page and the card (a test checks it), and each is a
 * step of the lane's neutral ladder.
 */
export const SHADE_LADDER: Readonly<
  Record<ChartTheme, readonly PaletteNeutral[]>
> = {
  light: [
    'neutral-50',
    'neutral-60',
    'neutral-70',
    'neutral-80',
    'neutral-100',
  ],
  dark: ['neutral-60', 'neutral-50', 'neutral-40', 'neutral-30', 'neutral-10'],
};

/** The most steps, and the fewest. */
const STEPS = { min: 3, max: SHADE_LADDER.light.length } as const;

/** A number rounded to two significant digits, so a step's edge reads as a number a person would pick. */
function nice(value: number): number {
  if (value === 0) {
    return 0;
  }
  const digits = 2 - Math.ceil(Math.log10(Math.abs(value)));
  const scale = 10 ** digits;
  return Math.round(value * scale) / scale;
}

/** The shades of one dataset. */
export interface Shade {
  /** Where each step starts, ascending: a value at or above an edge is on the step after it. */
  edges: readonly number[];
  /** The number of steps. */
  steps: number;
  /** The step a value is on, from 0. */
  stepOf(value: number): number;
  /** A step's color in a theme. */
  color(step: number, theme: ChartTheme): string;
}

/**
 * The shades for a set of values.
 *
 * @param values The measured values.
 * @returns The shades.
 */
export function shadeOf(values: readonly number[]): Shade {
  const finite = values.filter((v) => Number.isFinite(v));
  const low = Math.min(...finite);
  const high = Math.max(...finite);
  let edges: number[] = [];
  if (finite.length > 1 && high > low) {
    const steps =
      low > 0
        ? Math.min(
            STEPS.max,
            Math.max(STEPS.min, Math.ceil(2 * Math.log2(high / low)) + 1)
          )
        : STEPS.min;
    edges = Array.from({ length: steps - 1 }, (_, k) =>
      nice(
        low > 0
          ? low * (high / low) ** ((k + 1) / steps)
          : low + ((high - low) * (k + 1)) / steps
      )
    ).filter((edge, k, all) => edge > low && (k === 0 || edge > all[k - 1]));
  }
  const steps = edges.length + 1;
  return {
    edges,
    steps,
    stepOf: (value) => {
      let k = 0;
      while (k < edges.length && value >= edges[k]) {
        k += 1;
      }
      return k;
    },
    color: (step, theme) => {
      const ladder = SHADE_LADDER[theme];
      const at =
        steps === 1
          ? ladder.length - 1
          : Math.round((step * (ladder.length - 1)) / (steps - 1));
      return paletteColor(ladder[Math.min(ladder.length - 1, Math.max(0, at))]);
    },
  };
}

/**
 * A step as the range it covers, in words.
 *
 * @param shade The shades.
 * @param step The step.
 * @param write Writes a value.
 * @returns `under 6`, `6 to 9` or `9 or more`; empty when there is one step.
 */
export function stepBand(
  shade: Shade,
  step: number,
  write: (value: number) => string
): string {
  const { edges } = shade;
  if (!edges.length) {
    return '';
  }
  if (step === 0) {
    return `under ${write(edges[0])}`;
  }
  if (step >= edges.length) {
    return `${write(edges[edges.length - 1])} or more`;
  }
  return `${write(edges[step - 1])} to ${write(edges[step])}`;
}
