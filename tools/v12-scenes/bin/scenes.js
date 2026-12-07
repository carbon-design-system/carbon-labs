#!/usr/bin/env node
/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The scene tier, against the built v12 Storybook.
//
//   yarn v12:scenes [--base <ref>] [--all] [--list] [--storybook <dir>]
//                   [--behaviors [--load]] [--components <a,b>]
//                   [--rotate <n>] [--rotation <file>] [--out <dir>]
//                   [--workers <n>] [--themes <a,b>] [--known-evidence]
//                   [--budgets [--budgets-file <file>]]
//                   [-- <playwright test arguments>]
//
// --base       the change is the commits since this ref (default: where the
//              branch left origin/main); every story when git cannot say.
//              Uncommitted edits are not read: commit first
// --all        every story, whatever changed (a full run)
// --list       print the plan and stop
// --storybook  the built Storybook (default packages/react/storybook-static/v12)
//
// The behavior tier (src/behaviors.js, scenarios in src/scenarios.js):
// --behaviors  run it instead of the load tier; with --load, as well
// --components only these components' scenarios (lane folder names)
// --rotate     n components in turn from the rotation's index file, and
//              every component the change since --base touched
// --rotation   the index file (default results/behaviors-rotation.json)
// --out        where behaviors.json and failures' evidence go (default
//              results/behaviors)
// --workers    runs at once (default 2: frame timing suffers past that)
// --themes     every scenario in these themes (default: each one's own)
// --known-evidence  write evidence for known runs too
// Without --components or --rotate, every scenario runs. It exits 1 when
// a run fails; a run of a known behavior reports `known` and does not.
//
// The budget tier (src/budgets, budgets in budgets.json):
// --budgets    run it instead of the load tier; with --behaviors or --load,
//              as well. Every v12 story at rest and each interaction probe,
//              or with --components only theirs. Writes budgets.json to
//              --out (default results/budgets); --workers defaults to 4
// --budgets-file  the budgets (default tools/v12-scenes/budgets.json)
// It exits 1 when a count is over its limit or a time over its fail limit.
//
// Build the Storybook first (yarn workspace @carbon-labs/react
// storybook:build:v12) and install the browser once (yarn workspace
// @carbon-labs/v12-scenes playwright install chromium). Results, the report
// and failure traces land in tools/v12-scenes/results.

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickUnits, planOf, readHosts, readLane } from '../src/pick.js';
import { serve } from '../src/serve.js';
import { componentsOf, forComponents, SCENARIOS } from '../src/scenarios.js';
import { readIndex, rotate, touched, writeIndex } from '../src/rotate.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const tool = path.resolve(here, '..');
const labs = path.resolve(tool, '../..');

const argv = process.argv.slice(2);
const split = argv.indexOf('--');
const own = split < 0 ? argv : argv.slice(0, split);
const passThrough = split < 0 ? [] : argv.slice(split + 1);
const flag = (name) => own.includes(`--${name}`);
const value = (name, fallback) => {
  const i = own.indexOf(`--${name}`);
  return i < 0 ? fallback : own[i + 1];
};

const git = (...args) =>
  execFileSync('git', args, { cwd: labs, encoding: 'utf8' }).trim();

/**
 * The files the change touches, or null when git cannot say.
 *
 * @returns {string[] | null} Paths relative to the checkout.
 */
function changedFiles() {
  try {
    const base = value('base') ?? git('merge-base', 'origin/main', 'HEAD');
    return git('diff', '--name-only', base, 'HEAD').split('\n').filter(Boolean);
  } catch (e) {
    console.warn(`scenes: no diff (${e.message.split('\n')[0]}): every story`);
    return null;
  }
}

const storybook = path.resolve(
  labs,
  value('storybook', 'packages/react/storybook-static/v12')
);
const indexFile = path.join(storybook, 'index.json');
if (!fs.existsSync(indexFile)) {
  console.error(`scenes: no built Storybook at ${storybook}`);
  process.exit(1);
}
const index = JSON.parse(fs.readFileSync(indexFile, 'utf8'));

const behaviors = flag('behaviors');
const budgets = flag('budgets');
if (behaviors || budgets) {
  let status = 0;
  if (behaviors) {
    status = await runBehaviorTier();
  }
  if (budgets) {
    status = Math.max(status, await runBudgetTier());
  }
  if (!flag('load') || flag('list')) {
    process.exit(status);
  }
  if (status) {
    process.exitCode = status;
  }
}

