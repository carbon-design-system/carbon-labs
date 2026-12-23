/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  baselineOf,
  checksOf,
  extraTypes,
  growthOf,
  isPageLevel,
  judge,
  tally,
  unusedAllowances,
} from '../src/budgets/compare.js';
import { animationRatio } from '../src/budgets/measure.js';
import {
  mapProblem,
  mappingCount,
  ownerOf,
  parseFrame,
  splitByOwner,
} from '../src/budgets/owners.js';
import { PROBES } from '../src/budgets/probes.js';
import { firstOfEachTitle, pickProbes, storiesOf } from '../src/budgets/run.js';

const here = path.dirname(fileURLToPath(import.meta.url));

const BUDGETS = {
  pageLevel: ['V12/AppShell'],
  counts: {
    'rest.resizeObservers': { component: 4, page: 16 },
    'rest.mutationObservers': { component: 4, page: 20 },
    'rest.framesPerSecond': 0,
    'rest.layoutsPerSecond': 0,
    'hover.readsPerMove': 6,
    'hover.renders': 0,
    'typing.forcedLayoutsPerKey': 1,
    'overlay.closedWindowListeners': 0,
    'overlay.openForcedLayouts': 16,
    'overlay.openReads': 300,
    'overlay.openCommits': 6,
    'overlay.growth': 0,
  },
  minimums: { 'overlay.opened': 1 },
  times: {
    'overlay.firstOpenMs': { warn: 60 },
    'overlay.openScriptMs4x': { warn: 100, fail: 150 },
  },
  allowances: [],
};

const BASELINE = {
  resizeObservers: 1,
  mutationObservers: 3,
  windowListeners: 19,
  documentListeners: 5,
};

const story = (o = {}) => ({
  id: 'v12-tag--default',
  title: 'V12/Tag',
  observed: true,
  resizeObservers: 1,
  mutationObservers: 3,
  windowListeners: 19,
  documentListeners: 5,
  framesPerSecond: 0,
  layoutsPerSecond: 0,
  ...o,
});

const live = (o = {}) => ({ ...BASELINE, ...o });
const open = (o = {}) => ({
  live: live(),
  forced: { component: 4, preview: 1, runner: 0 },
  reads: { component: 120, preview: 40, runner: 0 },
  commits: 3,
  opened: true,
  ...o,
});
const overlay = (o = {}) => ({
  id: 'overlay/modal',
  kind: 'overlay',
  closed: live(),
  closedWindowTypes: { resize: 2 },
  open1: open(),
  close1: { live: live({ mutationObservers: 4 }) },
  open2: open(),
  close2: { live: live({ mutationObservers: 4 }) },
  times: {
    'overlay.firstOpenMs': [30],
    'overlay.openScriptMs4x': [60],
  },
  ...o,
});

const run = (measured, budgets = BUDGETS) =>
  judge(checksOf({ baseline: BASELINE, ...measured }, budgets), budgets);
const find = (results, metric) => results.find((r) => r.metric === metric);

