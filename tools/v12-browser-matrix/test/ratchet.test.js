/**
 * Copyright IBM Corp. 2026
 *
 * This source code is licensed under the Apache-2.0 license found in the
 * LICENSE file in the root directory of this source tree.
 */

import { describe, expect, it } from 'vitest';
import { finding, formatLine } from '../src/findings.js';
import { compare, keyOf, toEntries } from '../src/ratchet.js';
import { compareMirror } from '../src/rtl-overflow.js';

const make = (over = {}) =>
  finding({
    project: 'chromium-a11y',
    story: 'v12-menu--default',
    probe: 'forced-colors/edge-lost',
    selector: 'span.cds-menu__frame',
    measured: 'border 0px',
    threshold: '>= 1px',
    theme: 'v12-light',
    variant: '1440x900 ltr',
    ...over,
  });

describe('findings', () => {
  it('prints story, context, selector, measured and threshold on one line', () => {
    const line = formatLine(make({ ground: 'card' }));
    expect(line).toBe(
      'chromium-a11y | v12-menu--default | forced-colors/edge-lost | v12-light 1440x900 ltr ground=card | span.cds-menu__frame | measured border 0px | threshold >= 1px'
    );
    expect(line).not.toContain('\n');
  });
});

describe('ratchet', () => {
  const light = make();
  const dark = make({ theme: 'v12-dark' });

  it('groups findings by failure and lists their contexts', () => {
    const entries = toEntries([dark, light]);
    expect(entries).toHaveLength(1);
    expect(entries[0].contexts).toEqual([
      'v12-dark 1440x900 ltr',
      'v12-light 1440x900 ltr',
    ]);
  });

  const known = (...fs) =>
    toEntries(fs).map((e) => ({ ...e, reason: 'a reason' }));

  it('passes when the findings equal the baseline', () => {
    const result = compare([light, dark], known(light, dark), [
      'chromium-a11y',
    ]);
    expect(result.added).toEqual([]);
    expect(result.stale).toEqual([]);
    expect(result.matched).toBe(2);
  });

  it('reports a new finding, in a context the baseline lacks too', () => {
    const result = compare([light, dark], known(light), ['chromium-a11y']);
    expect(result.added).toEqual([dark]);
    const other = make({ selector: 'div.other' });
    expect(
      compare([light, other], known(light), ['chromium-a11y']).added
    ).toEqual([other]);
  });

  it('reports a baseline pair that no longer reproduces', () => {
    const result = compare([light], known(light, dark), ['chromium-a11y']);
    expect(result.added).toEqual([]);
    expect(result.stale).toHaveLength(1);
    expect(result.stale[0]).toContain('v12-dark');
  });

  it('does not judge the projects a run did not cover', () => {
    const other = make({ project: 'webkit' });
    const result = compare([light], known(light, other), ['chromium-a11y']);
    expect(result.stale).toEqual([]);
  });

  it('refuses an entry with no reason, or a TODO', () => {
    const entries = toEntries([light]).map((e) => ({ ...e, reason: 'TODO' }));
    expect(compare([light], entries, ['chromium-a11y']).problems).toHaveLength(
      1
    );
  });

  it('names a motion-level leak by its selector, whatever the story', () => {
    const a = make({
      probe: 'motion-level/transition',
      selector: 'div.cds-scroller__pill',
    });
    const b = make({
      probe: 'motion-level/transition',
      selector: 'div.cds-scroller__pill',
      story: 'v12-card--default',
    });
    expect(keyOf(a)).toBe(keyOf(b));
    const [entry] = toEntries([a, b]);
    expect(entry.story).toBe('*');
    expect(entry.contexts).toEqual([
      'v12-card--default v12-light 1440x900 ltr',
      'v12-menu--default v12-light 1440x900 ltr',
    ]);
    expect(
      compare([a, b], [{ ...entry, reason: 'x' }], ['chromium-a11y']).added
    ).toEqual([]);
  });

  it('flags a known finding whose measured severity gets worse', () => {
    const baseMotion = make({
      probe: 'motion-level/transition',
      measured: 'transition opacity 80ms',
    });
    const worseMotion = make({
      probe: 'motion-level/transition',
      measured: 'transition opacity 800ms',
    });
    expect(
      compare([worseMotion], known(baseMotion), ['chromium-a11y']).added
    ).toEqual([worseMotion]);

    const baseMirror = make({
      probe: 'rtl/mirror',
      measured:
        'center 29.0 left to right, 1416.0 right to left, 1411.0 expected (off by 5.0px)',
    });
    const worseMirror = make({
      probe: 'rtl/mirror',
      measured:
        'center 29.0 left to right, 1461.0 right to left, 1411.0 expected (off by 50.0px)',
    });
    expect(
      compare([worseMirror], known(baseMirror), ['chromium-a11y']).added
    ).toEqual([worseMirror]);

    const baseOverflow = make({
      probe: 'overflow/horizontal',
      measured: 'scrollWidth 399px over clientWidth 375px (reaches 288 to 399)',
    });
    const worseOverflow = make({
      probe: 'overflow/horizontal',
      measured: 'scrollWidth 900px over clientWidth 375px (reaches 288 to 900)',
    });
    const res = compare([worseOverflow], known(baseOverflow), [
      'chromium-a11y',
    ]);
    expect(res.added).toEqual([worseOverflow]);
    expect(res.stale).toEqual([]);
  });
});

describe('mirror comparison', () => {
  const sample = (width, items) => ({ width, items });
  it('passes a control that moves to its mirror image', () => {
    const ltr = sample(1000, [{ key: 'a', sel: 'button', cx: 100 }]);
    const rtl = sample(1000, [{ key: 'a', sel: 'button', cx: 900 }]);
    expect(compareMirror(ltr, rtl)).toEqual([]);
  });
  it('fails a control that stays put', () => {
    const ltr = sample(1000, [{ key: 'a', sel: 'button', cx: 100 }]);
    const rtl = sample(1000, [{ key: 'a', sel: 'button', cx: 100 }]);
    const [f] = compareMirror(ltr, rtl);
    expect(f.probe).toBe('rtl/mirror');
    expect(f.measured).toContain('off by 800.0px');
  });
  it('does not judge a centered control, and allows 2px', () => {
    const ltr = sample(1000, [
      { key: 'c', sel: 'button', cx: 500 },
      { key: 'a', sel: 'button', cx: 100 },
    ]);
    const rtl = sample(1000, [
      { key: 'c', sel: 'button', cx: 500 },
      { key: 'a', sel: 'button', cx: 898.5 },
    ]);
    expect(compareMirror(ltr, rtl)).toEqual([]);
  });
  it('fails a control 3px off its mirror (just beyond the 2px tolerance)', () => {
    const ltr = sample(1000, [{ key: 'a', sel: 'button', cx: 100 }]);
    const rtl = sample(1000, [{ key: 'a', sel: 'button', cx: 897 }]);
    const [f] = compareMirror(ltr, rtl);
    expect(f.probe).toBe('rtl/mirror');
    expect(f.measured).toContain('off by 3.0px');
  });
});
