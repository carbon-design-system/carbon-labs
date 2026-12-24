/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Which headers take a body's gutter, asked of a browser: every placement the
// docs give, from markup alone with scripts off, as a server render is on its
// first paint. Skipped where Playwright's Chromium is not installed.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Browser, type Page } from '@playwright/test';
import { compile } from 'sass';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));

const css = compile(path.join(here, '../components/page-body.scss'), {
  loadPaths: [path.resolve(here, '../../../../../../../node_modules')],
  quietDeps: true,
}).css;

const HEADER = '<header class="cds-page-header" data-h></header>';
const BODY = '<div class="cds-page-body">x</div>';
const FLUSH = '<div class="cds-page-body" data-inset="flush">x</div>';
const MORE = '<div>more</div>';

/** `inner` in an element: `div`, `section`, or a custom one with a class. */
const box = (inner: string, tag = 'div', attrs = '') =>
  `<${tag}${attrs && ` ${attrs}`}>${inner}</${tag}>`;

/** Name, what a page holds, and whether its header pairs. */
const CASES: [string, string, boolean][] = [
  ['header, body', HEADER + BODY, true],
  ['header, other things, body', HEADER + MORE + BODY, true],
  ['one box, body', box(HEADER) + BODY, true],
  ['two boxes, body', box(box(HEADER)) + BODY, true],
  ['a box with more after the header', box(HEADER + MORE) + BODY, true],
  [
    'two boxes, more after the header in the inner one',
    box(box(HEADER + MORE)) + BODY,
    false,
  ],
  ['two boxes, more after the inner one', box(box(HEADER) + MORE) + BODY, true],
  ['a box, other things, body', box(HEADER) + MORE + BODY, true],
  ['header, body in a box', HEADER + box(BODY), true],
  ['one box, body in a box', box(HEADER) + box(BODY), true],
  ['two boxes, body in a box', box(box(HEADER)) + box(BODY), true],
  ['a section round it', box(HEADER, 'section') + BODY, true],
  [
    'a custom element with a class',
    box(HEADER, 'x-bar', 'class="a"') + BODY,
    true,
  ],
  ['a bare one inside a div', box(box(HEADER, 'x-bar')) + BODY, true],
  ['header, flush body, then a body', HEADER + FLUSH + BODY, true],
  ['one box holding a flush body', box(HEADER + FLUSH) + BODY, true],
  ['header alone', HEADER, false],
  ['header, something else', HEADER + MORE, false],
  ['one box, something else', box(HEADER) + MORE, false],
  ['header, flush body', HEADER + FLUSH, false],
  ['two boxes, flush body', box(box(HEADER)) + FLUSH, false],
  ['body before the header', BODY + HEADER, false],
  ['three boxes', box(box(box(HEADER))) + BODY, false],
  ['body two boxes in', HEADER + box(box(BODY)), false],
  ['a custom element with nothing on it', box(HEADER, 'x-bar') + BODY, false],
];

/** A page per case, each held two only children deep, so none sees another. */
const html = (cases: string[]) =>
  `<!doctype html><style>${css}</style>` +
  cases.map((c) => box(box(box(c)), 'div', 'data-case')).join('');

/** Whether each case's header was given a gutter. */
const read = (page: Page) =>
  page.$$eval('[data-h]', (headers) =>
    headers.map(
      (h) =>
        getComputedStyle(h).getPropertyValue('--_page-header-gutter').trim() !==
        ''
    )
  );

describe.skipIf(!fs.existsSync(chromium.executablePath()))(
  'a page header and a body, in a browser',
  () => {
    let browser: Browser;
    let page: Page;

    beforeAll(async () => {
      browser = await chromium.launch();
      page = await browser.newPage({ javaScriptEnabled: false });
    }, 60_000);
    afterAll(() => browser?.close());

    it('pairs in each placement the docs give, and no other', async () => {
      await page.setContent(html(CASES.map(([, c]) => c)));
      const paired = await read(page);
      expect(
        Object.fromEntries(CASES.map(([name], i) => [name, paired[i]]))
      ).toEqual(
        Object.fromEntries(CASES.map(([name, , want]) => [name, want]))
      );
    });

    it('follows the body as it comes and goes', async () => {
      await page.setContent(html([box(box(HEADER)) + MORE]));
      expect(await read(page)).toEqual([false]);
      await page.$eval(
        '[data-case] > div > div > div:last-child',
        (e, body) => e.insertAdjacentHTML('afterend', body),
        BODY
      );
      expect(await read(page)).toEqual([true]);
      await page.$eval('.cds-page-body', (e) => e.remove());
      expect(await read(page)).toEqual([false]);
    });
  }
);
