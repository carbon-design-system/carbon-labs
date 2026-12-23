/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { LIGHTNESS_STEPS, type LightnessSteps } from '@carbon-labs/v12-motion';

/**
 * The quiet card hover: half the house's matched-lightness steps, hover 4.5 L* on the light and dark
 * themes alike, press twice that. Read when a rollover attaches, so a token draft reaches it. The
 * structured list's rows. */
export const quietSteps = (): LightnessSteps => ({
  ...LIGHTNESS_STEPS,
  hoverLight: LIGHTNESS_STEPS.hoverLight / 2,
  hoverDark: LIGHTNESS_STEPS.hoverDark / 2,
});

/**
 * The quiet steps inside hairlines (8 to 12 L* off the fill): the press at the quiet card's hover
 * step (4.5 L*), so the lines stay a contrast step stronger than any pressed fill; the hover half
 * the press, on the house's press ratio. The tonal Button, the tonal button shell's cells, and the
 * accordion's and the options tile's headings. */
export const quietLineSteps = (): LightnessSteps => {
  const quiet = quietSteps();
  return {
    ...quiet,
    hoverLight: quiet.hoverLight / quiet.pressRatio,
    hoverDark: quiet.hoverDark / quiet.pressRatio,
  };
};
