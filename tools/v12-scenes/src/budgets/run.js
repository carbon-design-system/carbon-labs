/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The budget tier: every picked story at rest and every interaction probe on
// the built Storybook, compared with the budgets file. Each worker drives
// its own browser, one page at a time, so a trace sees only its own page.
// The timed passes run after the rest, one at a time.

import fs from 'node:fs';
import path from 'node:path';
import {
  baselineOf,
  checksOf,
  judge,
  tally,
  unusedAllowances,
} from './compare.js';
import {
  liveCounts,
  measurePhase,
  measureRest,
  openMeasured,
  visibleCount,
  windowTypes,
} from './measure.js';
import { sourceMaps } from './owners.js';

/** How long one job may take before it is given up (ms). */
const JOB_TIMEOUT = 90000;

/**
 * The stories the tier measures at rest: every story of the index, less
 * docs entries, or the ones whose title is one of `components`.
 *
 * @param {object} index The Storybook's `index.json`.
 * @param {string[] | null} components Lane folder names, or null for all.
 * @returns {{ id: string, title: string, name: string }[]} The stories.
 */
export function storiesOf(index, components) {
  const wanted = components && new Set(components);
  return Object.values(index.entries ?? {})
    .filter((e) => e.type === 'story' && e.title.startsWith('V12/'))
    .filter((e) => !wanted || wanted.has(e.title.split('/')[1]))
    .map((e) => ({ id: e.id, title: e.title, name: e.name }));
}

/**
 * The probes a run measures: those whose story is among `stories`. On a full
 * run, a probe whose story is not there (renamed or removed) is `missing`:
 * left alone it would drop out of the run without a word.
 *
 * @param {{ id: string, story: string }[]} probes Every probe.
 * @param {{ id: string }[]} stories The stories the run measures.
 * @param {boolean} full Whether the run is every story (no components).
 * @returns {{ probes: object[], missing: object[] }} The probes to measure,
 *   and on a full run the ones with no story.
 */
export function pickProbes(probes, stories, full) {
  const present = new Set(stories.map((s) => s.id));
  return {
    probes: probes.filter((p) => present.has(p.story)),
    missing: full ? probes.filter((p) => !present.has(p.story)) : [],
  };
}

/**
 * The first story of each title: the one the observer budget applies to.
 *
 * @param {{ id: string, title: string }[]} stories The stories, in index
 *   order.
 * @returns {Set<string>} Their ids.
 */
export function firstOfEachTitle(stories) {
  const seen = new Map();
  for (const s of stories) {
    if (!seen.has(s.title)) {
      seen.set(s.title, s.id);
    }
  }
  return new Set(seen.values());
}

/**
 * Runs the tier.
 *
 * @param {{ launch: () => Promise<import('@playwright/test').Browser>,
 *   storybook: string, base: string, budgets: object,
 *   stories: object[], probes: object[], workers?: number, out: string,
 *   ref?: string | null, log?: (line: string) => void }} o The run.
 * @returns {Promise<object>} The report, also written to
 *   `<out>/budgets.json`.
 */
