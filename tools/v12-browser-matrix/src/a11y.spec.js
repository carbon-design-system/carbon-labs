/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The chromium-a11y project: each sampled story in bundled Chromium with
// forced colors on and the reduced-motion media query on, in v12 light and
// dark, at 1440x900 and at 375x812, left to right, and again right to left at
// 1440x900. Every probe reads numbers (src/forced-colors.js,
// src/motion-level.js, src/rtl-overflow.js) and records findings; a finding is
// not a test failure, bin/matrix.js judges the set against known.json.

import { expect, test } from '@playwright/test';
import { finding, record } from './findings.js';
import { probeForcedColors } from './forced-colors.js';
import { probeAnchored } from './anchored.js';
import { probeMotionLevel } from './motion-level.js';
import { installHelpers } from './page-helpers.js';
import {
  compareMirror,
  mirrorSnapshot,
  probeOverflow,
} from './rtl-overflow.js';
import { A11Y_STORIES } from './stories.js';
import { openStory, readMatrixParameter, THEMES } from './story.js';

const VIEWPORTS = [
  { name: '1440x900', width: 1440, height: 900 },
  { name: '375x812', width: 375, height: 812 },
];

test('00 canary: positive control', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 400, height: 200 },
    forcedColors: 'none',
    reducedMotion: 'reduce',
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await page.setContent(`
    <style>
      #btn { position: absolute; left: 20px; top: 12px; width: 80px; height: 24px; }
      #cover { position: fixed; left: 0; top: 0; width: 100%; height: 48px; background: rgb(0,0,0); z-index: 2; }
      #bordered { position: absolute; left: 20px; top: 90px; width: 100px; height: 40px; border: 4px solid rgb(0,0,0); }
      #edge-cover { position: absolute; left: 20px; top: 88px; width: 100px; height: 10px; background: rgb(255,255,255); z-index: 2; }
      #optout { position: absolute; left: 160px; top: 60px; width: 60px; height: 30px; forced-color-adjust: none; box-shadow: inset 0 0 0 1px rgb(0,0,0); }
      #parent { position: absolute; left: 160px; top: 100px; width: 80px; height: 40px; border: 1px solid rgb(0,0,0); }
      #child-hairline { width: 100%; height: 100%; box-shadow: inset 0 0 0 1px rgb(0,0,0); }
      #lost-hairline { position: absolute; left: 260px; top: 60px; width: 60px; height: 30px; box-shadow: inset 0 0 0 1px rgb(0,0,0); }
    </style>
    <button id="btn" type="button">Covered</button>
    <div id="cover"></div>
    <div id="bordered"></div>
    <div id="edge-cover"></div>
    <div id="optout" class="optout"></div>
    <div id="parent"><div id="child-hairline" class="child-hairline"></div></div>
    <div id="lost-hairline" class="lost-hairline"></div>
  `);
  await page.evaluate(installHelpers);
  const ov = await probeOverflow(page, { check: ['covered'] });
  expect(ov.some((f) => f.probe === 'overflow/covered')).toBe(true);
  const fc = await probeForcedColors(page);
  expect(fc.some((f) => f.probe === 'forced-colors/edge-covered')).toBe(true);
  expect(
    fc.some(
      (f) =>
        f.probe === 'forced-colors/edge-lost' &&
        f.selector.includes('lost-hairline')
    )
  ).toBe(true);
  // forced-color-adjust: none and inner hairline under a bordered parent must be skipped.
  expect(fc.some((f) => f.selector.includes('optout'))).toBe(false);
  expect(fc.some((f) => f.selector.includes('child-hairline'))).toBe(false);
  await context.close();
});

A11Y_STORIES.forEach((entry, storyIndex) => {
  test(entry.id, async ({ browser, baseURL }, testInfo) => {
    const project = testInfo.project.name;
    const findings = [];
    const notes =
      storyIndex === 0 ? [`${project}: Chromium ${browser.version()}`] : [];
    const ltrSamples = {};

    const newPage = async (viewport) => {
      const context = await browser.newContext({
        baseURL,
        viewport: { width: viewport.width, height: viewport.height },
        forcedColors: 'active',
        reducedMotion: 'reduce',
        deviceScaleFactor: 1,
      });
      return { context, page: await context.newPage() };
    };

    /** Runs the probes the story takes in the story open in `page`. */
    const probe = async (page, theme, variant, dir, viewport) => {
      const declared = await readMatrixParameter(page);
      const skip = new Set([
        ...(entry.skip ?? []),
        ...(declared && typeof declared === 'object'
          ? (declared.skip ?? [])
          : []),
      ]);
      const edges = [
        ...(entry.edges ?? []),
        ...(declared && typeof declared === 'object'
          ? (declared.edges ?? [])
          : []),
      ];
      const add = (list) =>
        findings.push(
          ...list.map((f) =>
            finding({ project, story: entry.id, theme, variant, ...f })
          )
        );
      if (!skip.has('forced-colors')) add(await probeForcedColors(page, edges));
      if (!skip.has('motion-level')) add(await probeMotionLevel(page));
      if (entry.anchored) add(await probeAnchored(page, entry.anchored));
      const check = ['overflow', 'covered'].filter((c) => !skip.has(c));
      if (check.length) add(await probeOverflow(page, { check }));
      if (dir === 'ltr' && viewport.width === 1440 && !skip.has('rtl')) {
        ltrSamples[theme] = await page.evaluate(mirrorSnapshot);
      }
    };

    for (const viewport of VIEWPORTS) {
      const { context, page } = await newPage(viewport);
      for (const theme of THEMES) {
        await openStory(page, entry.id, {
          theme,
          dir: 'ltr',
          steps: entry.steps,
        });
        if ((await readMatrixParameter(page)) === false) {
          notes.push(`${entry.id}: left out by its parameters.v12.matrix`);
          break;
        }
        await probe(page, theme, `${viewport.name} ltr`, 'ltr', viewport);
      }
      await context.close();
    }

    {
      const skip = new Set(entry.skip ?? []);
      const viewport = VIEWPORTS[0];
      const { context, page } = await newPage(viewport);
      for (const theme of THEMES) {
        await openStory(page, entry.id, {
          theme,
          dir: 'rtl',
          steps: entry.steps,
        });
        const variant = `${viewport.name} rtl`;
        const add = (list) =>
          findings.push(
            ...list.map((f) =>
              finding({ project, story: entry.id, theme, variant, ...f })
            )
          );
        if (!skip.has('overflow')) {
          add(await probeOverflow(page, { check: ['overflow'] }));
        }
        if (!skip.has('rtl') && ltrSamples[theme]) {
          add(
            compareMirror(
              ltrSamples[theme],
              await page.evaluate(mirrorSnapshot)
            )
          );
        }
      }
      await context.close();
    }

    record(testInfo, findings, notes);
  });
});