describe('budget comparison', () => {
  it('passes counts and times within their budgets', () => {
    const results = run({ stories: [story()], probes: [overlay()] });
    expect(results.every((r) => r.status === 'pass')).toBe(true);
    expect(tally(results)).toEqual({ pass: results.length, warn: 0, fail: 0 });
  });

  it('nets observers at rest against the baseline', () => {
    const r = find(
      run({ stories: [story({ resizeObservers: 5 })] }),
      'rest.resizeObservers'
    );
    expect(r).toMatchObject({ value: 4, limit: 4, status: 'pass' });
  });

  it('fails a count over its limit', () => {
    const results = run({ stories: [story({ resizeObservers: 6 })] });
    expect(find(results, 'rest.resizeObservers')).toMatchObject({
      value: 5,
      limit: 4,
      status: 'fail',
    });
    expect(tally(results).fail).toBe(1);
  });

  it('gives page-level stories their own limit', () => {
    const r = find(
      run({
        stories: [
          story({
            id: 'v12-appshell--try-it',
            title: 'V12/AppShell',
            resizeObservers: 15,
          }),
        ],
      }),
      'rest.resizeObservers'
    );
    expect(r).toMatchObject({ level: 'page', limit: 16, status: 'pass' });
    expect(isPageLevel('V12/AppShellish', ['V12/AppShell'])).toBe(false);
  });

  it('checks observers only on the stories marked observed', () => {
    const results = run({
      stories: [story({ observed: false, resizeObservers: 9 })],
    });
    expect(find(results, 'rest.resizeObservers')).toBeUndefined();
    expect(find(results, 'rest.framesPerSecond')).toBeDefined();
  });

  it('warns on a time over its warning, without failing', () => {
    const results = run({
      probes: [overlay({ times: { 'overlay.firstOpenMs': [80, 72] } })],
    });
    expect(find(results, 'overlay.firstOpenMs')).toMatchObject({
      value: 72,
      warn: 60,
      status: 'warn',
    });
    expect(tally(results).fail).toBe(0);
  });

  it('takes the retry when it is within the warning', () => {
    const r = find(
      run({
        probes: [overlay({ times: { 'overlay.firstOpenMs': [80, 40] } })],
      }),
      'overlay.firstOpenMs'
    );
    expect(r).toMatchObject({ value: 40, status: 'pass', attempts: [80, 40] });
  });

  it('fails a time over its fail limit on both attempts', () => {
    const r = find(
      run({
        probes: [overlay({ times: { 'overlay.openScriptMs4x': [170, 160] } })],
      }),
      'overlay.openScriptMs4x'
    );
    expect(r).toMatchObject({ value: 160, status: 'fail' });
  });

  it('applies an allowance as the target limit for that count only', () => {
    const budgets = {
      ...BUDGETS,
      allowances: [
        {
          target: 'v12-jobstray--default',
          metric: 'rest.framesPerSecond',
          max: 61,
          reason: 'its progress loop runs while a job runs',
        },
      ],
    };
    const tray = story({ id: 'v12-jobstray--default', framesPerSecond: 60 });
    const results = run(
      { stories: [tray, story({ framesPerSecond: 60 })] },
      budgets
    );
    const [allowed, other] = results.filter(
      (r) => r.metric === 'rest.framesPerSecond'
    );
    expect(allowed).toMatchObject({
      limit: 61,
      status: 'pass',
      allowance: 'its progress loop runs while a job runs',
    });
    expect(other).toMatchObject({ limit: 0, status: 'fail' });
    const worse = run(
      {
        stories: [story({ id: 'v12-jobstray--default', framesPerSecond: 90 })],
      },
      budgets
    );
    expect(find(worse, 'rest.framesPerSecond').status).toBe('fail');
  });

  it('marks an allowance stale once the count is within the budget', () => {
    const budgets = {
      ...BUDGETS,
      allowances: [
        {
          target: 'v12-tag--default',
          metric: 'rest.layoutsPerSecond',
          max: 30,
          reason: 'x',
        },
        {
          target: 'v12-gone--default',
          metric: 'rest.layoutsPerSecond',
          max: 3,
          reason: 'y',
        },
      ],
    };
    const checks = checksOf(
      { baseline: BASELINE, stories: [story()] },
      budgets
    );
    const r = find(judge(checks, budgets), 'rest.layoutsPerSecond');
    expect(r).toMatchObject({ status: 'pass', stale: true });
    expect(unusedAllowances(checks, budgets.allowances)).toEqual([
      budgets.allowances[1],
    ]);
  });

  it('does not call an intermittent allowance stale', () => {
    const budgets = {
      ...BUDGETS,
      allowances: [
        {
          target: 'v12-tag--default',
          metric: 'rest.layoutsPerSecond',
          max: 30,
          intermittent: true,
          reason: 'x',
        },
      ],
    };
    const r = find(
      run({ stories: [story()] }, budgets),
      'rest.layoutsPerSecond'
    );
    expect(r.status).toBe('pass');
    expect(r.stale).toBeUndefined();
    const over = find(
      run({ stories: [story({ layoutsPerSecond: 40 })] }, budgets),
      'rest.layoutsPerSecond'
    );
    expect(over.status).toBe('fail');
  });

  it('requires the counts after the second close to equal the first', () => {
    expect(growthOf(live(), live())).toBe(0);
    expect(
      growthOf(live(), live({ resizeObservers: 3, documentListeners: 3 }))
    ).toBe(2);
    const flat = find(run({ probes: [overlay()] }), 'overlay.growth');
    expect(flat).toMatchObject({ value: 0, status: 'pass' });
    const growing = find(
      run({
        probes: [
          overlay({
            close2: {
              live: live({ mutationObservers: 5, documentListeners: 6 }),
            },
          }),
        ],
      }),
      'overlay.growth'
    );
    expect(growing).toMatchObject({ value: 2, status: 'fail' });
  });

  it('judges an overlay open by its heavier open', () => {
    const results = run({
      probes: [
        overlay({
          open2: open({ forced: { component: 18, preview: 0, runner: 0 } }),
        }),
      ],
    });
    expect(find(results, 'overlay.openForcedLayouts')).toMatchObject({
      value: 18,
      status: 'fail',
    });
    expect(find(results, 'overlay.closedWindowListeners').value).toBe(0);
  });

  it('fails an overlay whose open showed nothing', () => {
    const shown = find(run({ probes: [overlay()] }), 'overlay.opened');
    expect(shown).toMatchObject({ value: 1, min: 1, status: 'pass' });
    const first = find(
      run({
        probes: [
          overlay({ opened: '[role=dialog]', open1: open({ opened: false }) }),
        ],
      }),
      'overlay.opened'
    );
    expect(first).toMatchObject({ value: 0, status: 'fail' });
    expect(first.detail).toBe('no [role=dialog] showed after the first open');
    const second = find(
      run({ probes: [overlay({ open2: open({ opened: false }) })] }),
      'overlay.opened'
    );
    expect(second).toMatchObject({ value: 0, status: 'fail' });
    expect(second.detail).toContain('the second');
  });

  it('fails a floor with no value or under it, and not a file without one', () => {
    const budgets = { ...BUDGETS, minimums: { 'overlay.opened': 1 } };
    const results = run({ probes: [overlay()] }, budgets);
    expect(results.every((r) => r.status === 'pass')).toBe(true);
    const unset = { ...BUDGETS, minimums: undefined };
    expect(
      find(run({ probes: [overlay()] }, unset), 'overlay.opened')
    ).toMatchObject({ status: 'fail', error: 'no budget for overlay.opened' });
  });

  it('counts window listeners held while closed over the baseline', () => {
    const r = find(
      run(
        {
          probes: [
            overlay({
              closed: live({ windowListeners: 21 }),
              closedWindowTypes: { resize: 2, keydown: 2 },
            }),
          ],
        },
        BUDGETS
      ),
      'overlay.closedWindowListeners'
    );
    expect(r).toMatchObject({ value: 2, status: 'fail' });
    expect(extraTypes({ resize: 2, keydown: 2 }, { resize: 2 })).toBe(
      'keydown +2'
    );
  });

  it('measures hover and typing per move and per key', () => {
    const results = run({
      probes: [
        {
          id: 'hover/tabs',
          kind: 'hover',
          textOnly: true,
          moves: 60,
          reads: { component: 300, preview: 900, runner: 0 },
          renders: 0,
        },
        {
          id: 'typing/slider',
          kind: 'typing',
          keys: 10,
          forced: { component: 14, preview: 0, runner: 0 },
        },
      ],
    });
    expect(find(results, 'hover.readsPerMove')).toMatchObject({
      value: 5,
      status: 'pass',
    });
    expect(find(results, 'hover.renders').status).toBe('pass');
    expect(find(results, 'typing.forcedLayoutsPerKey')).toMatchObject({
      value: 1.4,
      status: 'fail',
    });
  });

  it('fails what could not be measured, and a metric with no budget', () => {
    const results = run({
      stories: [
        {
          id: 'v12-x--y',
          title: 'V12/X',
          error: 'Storybook shows errordisplay',
        },
      ],
    });
    expect(results).toEqual([
      expect.objectContaining({ metric: 'measured', status: 'fail' }),
    ]);
    const [r] = judge(
      [{ target: 't', metric: 'rest.nothing', value: 1 }],
      BUDGETS
    );
    expect(r.status).toBe('fail');
  });

  it('takes the lowest of each baseline count', () => {
    expect(
      baselineOf([
        live({ mutationObservers: 4, windowTypes: { resize: 1, keydown: 1 } }),
        live({ windowListeners: 18, windowTypes: { resize: 2 } }),
      ])
    ).toEqual(
      live({ windowListeners: 18, windowTypes: { resize: 1, keydown: 0 } })
    );
  });
});