export async function runBudgets(o) {
  const { budgets, base, out, log = () => {} } = o;
  const started = Date.now();
  const { owner } = sourceMaps(o.storybook);
  const rest = budgets.rest ?? {};
  const workers = Math.max(1, o.workers ?? 2);
  const browsers = await Promise.all(
    Array.from({ length: workers }, () => o.launch())
  );
  try {
    const baselineRows = [];
    for (const id of budgets.baseline) {
      baselineRows.push(
        await guarded(() => restOf(browsers[0], base, { id }, owner, rest))
      );
    }
    const baseline = baselineOf(baselineRows);
    log(`budgets: baseline ${JSON.stringify(baseline)}`);

    const observed = firstOfEachTitle(o.stories);
    const jobs = [
      ...o.probes.map((p) => async (browser) => {
        let row = await attempt(() => probeCounts(browser, base, p, owner));
        // A key forces a layout only when no frame landed between the key
        // and the read, so typing is measured twice and the lower kept.
        if (p.kind === 'typing' && !row.error) {
          const again = await attempt(() =>
            probeCounts(browser, base, p, owner)
          );
          if (!again.error && again.forced.component < row.forced.component) {
            row = again;
          }
        }
        log(
          `  ${row.error ? 'error' : 'done '} ${p.id}${row.error ? `: ${row.error}` : ''}`
        );
        return { probe: row };
      }),
      ...o.stories.map((s) => async (browser) => {
        const row = await attempt(() => restOf(browser, base, s, owner, rest));
        row.observed = observed.has(s.id);
        if (row.error) {
          log(`  error ${s.id}: ${row.error}`);
        }
        return { story: row };
      }),
    ];
    const done = await pool(browsers, jobs);
    const stories = done.filter((d) => d.story).map((d) => d.story);
    const probes = done.filter((d) => d.probe).map((d) => d.probe);

    for (const probe of o.probes.filter((p) => p.kind === 'overlay')) {
      const row = probes.find((p) => p.id === probe.id);
      if (row && !row.error) {
        row.times = await attemptTimes(() =>
          probeTimes(browsers[0], base, probe, owner, budgets.times)
        );
        log(`  timed ${probe.id} ${JSON.stringify(row.times)}`);
      }
    }

    const checks = checksOf({ baseline, stories, probes }, budgets);
    const results = judge(checks, budgets);
    const report = {
      ref: o.ref ?? null,
      startedAt: new Date(started).toISOString(),
      ms: Date.now() - started,
      baseline,
      tally: tally(results),
      results,
      unusedAllowances: unusedAllowances(checks, budgets.allowances),
      stories,
      probes,
    };
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(
      path.join(out, 'budgets.json'),
      JSON.stringify(report, null, 1)
    );
    return report;
  } finally {
    await Promise.all(browsers.map((b) => b.close().catch(() => {})));
  }
}

/**
 * Runs jobs on a pool of browsers, one job per browser at a time.
 *
 * @param {import('@playwright/test').Browser[]} browsers The browsers.
 * @param {((b: import('@playwright/test').Browser) => Promise<object>)[]} jobs
 *   The jobs.
 * @returns {Promise<object[]>} Their results, in order.
 */
async function pool(browsers, jobs) {
  const results = new Array(jobs.length);
  let next = 0;
  await Promise.all(
    browsers.map(async (browser) => {
      while (next < jobs.length) {
        const k = next++;
        results[k] = await jobs[k](browser);
      }
    })
  );
  return results;
}

/**
 * Runs a measurement with a time limit.
 *
 * @template T
 * @param {() => Promise<T>} fn The measurement.
 * @returns {Promise<T>} Its result.
 */