const files = flag('all') ? null : changedFiles();
const pick = files
  ? pickUnits(files, readLane(labs), readHosts(labs))
  : { all: true, why: ['everything: --all or no diff'], units: [] };
const rows = planOf(index, pick);
const stories = rows.reduce((n, r) => n + r.stories.length, 0);
const matrix = rows.reduce((n, r) => n + r.matrix.length, 0);

for (const line of pick.why) {
  console.log(`  ${line}`);
}
console.log(
  `scenes: ${rows.length} unit(s), ${stories} stories, ${matrix} matrix ${
    matrix === 1 ? 'story' : 'stories'
  } in two themes`
);

const results = path.join(tool, 'results');
fs.mkdirSync(results, { recursive: true });
const planFile = path.join(results, 'plan.json');
fs.writeFileSync(planFile, JSON.stringify({ pick, rows }, null, 1));

if (flag('list')) {
  for (const r of rows) {
    console.log(`${r.unit}: ${r.stories.map((s) => s.id).join(' ')}`);
  }
  process.exit(0);
}
if (!stories) {
  console.log('scenes: nothing to run');
  process.exit(0);
}

// The server runs in this process, so the browser run is spawned, not run
// synchronously: a blocked event loop would serve nothing.
const server = await serve(storybook);
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
const status = await new Promise((resolve) => {
  spawn(
    process.execPath,
    [cli, 'test', '--project', 'scenes', ...passThrough],
    {
      cwd: tool,
      stdio: 'inherit',
      env: { ...process.env, SCENES_URL: server.url, SCENES_PLAN: planFile },
    }
  ).on('exit', (code) => resolve(code ?? 1));
});
await server.close();
process.exit(status || process.exitCode || 0);

/**
 * The behavior tier: picks the scenarios, runs them on the built Storybook
 * and writes `behaviors.json`.
 *
 * @returns {Promise<number>} The exit status: 1 when a run failed.
 */
async function runBehaviorTier() {
  const all = componentsOf(SCENARIOS);
  let components = null;
  const listed = value('components');
  if (listed) {
    components = listed
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
  }
  const n = Number(value('rotate', 0));
  const rotation = path.resolve(
    value('rotation', path.join(tool, 'results/behaviors-rotation.json'))
  );
  let next = null;
  if (n > 0) {
    const turn = rotate(all, n, readIndex(rotation));
    const files = changedFiles();
    const pick = files
      ? pickUnits(files, readLane(labs), readHosts(labs))
      : null;
    const changed = touched(pick, all);
    components = [
      ...new Set([...(components ?? []), ...turn.picked, ...changed]),
    ];
    next = turn;
    console.log(
      `behaviors: in turn ${turn.picked.join(', ')}; changed ${
        changed.join(', ') || (pick?.all ? 'everything (not added)' : 'none')
      }`
    );
  }
  const scenarios = forComponents(SCENARIOS, components);
  const themes = value('themes')
    ?.split(',')
    .map((t) => (t.startsWith('v12-') ? t : `v12-${t}`));
  const { runsOf, runBehaviors, launchChromium } =
    await import('../src/behaviors.js');
  const runs = runsOf(scenarios, { themes });
  console.log(
    `behaviors: ${scenarios.length} scenarios, ${runs.length} runs (${componentsOf(scenarios).join(', ')})`
  );
  if (flag('list')) {
    for (const r of runs) {
      console.log(
        `  ${r.scenario.id} ${r.theme}${r.reduced ? ' reduced' : ''}`
      );
    }
    return 0;
  }
  if (!runs.length) {
    return 0;
  }
  const out = path.resolve(value('out', path.join(tool, 'results/behaviors')));
  fs.rmSync(path.join(out, 'evidence'), { recursive: true, force: true });
  let ref = null;
  try {
    ref = git('rev-parse', 'HEAD');
  } catch {
    // Not a checkout: no ref.
  }
  const { chromium } = await import('@playwright/test');
  const server = await serve(storybook);
  const browser = await launchChromium(chromium);
  const started = Date.now();
  const report = await runBehaviors({
    browser,
    base: server.url,
    runs,
    out,
    ref,
    workers: Number(value('workers', 2)),
    knownEvidence: flag('known-evidence'),
    log: (r) =>
      console.log(
        `  ${r.status.padEnd(5)} ${r.scenario} ${r.theme}${r.reduced ? ' reduced' : ''}${r.dir === 'rtl' ? ' rtl' : ''} (${r.ms}ms)${
          r.violations.length
            ? `: ${r.violations[0].invariant}, ${r.violations[0].detail}`
            : ''
        }`
      ),
  });
  await browser.close();
  await server.close();
  if (next) {
    writeIndex(rotation, next.next, next.picked);
  }
  const count = (s) => report.runs.filter((r) => r.status === s).length;
  console.log(
    `behaviors: ${count('pass')} pass, ${count('fail')} fail, ${count('known')} known in ${Math.round(
      (Date.now() - started) / 1000
    )}s; ${path.relative(process.cwd(), path.join(out, 'behaviors.json'))}`
  );
  return count('fail') ? 1 : 0;
}

