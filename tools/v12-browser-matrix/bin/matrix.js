#!/usr/bin/env node
/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// The browser matrix, against a v12 Storybook that is already running.
//
//   yarn v12:matrix [--project <name>[,<name>]]... [--list] [--verbose]
//                   [--write-known] [--workers <n>] [-- <playwright args>]
//
// BASE_URL    the Storybook (default http://localhost:6018). It must answer:
//             this tool never starts one, and fails at once, with a message,
//             when nothing does.
// --project   run only these projects (repeat the flag or separate with commas).
//             Without it, every project whose browser is installed runs.
// --list      print the projects and stop.
// --verbose   print every finding, known ones too (default: new ones only).
// --write-known  rewrite known.json from this run's findings, keeping the
//             reasons already written; a new entry gets "TODO" and the run
//             keeps failing until the reason is written.
// --workers   runs at once (default 3).
// MATRIX_TIMEOUT_MS  stops a run that has not finished (default 20 minutes).
//
// Results go to results/ (git-ignored): report.json is the whole run.
// Exit 0 when the findings are exactly the baseline in known.json; 1 when one
// is new, a baseline entry no longer reproduces, or a test could not run;
// 2 when the run could not start (no Storybook, no browser, bad arguments).

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchOptionsFor } from '../src/browsers.js';
import { formatLine, readFindings } from '../src/findings.js';
import { PROJECTS } from '../src/projects.js';
import { compare, keyOf, toEntries } from '../src/ratchet.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const require = createRequire(import.meta.url);

/** Parses the command line. */
function parseArgs(argv) {
  const opts = {
    projects: [],
    list: false,
    verbose: false,
    writeKnown: false,
    rest: [],
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--') {
      opts.rest = argv.slice(i + 1);
      break;
    } else if (arg === '--project' || arg === '-p') {
      opts.projects.push(...String(argv[(i += 1)] ?? '').split(','));
    } else if (arg.startsWith('--project=')) {
      opts.projects.push(...arg.slice('--project='.length).split(','));
    } else if (arg === '--list') opts.list = true;
    else if (arg === '--verbose') opts.verbose = true;
    else if (arg === '--write-known') opts.writeKnown = true;
    else if (arg === '--workers') {
      const raw = argv[(i += 1)];
      if (!/^[1-9]\d*$/.test(String(raw ?? ''))) {
        fail(`--workers must be a positive integer (got "${raw ?? ''}")`);
      }
      opts.workers = Number(raw);
    } else fail(`unknown argument ${arg}`);
  }
  if (opts.writeKnown && opts.rest.length) {
    fail(
      '--write-known cannot be combined with -- <playwright args> (a partial run would drop unreproduced entries)'
    );
  }
  opts.projects = opts.projects.filter(Boolean);
  return opts;
}

function fail(message, code = 2) {
  console.error(`v12:matrix: ${message}`);
  process.exit(code);
}

/** Whether real Chrome is where Playwright looks for it. */
function chromeInstalled() {
  if (process.platform === 'darwin') {
    return fs.existsSync('/Applications/Google Chrome.app');
  }
  return true; // elsewhere Playwright says so itself
}

/** Whether a project's browser is on this machine, and what to say when it is not. */
function browserFor(name) {
  const spec = PROJECTS[name];
  if (spec.channel === 'chrome') {
    return chromeInstalled()
      ? { ok: true }
      : { ok: false, why: 'Google Chrome is not installed' };
  }
  return launchOptionsFor(spec.engine)
    ? { ok: true }
    : {
        ok: false,
        why: `no Playwright ${spec.engine} build found in the browser cache`,
      };
}

/** Fails fast when no Storybook answers at `base`. */
async function checkStorybook(base) {
  try {
    const res = await fetch(`${base}/index.json`, {
      signal: AbortSignal.timeout(8000),
    });
    const index = await res.json();
    if (
      !index.entries ||
      !Object.keys(index.entries).some((id) => id.startsWith('v12-'))
    ) {
      fail(
        `${base} answers, but its index.json has no v12 stories. Point BASE_URL at the v12 Storybook.`
      );
    }
  } catch (error) {
    if (error?.name === 'ExitError') throw error;
    fail(
      `cannot reach a Storybook at ${base} (${error?.cause?.code ?? error?.message}). ` +
        'Start the v12 Storybook yourself, or set BASE_URL; this tool never starts one.'
    );
  }
}

const opts = parseArgs(process.argv.slice(2));
const names = Object.keys(PROJECTS);

if (opts.list) {
  for (const name of names) {
    const b = browserFor(name);
    console.log(
      `${name}${b.ok ? '' : ` (skipped here: ${b.why})`}\n  ${PROJECTS[name].summary}`
    );
  }
  process.exit(0);
}

for (const name of opts.projects) {
  if (!PROJECTS[name])
    fail(`no project "${name}"; projects: ${names.join(', ')}`);
}
const requested = opts.projects.length ? opts.projects : names;
const run = [];
for (const name of requested) {
  const b = browserFor(name);
  if (b.ok) run.push(name);
  else if (PROJECTS[name].optional)
    console.log(
      `${name}: skipped, ${b.why} (this tool does not install browsers)`
    );
  else fail(`${name}: ${b.why}. This tool does not install browsers.`);
}
if (!run.length) {
  console.log('v12:matrix: nothing to run');
  process.exit(0);
}

