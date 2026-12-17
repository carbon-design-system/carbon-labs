/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The matrix's Playwright projects: one per engine and purpose. bin/matrix.js
// and playwright.config.js both read this list.

/**
 * @typedef {object} ProjectSpec
 * @property {'chromium' | 'webkit' | 'firefox'} engine The Playwright engine.
 * @property {string | undefined} channel A browser channel (real Chrome), or undefined for the bundled build.
 * @property {string} spec The spec file in src/.
 * @property {boolean} optional Skipped with a one-line message when its browser is missing.
 * @property {string} summary What it runs, one line.
 */

/** @type {Record<string, ProjectSpec>} */
export const PROJECTS = {
  'chromium-a11y': {
    engine: 'chromium',
    channel: 'chromium',
    spec: 'a11y.spec.js',
    optional: false,
    summary:
      'bundled Chromium, forced colors, reduced motion, 1440x900 and 375x812, light and dark, LTR and RTL: border occlusion, motion level, overflow, mirroring',
  },
  webkit: {
    engine: 'webkit',
    channel: undefined,
    spec: 'engines.spec.js',
    optional: false,
    summary:
      'Playwright WebKit, 1440x900, light and dark, LTR and RTL: 12 layout, SVG and fallback stories (rects, overflow, fallback values, console errors)',
  },
  firefox: {
    engine: 'firefox',
    channel: undefined,
    spec: 'engines.spec.js',
    optional: true,
    summary:
      'Playwright Firefox, the same 12 stories as webkit; skipped with one line when no Firefox build is installed',
  },
  'chrome-158': {
    engine: 'chromium',
    channel: 'chrome',
    spec: 'hue.spec.js',
    optional: false,
    summary:
      'real Chrome (version printed; built for 158), 1440x900, light and dark, six grounds: a near-gray from a relative color or color-mix keeps its blue hue (255 to 275 deg), never 0',
  },
};