/**
 * The budget tier: measures the picked stories at rest and the interaction
 * probes, compares them with the budgets file and writes `budgets.json`.
 *
 * @returns {Promise<number>} The exit status: 1 when a check failed.
 */
async function runBudgetTier() {
  const { PROBES } = await import('../src/budgets/probes.js');
  const { pickProbes, runBudgets, storiesOf } =
    await import('../src/budgets/run.js');
  const asked = value('components');
  const components = asked
    ?.split(',')
    .map((c) => c.trim())
    .filter(Boolean);
  const stories = storiesOf(index, components?.length ? components : null);
  if (asked != null && !stories.length) {
    console.error(
      `budgets: --components ${asked} matched no story (lane folder names, as in V12/<Name>)`
    );
    return 1;
  }
  // A probe whose story is gone must not drop out of a full run unseen.
  const { probes, missing } = pickProbes(PROBES, stories, !components?.length);
  if (missing.length) {
    console.error(
      `budgets: no story for ${missing.length} probe(s): ${missing
        .map((p) => `${p.id} (${p.story})`)
        .join(', ')}; rename the probe's story or remove the probe`
    );
    return 1;
  }
  const file = path.resolve(
    value('budgets-file', path.join(tool, 'budgets.json'))
  );
  const budgetsFile = JSON.parse(fs.readFileSync(file, 'utf8'));
  console.log(
    `budgets: ${stories.length} stories at rest, ${probes.length} probes (${path.relative(process.cwd(), file)})`
  );
  if (flag('list')) {
    for (const p of probes) {
      console.log(`  ${p.id} ${p.story}`);
    }
    return 0;
  }
  // Without the maps, the preview's calls would count as the component's:
  // stop before measuring anything.
  const { mapProblem, readBuild } = await import('../src/budgets/owners.js');
  const problem = mapProblem(readBuild(storybook));
  if (problem) {
    console.error(`budgets: cannot run: ${problem}`);
    return 1;
  }
  let ref = null;
  try {
    ref = git('rev-parse', 'HEAD');
  } catch {
    // Not a checkout: no ref.
  }
  const out = path.resolve(value('out', path.join(tool, 'results/budgets')));
  const { chromium } = await import('@playwright/test');
  const { launchChromium } = await import('../src/behaviors.js');
  const server = await serve(storybook);
  let report;
  try {
    report = await runBudgets({
      launch: () => launchChromium(chromium),
      storybook,
      base: server.url,
      budgets: budgetsFile,
      stories,
      probes,
      workers: Number(value('workers', 4)),
      out,
      ref,
      log: (line) => console.log(line),
    });
  } finally {
    await server.close();
  }
  for (const r of report.results.filter((r) => r.status !== 'pass')) {
    const limit =
      r.limit ?? (r.status === 'fail' && r.fail != null ? r.fail : r.warn);
    console.log(
      `  ${r.status.padEnd(4)} ${r.target} ${r.metric}: ${
        r.error ??
        (r.min != null
          ? `${r.value} under ${r.min}${r.detail ? ` (${r.detail})` : ''}`
          : `${r.value} over ${limit}`)
      }${r.attempts?.length > 1 ? ` (attempts ${r.attempts.join(', ')})` : ''}`
    );
  }
  for (const r of report.results.filter((r) => r.stale)) {
    console.log(
      `  stale allowance ${r.target} ${r.metric}: ${r.value}, within the budget`
    );
  }
  for (const a of report.unusedAllowances) {
    if (!components?.length) {
      console.log(`  unused allowance ${a.target} ${a.metric}`);
    }
  }
  const { pass, warn, fail } = report.tally;
  console.log(
    `budgets: ${pass} pass, ${warn} warn, ${fail} fail in ${Math.round(
      report.ms / 1000
    )}s; ${path.relative(process.cwd(), path.join(out, 'budgets.json'))}`
  );
  return fail ? 1 : 0;
}