const base = (process.env.BASE_URL ?? 'http://localhost:6018').replace(
  /\/$/,
  ''
);
await checkStorybook(base);

const out = process.env.MATRIX_OUT ?? path.join(root, 'results');
fs.rmSync(path.join(out, 'findings'), { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const playwrightCli = path.join(
  path.dirname(require.resolve('@playwright/test/package.json')),
  'cli.js'
);
const started = Date.now();
console.log(`v12:matrix: ${run.join(', ')} against ${base}`);
const result = spawnSync(
  process.execPath,
  [
    playwrightCli,
    'test',
    '--config',
    path.join(root, 'playwright.config.js'),
    ...run.flatMap((n) => ['--project', n]),
    ...opts.rest,
  ],
  {
    stdio: 'inherit',
    cwd: root,
    // A run that stalls (a browser that will not close, a story that never
    // settles) is stopped rather than left hanging.
    timeout: Number(process.env.MATRIX_TIMEOUT_MS ?? 20 * 60 * 1000),
    killSignal: 'SIGTERM',
    env: {
      ...process.env,
      MATRIX_BASE_URL: base,
      MATRIX_OUT: out,
      ...(opts.workers ? { MATRIX_WORKERS: String(opts.workers) } : {}),
    },
  }
);
const seconds = ((Date.now() - started) / 1000).toFixed(1);
if (result.error?.code === 'ETIMEDOUT') {
  console.error(
    `v12:matrix: stopped after ${seconds}s (MATRIX_TIMEOUT_MS); the run did not finish`
  );
}

const knownFile = path.join(root, 'known.json');
const known = fs.existsSync(knownFile)
  ? JSON.parse(fs.readFileSync(knownFile, 'utf8')).entries
  : [];
const { findings, notes } = readFindings(out);

let writtenEntries = null;
if (opts.writeKnown) {
  const reasons = new Map(known.map((e) => [keyOf(e), e.reason]));
  const kept = known.filter((e) => !run.includes(e.project));
  const fresh = toEntries(findings).map((e) => ({
    ...e,
    reason: reasons.get(keyOf(e)) ?? 'TODO',
  }));
  writtenEntries = [...kept, ...fresh].sort((a, b) =>
    keyOf(a).localeCompare(keyOf(b))
  );
  const comment =
    'The baseline of failures that reproduce today. See README.md: a new failure fails the run, and so does an entry that no longer reproduces. Every entry has a reason. One entry per line.';
  fs.writeFileSync(
    knownFile,
    `{\n  "$comment": ${JSON.stringify(comment)},\n  "entries": [\n${writtenEntries
      .map((e) => `    ${JSON.stringify(e)}`)
      .join(',\n')}\n  ]\n}\n`
  );
  console.log(
    `v12:matrix: wrote ${fresh.length} entries for ${run.join(', ')} to known.json`
  );
}

const wholeRun = opts.rest.length === 0;
const verdict = compare(
  findings,
  opts.writeKnown ? writtenEntries : known,
  run
);
if (!wholeRun) verdict.stale = [];

const byProject = Object.fromEntries(
  run.map((name) => [
    name,
    {
      findings: findings.filter((f) => f.project === name).length,
      new: verdict.added.filter((f) => f.project === name).length,
    },
  ])
);

const report = {
  baseUrl: base,
  projects: run,
  seconds: Number(seconds),
  playwrightExit: result.status,
  counts: byProject,
  known: verdict.matched,
  new: verdict.added,
  stale: verdict.stale,
  problems: verdict.problems,
  findings,
  notes,
};
fs.writeFileSync(
  path.join(out, 'report.json'),
  JSON.stringify(report, null, 2)
);

const shown = opts.verbose ? findings : verdict.added;
for (const f of shown) {
  console.log(
    `${opts.verbose && !verdict.added.includes(f) ? 'known ' : 'NEW   '}${formatLine(f)}`
  );
}
for (const pair of verdict.stale)
  console.log(
    `STALE ${pair} (no longer reproduces: fix it and remove it from known.json)`
  );
for (const p of verdict.problems) console.log(`BAD   known.json ${p}`);
for (const n of notes) console.log(`note  ${n}`);

console.log('');
for (const name of run) {
  const c = byProject[name];
  console.log(
    `${name}: ${c.findings} findings, ${c.findings - c.new} known, ${c.new} new`
  );
}
console.log(
  `stale baseline pairs: ${verdict.stale.length}; run time ${seconds}s; report ${path.relative(process.cwd(), path.join(out, 'report.json'))}`
);

const ok =
  result.status === 0 &&
  !verdict.added.length &&
  !verdict.stale.length &&
  !verdict.problems.length;
console.log(ok ? 'v12:matrix: pass' : 'v12:matrix: FAIL');
process.exit(ok ? 0 : 1);
