/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The webkit and firefox projects: each of the 12 layout, SVG and fallback
// stories at 1440x900 in v12 light and dark, left to right and right to left.
// What is checked: no console error, the page not wider than the viewport,
// declared elements inside the viewport, the values the fallbacks set, and an
// overlay's distance from its trigger (src/engine-probes.js, src/anchored.js).
// Findings are recorded; bin/matrix.js judges them against known.json.

import { expect, test } from '@playwright/test';
import { probeAnchored } from './anchored.js';
import { probeEngine, supportLine } from './engine-probes.js';
import { finding, record } from './findings.js';
import { installHelpers } from './page-helpers.js';
import { probeOverflow } from './rtl-overflow.js';
import { ENGINE_STORIES } from './stories.js';
import { collectErrors, openStory, THEMES } from './story.js';

const VIEWPORT = { name: '1440x900', width: 1440, height: 900 };

test('00 canary: positive control', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 400, height: 200 },
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  const errors = collectErrors(page);
  await page.setContent(
    `<div id="box" style="width:40px;height:40px;opacity:0.5"></div>`
  );
  await page.evaluate(installHelpers);
  await page.evaluate(() => console.error('synthetic-canary-error'));
  const found = await probeEngine(
    page,
    {
      id: 'canary',
      fallbacks: [{ selector: '#box', prop: 'opacity', equals: '1' }],
    },
    errors
  );
  expect(found.some((f) => f.probe === 'engine/fallback')).toBe(true);
  expect(found.some((f) => f.probe === 'engine/console-error')).toBe(true);
  await context.close();
});

ENGINE_STORIES.forEach((entry, index) => {
  const title = entry.name ? `${entry.id} (${entry.name})` : entry.id;
  test(`${String(index + 1).padStart(2, '0')} ${title}`, async ({
    browser,
    baseURL,
  }, testInfo) => {
    const project = testInfo.project.name;
    const findings = [];
    const notes = [];

    for (const dir of ['ltr', 'rtl']) {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: VIEWPORT.width, height: VIEWPORT.height },
        reducedMotion: 'reduce',
        deviceScaleFactor: 1,
      });
      const page = await context.newPage();
      for (const theme of THEMES) {
        const errors = collectErrors(page);
        await openStory(page, entry.id, { theme, dir, steps: entry.steps });
        const variant = `${VIEWPORT.name} ${dir}`;
        const found = [
          ...(await probeEngine(page, entry, errors)),
          ...(entry.anchored ? await probeAnchored(page, entry.anchored) : []),
          ...(entry.geometry === false
            ? []
            : await probeOverflow(page, { check: ['overflow'] })),
        ];
        findings.push(
          ...found.map((f) =>
            finding({ project, story: entry.id, theme, variant, ...f })
          )
        );
        if (index === 0 && dir === 'ltr' && theme === THEMES[0]) {
          notes.push(await supportLine(page, project, browser.version()));
        }
        page.removeAllListeners('console');
        page.removeAllListeners('pageerror');
      }
      await context.close();
    }
    record(testInfo, findings, notes);
  });
});
