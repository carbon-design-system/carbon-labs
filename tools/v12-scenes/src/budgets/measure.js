/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// Measuring a story in the browser: opening it with the counters
// (instrument.js), the counts at rest, and a measured phase of interaction.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storyPath } from '../story.js';
import { splitByOwner } from './owners.js';

const INSTRUMENT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'instrument.js'
);

export const VIEWPORT = { width: 1440, height: 900 };

/**
 * Opens a story in a new context with the counters and a DevTools session,
 * and waits until Storybook has rendered it.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} base The Storybook's address.
 * @param {string} id The story id.
 * @param {{ settle?: number }} [o] How long to wait after it renders (ms).
 * @returns {Promise<{ context: import('@playwright/test').BrowserContext,
 *   page: import('@playwright/test').Page,
 *   cdp: import('@playwright/test').CDPSession, shown: string,
 *   errors: string[], close: () => Promise<void> }>} The page.
 */
export async function openMeasured(browser, base, id, { settle = 1500 } = {}) {
  const context = await browser.newContext({ viewport: VIEWPORT });
  const close = () => context.close().catch(() => {});
  try {
    await context.addInitScript({ path: INSTRUMENT });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');
    await page.goto(base + storyPath(id), { waitUntil: 'load' });
    const handle = await page.waitForFunction(
      () =>
        /sb-show-(main|errordisplay|nopreview)/.exec(
          document.body.className
        )?.[1] ?? null,
      null,
      { timeout: 30000 }
    );
    const shown = await handle.jsonValue();
    await page.waitForTimeout(settle);
    return { context, page, cdp, shown, errors, close };
  } catch (e) {
    await close();
    throw e;
  }
}

/**
 * The browser's own counters (Performance.getMetrics).
 *
 * @param {import('@playwright/test').CDPSession} cdp The session.
 * @returns {Promise<Record<string, number>>} Metric values by name.
 */
export async function metrics(cdp) {
  const { metrics: list } = await cdp.send('Performance.getMetrics');
  return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

/**
 * The live counts: observers and window and document listeners.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @returns {Promise<{ resizeObservers: number, mutationObservers: number,
 *   windowListeners: number, documentListeners: number }>} The counts.
 */
export const liveCounts = (page) =>
  page.evaluate(() => window.__budgets.live());

/**
 * The live window listeners, counted by event type.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @returns {Promise<Record<string, number>>} The counts.
 */
export const windowTypes = (page) =>
  page.evaluate(() => {
    const out = {};
    for (const { type } of window.__budgets.windowListeners()) {
      out[type] = (out[type] ?? 0) + 1;
    }
    return out;
  });

/**
 * How many elements match a selector and are visible: laid out, not
 * `visibility: hidden` and not at zero opacity (the element's own or an
 * ancestor's).
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {string} selector The selector.
 * @returns {Promise<number>} The count.
 */
export const visibleCount = (page, selector) =>
  page.evaluate(
    (sel) =>
      [...document.querySelectorAll(sel)].filter((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.width > 0 &&
          r.height > 0 &&
          el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
        );
      }).length,
    selector
  );

/**
 * The counts at rest over a quiet window: live observers and listeners, and
 * the frame-loop calls and layouts an idle animation keeps making. The
 * window is cut into `slices`; a rate is the lowest slice's, so a one-off
 * (a late effect, a single deferred frame) does not count, and a loop or an
 * animation, which shows in every slice, does.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {import('@playwright/test').CDPSession} cdp The session.
 * @param {(key: string) => string} owner A call site's owner.
 * @param {{ windowMs?: number, slices?: number }} [o] The window's length
 *   (ms) and how many slices it is cut into.
 * @returns {Promise<object>} The counts; frames and layouts per second.
 */
export async function measureRest(
  page,
  cdp,
  owner,
  { windowMs = 2000, slices = 4 } = {}
) {
  await page.evaluate(() => window.__budgets.takeFrames());
  let m0 = await metrics(cdp);
  const frames = [];
  const layouts = [];
  for (let k = 0; k < slices; k++) {
    await page.waitForTimeout(windowMs / slices);
    const m1 = await metrics(cdp);
    const sites = await page.evaluate(() => window.__budgets.takeFrames());
    const seconds = m1.Timestamp - m0.Timestamp;
    frames.push(splitByOwner(sites, owner).component / seconds);
    layouts.push((m1.LayoutCount - m0.LayoutCount) / seconds);
    m0 = m1;
  }
  return {
    ...(await liveCounts(page)),
    windowTypes: await windowTypes(page),
    framesPerSecond: round(Math.min(...frames)),
    layoutsPerSecond: round(Math.min(...layouts)),
  };
}