describe('call-site owners', () => {
  const base = 'http://127.0.0.1:5000';
  const sources = {
    [`${base}/1.iframe.bundle.js:1:10`]:
      'webpack://x/./src/v12/components/Tabs/Tabs.tsx',
    [`${base}/1.iframe.bundle.js:1:90`]:
      'webpack://x/../node_modules/axe-core/axe.js',
  };
  const sourceOf = (f) => sources[f] ?? parseFrame(f)?.file ?? null;

  it('reads a frame', () => {
    expect(parseFrame(`${base}/sb-preview/runtime.js:38857:13`)).toEqual({
      file: '/sb-preview/runtime.js',
      line: 38857,
      column: 13,
    });
    expect(parseFrame('nonsense')).toBeNull();
  });

  it('gives the preview a site with a preview frame near its top', () => {
    expect(ownerOf(`${base}/sb-preview/runtime.js:1:1`, sourceOf)).toBe(
      'preview'
    );
    expect(
      ownerOf(
        [
          `${base}/1.iframe.bundle.js:1:10`,
          `${base}/1.iframe.bundle.js:1:90`,
        ].join('\n'),
        sourceOf
      )
    ).toBe('preview');
  });

  it('gives the component the rest, and the runner an empty site', () => {
    expect(ownerOf(`${base}/1.iframe.bundle.js:1:10`, sourceOf)).toBe(
      'component'
    );
    expect(ownerOf(`${base}/main.iframe.bundle.js:1:500`, sourceOf)).toBe(
      'component'
    );
    expect(ownerOf('', sourceOf)).toBe('runner');
  });

  it('splits counts by owner', () => {
    expect(
      splitByOwner({ a: 3, b: 2, '': 1 }, (k) =>
        k === 'a' ? 'preview' : k ? 'component' : 'runner'
      )
    ).toEqual({ component: 2, preview: 3, runner: 1 });
  });

  it('counts a source map’s mappings', () => {
    expect(mappingCount('AAAA')).toBe(1);
    expect(mappingCount('AAAA,CAAC;;EAAE')).toBe(3);
  });
});

