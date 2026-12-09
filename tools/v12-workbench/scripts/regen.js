/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

// yarn v12:regen [--check]
//
// Regenerates the three files the lane generates from its sources, in the
// order that keeps them consistent (the design sync reads the Explorations
// map, so the map comes first):
//
//   tools/v12-workbench/src/explorations.json   the Explorations panel's map
//   tools/v12-review/src/content.json           the review app's pages
//   docs/v12/motion-contract.md                 the motion contract (who uses what of the seam)
//   docs/v12/catalog.json                       the component catalog
//   figma-sync/{components,docs}.code.json      the design sync's components and docs pages
//
// With `--check` it writes nothing, runs every check (not stopping at the
// first), lists each file that is out of date and exits 1 if any is. It also
// checks the design sync's other three snapshots (tokens, motion and docs),
// which a change to a component's source does not touch, so that the check is
// at least what `yarn v12:figma snapshot --check` is. Without `--check` it
// writes the three files above and stops at the first failure.

import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const SELF = fileURLToPath(import.meta.url);

/** The repository's root. */
export const ROOT = resolve(dirname(SELF), '../../..');

/**
 * The generators, in the order they run. Each is a `yarn` command the
 * lane already has; `--check` is appended for a check. A step marked
 * `checkOnly` runs only for a check: its files are not regenerated from a
 * component's source, and `yarn v12:figma snapshot` writes them.
 */
export const STEPS = [
  {
    file: 'tools/v12-workbench/src/explorations.json',
    args: ['workspace', '@carbon-labs/v12-workbench', 'explorations'],
  },
  {
    file: 'tools/v12-review/src/content.json',
    args: ['workspace', '@carbon-labs/v12-review', 'content'],
  },
  {
    file: 'docs/v12/motion-contract.md',
    args: ['v12:contract'],
  },
  {
    file: 'docs/v12/catalog.json',
    args: ['v12:catalog'],
  },
  {
    file: 'figma-sync/{components,docs}.code.json',
    args: ['v12:figma', 'snapshot', 'components', 'docs'],
  },
  {
    file: 'figma-sync/{tokens,motion}.code.json',
    args: ['v12:figma', 'snapshot', 'tokens', 'motion'],
    checkOnly: true,
  },
];

/**
 * Runs the generators.
 *
 * @param {object} [options] Options.
 * @param {boolean} [options.check] Whether to only check.
 * @param {(args: string[]) => number} [options.exec] Runs `yarn` with the
 *   arguments and returns its exit code.
 * @param {(line: string) => void} [options.log] Where the summary goes.
 * @returns {{ code: number, failed: string[] }} The exit code, and the files
 *   whose step failed.
 */
export function regen({
  check = false,
  exec = yarn,
  log = console.error,
} = {}) {
  const failed = [];
  for (const step of STEPS) {
    if (step.checkOnly && !check) {
      continue;
    }
    const code = exec(check ? [...step.args, '--check'] : step.args);
    if (code !== 0) {
      failed.push(step.file);
      if (!check) {
        break;
      }
    }
  }
  if (failed.length) {
    for (const file of failed) {
      log(
        check
          ? `v12:regen: ${file} is out of date`
          : `v12:regen: the step for ${file} failed`
      );
    }
    if (check) {
      log('v12:regen: run `yarn v12:regen` and commit the result.');
    }
  } else if (check) {
    log('v12:regen: all generated files current');
  }
  return { code: failed.length ? 1 : 0, failed };
}

/**
 * Runs `yarn` in the repository's root, with its output shown.
 *
 * @param {string[]} args The arguments.
 * @returns {number} The exit code.
 */
function yarn(args) {
  const run = spawnSync('yarn', args, { cwd: ROOT, stdio: 'inherit' });
  return run.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === SELF) {
  const rest = process.argv.slice(2);
  const unknown = rest.filter((a) => a !== '--check');
  if (unknown.length) {
    console.error(`usage: yarn v12:regen [--check] (not ${unknown.join(' ')})`);
    process.exit(2);
  }
  process.exit(regen({ check: rest.includes('--check') }).code);
}
