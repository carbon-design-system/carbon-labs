/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Probe: cool-family colors keep their blue hue.
//
// In Chrome 158 a relative color that reads `h` off an origin that is not an
// `oklch()` color, or a `color-mix` in a polar space, loses the hue of a
// near-gray: the hue becomes missing, which computes as 0 degrees, a pink. The
// v12 neutral is the cool family at 262 degrees, chroma 0.004, so a stepped fill
// or a mixed ink that should be #eaebee comes out as #eeeaeb.
//
// The probe reads the computed color of every shown element and pseudo-element
// (background, text, borders, outline, SVG fill and stroke, the colors of box
// shadows and of gradients), converts it to OKLCH in Node (src/color.js: the
// formula is in its header) and judges each near-gray, a chroma from 0.0008 to
// under 0.03: its hue must be 255 to 275 degrees. A hue within 20 degrees of 0
// (or missing) is reported as the pink cast, any other as off the family.
// Neutrals (chroma under 0.0008) and accents (0.03 and over) are not judged.
//
// The grounds: a stepped fill is computed from `--cds-ground`, the fill of the
// surface it sits on. To read the same story on each of the six grounds (page,
// card, band, side panel, modal, influencer), the probe takes each ground's
// value from the real surface (src/grounds.js) and sets it as `--cds-ground`
// on `<body>`; a surface inside the story that publishes its own ground keeps
// it. `native` is the story as it is.

import { judgeHue } from './color.js';

/**
 * In the page: every color the shown elements paint, once per element,
 * property and value.
 *
 * @returns {Array<{ sel: string, prop: string, value: string }>} The colors.
 */
export function colorSnapshot() {
  const mx = window.__mx;
  const SIDES = ['top', 'right', 'bottom', 'left'];
  const COLOR_FN = /(?:rgba?|color|oklch|oklab|lab|lch|hsla?)\([^)]*\)/g;
  const rows = [];
  const seen = new Set();
  const add = (sel, prop, value) => {
    if (!value || value === 'none') return;
    const key = `${sel}|${prop}|${value}`;
    if (seen.has(key)) return;
    seen.add(key);
    rows.push({ sel, prop, value });
  };
  const read = (el, pseudo) => {
    const cs = getComputedStyle(el, pseudo || null);
    const sel = mx.sel(el) + pseudo;
    add(sel, 'background-color', cs.backgroundColor);
    add(sel, 'color', cs.color);
    for (const side of SIDES) {
      const width = parseFloat(cs.getPropertyValue(`border-${side}-width`));
      const style = cs.getPropertyValue(`border-${side}-style`);
      if (width > 0 && style !== 'none' && style !== 'hidden') {
        add(
          sel,
          `border-${side}-color`,
          cs.getPropertyValue(`border-${side}-color`)
        );
      }
    }
    if (parseFloat(cs.outlineWidth) > 0 && cs.outlineStyle !== 'none') {
      add(sel, 'outline-color', cs.outlineColor);
    }
    if (el instanceof SVGElement) {
      add(sel, 'fill', cs.fill);
      add(sel, 'stroke', cs.stroke);
    }
    for (const prop of ['box-shadow', 'background-image']) {
      for (const color of cs.getPropertyValue(prop).match(COLOR_FN) ?? []) {
        add(sel, prop, color);
      }
    }
  };
  for (const el of mx.all()) {
    if (!mx.visible(el)) continue;
    read(el, '');
    for (const pseudo of ['::before', '::after']) {
      const content = getComputedStyle(el, pseudo).content;
      if (content !== 'none' && content !== 'normal') read(el, pseudo);
    }
  }
  return rows;
}

/** The threshold, in words, for a report line. */
export const HUE_THRESHOLD =
  'hue 255 to 275 deg for a near-gray (chroma 0.0008, or 0.003 for 8-bit rgb, to under 0.03)';

/**
 * Judges a snapshot's colors.
 *
 * @param {Array<{ sel: string, prop: string, value: string }>} rows The colors.
 * @returns {{ failures: Array<{ probe: string, selector: string, measured: string, threshold: string }>, judged: number, skipped: number }}
 *   One failure per element, property and value, and how many colors were judged.
 */
export function judgeColors(rows) {
  const failures = [];
  let judged = 0;
  let skipped = 0;
  for (const { sel, prop, value } of rows) {
    const verdict = judgeHue(value);
    if (verdict.skipped) {
      skipped += 1;
      continue;
    }
    judged += 1;
    if (verdict.ok) continue;
    failures.push({
      probe: verdict.kind === 'pink' ? 'hue/pink-cast' : 'hue/off-family',
      selector: `${sel} ${prop}`,
      measured: `${verdict.measured} (${value.length > 70 ? `${value.slice(0, 67)}...` : value})`,
      threshold: HUE_THRESHOLD,
    });
  }
  return { failures, judged, skipped };
}

/**
 * Sets (or with null, clears) the ground the story's stepped fills read.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {string | null} ground A color, or null for the story's own.
 */
export async function setGround(page, ground) {
  await page.evaluate((value) => {
    if (value === null) document.body.style.removeProperty('--cds-ground');
    else document.body.style.setProperty('--cds-ground', value);
  }, ground);
}