describe('source map guard', () => {
  const mapped = (file, sources = [`webpack://x/${file}.ts`]) => ({
    file,
    map: { mappings: sources.map(() => 'AAAA').join(','), sources },
  });
  const empty = (file, sources) => ({
    file,
    map: { mappings: 'AAAA', sources },
  });
  const chunks = [
    mapped('1.iframe.bundle.js'),
    mapped('2.iframe.bundle.js', [
      'webpack://x/../node_modules/axe-core/axe.js',
    ]),
    empty('main.iframe.bundle.js', ['a', 'b', 'c']),
  ];

  it('passes a build whose maps can tell the preview apart', () => {
    expect(mapProblem({ runtime: true, chunks })).toBeNull();
  });

  it('stops a build without the preview runtime', () => {
    expect(mapProblem({ runtime: false, chunks })).toMatch(
      /sb-preview\/runtime\.js/
    );
  });

  it('stops a build with too few usable maps', () => {
    const bare = chunks.map((c) => ({ ...c, map: null }));
    expect(mapProblem({ runtime: true, chunks: bare })).toMatch(
      /0 of 3 bundle chunks/
    );
    expect(mapProblem({ runtime: true, chunks: [] })).toMatch(/0 of 0/);
  });

  it('stops a build whose a11y chunks are not mapped', () => {
    const blind = [
      ...chunks,
      mapped('3.iframe.bundle.js'),
      empty('4.iframe.bundle.js', [
        'webpack://x/../node_modules/axe-core/axe.js',
        'webpack://x/other.js',
      ]),
    ];
    expect(mapProblem({ runtime: true, chunks: blind })).toMatch(
      /a11y engine's chunk .*4\.iframe\.bundle\.js/
    );
  });

  it('stops a build whose a11y chunk has no map file at all', () => {
    const missing = [
      mapped('1.iframe.bundle.js'),
      { file: '2.iframe.bundle.js', map: null },
      mapped('3.iframe.bundle.js'),
    ];
    expect(mapProblem({ runtime: true, chunks: missing })).toMatch(
      /no chunk with a usable source map holds the a11y engine/
    );
  });
});

describe('animation lateness', () => {
  it('takes the slowest finished animation started in the phase', () => {
    const rows = [
      { start: 100, end: 200, done: 340, canceled: false },
      { start: 100, end: 400, done: 900, canceled: false },
      { start: 120, end: 300, done: 200, canceled: true },
      { start: 50, end: 300, done: 2000, canceled: false },
      { start: 110, end: 100, done: 600, canceled: false },
    ];
    expect(animationRatio(rows, 90)).toBe(2);
    expect(animationRatio([], 0)).toBeNull();
  });
});

