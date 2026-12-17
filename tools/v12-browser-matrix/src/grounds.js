/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The six grounds a stepped fill can sit on, read from the real surfaces: the
// page, a card, the contained list's band, a side panel, a modal and a
// tearsheet's influencer. The value a surface publishes as `--cds-ground` is
// what a story's stepped fills are computed from (docs/v12/grounds.md); when it
// is an expression (the influencer steps off the tearsheet's ground) the
// surface's own computed background color is used instead, a plain color.

import { openStory } from './story.js';

/**
 * @typedef {object} GroundSource
 * @property {string} story The story that has the surface.
 * @property {import('./story.js').Step[]} [steps] What opens it.
 * @property {string} selector The surface.
 */

/** @type {Record<string, GroundSource>} */
export const GROUND_SOURCES = {
  page: { story: 'v12-button--default', selector: 'html' },
  card: { story: 'v12-card--default', selector: '.cds-kit-card' },
  band: {
    story: 'v12-containedlist--with-search',
    selector: '.cds-contained-list__header',
  },
  sidepanel: {
    story: 'v12-sidepanel--default',
    steps: [{ role: 'button', name: 'Open side panel' }],
    selector: '.cds-side-panel',
  },
  modal: {
    story: 'v12-modal--default',
    steps: [{ role: 'button', name: 'Open modal' }],
    selector: '.cds-modal__container',
  },
  influencer: {
    story: 'v12-tearsheet--with-influencer',
    steps: [{ role: 'button', name: 'Influencer at the start, narrow' }],
    selector: '.cds-tearsheet__influencer',
  },
};

/** Grounds already read, per base URL, theme and browser. */
const cache = new Map();

/**
 * Reads the six grounds in a theme.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} baseURL The Storybook.
 * @param {string} theme `v12-light` or `v12-dark`.
 * @returns {Promise<Record<string, string>>} Ground name to a color.
 */
export function groundsFor(browser, baseURL, theme) {
  const key = `${baseURL}|${theme}`;
  if (!cache.has(key)) {
    cache.set(
      key,
      (async () => {
        const context = await browser.newContext({
          baseURL,
          viewport: { width: 1440, height: 900 },
          reducedMotion: 'reduce',
        });
        const page = await context.newPage();
        const grounds = {};
        for (const [name, source] of Object.entries(GROUND_SOURCES)) {
          await openStory(page, source.story, { theme, steps: source.steps });
          grounds[name] = await page.evaluate((selector) => {
            const el = document.querySelector(selector);
            if (!el) return null;
            const cs = getComputedStyle(el);
            const ground = cs.getPropertyValue('--cds-ground').trim();
            const plain = ground && !/\b(from|calc|var|min|max)\(/.test(ground);
            return plain ? ground : cs.backgroundColor;
          }, source.selector);
          if (!grounds[name]) {
            throw new Error(
              `ground ${name}: ${source.selector} is not in ${source.story}`
            );
          }
        }
        await context.close();
        return grounds;
      })()
    );
  }
  return cache.get(key);
}