const TRACE_CATEGORIES = [
  'devtools.timeline',
  'disabled-by-default-devtools.timeline',
  'disabled-by-default-devtools.timeline.stack',
].join(',');

/**
 * Measures what a step costs.
 *
 * With `trace`, a forced layout is a layout the trace gives a script stack;
 * it is the page's when it was on the page's main thread (the browser runs
 * one page at a time).
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {import('@playwright/test').CDPSession} cdp The session.
 * @param {() => Promise<unknown>} step What to measure.
 * @param {{ owner: (key: string) => string, trace?: boolean }} o The
 *   call-site owner lookup; whether to trace for forced layouts.
 * @returns {Promise<object>} The phase's counts and times.
 */
export async function measurePhase(page, cdp, step, { owner, trace = false }) {
  const events = [];
  const onData = (d) => events.push(...d.value);
  if (trace) {
    cdp.on('Tracing.dataCollected', onData);
    await cdp.send('Tracing.start', {
      categories: TRACE_CATEGORIES,
      transferMode: 'ReportEvents',
    });
  }
  const m0 = await metrics(cdp);
  const t0 = await page.evaluate(() => {
    window.__budgets.reset();
    return performance.now();
  });
  await step();
  const m1 = await metrics(cdp);
  const b = await page.evaluate(() => {
    const s = window.__budgets;
    return {
      live: s.live(),
      reads: s.sites.reads,
      frames: s.sites.frames,
      moves: s.moves,
      commits: s.commits,
      renders: s.renders,
      long: s.long,
      animations: s.animations,
    };
  });
  let forced = null;
  if (trace) {
    const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r));
    await cdp.send('Tracing.end');
    await done;
    cdp.off('Tracing.dataCollected', onData);
    forced = forcedLayouts(events, owner);
  }
  const reads = splitByOwner(b.reads, owner);
  return {
    live: b.live,
    reads,
    moves: b.moves,
    commits: b.commits,
    renders: b.renders,
    forced,
    mainMs: round(
      (m1.ScriptDuration -
        m0.ScriptDuration +
        m1.LayoutDuration -
        m0.LayoutDuration +
        m1.RecalcStyleDuration -
        m0.RecalcStyleDuration) *
        1000
    ),
    longScriptMs: round(Math.max(0, ...b.long.map((l) => l.script))),
    animationRatio: animationRatio(b.animations, t0),
  };
}

/**
 * Forced layouts in a trace, by owner: layouts on a renderer's main thread
 * that carry the script stack that forced them.
 *
 * @param {object[]} events The trace's events.
 * @param {(key: string) => string} owner A call site's owner.
 * @returns {{ component: number, preview: number, runner: number }} The
 *   counts.
 */
export function forcedLayouts(events, owner) {
  const main = new Set();
  for (const e of events) {
    if (
      e.ph === 'M' &&
      e.name === 'thread_name' &&
      e.args?.name === 'CrRendererMain'
    ) {
      main.add(`${e.pid}:${e.tid}`);
    }
  }
  const sites = {};
  for (const e of events) {
    const stack = e.args?.beginData?.stackTrace;
    if (
      e.name !== 'Layout' ||
      (e.ph !== 'X' && e.ph !== 'B') ||
      !stack?.length ||
      !main.has(`${e.pid}:${e.tid}`)
    ) {
      continue;
    }
    // Trace stacks count lines and columns from 0.
    const key = stack
      .filter((f) => /^https?:/.test(f.url ?? ''))
      .slice(0, 6)
      .map((f) => `${f.url}:${f.lineNumber + 1}:${f.columnNumber + 1}`)
      .join('\n');
    sites[key] = (sites[key] || 0) + 1;
  }
  return splitByOwner(sites, owner);
}

/**
 * How late the slowest animation of a phase finished: its time from start to
 * finish over its declared end time. Animations declared shorter than
 * `minMs` are left out, since a frame's length is a large part of them.
 *
 * @param {{ start: number, end: number, done: number | null,
 *   canceled: boolean }[]} animations The page's records.
 * @param {number} t0 When the phase began (page time).
 * @param {number} [minMs] The shortest declared animation counted.
 * @returns {number | null} The ratio, or null when none finished.
 */
export function animationRatio(animations, t0, minMs = 150) {
  let worst = null;
  for (const a of animations) {
    if (a.start < t0 || a.done == null || a.canceled || a.end < minMs) {
      continue;
    }
    const ratio = (a.done - a.start) / a.end;
    worst = worst == null ? ratio : Math.max(worst, ratio);
  }
  return worst == null ? null : round(worst);
}

/**
 * Rounds to two decimals.
 *
 * @param {number} n The number.
 * @returns {number} It, rounded.
 */
export const round = (n) => Math.round(n * 100) / 100;