describe('picking stories and probes', () => {
  const index = {
    entries: {
      'v12-tabs--docs': {
        type: 'docs',
        id: 'v12-tabs--docs',
        title: 'V12/Tabs',
      },
      'v12-tabs--default': {
        type: 'story',
        id: 'v12-tabs--default',
        title: 'V12/Tabs',
        name: 'Default',
      },
      'v12-tabs--overflow': {
        type: 'story',
        id: 'v12-tabs--overflow',
        title: 'V12/Tabs',
        name: 'Overflow',
      },
      'v12-modal--default': {
        type: 'story',
        id: 'v12-modal--default',
        title: 'V12/Modal',
        name: 'Default',
      },
      'other--x': { type: 'story', id: 'other--x', title: 'Other', name: 'X' },
    },
  };

  it('takes the v12 stories, or the components asked for', () => {
    expect(storiesOf(index, null).map((s) => s.id)).toEqual([
      'v12-tabs--default',
      'v12-tabs--overflow',
      'v12-modal--default',
    ]);
    expect(storiesOf(index, ['Modal']).map((s) => s.id)).toEqual([
      'v12-modal--default',
    ]);
  });

  it('applies the observer budget to the first story of each title', () => {
    expect([...firstOfEachTitle(storiesOf(index, null))]).toEqual([
      'v12-tabs--default',
      'v12-modal--default',
    ]);
  });

  it('names a probe whose story is gone on a full run only', () => {
    const probes = [
      { id: 'overlay/modal', story: 'v12-modal--default' },
      { id: 'overlay/gone', story: 'v12-gone--default' },
    ];
    const all = storiesOf(index, null);
    expect(pickProbes(probes, all, true)).toEqual({
      probes: [probes[0]],
      missing: [probes[1]],
    });
    // A selection that leaves a story out leaves its probe out, quietly.
    const some = storiesOf(index, ['Tabs']);
    expect(pickProbes(probes, some, false)).toEqual({
      probes: [],
      missing: [],
    });
  });

  it('gives each overlay probe a surface its open must show', () => {
    for (const p of PROBES.filter((p) => p.kind === 'overlay')) {
      expect(typeof p.opened).toBe('string');
      expect(p.opened.length).toBeGreaterThan(0);
    }
  });

  it('gives each probe a unique id and a known kind', () => {
    const ids = PROBES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PROBES) {
      expect(['hover', 'typing', 'overlay']).toContain(p.kind);
      expect(p.id.startsWith(`${p.kind}/`)).toBe(true);
    }
  });

  it('keeps the committed budgets file well formed', () => {
    const file = JSON.parse(
      fs.readFileSync(path.join(here, '../budgets.json'), 'utf8')
    );
    for (const a of file.allowances) {
      expect(Object.keys(file.counts)).toContain(a.metric);
      expect(typeof a.max).toBe('number');
      expect(a.reason.length).toBeGreaterThan(10);
    }
    const keys = file.allowances.map((a) => `${a.target} ${a.metric}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('the command line', () => {
  const bin = path.join(here, '../bin/scenes.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'v12-scenes-'));
  const entry = (id, title) => ({
    type: 'story',
    id,
    title,
    name: 'Default',
  });
  const build = (ids) => {
    const title = (id) => {
      const name = id.split('--')[0].slice(4);
      return `V12/${name[0].toUpperCase()}${name.slice(1)}`;
    };
    const entries = Object.fromEntries(
      ids.map((id) => [id, entry(id, title(id))])
    );
    const at = fs.mkdtempSync(path.join(dir, 'sb-'));
    fs.writeFileSync(path.join(at, 'index.json'), JSON.stringify({ entries }));
    return at;
  };
  const list = (storybook, ...args) =>
    spawnSync(
      process.execPath,
      [bin, '--budgets', '--list', '--storybook', storybook, ...args],
      { encoding: 'utf8' }
    );
  const stories = [...new Set(PROBES.map((p) => p.story))];

  it('fails a full run when a probe has no story', () => {
    const r = list(build(stories.filter((s) => s !== 'v12-modal--default')));
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('overlay/modal (v12-modal--default)');
    expect(r.stderr).not.toContain('overlay/tabs');
  });

  it('lists every probe when every probe story is there', () => {
    const r = list(build(stories));
    expect(r.status).toBe(0);
    expect(r.stdout).toContain(`${PROBES.length} probes`);
  });

  it('leaves a probe out of a selection without failing', () => {
    const r = list(build(stories), '--components', 'Tabs');
    expect(r.status).toBe(0);
    expect(r.stdout).toContain('hover/tabs');
    expect(r.stdout).not.toContain('overlay/modal');
  });

  it('fails a selection that matches no story', () => {
    const r = list(build(stories), '--components', 'Typo');
    expect(r.status).toBe(1);
    expect(r.stderr).toContain('--components Typo matched no story');
  });
});
