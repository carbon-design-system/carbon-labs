/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The chrome-158 project: real Chrome, 1440x900. Each of the 12 stories is read
// in v12 light and dark, as it is and on each of the six grounds, and every
// near-gray color it paints must keep the cool hue (src/hue-check.js).
// Findings are recorded; bin/matrix.js judges them against known.json.

import { expect, test } from '@playwright/test';
import { finding, record } from './findings.js';
import { groundsFor } from './grounds.js';
import { colorSnapshot, judgeColors, setGround } from './hue-check.js';
import { installHelpers } from './page-helpers.js';
import { HUE_STORIES } from './stories.js';
import { openStory, THEMES } from './story.js';

const VARIANT = '1440x900 ltr';

test('00 canary: positive control', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 400, height: 200 },
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.setContent(
    `<div id="cool" style="width:40px;height:40px;background:rgb(249,250,253)"></div>
     <div id="pink" style="width:40px;height:40px;background:rgb(238,234,235)"></div>`
  );
  await page.evaluate(installHelpers);
  const rows = await page.evaluate(colorSnapshot);
  const { failures, judged } = judgeColors(rows);
  expect(judged).toBeGreaterThanOrEqual(2);
  expect(failures.some((f) => f.probe === 'hue/pink-cast')).toBe(true);
  await context.close();
});

for (const entry of HUE_STORIES) {
  test(entry.id, async ({ browser, baseURL }, testInfo) => {
    const project = testInfo.project.name;
    const findings = [];
    const version = browser.version();
    const notes = [
      Number.parseInt(version, 10) >= 158
        ? `${project}: Chrome ${version}`
        : `${project}: Chrome ${version} is older than 158; the cast this project looks for may not show in it`,
    ];
    const context = await browser.newContext({
      baseURL,
      viewport: { width: 1440, height: 900 },
      reducedMotion: 'reduce',
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    for (const theme of THEMES) {
      const grounds = await groundsFor(browser, baseURL, theme);
      await openStory(page, entry.id, { theme, steps: entry.steps });
      const readings = [['native', null], ...Object.entries(grounds)];
      const values = new Map();
      let nativeJudged = 0;
      for (const [ground, value] of readings) {
        await setGround(page, value);
        const rows = await page.evaluate(colorSnapshot);
        const { failures, judged } = judgeColors(rows);
        if (ground === 'native') nativeJudged = judged;
        for (const { sel, prop, value: color } of rows) {
          const key = `${sel} ${prop}`;
          if (!values.has(key)) values.set(key, new Set());
          values.get(key).add(color);
        }
        findings.push(
          ...failures.map((f) =>
            finding({
              project,
              story: entry.id,
              theme,
              variant: VARIANT,
              ground,
              ...f,
            })
          )
        );
      }
      // Coverage, for the report: the near-grays judged as the story is, and how
      // many colors move when the ground does (what the six grounds add).
      const moving = [...values.values()].filter((v) => v.size > 1).length;
      notes.push(
        `${entry.id} ${theme}: ${nativeJudged} near-grays judged as it is, ${moving} colors change with the ground`
      );
      if (nativeJudged === 0 || moving === 0) {
        findings.push(
          finding({
            project,
            story: entry.id,
            theme,
            variant: VARIANT,
            ground: 'native',
            probe: 'hue/no-coverage',
            selector: 'body',
            measured: `${nativeJudged} near-grays judged, ${moving} colors moved with the ground`,
            threshold:
              '>= 1 near-gray judged and >= 1 color moving with --cds-ground',
          })
        );
      }
      await setGround(page, null);
    }
    await context.close();
    record(testInfo, findings, notes);
  });
}
