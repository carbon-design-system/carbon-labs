/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The scene tier: every picked story loads with no console error and no page
// error; each picked `Matrix` story renders in v12 light and in v12 dark; and
// a picked component's accessibility checks pass (src/a11y.js).

import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { CHECKS, forUnit, storyOf } from './a11y.js';
import { collectErrors, lightnessOf, openStory } from './story.js';

const plan = JSON.parse(fs.readFileSync(process.env.SCENES_PLAN, 'utf8'));

/** Each theme v12 runs on, and the side its background is on. */
const THEMES = { 'v12-light': 'light', 'v12-dark': 'dark' };

for (const row of plan.rows) {
  test.describe(row.unit, () => {
    for (const story of row.stories) {
      test(`${story.id} loads clean`, async ({ page }) => {
        const errors = collectErrors(page);
        const shown = await openStory(page, story.id);
        expect(shown, 'Storybook shows the story').toBe('main');
        expect(errors, 'console and page errors').toEqual([]);
      });
    }
    for (const id of row.matrix) {
      for (const [theme, side] of Object.entries(THEMES)) {
        test(`${id} renders in ${theme}`, async ({ page }, testInfo) => {
          const errors = collectErrors(page);
          const shown = await openStory(page, id, { globals: { theme } });
          expect(shown, 'Storybook shows the story').toBe('main');
          const applied = await page.evaluate(() => ({
            theme: document.documentElement.getAttribute('data-carbon-theme'),
            background: getComputedStyle(document.documentElement)
              .getPropertyValue('--cds-background')
              .trim(),
            children:
              document.querySelector('#storybook-root')?.children.length,
          }));
          expect(applied.theme, 'the theme on <html>').toBe(theme);
          // The token's value differs with what a story loads (the theme's
          // own background, or the kit's page base), so check its side.
          const lightness = lightnessOf(applied.background);
          expect(lightness, 'the theme background token').not.toBeNull();
          expect(
            lightness > 0.5 ? 'light' : 'dark',
            `the side of the background ${applied.background}`
          ).toBe(side);
          expect(applied.children, 'something rendered').toBeGreaterThan(0);
          await testInfo.attach(`${id}-${theme}.png`, {
            body: await page.screenshot({ fullPage: true }),
            contentType: 'image/png',
          });
          expect(errors, 'console and page errors').toEqual([]);
        });
      }
    }
    for (const entry of forUnit(row.unit)) {
      for (const theme of entry.themes ?? [null]) {
        test(`${entry.id} is accessible${theme ? ` in ${theme}` : ''}`, async ({
          page,
        }, testInfo) => {
          const id = storyOf(row.stories, entry);
          expect(id, `a story ${entry.story} in ${row.unit}`).not.toBeNull();
          const shown = await openStory(page, id, {
            globals: theme ? { theme } : undefined,
          });
          expect(shown, 'Storybook shows the story').toBe('main');
          for (const [kind, options = {}] of entry.checks) {
            await test.step(kind, () =>
              CHECKS[kind](page, expect, options, testInfo)
            );
          }
        });
      }
    }
  });
}