function guarded(fn) {
  let timer;
  return Promise.race([
    fn(),
    new Promise((_, reject) => {
      timer = setTimeout(
        () => reject(new Error(`timed out after ${JOB_TIMEOUT}ms`)),
        JOB_TIMEOUT
      );
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * Runs a measurement, once more if it throws; a second failure is recorded
 * as the row's `error`.
 *
 * @param {() => Promise<object>} fn The measurement.
 * @returns {Promise<object>} Its row.
 */
async function attempt(fn) {
  try {
    return await guarded(fn);
  } catch {
    try {
      return await guarded(fn);
    } catch (e) {
      return { error: e.message.split('\n')[0] };
    }
  }
}

/**
 * Times an overlay; a pass that cannot run leaves its times unmeasured
 * (times only warn, so they do not fail the run).
 *
 * @param {() => Promise<Record<string, (number | null)[]>>} fn The timing.
 * @returns {Promise<Record<string, (number | null)[]>>} The attempts.
 */
async function attemptTimes(fn) {
  try {
    return await fn();
  } catch (e) {
    return { error: e.message.split('\n')[0] };
  }
}

/**
 * A story's counts at rest.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} base The Storybook's address.
 * @param {{ id: string, title?: string }} story The story.
 * @param {(key: string) => string} owner A call site's owner.
 * @param {{ settleMs?: number, windowMs?: number, slices?: number }} rest
 *   The timings.
 * @returns {Promise<object>} The row.
 */
async function restOf(browser, base, story, owner, rest) {
  const p = await openMeasured(browser, base, story.id, {
    settle: rest.settleMs ?? 1500,
  });
  try {
    if (p.shown !== 'main') {
      throw new Error(`Storybook shows ${p.shown}`);
    }
    const counts = await measureRest(p.page, p.cdp, owner, {
      windowMs: rest.windowMs ?? 2000,
      slices: rest.slices ?? 4,
    });
    return { id: story.id, title: story.title, ...counts };
  } catch (e) {
    return {
      id: story.id,
      title: story.title,
      error: e.message.split('\n')[0],
    };
  } finally {
    await p.close();
  }
}

/**
 * The center of a selector's first visible match.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {string} selector The selector.
 * @returns {Promise<{ x: number, y: number }>} The point.
 */
async function centerOf(page, selector) {
  const loc = page.locator(selector).locator('visible=true').first();
  await loc.waitFor({ state: 'visible', timeout: 5000 });
  const box = await loc.boundingBox();
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Prepares an action outside the measurement (finds its point), and returns
 * the part to measure.
 *
 * @param {import('@playwright/test').Page} page The page.
 * @param {object} action The action.
 * @returns {Promise<() => Promise<void>>} The measured part.
 */
async function prepare(page, action) {
  if (action.click) {
    const { x, y } = await centerOf(page, action.click);
    return async () => {
      await page.mouse.move(x, y, { steps: 2 });
      await page.mouse.down();
      await page.mouse.up();
    };
  }
  if (action.hover) {
    const { x, y } = await centerOf(page, action.hover);
    return () => page.mouse.move(x, y, { steps: 4 });
  }
  if (action.move) {
    const [x, y] = action.move;
    return () => page.mouse.move(x, y, { steps: 4 });
  }
  if (action.key) {
    return () => page.keyboard.press(action.key);
  }
  throw new Error(`unknown action ${JSON.stringify(action)}`);
}

/**
 * Opens a probe's story, ready for its interaction.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} base The Storybook's address.
 * @param {object} probe The probe.
 * @returns {Promise<Awaited<ReturnType<typeof openMeasured>>>} The page.
 */
async function openProbe(browser, base, probe) {
  const p = await openMeasured(browser, base, probe.story, { settle: 1500 });
  if (p.shown !== 'main') {
    await p.close();
    throw new Error(`Storybook shows ${p.shown}`);
  }
  // Park the pointer away from the story.
  await p.page.mouse.move(1430, 890);
  return p;
}

/**
 * A probe's counts: one fresh page, traced.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} base The Storybook's address.
 * @param {object} probe The probe.
 * @param {(key: string) => string} owner A call site's owner.
 * @returns {Promise<object>} The probe's row.
 */
async function probeCounts(browser, base, probe, owner) {
  const p = await openProbe(browser, base, probe);
  const row = { id: probe.id, kind: probe.kind, story: probe.story };
  if (probe.opened) {
    row.opened = probe.opened;
  }
  try {
    const { page, cdp } = p;
    if (probe.kind === 'hover') {
      const points = await page.evaluate((sel) => {
        const out = [];
        for (const el of document.querySelectorAll(sel)) {
          const r = el.getBoundingClientRect();
          if (r.width && r.height && r.top >= 0 && r.bottom <= innerHeight) {
            out.push([r.left + r.width / 2, r.top + r.height / 2]);
          }
        }
        return out.slice(0, 12);
      }, probe.targets);
      if (!points.length) {
        throw new Error(`no visible ${probe.targets}`);
      }
      const phase = await measurePhase(
        page,
        cdp,
        async () => {
          for (const [x, y] of [...points, ...points.slice().reverse()]) {
            await page.mouse.move(x, y, { steps: 6 });
          }
          await page.waitForTimeout(300);
        },
        { owner }
      );
      Object.assign(row, {
        textOnly: !!probe.textOnly,
        targets: points.length,
        moves: phase.moves,
        reads: phase.reads,
        commits: phase.commits,
        renders: phase.renders,
      });
    } else if (probe.kind === 'typing') {
      await (
        await prepare(page, { click: probe.focus })
      )();
      await page.waitForTimeout(300);
      const keys = probe.keys ?? [...probe.text];
      const phase = await measurePhase(
        page,
        cdp,
        async () => {
          for (const k of keys) {
            await page.keyboard.press(k);
            await page.waitForTimeout(60);
          }
          await page.waitForTimeout(400);
        },
        { owner, trace: true }
      );
      Object.assign(row, {
        keys: keys.length,
        forced: phase.forced,
        reads: phase.reads,
        commits: phase.commits,
      });
    } else if (probe.kind === 'overlay') {
      row.closed = await liveCounts(page);
      row.closedWindowTypes = await windowTypes(page);
      for (const step of ['open1', 'close1', 'open2', 'close2']) {
        const action = step.startsWith('open') ? probe.open : probe.close;
        const act = await prepare(page, action);
        const seen = step.startsWith('open')
          ? await visibleCount(page, probe.opened)
          : null;
        const phase = await measurePhase(
          page,
          cdp,
          async () => {
            await act();
            await page.waitForTimeout(probe.waitMs);
          },
          { owner, trace: step.startsWith('open') }
        );
        row[step] = {
          live: phase.live,
          forced: phase.forced,
          reads: phase.reads,
          commits: phase.commits,
        };
        if (seen != null) {
          // The open did something only if more of the overlay shows now.
          row[step].opened = (await visibleCount(page, probe.opened)) > seen;
        }
      }
    }
    if (p.errors.length) {
      row.pageErrors = p.errors.slice(0, 3);
    }
    return row;
  } finally {
    await p.close();
  }
}

/**
 * An overlay's times: the first open's main-thread time at 1x, and at 4x
 * the open's longest frame script and its animations' lateness. A time over
 * its warning is measured once more, on a fresh page.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} base The Storybook's address.
 * @param {object} probe The probe.
 * @param {(key: string) => string} owner A call site's owner.
 * @param {Record<string, { warn: number }>} times The time budgets.
 * @returns {Promise<Record<string, (number | null)[]>>} Each time's
 *   attempts.
 */
async function probeTimes(browser, base, probe, owner, times = {}) {
  const passes = [
    { cpu: 1, metrics: { 'overlay.firstOpenMs': 'mainMs' } },
    {
      cpu: 4,
      metrics: {
        'overlay.openScriptMs4x': 'longScriptMs',
        'overlay.animationRatio4x': 'animationRatio',
      },
    },
  ];
  const out = {};
  for (const pass of passes) {
    const over = (phase) =>
      Object.entries(pass.metrics).some(
        ([metric, key]) =>
          times[metric] && phase[key] != null && phase[key] > times[metric].warn
      );
    let phase = await guarded(() =>
      timedOpen(browser, base, probe, owner, pass.cpu)
    );
    const attempts = [phase];
    if (over(phase)) {
      phase = await guarded(() =>
        timedOpen(browser, base, probe, owner, pass.cpu)
      );
      attempts.push(phase);
    }
    for (const [metric, key] of Object.entries(pass.metrics)) {
      out[metric] = attempts.map((a) => a[key]);
    }
  }
  return out;
}

/**
 * One untraced first open, at a CPU slowdown.
 *
 * @param {import('@playwright/test').Browser} browser The browser.
 * @param {string} base The Storybook's address.
 * @param {object} probe The probe.
 * @param {(key: string) => string} owner A call site's owner.
 * @param {number} cpu The slowdown (1 is none).
 * @returns {Promise<object>} The phase.
 */
async function timedOpen(browser, base, probe, owner, cpu) {
  const p = await openProbe(browser, base, probe);
  try {
    const act = await prepare(p.page, probe.open);
    if (cpu > 1) {
      await p.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    }
    return await measurePhase(
      p.page,
      p.cdp,
      async () => {
        await act();
        await p.page.waitForTimeout(probe.waitMs * cpu);
      },
      { owner }
    );
  } finally {
    await p.close();
  }
}
