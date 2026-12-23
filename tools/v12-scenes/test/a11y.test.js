/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  A11Y,
  CHECKS,
  forUnit,
  storyOf,
  undecidedSummary,
} from '../src/a11y.js';

const labs = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../..'
);
const C = path.join(labs, 'packages/react/src/v12/components');

/**
 * The story exports of a component's story files.
 *
 * @param {string} component The component's folder.
 * @returns {string[]} The export names.
 */
function storyExports(component) {
  const dir = path.join(C, component, '__stories__');
  return fs
    .readdirSync(dir)
    .filter((f) => /\.stories\.[jt]sx?$/.test(f))
    .flatMap((f) =>
      [
        ...fs
          .readFileSync(path.join(dir, f), 'utf8')
          .matchAll(/^export const (\w+)/gm),
      ].map((m) => m[1])
    );
}

/**
 * A story's id after `--`, from its export name, as Storybook writes it.
 *
 * @param {string} name The export name (`PlatformMac`).
 * @returns {string} The id (`platform-mac`).
 */
const kebab = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();

describe('the accessibility checks', () => {
  it('have unique ids, each <component>/<what>', () => {
    const ids = A11Y.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id).toMatch(/^[a-z0-9-]+\/[a-z0-9-]+$/);
    }
  });

  it('name only kinds of check that exist', () => {
    for (const e of A11Y) {
      expect(e.checks.length, e.id).toBeGreaterThan(0);
      for (const [kind] of e.checks) {
        expect(CHECKS, `${e.id}: ${kind}`).toHaveProperty(kind);
      }
    }
  });

  it('run on stories the component has', () => {
    for (const e of A11Y) {
      expect(fs.existsSync(path.join(C, e.component)), e.id).toBe(true);
      expect(storyExports(e.component).map(kebab), e.id).toContain(e.story);
    }
  });

  it('run only in the v12 themes', () => {
    for (const e of A11Y) {
      for (const theme of e.themes ?? []) {
        expect(['v12-light', 'v12-dark'], e.id).toContain(theme);
      }
    }
  });
});

describe('forUnit and storyOf', () => {
  const entries = [
    { id: 'a/one', component: 'A', story: 'one', checks: [] },
    { id: 'b/two', component: 'B', story: 'two', checks: [] },
  ];

  it('picks a unit’s checks', () => {
    expect(forUnit('components/A', entries).map((e) => e.id)).toEqual([
      'a/one',
    ]);
    expect(forUnit('scenes', entries)).toEqual([]);
  });

  it('finds the story by the end of its id, or null', () => {
    const stories = [{ id: 'v12-a--one' }, { id: 'v12-a--one-more' }];
    expect(storyOf(stories, { story: 'one' })).toBe('v12-a--one');
    expect(storyOf(stories, { story: 'two' })).toBeNull();
  });
});

describe('undecidedSummary', () => {
  it('counts the undecided text by why, with a few of them', () => {
    expect(
      undecidedSummary([
        { target: '#a', why: 'pseudoContent' },
        { target: '#b', why: 'pseudoContent' },
        { target: '#c', why: 'nonBmp' },
        { target: '#d', why: 'pseudoContent' },
      ])
    ).toBe(
      '4 node(s) undecided (pseudoContent 3, nonBmp 1), such as #a; #b; #c'
    );
  });
});
