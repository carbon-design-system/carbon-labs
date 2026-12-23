/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Opening one story in its own frame, settled and at once, ready to measure.
// `storyPath`, `collectErrors` and the wait for Storybook's render are the few
// lines of tools/v12-scenes/src/story.js this tool needs, copied rather than
// imported so the two tools stay separate packages.

import { installHelpers } from './page-helpers.js';

/** Pages the helpers are already installed on. */
const installed = new WeakSet();

/**
 * The address of a story's frame.
 *
 * @param {string} id The story id.
 * @param {Record<string, string>} [globals] Storybook globals: theme, dir, reducedMotion.
 * @returns {string} A path relative to the Storybook's root.
 */
export function storyPath(id, globals = {}) {
  const g = Object.entries(globals)
    .map(([k, v]) => `${k}:${v}`)
    .join(';');
  return `/iframe.html?id=${encodeURIComponent(id)}&viewMode=story${
    g ? `&globals=${encodeURIComponent(g)}` : ''
  }`;
}

// Firefox reports a stream that the page's own navigation cut off (the dev
// Storybook's event connection, when the matrix opens the next theme) as a console
// error. It says nothing about the v12 components, so it is not a finding.
export const NAVIGATION_NOISE =
  /The connection to .* was interrupted while the page was loading/;

// A Storybook dev server hands the story's iframe a websocket token for its
// live-reload channel that the server itself turns away (HTTP 403), so every
// engine logs one failed connection to /storybook-server-channel per story. The
// channel only reloads a page on a source change; a failure there says nothing
// about the v12 components. It matches only that URL, in the wording of each engine, so
// any other console error, and every page error, still counts.
export const DEV_SOCKET_NOISE =
  /(?:^WebSocket connection to|establish a connection to the server at) '?ws:\/\/[^\s/]+\/storybook-server-channel(?=[?'"\s.]|$)/;

/**
 * Whether a console error is one the matrix ignores (see the two patterns above).
 *
 * @param {string} text The console message.
 * @returns {boolean} True for a navigation cut-off or a dev-server socket failure.
 */
const isNoise = (text) =>
  NAVIGATION_NOISE.test(text) || DEV_SOCKET_NOISE.test(text);

/**
 * Records console errors and uncaught page errors from the moment it is called.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @returns {string[]} The list, filled as they happen.
 */
export function collectErrors(page) {
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !isNoise(m.text())) {
      errors.push(`console: ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => errors.push(`page: ${e.message}`));
  return errors;
}

/** The themes the matrix runs: v12 light and v12 dark, never v11. */
export const THEMES = ['v12-light', 'v12-dark'];

/**
 * A step a story needs before it shows what a probe measures (an open modal, a
 * menu, a tooltip). Declared as data in stories.js.
 *
 * @typedef {{ click: string } | { role: string, name: string } | { hover: string } | { viewport: { width: number, height: number } } | { wait: number } | { setClass: { selector: string, remove: string, add: string } }} Step
 */

/**
 * Runs a story's steps.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {Step[]} [steps] The steps.
 */
export async function runSteps(page, steps = []) {
  for (const step of steps) {
    if ('role' in step) {
      await page
        .getByRole(step.role, { name: step.name, exact: true })
        .first()
        .click();
    } else if ('click' in step) {
      await page.locator(step.click).first().click();
    } else if ('hover' in step) {
      await page.locator(step.hover).first().hover();
    } else if ('viewport' in step) {
      await page.setViewportSize(step.viewport);
    } else if ('wait' in step) {
      await page.waitForTimeout(step.wait);
    } else if ('setClass' in step) {
      await page.evaluate(({ selector, remove, add }) => {
        document.querySelector(selector)?.classList.replace(remove, add);
      }, step.setClass);
    }
  }
}

/**
 * Opens a story and waits until Storybook has rendered it, then settles it:
 * fonts loaded, two frames painted, `data-motion-level="none"` on `<html>`,
 * the story's steps run. Motion is off before anything is measured.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {string} id The story id.
 * @param {object} [options] What to open it with.
 * @param {string} [options.theme] `v12-light` or `v12-dark`.
 * @param {'ltr' | 'rtl'} [options.dir] The text direction.
 * @param {Step[]} [options.steps] The story's steps.
 * @returns {Promise<void>} Resolves when the story is ready to measure; throws
 *   when Storybook shows its error or empty screen.
 */
export async function openStory(
  page,
  id,
  { theme = 'v12-light', dir = 'ltr', steps } = {}
) {
  if (!installed.has(page)) {
    installed.add(page);
    await page.addInitScript(installHelpers);
  }
  await page.goto(storyPath(id, { theme, dir, reducedMotion: 'at-once' }), {
    waitUntil: 'load',
  });
  const shown = await page.waitForFunction(
    () => {
      const m = document.body.className.match(
        /sb-show-(main|errordisplay|nopreview)/
      );
      return m ? m[1] : null;
    },
    null,
    { timeout: 30000 }
  );
  const state = await shown.jsonValue();
  if (state !== 'main') {
    throw new Error(`Storybook shows ${state} for ${id}`);
  }
  await settle(page);
  await runSteps(page, steps);
  await settle(page);
}

/**
 * Waits for fonts and two animation frames, and sets the motion level to
 * `none` (the workbench decorator sets it from the `reducedMotion` global;
 * this makes it certain).
 *
 * @param {import('@playwright/test').Page} page The page.
 */
export async function settle(page) {
  await page.evaluate(async () => {
    document.documentElement.setAttribute('data-motion-level', 'none');
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
  });
  await page.waitForTimeout(250);
}

/**
 * The story's own `parameters.v12.matrix`, where it declares one: `false` to
 * leave the story out, or an object that adds to the declarative list's entry
 * (`edges`, `bounds`, `fallbacks`). Read from the running preview; undefined
 * where the story declares nothing.
 *
 * @param {import('@playwright/test').Page} page The page with a story open.
 * @returns {Promise<unknown>} The declaration.
 */
export function readMatrixParameter(page) {
  return page.evaluate(
    () =>
      // eslint-disable-next-line no-undef
      window.__STORYBOOK_PREVIEW__?.currentRender?.story?.parameters?.v12
        ?.matrix
  );
}
