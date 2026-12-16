/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ROOT, STEPS, regen } from '../../scripts/regen.js';

const FILES = [
  'tools/v12-workbench/src/explorations.json',
  'tools/v12-review/src/content.json',
  'docs/v12/motion-contract.md',
  'docs/v12/catalog.json',
  'figma-sync/{components,docs}.code.json',
];

/** The files only a check covers: a component's source does not change them. */
const CHECK_ONLY = 'figma-sync/{tokens,motion}.code.json';

/** A `yarn` that records its calls and fails the ones the test names. */
function fake(failing: string[] = []) {
  const calls: string[][] = [];
  const exec = (args: string[]) => {
    calls.push(args);
    const name = args.filter((arg) => arg !== '--check').pop() as string;
    return failing.includes(name) ? 1 : 0;
  };
  const lines: string[] = [];
  return { calls, exec, lines, log: (line: string) => lines.push(line) };
}

describe('v12:regen', () => {
  it('regenerates the explorations map, the review content, the motion contract, the catalog and the figma components, in that order', () => {
    const { calls, exec, log } = fake();
    expect(regen({ exec, log })).toEqual({ code: 0, failed: [] });
    expect(calls).toEqual([
      ['workspace', '@carbon-labs/v12-workbench', 'explorations'],
      ['workspace', '@carbon-labs/v12-review', 'content'],
      ['v12:contract'],
      ['v12:catalog'],
      ['v12:figma', 'snapshot', 'components', 'docs'],
    ]);
    expect(
      STEPS.filter((step) => !step.checkOnly).map((step) => step.file)
    ).toEqual(FILES);
    expect(STEPS.map((step) => step.file)).toEqual([...FILES, CHECK_ONLY]);
  });

  it('stops at the first failure when it writes', () => {
    const { calls, exec, lines, log } = fake(['explorations']);
    expect(regen({ exec, log })).toEqual({
      code: 1,
      failed: [FILES[0]],
    });
    expect(calls).toHaveLength(1);
    expect(lines[0]).toContain(FILES[0]);
  });

  it('checks every file with --check and passes when none is stale', () => {
    const { calls, exec, lines, log } = fake();
    expect(regen({ check: true, exec, log })).toEqual({ code: 0, failed: [] });
    expect(calls).toHaveLength(6);
    for (const call of calls) {
      expect(call[call.length - 1]).toBe('--check');
    }
    expect(lines).toEqual(['v12:regen: all generated files current']);
  });

  it('checks all four design sync snapshots, so it covers what `v12:figma snapshot --check` does', () => {
    const { calls, exec, log } = fake();
    regen({ check: true, exec, log });
    const kinds = calls
      .filter((call) => call[0] === 'v12:figma')
      .flatMap((call) => call.slice(2))
      .filter((arg) => arg !== '--check')
      .sort();
    expect(kinds).toEqual(['components', 'docs', 'motion', 'tokens']);
  });

  it('fails a check on any one stale file, and still checks the rest', () => {
    for (const [i, last] of [
      [0, 'explorations'],
      [1, 'content'],
      [2, 'v12:contract'],
      [3, 'v12:catalog'],
      [4, 'docs'],
      [5, 'motion'],
    ] as const) {
      const { calls, exec, lines, log } = fake([last]);
      const file = i === 5 ? CHECK_ONLY : FILES[i];
      expect(regen({ check: true, exec, log })).toEqual({
        code: 1,
        failed: [file],
      });
      expect(calls).toHaveLength(6);
      expect(lines[0]).toBe(`v12:regen: ${file} is out of date`);
    }
  });

  it('lists every stale file', () => {
    const { exec, log, lines } = fake(['explorations', 'docs']);
    expect(regen({ check: true, exec, log }).failed).toEqual([
      FILES[0],
      FILES[4],
    ]);
    expect(lines.filter((l) => l.includes('is out of date'))).toHaveLength(2);
  });

  it('is wired: the root script runs it, and each step is a script the lane has', () => {
    const root = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
    expect(root.scripts['v12:regen']).toBe(
      'node tools/v12-workbench/scripts/regen.js'
    );
    const workbench = JSON.parse(
      readFileSync(join(ROOT, 'tools/v12-workbench/package.json'), 'utf8')
    );
    const review = JSON.parse(
      readFileSync(join(ROOT, 'tools/v12-review/package.json'), 'utf8')
    );
    expect(workbench.scripts.explorations).toBeTruthy();
    expect(review.scripts.content).toBeTruthy();
    expect(root.scripts['v12:figma']).toBeTruthy();
    expect(root.scripts['v12:contract']).toBeTruthy();
    expect(root.scripts['v12:catalog']).toBeTruthy();
    // A label like `figma-sync/{components,docs}.code.json` names two files.
    const expand = (label: string): string[] => {
      const open = label.indexOf('{');
      const close = label.indexOf('}');
      if (open < 0 || close < open) {
        return [label];
      }
      return label
        .slice(open + 1, close)
        .split(',')
        .map((part) => label.slice(0, open) + part + label.slice(close + 1));
    };
    for (const file of FILES.flatMap(expand)) {
      expect(existsSync(join(ROOT, file))).toBe(true);
    }
  });
});
